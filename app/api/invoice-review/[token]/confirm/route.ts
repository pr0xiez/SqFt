import { after } from "next/server";
import Stripe from "stripe";
import { z } from "zod";
import { NotFoundError } from "@/lib/api/errors";
import { publicRoute } from "@/lib/api/route";
import { runQboSyncForOrg } from "@/lib/qbo/runner";
import {
  getInvoiceByToken,
  recordStripePayment,
} from "@/lib/repositories/invoiceRepo";
import { getOrgStripe } from "@/lib/repositories/organizationRepo";
import {
  chargeFees,
  retrieveChargeFees,
  retryForBalance,
} from "@/lib/stripe/chargeFees";
import { checkoutMatchesInvoice } from "@/lib/stripe/checkout";
import { getStripe } from "@/lib/stripe/client";
import { usdSettlement } from "@/lib/stripe/settlement";

const Body = z.object({ sessionId: z.string().min(1).max(200) });

export const POST = publicRoute<{ sessionId: string }, { token: string }>(
  { input: Body },
  async ({ input, params }) => {
    const invoice = await getInvoiceByToken(params.token);
    if (!invoice?.snapshot || invoice.status === "void")
      throw new NotFoundError();
    const org = await getOrgStripe(invoice.orgId);
    const accountId = org.stripeConnectAccountId;
    if (!accountId) throw new NotFoundError();

    if (!/^cs_[a-zA-Z0-9_-]+$/.test(input.sessionId)) throw new NotFoundError();
    const stripe = getStripe();
    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.retrieve(
        input.sessionId,
        { expand: ["payment_intent.latest_charge.balance_transaction"] },
        { stripeAccount: accountId }
      );
    } catch (err) {
      if (
        err instanceof Stripe.errors.StripeInvalidRequestError &&
        (err.code === "resource_missing" ||
          err.statusCode === 404 ||
          err.param === "session")
      ) {
        throw new NotFoundError();
      }
      throw err;
    }
    if (!checkoutMatchesInvoice(session, invoice.id)) throw new NotFoundError();
    const pi = session.payment_intent as {
      id: string;
      status?: string;
      latest_charge?: {
        id: string;
        balance_transaction?: { fee: number; net: number } | null;
      } | null;
    } | null;

    if (session.payment_status !== "paid") {
      // A failed async debit (ACH bounce) leaves the session "complete"/"unpaid"
      // indefinitely — the bounce lives only on the PaymentIntent, which flips to
      // requires_payment_method / canceled. Surface it as "failed" so the UI stops
      // telling the homeowner their bank payment is still "processing" forever.
      if (
        pi?.status === "requires_payment_method" ||
        pi?.status === "canceled"
      ) {
        return { status: "failed" };
      }
      // A complete-but-unpaid session is an async bank debit in flight: the
      // customer finished Checkout but settlement takes days. Distinguish it
      // so the UI can show honest "processing" copy; the invoice is recorded
      // later by the async_payment_succeeded / payment_intent.succeeded webhook.
      return {
        status: session.status === "complete" ? "processing" : "pending",
      };
    }

    const amount = usdSettlement(session.currency, session.amount_total);
    if (amount === null) throw new NotFoundError();

    const charge = pi?.latest_charge ?? null;
    // Require a real charge id (and its parent PI). Without it, this reconcile
    // path and the webhook would key idempotency on different strings (a synthetic
    // pi_-id here vs the real ch_-id there) and record the same charge twice.
    // Defer to the webhook.
    if (!pi?.id || !charge?.id) return { status: "pending" };
    // A fresh charge's balance transaction can lag it by a few seconds, so
    // re-read briefly for fee/net. Still missing → record anyway (money
    // first); the webhook's later delivery backfills fee/net.
    const paymentIntentId = pi.id;
    const fees = await retryForBalance(chargeFees(charge), () =>
      retrieveChargeFees(stripe, accountId, paymentIntentId)
    );
    const { overpaid, unmatched } = await recordStripePayment({
      paymentIntentId,
      chargeId: charge.id,
      orgId: invoice.orgId,
      invoiceId: invoice.id,
      amount,
      feeAmount: fees.balanceFee,
      netAmount: fees.balanceNet,
    });
    if (unmatched) throw new NotFoundError();
    // Mirror the payment into QBO now rather than at the next sweep — this is
    // the moment the contractor checks whether the card payment synced.
    after(() => runQboSyncForOrg(invoice.orgId));
    // A stale session completed after the balance was already covered: the money
    // is recorded and flagged for refund, but the customer must not see a plain
    // "Payment received" — tell them the difference will be refunded.
    return { status: overpaid ? "overpaid" : "paid" };
  }
);
