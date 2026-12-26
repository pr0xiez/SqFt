import type Stripe from "stripe";
import { StripeWebhookInvalidError } from "@/lib/api/errors";
import { logError } from "@/lib/logger";
import type { StripeAnomalyReason } from "@/lib/repositories/invoiceRepo";
import type { ChargeFees } from "./chargeFees";
import { type checkoutForPayment, checkoutMatchesInvoice } from "./checkout";
import { getStripe } from "./client";
import { usdSettlement } from "./settlement";

export interface WebhookDeps {
  isProcessed(eventId: string): Promise<boolean>;
  markProcessed(eventId: string, type: string): Promise<void>;
  /**
   * Resolve the org that owns a connected account. The webhook endpoint is
   * shared by every connected account and signed with the one platform secret,
   * so `event.account` is the ONLY trustworthy owner — `metadata.orgId` is
   * attacker-controllable. Returns null when no org owns the account.
   */
  orgIdForAccount(accountId: string): Promise<string | null>;
  checkoutForPayment: typeof checkoutForPayment;
  record(input: {
    paymentIntentId: string;
    chargeId: string;
    orgId: string;
    invoiceId: number;
    amount: number;
    feeAmount: number | null;
    netAmount: number | null;
  }): Promise<{ recorded: boolean; unmatched?: boolean }>;
  /** Log a failed async (bank-debit) payment on the invoice's event trail. */
  recordFailure(input: {
    orgId: string;
    invoiceId: number;
    amount: number;
    paymentIntentId: string | null;
  }): Promise<void>;
  /**
   * Persist captured money we can't attribute to an invoice (unknown account or
   * missing/invalid invoiceId metadata). Redelivery can't fix bad metadata, so
   * the handler still 200s — but the money is real and must never be dropped
   * silently (CONTEXT.md invariant 3), so a human can find it later.
   */
  recordAnomaly(input: {
    eventId: string;
    eventType: string;
    accountId: string | null;
    paymentIntentId: string | null;
    amount: number;
    reason: StripeAnomalyReason;
  }): Promise<void>;
  /**
   * Fetch the charge + balance-transaction fee/net for a payment intent (on
   * the connected account), briefly re-reading while the balance transaction
   * lags the charge. fee/net are null if it's still unreadable.
   */
  retrieveCharge(
    accountId: string,
    paymentIntentId: string
  ): Promise<ChargeFees>;
}

/** Verify signature → typed event. Throws StripeWebhookInvalidError on mismatch. */
export function constructStripeEvent(
  payload: string,
  signature: string | null,
  secret: string
): Stripe.Event {
  if (!signature) throw new StripeWebhookInvalidError();
  try {
    return getStripe().webhooks.constructEvent(payload, signature, secret);
  } catch {
    throw new StripeWebhookInvalidError();
  }
}

/** Session events that can carry money. completed fires for every finished
 * Checkout — including async bank debits whose funds haven't settled — so it
 * must be gated on payment_status. async_payment_succeeded is the settlement
 * signal for those (payment_intent.succeeded also covers it as a backstop). */
const PAYING_SESSION_EVENTS = new Set<string>([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
]);

const ASYNC_PAYMENT_FAILED = "checkout.session.async_payment_failed";
const PAYMENT_INTENT_SUCCEEDED = "payment_intent.succeeded";

/** How long (by `event.created`) an event whose charge still has no readable
 * balance transaction keeps being retried for fee/net. Past it, give up so one
 * odd charge can't keep the endpoint failing for days. */
const BALANCE_TX_RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Every event type this handler acts on; anything else is a no-op. */
function isHandledEvent(type: string): boolean {
  return (
    PAYING_SESSION_EVENTS.has(type) ||
    type === PAYMENT_INTENT_SUCCEEDED ||
    type === ASYNC_PAYMENT_FAILED
  );
}

/** The fields every branch below needs, resolved once from the raw event so
 * each handler works with already-resolved values instead of re-deriving
 * them from `Stripe.Event` narrowing. */
interface EventFields {
  sessionId: string | null;
  accountId: string;
  paymentIntentId: string;
  invoiceId: number;
  /** Authoritative org from the signed event.account — NOT metadata.orgId,
   * which any connected account could forge to point at a victim org. */
  orgId: string | null;
  amount: number | null;
  /** A completed session is only money in hand when payment_status is "paid".
   * Async methods (ACH debit) complete "unpaid" and settle days later via
   * async_payment_succeeded / payment_intent.succeeded — recording them here
   * would mark the invoice paid before the funds exist. A payment_intent
   * event has no payment_status field at all, so it's paid by definition. */
  sessionPaid: boolean;
}

async function deriveEventFields(
  event: Stripe.Event,
  deps: WebhookDeps
): Promise<EventFields> {
  const accountId = (event as { account?: string }).account ?? "";
  const obj = event.data.object as unknown as Record<string, unknown>;
  const intent =
    event.type === PAYMENT_INTENT_SUCCEEDED ? obj.id : obj.payment_intent;
  const paymentIntentId = typeof intent === "string" ? intent : "";
  const metadata = (obj.metadata ?? {}) as Record<string, string>;
  // Only accept the canonical positive int32 ids generated by Checkout.
  const id = Number(metadata.invoiceId);
  const invoiceId =
    Number.isInteger(id) &&
    id > 0 &&
    id <= 2147483647 &&
    String(id) === metadata.invoiceId
      ? id
      : 0;
  const orgId = accountId ? await deps.orgIdForAccount(accountId) : null;
  // A succeeded intent can have been captured for less than authorized.
  const amount = usdSettlement(
    obj.currency,
    event.type === PAYMENT_INTENT_SUCCEEDED
      ? obj.amount_received
      : obj.amount_total
  );
  const sessionPaid =
    event.type === PAYMENT_INTENT_SUCCEEDED || obj.payment_status === "paid";

  return {
    sessionId:
      event.type === PAYMENT_INTENT_SUCCEEDED
        ? null
        : typeof obj.id === "string"
          ? obj.id
          : "",
    accountId,
    paymentIntentId,
    invoiceId,
    orgId,
    amount,
    sessionPaid,
  };
}

/** A bank debit bounced. No money moved and nothing was recorded (the
 * completed event was unpaid-gated), so there is no ledger row to touch —
 * just leave an audit trail on the invoice. */
async function recordFailure(fields: EventFields, deps: WebhookDeps) {
  if (!(fields.invoiceId && fields.orgId && fields.amount)) return;
  await deps.recordFailure({
    orgId: fields.orgId,
    invoiceId: fields.invoiceId,
    amount: fields.amount,
    paymentIntentId: fields.paymentIntentId || null,
  });
}

/** Money is confirmed and attributable to an invoice — record it. */
async function recordSettlement(
  event: Stripe.Event,
  fields: EventFields,
  deps: WebhookDeps
) {
  const { orgId, amount } = fields;
  if (!amount) return recordAnomaly(event, fields, deps, "invalid_settlement");
  if (!orgId) return recordAnomaly(event, fields, deps, "unknown_account");
  if (!fields.invoiceId)
    return recordAnomaly(event, fields, deps, "missing_invoice_metadata");
  const { sessionId } = fields;
  const session =
    sessionId === ""
      ? null
      : await deps.checkoutForPayment(
          fields.accountId,
          fields.paymentIntentId,
          sessionId
        );
  const intent = session?.payment_intent;
  const intentId = typeof intent === "string" ? intent : intent?.id;
  if (
    !session ||
    (sessionId !== null && session.id !== sessionId) ||
    intentId !== fields.paymentIntentId ||
    !checkoutMatchesInvoice(session, fields.invoiceId)
  ) {
    // Keep the money reconcilable without consuming either the charge or
    // the event id. A corrected delivery must still reach the recorder.
    await recordAnomaly(event, fields, deps, "unmatched_invoice");
    throw new CheckoutMismatchError("Checkout does not match invoice");
  }
  const charge = await deps.retrieveCharge(
    fields.accountId,
    fields.paymentIntentId
  );
  // Require a real charge id. Both the webhook and the reconcile-on-return
  // path key idempotency on it; a synthetic fallback would let the two paths
  // record the same charge twice. If the charge isn't attached yet, throw so
  // the caller returns 500 and Stripe redelivers once it lands.
  if (!charge.id) {
    throw new Error("Stripe charge not yet attached; will retry");
  }
  const result = await deps.record({
    paymentIntentId: fields.paymentIntentId,
    chargeId: charge.id,
    orgId,
    invoiceId: fields.invoiceId,
    amount,
    feeAmount: charge.balanceFee,
    netAmount: charge.balanceNet,
  });
  if (result.unmatched)
    return recordAnomaly(event, fields, deps, "unmatched_invoice");
  // Money first, fee/net eventually. A balance transaction that still isn't
  // readable (Stripe lag outlasting retrieveCharge's brief re-read) left
  // fee/net null on the payment just recorded. Throw AFTER recording so this
  // event isn't marked processed and Stripe redelivers it; the redelivery's
  // record() backfills fee/net onto the existing row (recordStripePayment).
  // Past the retry window, log and let the event be marked processed instead.
  if (charge.balanceFee === null || charge.balanceNet === null) {
    const ageMs = Date.now() - event.created * 1000;
    if (ageMs < BALANCE_TX_RETRY_WINDOW_MS) {
      throw new Error(
        `Stripe charge ${charge.id} has no readable balance transaction yet; payment recorded, will retry for fee/net`
      );
    }
    logError({
      path: "lib/stripe/webhook#recordSettlement",
      orgId,
      errorMessage: `Stripe charge ${charge.id} (invoice ${fields.invoiceId}) still has no readable balance transaction ${Math.round(ageMs / 3_600_000)}h after event ${event.id}; giving up, fee/net stay empty`,
    });
  }
}

/** Keep unattributable funds reconcilable. Recording an anomaly does not
 * consume the event ID, so a checkout mismatch can still be corrected. */
async function recordAnomaly(
  event: Stripe.Event,
  fields: EventFields,
  deps: WebhookDeps,
  reason: StripeAnomalyReason
) {
  await deps.recordAnomaly({
    eventId: event.id,
    eventType: event.type,
    accountId: fields.accountId || null,
    paymentIntentId: fields.paymentIntentId,
    // No USD value can be inferred for an unsupported currency. Keep the
    // event and intent ids so the original amount can be reconciled in Stripe.
    amount: fields.amount ?? 0,
    reason,
  });
}

export class CheckoutMismatchError extends Error {}

export async function handleStripeEvent(
  event: Stripe.Event,
  deps: WebhookDeps
): Promise<void> {
  if (await deps.isProcessed(event.id)) return;

  if (isHandledEvent(event.type)) {
    const fields = await deriveEventFields(event, deps);

    if (event.type === ASYNC_PAYMENT_FAILED) {
      await recordFailure(fields, deps);
    } else if (fields.sessionPaid && fields.paymentIntentId) {
      await recordSettlement(event, fields, deps);
    }
  }

  await deps.markProcessed(event.id, event.type);
}
