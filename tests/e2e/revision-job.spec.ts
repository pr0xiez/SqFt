import { type APIRequestContext, expect, test } from "@playwright/test";
import { loginAsFreshOrg, loginAsSecondaryOrg } from "./fixtures/org";
import {
  createCustomerAndEstimate,
  createEstimate,
  getApprovalToken,
} from "./fixtures/seed";

async function priceAndSend(api: APIRequestContext, id: number, rate: number) {
  const saved = await api.patch(`/api/estimates/${id}`, {
    data: {
      status: "sent",
      markupPct: 0,
      lineItems: [
        {
          name: "Floor installation",
          qtyMode: "manual",
          qty: 1,
          rate,
          unitLabel: "job",
        },
      ],
    },
  });
  expect(saved.ok()).toBeTruthy();
  return getApprovalToken(api, id);
}

test("an approved revision replaces one booked job and its billing option", async ({
  browser,
  context,
}) => {
  const { page } = await loginAsFreshOrg(browser, context);
  const api = context.request;
  const { customerId, siteMeasureId } = await createCustomerAndEstimate(api);
  const original = await createEstimate(api, siteMeasureId);
  const customer = await browser.newPage();
  async function priceAndApprove(id: number, rate: number) {
    const token = await priceAndSend(api, id, rate);
    await customer.goto(`/estimate-review/${token}`);
    await customer
      .getByRole("button", { name: /Approve & get on the schedule/i })
      .click();
    await expect(customer.getByText(/^Approved/).first()).toBeVisible();
    return token;
  }
  const originalToken = await priceAndApprove(original.id, 5752.58);
  const job = {
    type: "job",
    title: "Install flooring",
    customerId,
    date: "2030-05-13",
    startTime: "08:00",
    endTime: "15:30",
    notes: "Use side entrance",
  };
  const booking = await api.post("/api/events", {
    data: { ...job, estimateId: original.id },
  });
  expect(booking.status()).toBe(201);
  const { id: eventId } = await booking.json();
  const revision = await (
    await api.post(`/api/estimates/${original.id}/revise`)
  ).json();
  const revenue = async () => (await api.get("/api/dashboard/revenue")).json();
  expect((await revenue()).mtdTotal).toBe(5752.58);
  await priceAndApprove(revision.id, 5952.58);
  await customer.goto(`/estimate-review/${originalToken}`);
  await expect(customer.getByText("Superseded", { exact: true })).toBeVisible();
  await expect(
    customer.getByText("$5,752.58", { exact: true }).first()
  ).toBeVisible();
  await expect(
    customer.getByRole("button", { name: /Approve & get on the schedule/i })
  ).toHaveCount(0);
  await customer.close();
  await page.goto("/");
  await expect(page.getByText("Booked revenue", { exact: true })).toBeVisible();
  expect((await revenue()).mtdTotal).toBe(5952.58);
  expect(
    (await (await api.get("/api/dashboard/kpis")).json()).bookedRevenueMtd
  ).toBe(5952.58);
  await expect(page.getByText("$5,952.58", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("menuitem", { name: "New invoice" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByPlaceholder("Search customers…").fill("Test Customer");
  await expect(
    panel.getByRole("button", { name: /№ 2 .*\$5,952\.58 unbilled/ })
  ).toBeVisible();
  await expect(panel.getByRole("button", { name: /№ / })).toHaveCount(1);
  await page.goto(`/estimates/${original.id}`);
  await expect(
    page.getByRole("heading", { name: "Estimate #1" })
  ).toBeVisible();
  await expect(page.getByText(/Superseded by Estimate #2/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Create invoice|Revise|Schedule job/ })
  ).toHaveCount(0);
  const events = await (await api.get("/api/events")).json();
  expect(events).toEqual([
    expect.objectContaining({
      ...job,
      id: eventId,
      date: expect.stringContaining(job.date),
      estimateId: revision.id,
      estimateNumber: 2,
    }),
  ]);
  const invoicePath = `/api/estimates/${original.id}/invoices`;
  expect((await api.post(invoicePath, { data: { amount: 1 } })).status()).toBe(
    409
  );
  const other = await browser.newContext();
  await loginAsSecondaryOrg(browser, other);
  expect(
    (await other.request.post(invoicePath, { data: { amount: 1 } })).status()
  ).toBe(404);
  await other.close();
});

for (const deposit of [0, 1725.77]) {
  test(`approved revision replaces a declined original with $${deposit} already drafted`, async ({
    browser,
    context,
  }) => {
    const { page } = await loginAsFreshOrg(browser, context);
    const api = context.request;
    const { siteMeasureId } = await createCustomerAndEstimate(api);
    const original = await createEstimate(api, siteMeasureId);
    const customer = await browser.newContext();
    const token = await priceAndSend(api, original.id, 5752.58);
    expect(
      (
        await customer.request.post(`/api/estimate-review/${token}/decline`, {
          data: { reason: "Please revise" },
        })
      ).status()
    ).toBe(200);
    const invoice = (id: number, amount: number) =>
      api.post(`/api/estimates/${id}/invoices`, { data: { amount } });
    if (deposit)
      expect((await invoice(original.id, deposit)).status()).toBe(201);
    const revision = await (
      await api.post(`/api/estimates/${original.id}/revise`)
    ).json();
    const revisedToken = await priceAndSend(api, revision.id, 5952.58);
    expect(
      (
        await customer.request.post(
          `/api/estimate-review/${revisedToken}/approve`
        )
      ).status()
    ).toBe(200);
    await customer.close();

    await page.goto(`/estimates/${original.id}`);
    await expect(
      page.getByRole("heading", { name: "Estimate #1" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create invoice" })
    ).toHaveCount(0);
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.getByRole("menuitem", { name: "New invoice" }).click();
    const panel = page.getByRole("dialog");
    await panel.getByPlaceholder("Search customers…").fill("Test Customer");
    const options = panel.getByRole("button", { name: /№ / });
    await expect(options).toHaveCount(1);
    await expect(options).toHaveAccessibleName(
      deposit ? /№ 2 .*\$4,226\.81 unbilled/ : /№ 2 .*\$5,952\.58 unbilled/
    );
    expect((await invoice(original.id, deposit ? 1 : 5752.58)).status()).toBe(
      409
    );
    if (deposit)
      expect((await invoice(revision.id, 5952.58)).status()).toBe(409);
    expect(
      (await invoice(revision.id, deposit ? 4226.81 : 5952.58)).status()
    ).toBe(201);
    expect((await invoice(revision.id, 0.01)).status()).toBe(409);
  });
}
