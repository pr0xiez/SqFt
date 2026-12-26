/**
 * Tests for POST /api/invoice-review/[token]/confirm.
 * Mirrors the mocking pattern from __tests__/api/invoice-checkout.test.ts:
 * mock each dependency module directly, import the handler after mocks, assert
 * guard semantics and the correct recordStripePayment args.
 */
import Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRequest, params } from "./_helpers";

// Prevent @/lib/api/route → @/lib/tenant → @/lib/auth → next-auth from
// loading next/server via CJS require (which bypasses the next/server mock).
vi.mock("@/lib/tenant", () => ({
  getOrgId: vi.fn().mockRejectedValue(new Error("not used in public routes")),
  requireSession: vi
    .fn()
    .mockRejectedValue(new Error("not used in public routes")),
}));

vi.mock("@/lib/repositories/invoiceRepo", () => ({
  getInvoiceByToken: vi.fn(),
  recordStripePayment: vi.fn(),
}));

vi.mock("@/lib/repositories/organizationRepo", () => ({
  getOrgStripe: vi.fn(),
}));

vi.mock("@/lib/stripe/client", () => ({
  getStripe: vi.fn(),
}));

// Zero back-off so the balance-transaction re-read runs without real sleeps
// (the delays themselves are covered in __tests__/lib/stripe/chargeFees.test.ts).
vi.mock("@/lib/stripe/chargeFees", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/lib/stripe/chargeFees")>();
  return {
    ...mod,
    retryForBalance: (
      first: Parameters<typeof mod.retryForBalance>[0],
      reread: Parameters<typeof mod.retryForBalance>[1]
    ) =>
      mod.retryForBalance(
        first,
        reread,
        mod.BALANCE_TX_RETRY_DELAYS_MS.map(() => 0)
      ),
  };
});

vi.mock("next/server", async (importOriginal) => {
  const mod = await importOriginal<typeof import("next/server")>();
  return { ...mod, after: vi.fn((cb: () => void) => cb()) };
});

import { POST } from "@/app/api/invoice-review/[token]/confirm/route";
import {
  getInvoiceByToken,
  recordStripePayment,
} from "@/lib/repositories/invoiceRepo";
import { getOrgStripe } from "@/lib/repositories/organizationRepo";
import { BALANCE_TX_RETRY_DELAYS_MS } from "@/lib/stripe/chargeFees";
import { getStripe } from "@/lib/stripe/client";

const mockGetInvoiceByToken = vi.mocked(getInvoiceByToken);
const mockRecordStripePayment = vi.mocked(recordStripePayment);
const mockGetOrgStripe = vi.mocked(getOrgStripe);
const mockGetStripe = vi.mocked(getStripe);

const TEST_TOKEN = "test-token-xyz789";
const ORG_ID = "org1";
const INVOICE_ID = 42;
const CONNECT_ACCOUNT_ID = "acct_test123";
const SESSION_ID = "cs_test_abc123";
const PI_ID = "pi_test_abc";
const CHARGE_ID = "ch_test_abc";

function makeInvoice(overrides: { status?: string } = {}) {
  return {
    id: INVOICE_ID,
    orgId: ORG_ID,
    invoiceNumber: 1001,
    status: overrides.status ?? "sent",
    snapshot: overrides.status === "draft" ? null : {},
    amount: 500,
    payments: [],
    // biome-ignore lint/suspicious/noExplicitAny: partial fixture
  } as any;
}

function makePostRequest(body: unknown = { sessionId: SESSION_ID }) {
  return makeRequest(
    "POST",
    `http://localhost/api/invoice-review/${TEST_TOKEN}/confirm`,
    body
  );
}

const activeOrg = {
  name: "Acme Floors",
  stripeConnectAccountId: CONNECT_ACCOUNT_ID,
  stripeConnectStatus: "active" as const,
};

/** Build a mock Stripe client with a controllable checkout session retrieve. */
function makeStripeMock(
  sessionOverrides: Partial<{
    client_reference_id: string;
    status: string;
    payment_status: string;
    amount_total: number;
    currency: string;
    payment_intent: unknown;
    metadata: { invoiceId: string };
  }> = {}
) {
  const session = {
    client_reference_id: String(INVOICE_ID),
    payment_status: "paid",
    amount_total: 50000,
    currency: "usd",
    metadata: { invoiceId: String(INVOICE_ID) },
    payment_intent: {
      id: PI_ID,
      latest_charge: {
        id: CHARGE_ID,
        balance_transaction: { fee: 175, net: 49825 },
      },
    },
    ...sessionOverrides,
  };
  return {
    checkout: {
      sessions: {
        retrieve: vi.fn().mockResolvedValue(session),
      },
    },
    // Re-read only when the session's charge has no balance transaction yet.
    paymentIntents: {
      retrieve: vi.fn().mockResolvedValue(session.payment_intent),
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRecordStripePayment.mockResolvedValue({
    recorded: true,
    overpaid: false,
  });
});

describe("POST /api/invoice-review/[token]/confirm", () => {
  it("rejects an unsent invoice even when it has a public token", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(
      makeInvoice({ status: "draft" })
    );
    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));
    expect(res.status).toBe(404);
    expect(mockGetOrgStripe).not.toHaveBeenCalled();
  });

  // ── Guard: unknown token ────────────────────────────────────────────────────

  it("returns NOT_FOUND for an unknown token", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(null);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("NOT_FOUND");
    expect(mockGetOrgStripe).not.toHaveBeenCalled();
  });

  // ── Guard: void invoice ─────────────────────────────────────────────────────

  it("returns NOT_FOUND for a void invoice", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(
      makeInvoice({ status: "void" })
    );

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("NOT_FOUND");
    expect(mockGetOrgStripe).not.toHaveBeenCalled();
  });

  // ── Guard: no Stripe account ────────────────────────────────────────────────

  it("returns NOT_FOUND when org has no stripeConnectAccountId", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce({
      name: "Acme Floors",
      stripeConnectAccountId: null,
      stripeConnectStatus: null,
    });

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("NOT_FOUND");
  });

  // ── Guard: session bound to a different invoice ─────────────────────────────

  it("returns NOT_FOUND when the session's metadata.invoiceId does not match the invoice", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    // A paid session that belongs to a DIFFERENT invoice (same org). The guard
    // must reject it before recording, so one invoice's session can't be applied
    // to another's token.
    const mismatchMock = makeStripeMock({ metadata: { invoiceId: "999" } });
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(mismatchMock as any);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("NOT_FOUND");
    expect(mockRecordStripePayment).not.toHaveBeenCalled();
  });

  it("ignores a forged session that Stripe cannot find", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    const stripe = makeStripeMock();
    stripe.checkout.sessions.retrieve.mockRejectedValueOnce(
      new Stripe.errors.StripeInvalidRequestError({
        code: "resource_missing",
        statusCode: 404,
      })
    );
    mockGetStripe.mockReturnValueOnce(stripe as never);
    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));
    expect(res.status).toBe(404);
    expect(mockRecordStripePayment).not.toHaveBeenCalled();
  });

  it("rejects a different checkout reference even when metadata matches the token", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    mockGetStripe.mockReturnValueOnce(
      makeStripeMock({ client_reference_id: "99" }) as never
    );
    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));
    expect(res.status).toBe(404);
    expect(mockRecordStripePayment).not.toHaveBeenCalled();
  });

  // ── Pending: unpaid session ─────────────────────────────────────────────────

  it("returns { status: 'pending' } and does NOT call recordStripePayment when session is unpaid", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    const unpaidMock = makeStripeMock({ payment_status: "unpaid" });
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(unpaidMock as any);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("pending");
    expect(mockRecordStripePayment).not.toHaveBeenCalled();
  });

  it("returns { status: 'pending' } and does NOT call recordStripePayment when session is open", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    const openMock = makeStripeMock({ payment_status: "open" });
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(openMock as any);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("pending");
    expect(mockRecordStripePayment).not.toHaveBeenCalled();
  });

  // ── Processing: async bank debit in flight ──────────────────────────────────

  it("returns { status: 'processing' } for a complete-but-unpaid session (ACH in flight)", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    // Customer finished Checkout with a bank debit: session complete, funds not
    // settled. Must NOT record — settlement lands later via the webhook.
    const processingMock = makeStripeMock({
      status: "complete",
      payment_status: "unpaid",
    });
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(processingMock as any);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("processing");
    expect(mockRecordStripePayment).not.toHaveBeenCalled();
  });

  // ── Failed: bounced async debit (ACH) ───────────────────────────────────────

  it("returns { status: 'failed' } when the PaymentIntent bounced (requires_payment_method)", async () => {
    // A failed ACH debit leaves the session complete/unpaid forever; only the PI
    // records the bounce. Without this the UI shows "processing" indefinitely.
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    const failedMock = makeStripeMock({
      status: "complete",
      payment_status: "unpaid",
      payment_intent: { id: PI_ID, status: "requires_payment_method" },
    });
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(failedMock as any);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("failed");
    expect(mockRecordStripePayment).not.toHaveBeenCalled();
  });

  // ── Overpaid: stale session completed after the balance was covered ─────────

  it("returns { status: 'overpaid' } when recordStripePayment reports an overpayment", async () => {
    // The recorder captured the money (never dropped) but flagged it for refund;
    // the customer must not see a plain "Payment received".
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    const stripeMock = makeStripeMock();
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(stripeMock as any);
    mockRecordStripePayment.mockResolvedValueOnce({
      recorded: true,
      overpaid: true,
    });

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("overpaid");
  });

  it.each([
    { currency: "eur" },
    { amount_total: 0 },
    { amount_total: 1.5 },
  ])("never credits invalid USD settlement %o", async (override) => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    mockGetStripe.mockReturnValueOnce(makeStripeMock(override) as never);
    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));
    expect(res.status).toBe(404);
    expect(mockRecordStripePayment).not.toHaveBeenCalled();
  });

  it("does not show a receipt when a charge belongs to a different invoice", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    mockGetStripe.mockReturnValueOnce(makeStripeMock() as never);
    mockRecordStripePayment.mockResolvedValueOnce({
      recorded: false,
      overpaid: false,
      unmatched: true,
    });
    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));
    expect(res.status).toBe(404);
  });

  // ── Happy path ──────────────────────────────────────────────────────────────

  it("calls recordStripePayment with correct args and returns { status: 'paid' } when session is paid", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    const stripeMock = makeStripeMock();
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(stripeMock as any);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("paid");

    expect(mockRecordStripePayment).toHaveBeenCalledWith({
      paymentIntentId: PI_ID,
      chargeId: CHARGE_ID,
      orgId: ORG_ID,
      invoiceId: INVOICE_ID,
      amount: 500, // 50000 / 100
      feeAmount: 1.75, // 175 / 100
      netAmount: 498.25, // 49825 / 100
    });

    // Verify session retrieve was called with the right expand and stripeAccount.
    expect(stripeMock.checkout.sessions.retrieve).toHaveBeenCalledWith(
      SESSION_ID,
      { expand: ["payment_intent.latest_charge.balance_transaction"] },
      { stripeAccount: CONNECT_ACCOUNT_ID }
    );
    // Balance transaction already readable → no re-read, no added latency.
    expect(stripeMock.paymentIntents.retrieve).not.toHaveBeenCalled();
  });

  // ── Edge: balance transaction lags the charge ───────────────────────────────

  const LAGGING_PI = {
    id: PI_ID,
    latest_charge: { id: CHARGE_ID, balance_transaction: null },
  };

  it("re-reads a charge whose balance transaction lags and records its fee/net once readable", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    const stripeMock = makeStripeMock({ payment_intent: LAGGING_PI });
    stripeMock.paymentIntents.retrieve
      .mockResolvedValueOnce(LAGGING_PI)
      .mockResolvedValueOnce({
        id: PI_ID,
        latest_charge: {
          id: CHARGE_ID,
          balance_transaction: { fee: 175, net: 49825 },
        },
      });
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(stripeMock as any);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("paid");
    expect(stripeMock.paymentIntents.retrieve).toHaveBeenCalledTimes(2);
    expect(stripeMock.paymentIntents.retrieve).toHaveBeenCalledWith(
      PI_ID,
      { expand: ["latest_charge.balance_transaction"] },
      { stripeAccount: CONNECT_ACCOUNT_ID }
    );
    expect(mockRecordStripePayment).toHaveBeenCalledWith(
      expect.objectContaining({
        chargeId: CHARGE_ID,
        feeAmount: 1.75,
        netAmount: 498.25,
      })
    );
  });

  it("still records the payment (money first) with null fee/net when the balance transaction stays missing", async () => {
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    // Every re-read still lacks the balance transaction.
    const stripeMock = makeStripeMock({ payment_intent: LAGGING_PI });
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(stripeMock as any);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    // The money is real and recorded; the webhook backfills fee/net later.
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("paid");
    expect(stripeMock.paymentIntents.retrieve).toHaveBeenCalledTimes(
      BALANCE_TX_RETRY_DELAYS_MS.length
    );
    expect(mockRecordStripePayment).toHaveBeenCalledWith(
      expect.objectContaining({
        chargeId: CHARGE_ID,
        feeAmount: null,
        netAmount: null,
      })
    );
  });

  // ── Edge: missing latest_charge → defer to the webhook ──────────────────────

  it("returns pending and does NOT record when latest_charge is not yet attached", async () => {
    // Recording under a synthetic pi_-id here would diverge from the real ch_-id
    // the webhook later records → two Payment rows for one charge. Instead, defer:
    // report pending and let the signature-verified webhook be the source of truth.
    mockGetInvoiceByToken.mockResolvedValueOnce(makeInvoice());
    mockGetOrgStripe.mockResolvedValueOnce(activeOrg);
    const stripeMock = makeStripeMock({
      payment_intent: { id: PI_ID, latest_charge: null },
    });
    // biome-ignore lint/suspicious/noExplicitAny: mock duck-type
    mockGetStripe.mockReturnValueOnce(stripeMock as any);

    const res = await POST(makePostRequest(), params({ token: TEST_TOKEN }));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("pending");
    expect(mockRecordStripePayment).not.toHaveBeenCalled();
  });
});
