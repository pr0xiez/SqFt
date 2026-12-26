import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { findLayoutCollisions } from "./fixtures/layout";
import {
  loginAsFreshOrg,
  loginViaForm,
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_PASSWORD,
} from "./fixtures/org";
import {
  approveAsCustomer,
  createCustomer,
  createSiteMeasure,
  getApprovalToken,
  seedEstimateWithLineItem,
  seedInvoice,
} from "./fixtures/seed";

/**
 * From 768px the sidebar takes 236px of the window, so pages have much less
 * room than the window suggests: 450px at 768, 706px at 1024. Nothing may
 * overlap or be cut off anywhere in that range.
 *
 * Adding a page? Add its path below.
 */
const WIDTHS = [390, 768, 800, 834, 912, 1024, 1280];

async function expectNoCollisions(page: Page, paths: string[]) {
  for (const path of paths) {
    await test.step(path, async () => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.locator("main h1").first()).toBeVisible();
      await expect(page.getByText("Loading…")).toHaveCount(0);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await expect
          .poll(() => findLayoutCollisions(page), {
            message: `${path} in a ${width}px window`,
            timeout: 3_000,
          })
          .toEqual([]);
      }
    });
  }
}

test.describe("Narrow windows", () => {
  let ctx: BrowserContext;

  test.beforeEach(async ({ browser }) => {
    test.setTimeout(240_000);
    ctx = await browser.newContext();
  });
  test.afterEach(() => ctx.close());

  test("no page overlaps or cuts off its content", async ({ browser }) => {
    const { page } = await loginAsFreshOrg(browser, ctx, "narrow");
    const customer = await createCustomer(ctx.request, {
      name: "Konstantinopoulos Flooring Holdings",
    });
    const siteMeasure = await createSiteMeasure(ctx.request, customer.id);
    const { estimateId, lineItemId } = await seedEstimateWithLineItem(
      ctx.request,
      siteMeasure.id
    );
    const patched = await ctx.request.patch(`/api/estimates/${estimateId}`, {
      data: {
        lineItems: [
          {
            id: lineItemId,
            name: "Engineered hardwood",
            rate: 8.5,
            qtyMode: "manual",
            qty: 1452.5,
            wastePct: 0,
            unitLabel: "sqft",
            linkedRoomIds: [],
            sortOrder: 0,
          },
        ],
      },
    });
    expect(patched.ok()).toBeTruthy();
    const token = await getApprovalToken(ctx.request, estimateId);
    await approveAsCustomer(browser, token);
    const { invoiceId } = await seedInvoice(ctx.request, estimateId, {
      pct: 1,
    });

    const job = await ctx.request.post("/api/events", {
      data: {
        type: "job",
        title: "Install flooring",
        estimateId,
        date: "2030-05-13",
        startTime: "08:00",
        endTime: "15:30",
      },
    });
    expect(job.status()).toBe(201);
    await expectNoCollisions(page, [
      "/",
      "/customers",
      `/customers/${customer.id}`,
      "/site-measures",
      `/site-measures/${siteMeasure.id}`,
      "/estimates",
      `/estimates/${estimateId}`,
      "/invoices",
      `/invoices/${invoiceId}`,
      "/schedule",
      "/my-schedule",
      `/my-schedule/${(await job.json()).id}`,
      "/settings",
      "/settings/members",
      "/settings/line-item-templates",
      "/settings/workspace",
      "/settings/integrations",
      "/settings/payments",
    ]);
  });

  test("no admin page overlaps or cuts off its content", async ({
    browser,
  }) => {
    const { org } = await loginAsFreshOrg(browser, ctx, "narrow-admin");
    await ctx.clearCookies();
    const page = await loginViaForm(
      ctx,
      SUPER_ADMIN_EMAIL,
      SUPER_ADMIN_PASSWORD
    );
    await expectNoCollisions(page, [
      "/admin",
      "/admin/orgs",
      `/admin/orgs/${org.orgId}`,
    ]);
  });
});
