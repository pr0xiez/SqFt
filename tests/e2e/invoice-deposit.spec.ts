import { expect, test } from "@playwright/test";
import { loginAsFreshOrg } from "./fixtures/org";
import {
  createCustomerAndEstimate,
  getInvoicePublicToken,
  seedEstimateWithLineItem,
  seedInvoice,
} from "./fixtures/seed";
import { startStripe } from "./fixtures/stripe";

for (const scenario of [
  "webhook first",
  "return first",
  "one-cent overpayment",
]) {
  test(`signed-out $1,785.77 deposit, ${scenario}`, async ({
    browser,
    page,
  }) => {
    const stripe = await startStripe();
    const admin = await browser.newContext();
    try {
      const { org } = await loginAsFreshOrg(browser, admin);
      const api = admin.request;
      const connect = "/api/org/stripe/connect";
      expect((await api.post(connect)).ok()).toBe(true);
      expect(await (await api.get(connect)).json()).toMatchObject({
        status: "active",
      });

      const { siteMeasureId } = await createCustomerAndEstimate(api);
      const { estimateId } = await seedEstimateWithLineItem(api, siteMeasureId);
      const path = `/api/estimates/${estimateId}`;
      const estimate = await (await api.get(path)).json();
      expect(
        (
          await api.patch(path, {
            data: {
              markupPct: 0,
              depositPct: 0.5,
              lineItems: [{ ...estimate.lineItems[0], qty: 1, rate: 3571.54 }],
            },
          })
        ).ok()
      ).toBe(true);
      const { invoiceId } = await seedInvoice(api, estimateId, { pct: 0.5 });
      const invoicePath = `/api/invoices/${invoiceId}`;
      const ledger = async () => (await api.get(invoicePath)).json();
      expect(
        (
          await api.post(`${invoicePath}/send`, {
            data: { to: "test@example.invalid", subject: "Deposit" },
          })
        ).ok()
      ).toBe(true);
      const token = await getInvoicePublicToken(api, invoiceId);

      // Playwright's page has no contractor session.
      if (scenario === "return first") {
        const response = page.waitForResponse((r) =>
          r.url().endsWith("/confirm")
        );
        await page.goto(
          `/invoice-review/${token}?pay=success&session_id=cs_test_unknown`
        );
        expect((await response).status()).toBe(404);
        await expect(
          page.getByText(/Payment received|Finalizing your payment/)
        ).toHaveCount(0);
      } else {
        await page.goto(`/invoice-review/${token}`);
      }
      const balance = page.getByText("Balance due").locator("..");
      await expect(balance).toContainText("$1,785.77");
      const pay = page.getByRole("button", { name: "Pay now" });
      await pay.click();
      const overpayment = scenario === "one-cent overpayment";
      if (overpayment) {
        // The contractor collects a penny after the homeowner opens Checkout.
        await expect(
          page.getByRole("button", { name: "Pay deposit" })
        ).toBeVisible();
        const penny = await api.post(`${invoicePath}/payments`, {
          data: { amount: 0.01, method: "cash" },
        });
        expect(penny.status()).toBe(201);
      }
      await page.getByRole("button", { name: "Pay deposit" }).click();
      const back = page.getByRole("link", { name: "Return to invoice" });
      await expect(back).toBeVisible();
      expect(stripe.session()).toMatchObject({
        amount_total: 178577,
        currency: "usd",
        metadata: { invoiceId: String(invoiceId), orgId: org.orgId },
      });
      expect(await stripe.deliver(page.request, { tamper: true })).toBe(400);
      expect((await ledger()).payments).toHaveLength(overpayment ? 1 : 0);
      if (scenario === "webhook first") {
        // A second sent invoice in this company for the exact same amount.
        const other = await seedInvoice(api, estimateId, { pct: 0.5 });
        const otherPath = `/api/invoices/${other.invoiceId}`;
        expect(
          (
            await api.post(`${otherPath}/send`, {
              data: { to: "test@example.invalid", subject: "Balance" },
            })
          ).ok()
        ).toBe(true);
        const rejected = await stripe.deliver(page.request, {
          invoiceId: other.invoiceId,
        });
        const otherLedger = async () => (await api.get(otherPath)).json();
        expect(await otherLedger()).toMatchObject({
          status: "sent",
          payments: [],
        });
        expect(rejected).toBe(400);
        expect(
          await stripe.deliver(page.request, {
            intent: true,
            invoiceId: other.invoiceId,
          })
        ).toBe(400);
        expect((await ledger()).payments).toEqual([]);
        // Same event id and charge. A processed-event marker would swallow it.
        expect(
          await Promise.all([
            stripe.deliver(page.request),
            stripe.deliver(page.request),
          ])
        ).toEqual([200, 200]);
        expect((await ledger()).status).toBe("paid");
        expect(await otherLedger()).toMatchObject({
          status: "sent",
          payments: [],
        });
      }
      await back.click();
      await expect(
        page.getByText(
          overpayment ? /refund the difference/ : /Payment received/
        )
      ).toBeVisible();
      await expect(page.getByText("Paid", { exact: true })).toBeVisible();
      await expect(balance).toContainText(overpayment ? "-$0.01" : "$0.00");
      await expect(pay).toHaveCount(0);
      expect(await stripe.deliver(page.request)).toBe(200);
      expect(await stripe.deliver(page.request, { intent: true })).toBe(200);
      const settled = await ledger();
      expect(
        settled.invoiceEvents.filter(
          (event: { type: string }) => event.type === "payment_recorded"
        )
      ).toHaveLength(overpayment ? 2 : 1);
      expect(settled).toMatchObject({
        status: "paid",
        payments: [
          ...(overpayment ? [{ amount: 0.01, method: "cash" }] : []),
          {
            amount: 1785.77,
            method: "stripe",
            stripeFeeAmount: 52.09,
            stripeNetAmount: 1733.68,
          },
        ],
      });
      expect(
        (
          await page.request.post(`/api/invoice-review/${token}/checkout`)
        ).status()
      ).toBe(409);
    } finally {
      stripe.close();
      await admin.close();
    }
  });
}
