import { expect, test } from "@playwright/test";
import { loginAsWorkerOrg } from "./fixtures/org";
import {
  createCustomerAndEstimate,
  createEstimate,
  getApprovalToken,
} from "./fixtures/seed";

test("locked estimates and approved billing retain their prices through room changes", async ({
  browser,
  context,
}) => {
  const page = await loginAsWorkerOrg(browser, context);
  const { request } = context;
  const { siteMeasureId } = await createCustomerAndEstimate(request);
  const url = `/api/site-measures/${siteMeasureId}`;
  const seed = await request.patch(url, {
    data: {
      items: [
        {
          id: 1,
          type: "room",
          name: "Living Room",
          l: 20,
          w: 12,
          sortOrder: 0,
        },
        { id: 2, type: "room", name: "Hall", l: 12, w: 5, sortOrder: 1 },
      ],
    },
  });
  expect(seed.ok()).toBeTruthy();
  const {
    items: [living, hall],
  } = await seed.json();
  async function price() {
    const { id } = await createEstimate(request, siteMeasureId);
    const response = await request.patch(`/api/estimates/${id}`, {
      data: {
        depositPct: 0.3,
        lineItems: [
          {
            name: "Oak",
            rate: 6.25,
            wastePct: 10,
            qtyMode: "linked_area",
            linkedRoomIds: [living.id, hall.id],
          },
          { name: "Trim", qty: 3, rate: 19.99, sortOrder: 1 },
        ],
      },
    });
    expect((await response.json()).total).toBe(2122.47);
    return id;
  }
  const approved = await price();
  const declined = await price();
  const token = await getApprovalToken(request, approved);
  const declinedToken = await getApprovalToken(request, declined);
  const anon = await browser.newContext();
  try {
    expect(
      (
        await anon.request.post(`/api/estimate-review/${token}/approve`)
      ).status()
    ).toBe(200);
  } finally {
    await anon.close();
  }
  const draft = await price();
  async function checkLocked() {
    for (const id of [approved, declined]) {
      await page.goto(`/estimates/${id}`);
      await expect(
        page.getByText("Estimate total", { exact: true }).locator("..")
      ).toContainText("$2,122.47");
      await expect(
        page.getByLabel("Deposit percent").locator("../../..")
      ).toContainText("$636.74");
      await expect(page.getByText("330.0", { exact: true })).toBeVisible();
      await expect(page.getByText("$2,062.50", { exact: true })).toBeVisible();
      if (id === approved) {
        await expect(
          page.getByText("Unbilled", { exact: true }).locator("..")
        ).toContainText("$2,122.47");
        await page.getByRole("button", { name: "Bill deposit" }).click();
        await expect(page.getByRole("dialog")).toContainText("$636.74");
      } else {
        await expect(page.getByText(/Auto-declined/).first()).toBeVisible();
      }
    }
  }
  await checkLocked();
  const resized = { ...living, l: 21 };
  for (const [items, total] of [
    [[resized, hall], 2204.97],
    [[resized], 1792.47],
    [[], 59.97],
  ] as const) {
    expect((await request.patch(url, { data: { items } })).ok()).toBeTruthy();
    const live = await request.get(`/api/estimates/${draft}`);
    expect((await live.json()).total).toBe(total);
    await checkLocked();
  }

  const publicContext = await browser.newContext();
  try {
    const review = await publicContext.newPage();
    for (const link of [token, declinedToken]) {
      await review.goto(`/estimate-review/${link}`);
      await expect(
        review.getByText("$2,122.47", { exact: true }).first()
      ).toBeVisible();
      await expect(
        review.getByText("$2,062.50", { exact: true })
      ).toBeVisible();
    }
  } finally {
    await publicContext.close();
  }
});
