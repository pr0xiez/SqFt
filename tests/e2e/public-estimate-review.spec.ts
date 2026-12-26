import { expect, test } from "@playwright/test";
import { loginAsFreshOrg, loginAsWorkerOrg } from "./fixtures/org";
import {
  createCustomerAndEstimate,
  createEstimate,
  getApprovalToken,
  seedEstimateWithLineItem,
} from "./fixtures/seed";

test.describe("Public estimate review view", () => {
  test("renders the public estimate for a valid token", async ({ browser }) => {
    const ctx = await browser.newContext();
    await loginAsWorkerOrg(browser, ctx);
    const { siteMeasureId } = await createCustomerAndEstimate(ctx.request);
    const { estimateId } = await seedEstimateWithLineItem(
      ctx.request,
      siteMeasureId
    );
    const token = await getApprovalToken(ctx.request, estimateId);

    // Navigated LOGGED OUT on purpose: customers open the emailed link with no
    // session, and a logged-in context would mask a missing allowlist entry in
    // lib/publicRoutes.ts (the proxy would redirect anonymous visitors to
    // /login). Data is seeded via the authed ctx; the page uses a fresh one.
    const anonCtx = await browser.newContext();
    const page = await anonCtx.newPage();
    const res = await page.goto(`/estimate-review/${token}`);
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`/estimate-review/${token}$`));
    await expect(
      page.getByRole("button", { name: /Approve & get on the schedule/i })
    ).toBeVisible();
    await anonCtx.close();
    await ctx.close();
  });

  test("shows saved scope, terms and validity above Approve, isolated by token", async ({
    browser,
    page,
  }) => {
    const contractor = await browser.newContext();
    await loginAsFreshOrg(browser, contractor);
    const api = contractor.request;
    const terms = "Deposit required.\nBalance due at completion.";
    await expect(
      await api.patch("/api/org", {
        data: { defaultTerms: terms, defaultValidityDays: 21 },
      })
    ).toBeOK();
    const { siteMeasureId } = await createCustomerAndEstimate(api);
    await expect(
      await api.patch(`/api/site-measures/${siteMeasureId}`, {
        data: {
          items: [
            {
              id: 1,
              type: "room",
              name: "Hall",
              w: 5,
              l: 10,
              note: "Private room note",
            },
            { id: 2, type: "note", text: "Private crew instructions" },
          ],
        },
      })
    ).toBeOK();
    const estimate = await createEstimate(api, siteMeasureId);
    await expect(
      await api.patch(`/api/estimates/${estimate.id}`, {
        data: {
          lineItems: [
            {
              name: "Transitions",
              description: "3 doorways",
              qty: 3,
              rate: 65,
            },
          ],
        },
      })
    ).toBeOK();
    const token = await getApprovalToken(api, estimate.id);
    // Later settings edits must not rewrite an existing quote.
    await expect(
      await api.patch("/api/org", {
        data: { defaultTerms: "New default", defaultValidityDays: 45 },
      })
    ).toBeOK();
    await contractor.close();

    const other = await browser.newContext();
    await loginAsWorkerOrg(browser, other);
    const parent = await createCustomerAndEstimate(other.request);
    const otherEstimate = await seedEstimateWithLineItem(
      other.request,
      parent.siteMeasureId
    );
    const otherToken = await getApprovalToken(
      other.request,
      otherEstimate.estimateId
    );
    await other.close();

    // The Playwright page fixture has no contractor session.
    const otherResponse = await page.goto(`/estimate-review/${otherToken}`);
    await expect(page.getByText("Engineered hardwood")).toBeVisible();
    expect(await otherResponse?.text()).not.toMatch(
      /3 doorways|Deposit required/
    );

    const response = await page.goto(`/estimate-review/${token}`);
    expect(await response?.text()).not.toMatch(
      /Private room note|Private crew instructions|New default|Engineered hardwood/
    );
    const approve = page.getByRole("button", {
      name: /Approve & get on the schedule/,
    });
    const scope = page.getByText("3 doorways");
    const conditions = page.getByText(terms);
    const validity = page.getByText("Valid 21 days");
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(approve).toBeVisible();
      await expect(page.getByText("Transitions").locator("..")).toContainText(
        "3 doorways"
      );
      const approveTop = await approve.evaluate(
        (el) => el.getBoundingClientRect().top
      );
      for (const detail of [scope, conditions, validity]) {
        await expect(detail).toBeVisible();
        expect(
          await detail.evaluate((el) => el.getBoundingClientRect().bottom)
        ).toBeLessThan(approveTop);
      }
      await expect(conditions).toHaveCSS("white-space", "pre-wrap");
    }

    await approve.click();
    await expect(page.getByText("Approved", { exact: true })).toBeVisible();
    await page.reload();
    await expect(approve).toHaveCount(0);
    for (const detail of [scope, conditions, validity])
      await expect(detail).toBeVisible();
    expect(await page.content()).not.toMatch(
      /Private room note|Private crew instructions/
    );
  });

  test("returns 404 for an unknown token", async ({ page }) => {
    const res = await page.goto(`/estimate-review/${"x".repeat(43)}`);
    expect(res?.status()).toBe(404);
  });

  test("returns 404 for a malformed token", async ({ page }) => {
    const res = await page.goto("/estimate-review/abc");
    expect(res?.status()).toBe(404);
  });
});

test.describe("public estimate hides markup", () => {
  test("renders no Markup / Labor & margin line even with markup set", async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    await loginAsWorkerOrg(browser, ctx);
    const { siteMeasureId } = await createCustomerAndEstimate(ctx.request);
    const { estimateId } = await seedEstimateWithLineItem(
      ctx.request,
      siteMeasureId
    );
    await ctx.request.patch(`/api/estimates/${estimateId}`, {
      data: { markupPct: 25 },
    });
    const token = await getApprovalToken(ctx.request, estimateId);

    // Logged-out page (see note above): seed with ctx, render anonymously.
    const anonCtx = await browser.newContext();
    const page = await anonCtx.newPage();
    await page.goto(`/estimate-review/${token}`);
    await expect(page).toHaveURL(new RegExp(`/estimate-review/${token}$`));
    await expect(page.getByText("Line items")).toBeVisible();
    await expect(page.getByText("Markup", { exact: false })).toHaveCount(0);
    await expect(
      page.getByText("Labor & margin", { exact: false })
    ).toHaveCount(0);
    await anonCtx.close();
    await ctx.close();
  });
});
