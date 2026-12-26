/**
 * E2E: Public invoice pay flow
 *
 * Tests the "Pay now" button and success/cancelled banners on
 * /invoice-review/[token].
 *
 * All page visits are LOGGED OUT (anonymous context) on purpose:
 * customers open the emailed link without a session, and a logged-in
 * context would mask a missing allowlist entry in lib/publicRoutes.ts
 * (the auth proxy would redirect the visitor to /login, hiding the bug).
 *
 * Full checkout and signed delivery run in invoice-deposit.spec.ts.
 */

import { type BrowserContext, expect, test } from "@playwright/test";
import { loginAsWorkerOrg } from "./fixtures/org";
import {
  createCustomerAndEstimate,
  getInvoicePublicToken,
  seedEstimateWithLineItem,
  seedInvoice,
} from "./fixtures/seed";

test.describe
  .serial("Invoice public pay page", () => {
    let ctx: BrowserContext;
    let token: string;

    test.beforeAll(async ({ browser }) => {
      ctx = await browser.newContext();
      await loginAsWorkerOrg(browser, ctx);

      const ids = await createCustomerAndEstimate(ctx.request);
      const { estimateId } = await seedEstimateWithLineItem(
        ctx.request,
        ids.siteMeasureId
      );

      // Give the estimate a non-zero line-item amount so the invoice has a
      // positive balance (canPayOnline requires balanceDue > 0).
      const est = await (
        await ctx.request.get(`/api/estimates/${estimateId}`)
      ).json();
      await ctx.request.patch(`/api/estimates/${estimateId}`, {
        data: {
          lineItems: [{ ...est.lineItems[0], qty: 100 }],
        },
      });

      const { invoiceId } = await seedInvoice(ctx.request, estimateId, {
        amount: 850,
      });
      await ctx.request.post(`/api/invoices/${invoiceId}/send`, {
        data: { to: "customer@example.com", subject: "Pay now test" },
      });

      token = await getInvoicePublicToken(ctx.request, invoiceId);
    });

    test.afterAll(async () => {
      await ctx.close();
    });

    test("shows the success banner only after the session is verified as paid", async ({
      browser,
    }) => {
      const anonCtx = await browser.newContext();
      const page = await anonCtx.newPage();
      // The banner renders only after the confirm endpoint verifies the session
      // (no real Stripe in E2E, so stub it to report paid).
      await page.route(`**/api/invoice-review/${token}/confirm`, (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ status: "paid" }),
        })
      );
      await page.goto(
        `/invoice-review/${token}?pay=success&session_id=cs_test_stub`
      );
      await expect(
        page.getByText("Payment received", { exact: false })
      ).toBeVisible();
      await anonCtx.close();
    });

    test("does NOT show a success banner from ?pay=success without a verified session", async ({
      browser,
    }) => {
      // `?pay=success` is attacker-controllable on this unauthenticated page.
      // With no session id to verify, no "Payment received" confirmation may
      // render — otherwise anyone could screenshot a fake receipt.
      const anonCtx = await browser.newContext();
      const page = await anonCtx.newPage();
      await page.goto(`/invoice-review/${token}?pay=success`);
      // The invoice page rendered (anchor on stable content)…
      await expect(page.getByText("Balance due")).toBeVisible();
      // …but no confirmation banner.
      await expect(
        page.getByText("Payment received", { exact: false })
      ).toHaveCount(0);
      await anonCtx.close();
    });

    test("shows ?pay=cancelled note on the public page", async ({
      browser,
    }) => {
      const anonCtx = await browser.newContext();
      const page = await anonCtx.newPage();
      await page.goto(`/invoice-review/${token}?pay=cancelled`);
      await expect(
        page.getByText("Payment cancelled", { exact: false })
      ).toBeVisible();
      await anonCtx.close();
    });
  });
