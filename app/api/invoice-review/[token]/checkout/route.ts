import { createHash } from "node:crypto";
import {
  InvoiceAlreadyPaidError,
  NotFoundError,
  StripeAccountRestrictedError,
  StripeCheckoutUnavailableError,
  StripeNotConnectedError,
} from "@/lib/api/errors";
import { publicRoute } from "@/lib/api/route";
import { getPublicBaseUrl } from "@/lib/baseUrl";
import { invoiceOutstanding } from "@/lib/invoices/compute";
import { logError, maskTokenPath } from "@/lib/logger";
import { getInvoiceByToken } from "@/lib/repositories/invoiceRepo";
import {
  getOrgStripe,
  setOrgConnectStatus,
} from "@/lib/repositories/organizationRepo";
import {
  buildCheckoutParams,
  CHECKOUT_PARAMS_VERSION,
  createInvoiceCheckoutSession,
  describeStripeError,
  isStripeError,
} from "@/lib/stripe/checkout";
import { type ConnectStatus, readAccountStatus } from "@/lib/stripe/connect";

export const POST = publicRoute<undefined, { token: string }>(
  async ({ req, params }) => {
    const invoice = await getInvoiceByToken(params.token);
    if (!invoice?.snapshot || invoice.status === "void")
      throw new NotFoundError();
    if (invoice.status === "paid") throw new InvoiceAlreadyPaidError();

    const org = await getOrgStripe(invoice.orgId);
    if (!org.stripeConnectAccountId) throw new StripeNotConnectedError();

    // A Stripe call on this path failed for a reason the homeowner can't fix:
    // a platform key missing a permission, a revoked key, a network failure, a
    // rate limit, an outage. Log the real cause (the wrapper doesn't log
    // ApiErrors) and answer with the typed 503 rather than a bare "Server
    // error". A non-Stripe error is our own bug: hand it back unchanged so the
    // wrapper logs it and answers INTERNAL.
    const mapStripeFailure = (step: string, err: unknown): unknown => {
      if (!isStripeError(err)) return err;
      logError({
        method: req.method,
        path: maskTokenPath(req.nextUrl.pathname),
        orgId: invoice.orgId,
        status: 503,
        errorMessage: `${step} failed on ${org.stripeConnectAccountId}: ${describeStripeError(err)}`,
      });
      return new StripeCheckoutUnavailableError();
    };

    // Re-check capability live; cache the result.
    let status = org.stripeConnectStatus as ConnectStatus | null;
    if (status !== "active") {
      try {
        status = await readAccountStatus(org.stripeConnectAccountId);
      } catch (err) {
        throw mapStripeFailure("Account status read", err);
      }
      await setOrgConnectStatus(invoice.orgId, status);
    }
    if (status !== "active") throw new StripeAccountRestrictedError();

    const balanceDue = invoiceOutstanding(invoice);
    if (balanceDue <= 0) throw new InvoiceAlreadyPaidError();
    const balanceDueCents = Math.round(balanceDue * 100);

    // 30-minute buckets tie the idempotency key and the session's expires_at
    // together. Within a bucket, re-clicks produce byte-identical create params
    // so Stripe replays the same session (no idempotency_error, no stale null-url
    // replay); a new bucket — or a changed balance — mints a fresh session and
    // a rotated link needs its own key as well. expires_at sits 3 buckets
    // ahead: constant per bucket, always 60–90 min out (above Stripe's 30-min
    // minimum, well under the 24h max) even after request latency. The key's
    // CHECKOUT_PARAMS_VERSION suffix keeps a deploy that changes the create
    // params from colliding with keys the previous code minted this bucket.
    const BUCKET_SEC = 30 * 60;
    const bucket = Math.floor(Date.now() / 1000 / BUCKET_SEC);
    const expiresAt = (bucket + 3) * BUCKET_SEC;

    const ret = `${getPublicBaseUrl()}/invoice-review/${params.token}`;
    // A rotated link changes both redirect URLs. Hash it to keep the public
    // token out of Stripe's idempotency key.
    const link = createHash("sha256").update(ret).digest("hex");
    const checkoutParams = buildCheckoutParams({
      invoiceNumber: invoice.invoiceNumber,
      balanceDueCents,
      orgId: invoice.orgId,
      invoiceId: invoice.id,
      successUrl: `${ret}?pay=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${ret}?pay=cancelled`,
      expiresAt,
    });

    try {
      const { url } = await createInvoiceCheckoutSession(
        org.stripeConnectAccountId,
        checkoutParams,
        `inv-${invoice.id}-bal-${balanceDueCents}-${bucket}-${CHECKOUT_PARAMS_VERSION}-${link}`
      );
      return { url };
    } catch (err) {
      // The cached status was "active", so we skipped the live re-check — but a
      // create failure may mean Stripe has since restricted the account. Verify
      // live: if it's no longer active, downgrade the cache and return the
      // documented STRIPE_ACCOUNT_RESTRICTED instead of a generic 500.
      //
      // This whole block exists to degrade gracefully, so it must not become a
      // new way to fail: anything the diagnostic read itself throws (Stripe
      // down, key revoked, account deauthorized) is swallowed in favour of the
      // original error, which is the one that actually describes the failure.
      let restricted = false;
      try {
        const live = await readAccountStatus(org.stripeConnectAccountId);
        if (live !== "active") {
          restricted = true;
          await setOrgConnectStatus(invoice.orgId, live);
        }
      } catch {
        // Diagnostic read (or its cache write) failed. Fall through: if we got
        // far enough to know the account isn't active, still return the typed
        // error below — a stale cache is not worth a 500 to the customer.
      }
      if (restricted) throw new StripeAccountRestrictedError();
      // Not restricted, but Stripe still said no (or couldn't be reached).
      throw mapStripeFailure("Checkout session create", err);
    }
  }
);
