import { expect, test } from "@playwright/test";
import { loginAsWorkerOrg } from "./fixtures/org";
import {
  approveAsCustomer,
  createCustomerAndEstimate,
  createEstimate,
  getApprovalToken,
  seedEstimateWithLineItem,
  seedEstimateWithRooms,
} from "./fixtures/seed";

test.describe("6.1 Public approve endpoint", () => {
  test("6.1.1 a missing price version requires reload", async ({ browser }) => {
    const ctx = await browser.newContext();
    await loginAsWorkerOrg(browser, ctx);
    const { siteMeasureId } = await createCustomerAndEstimate(ctx.request);
    const { estimateId } = await seedEstimateWithLineItem(
      ctx.request,
      siteMeasureId
    );
    const token = await getApprovalToken(ctx.request, estimateId);

    const anon = await browser.newContext();
    const res = await anon.request.post(
      `/api/estimate-review/${token}/approve`
    );
    expect(res.status()).toBe(428);
    expect((await res.json()).error.code).toBe("ESTIMATE_CHANGED");
    await anon.close();
    await ctx.close();
  });

  test("6.1.2 second approval returns 409", async ({ browser }) => {
    const ctx = await browser.newContext();
    await loginAsWorkerOrg(browser, ctx);
    const { siteMeasureId } = await createCustomerAndEstimate(ctx.request);
    const { estimateId } = await seedEstimateWithLineItem(
      ctx.request,
      siteMeasureId
    );
    const token = await getApprovalToken(ctx.request, estimateId);

    const anon = await browser.newContext();
    const priceVersion = await approveAsCustomer(browser, token);
    const second = await anon.request.post(
      `/api/estimate-review/${token}/approve`,
      { headers: { "X-Estimate-Version": priceVersion } }
    );
    expect(second.status()).toBe(409);
    await anon.close();
    await ctx.close();
  });
});

test.describe("6.2 Public approve UI", () => {
  test("refuses an outdated price and locks the reviewed total and deposit after reload", async ({
    browser,
    page,
  }) => {
    const office = await browser.newContext();
    await loginAsWorkerOrg(browser, office);
    const { siteMeasureId } = await createCustomerAndEstimate(office.request);
    const { id } = await createEstimate(office.request, siteMeasureId);
    const url = `/api/estimates/${id}`;
    async function setTransitions(qty: number) {
      const res = await office.request.patch(url, {
        data: {
          depositPct: 0.3,
          lineItems: [
            { name: "Flooring", rate: 5617.58, qty: 1 },
            { name: "Transitions", rate: 45, qty, sortOrder: 1 },
          ],
        },
      });
      expect(res.ok()).toBeTruthy();
    }
    await setTransitions(3);
    const token = await getApprovalToken(office.request, id);
    await page.goto(`/estimate-review/${token}`);
    await expect(page.getByText("$5,752.58")).toBeVisible();
    await expect(page.getByText("$135.00")).toBeVisible();
    await setTransitions(4);
    const approve = page.getByRole("button", { name: /Approve &/ });
    const refusal = page.waitForResponse((r) => r.url().endsWith("/approve"));
    await approve.click();
    expect((await refusal).status()).toBe(409);
    await expect(page.getByRole("article").getByRole("alert")).toContainText(
      /updated.*reload/i
    );
    await expect(approve).toHaveCount(0);
    expect(await (await office.request.get(url)).json()).toMatchObject({
      status: "draft",
      approvedAt: null,
    });
    expect(await (await office.request.get(`${url}/invoices`)).json()).toEqual(
      []
    );
    await page.getByRole("button", { name: /reload/i }).click();
    await expect(page.getByText("$180.00")).toBeVisible();
    await expect(page.getByText("$5,797.58")).toBeVisible();
    await expect(page.getByText("$1,739.27")).toBeVisible();
    await approve.click();
    await expect(page.getByText(/^Approved/).first()).toBeVisible();
    expect(
      (await office.request.patch(url, { data: { depositPct: 0 } })).status()
    ).toBe(409);
    await page.reload();
    await expect(page.getByText("$5,797.58")).toBeVisible();
    await expect(page.getByText("$1,739.27")).toBeVisible();
    await office.close();
  });

  test("a room rename requires a fresh review even when the price is unchanged", async ({
    browser,
    page,
  }) => {
    const office = await browser.newContext();
    await loginAsWorkerOrg(browser, office);
    const { request } = office;
    const { siteMeasureId } = await seedEstimateWithRooms(request);
    const { estimateId } = await seedEstimateWithLineItem(
      request,
      siteMeasureId
    );
    const token = await getApprovalToken(request, estimateId);
    await page.goto(`/estimate-review/${token}`);
    await expect(page.getByText("Kitchen")).toBeVisible();

    const measure = `/api/site-measures/${siteMeasureId}`;
    const { items } = await (await request.get(measure)).json();
    await expect(
      await request.patch(measure, {
        data: { items: [{ ...items[0], name: "Bedroom" }, items[1]] },
      })
    ).toBeOK();
    const approve = page.getByRole("button", { name: /Approve &/ });
    const refusal = page.waitForResponse((r) => r.url().endsWith("/approve"));
    await approve.click();
    expect((await refusal).status()).toBe(409);
    await expect(approve).toHaveCount(0);
    await page.getByRole("button", { name: /reload/i }).click();
    await expect(page.getByText("Bedroom")).toBeVisible();
    await expect(page.getByText("Kitchen")).toHaveCount(0);
    await approve.click();
    await expect(page.getByText("Approved", { exact: true })).toBeVisible();
    await expect(page.getByText("Bedroom")).toBeVisible();
    await office.close();
  });

  test("a linked room resize or deposit-only edit requires a new review", async ({
    browser,
    page,
  }) => {
    const office = await browser.newContext();
    await loginAsWorkerOrg(browser, office);
    const { request } = office;
    const { siteMeasureId, kitchenId } = await seedEstimateWithRooms(request);
    const { id } = await createEstimate(request, siteMeasureId);
    const url = `/api/estimates/${id}`;
    const priced = await request.patch(url, {
      data: {
        depositPct: 0.3,
        lineItems: [
          {
            name: "Flooring",
            rate: 5,
            qtyMode: "linked_area",
            linkedRoomIds: [kitchenId],
          },
        ],
      },
    });
    expect(priced.ok()).toBeTruthy();
    const token = await getApprovalToken(request, id);
    await page.goto(`/estimate-review/${token}`);
    const approve = page.getByRole("button", { name: /Approve &/ });
    const reload = page.getByRole("button", { name: /reload/i });
    await expect(page.getByText("$180.00")).toBeVisible();
    const measure = `/api/site-measures/${siteMeasureId}`;
    const { items } = await (await request.get(measure)).json();
    const resized = await request.patch(measure, {
      data: { items: [{ ...items[0], w: 5 }, items[1]] },
    });
    expect(resized.ok()).toBeTruthy();
    await approve.click();
    await reload.click();
    await expect(page.getByText("$90.00")).toBeVisible();
    expect(
      (await request.patch(url, { data: { depositPct: 0.5 } })).ok()
    ).toBeTruthy();
    await approve.click();
    await reload.click();
    await expect(page.getByText("$150.00")).toBeVisible();
    await approve.click();
    await expect(page.getByText(/^Approved/).first()).toBeVisible();
    await office.close();
  });

  test("6.2.1 clicking Approve flips status to Approved (no signature pad)", async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    await loginAsWorkerOrg(browser, ctx);
    const { siteMeasureId } = await createCustomerAndEstimate(ctx.request);
    const { estimateId } = await seedEstimateWithLineItem(
      ctx.request,
      siteMeasureId
    );
    const token = await getApprovalToken(ctx.request, estimateId);

    const customer = await browser.newPage();
    await customer.goto(`/estimate-review/${token}`);

    // There must be no signature pad anywhere on the customer page.
    await expect(customer.locator("canvas")).toHaveCount(0);

    await customer
      .getByRole("button", { name: /Approve & get on the schedule/i })
      .click();

    await expect(customer.getByText(/^Approved/).first()).toBeVisible();
    await customer.close();
    await ctx.close();
  });
});

test.describe("6.3 Decline flow", () => {
  test("6.3.1 decline endpoint with reason succeeds", async ({ browser }) => {
    const ctx = await browser.newContext();
    await loginAsWorkerOrg(browser, ctx);
    const { siteMeasureId } = await createCustomerAndEstimate(ctx.request);
    const { estimateId } = await seedEstimateWithLineItem(
      ctx.request,
      siteMeasureId
    );
    const token = await getApprovalToken(ctx.request, estimateId);

    const anon = await browser.newContext();
    const res = await anon.request.post(
      `/api/estimate-review/${token}/decline`,
      { data: { reason: "Found a better price" } }
    );
    expect(res.status()).toBe(200);
    await anon.close();
    await ctx.close();
  });

  test("6.3.2 declining via the UI flips status to Declined", async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await loginAsWorkerOrg(browser, ctx);
    const { siteMeasureId } = await createCustomerAndEstimate(ctx.request);
    const { estimateId } = await seedEstimateWithLineItem(
      ctx.request,
      siteMeasureId
    );
    const token = await getApprovalToken(ctx.request, estimateId);

    await page.goto(`/estimate-review/${token}`);
    await page.getByRole("button", { name: /^Decline$/ }).click();
    await page
      .getByRole("button", { name: /Decline estimate/i })
      .click({ noWaitAfter: true });

    await expect(page.getByText(/^Declined/).first()).toBeVisible();
    await ctx.close();
  });
});
