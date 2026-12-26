import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Page,
} from "@playwright/test";

// ── reload helper ────────────────────────────────────────────────────────────

/**
 * Drop persisted React Query cache before reloading so the page hydrates from
 * server data, not stale localStorage.
 */
export async function reloadFresh(page: Page): Promise<void> {
  // Clear after the old document and its pending cache writes are gone.
  await clearStorageOnNextLoad(page.context());
  await page.reload();
}

/**
 * Guarantee every document loaded in `ctx` from now on starts with empty
 * localStorage.
 *
 * A plain `page.evaluate(() => localStorage.clear())` before a goto is racy:
 * the old page keeps running until the navigation commits, and its React
 * Query persister (sync-storage, ~1s throttle) re-writes the whole cache
 * whenever any still-settling query lands — undoing the clear. The next page
 * then hydrates a fresh-within-staleTime list entry and never refetches, so a
 * `waitForResponse` on the list endpoint hangs forever. An init script runs
 * at document start of the new page, after the old document (and its pending
 * persister write) is gone and before app code can hydrate.
 */
export async function clearStorageOnNextLoad(
  ctx: BrowserContext
): Promise<void> {
  await ctx.addInitScript(() => {
    try {
      window.localStorage.clear();
    } catch {
      // Opaque-origin frames (about:blank etc.) throw; nothing to clear there.
    }
  });
}

// ── customer / siteMeasure ──────────────────────────────────────────────────────

export async function createCustomer(
  request: APIRequestContext,
  args: { name?: string; source?: string } = {}
): Promise<{ id: number }> {
  const res = await request.post("/api/customers", {
    data: {
      name: args.name ?? "Test Customer",
      source: args.source ?? "phone",
    },
  });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

export async function createLocation(
  request: APIRequestContext,
  customerId: number,
  args: {
    address?: string;
    street?: string;
    unit?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    label?: string;
  } = {}
): Promise<{ id: number }> {
  const res = await request.post("/api/locations", {
    data: {
      customerId,
      street: args.street ?? args.address ?? "100 Test Ave",
      city: args.city ?? "Columbus",
      state: args.state ?? "OH",
      postalCode: args.postalCode ?? "43215",
      ...(args.unit ? { unit: args.unit } : {}),
      ...(args.label ? { label: args.label } : {}),
    },
  });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

/**
 * Create a site measure for a customer. Site measures now hang off a Location,
 * so this creates a Location for the customer first (keeping the `customerId`
 * signature so existing callers keep working) and sends `locationId`.
 */
export async function createSiteMeasure(
  request: APIRequestContext,
  customerId: number
): Promise<{ id: number }> {
  const location = await createLocation(request, customerId);
  const res = await request.post("/api/site-measures", {
    data: { locationId: location.id },
  });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

export async function createCustomerAndEstimate(
  request: APIRequestContext
): Promise<{ customerId: number; siteMeasureId: number }> {
  const customer = await createCustomer(request);
  const siteMeasure = await createSiteMeasure(request, customer.id);
  return { customerId: customer.id, siteMeasureId: siteMeasure.id };
}

/**
 * Seed an siteMeasure with two rect rooms (Kitchen 12×10=120 sqft, Dining 10×8=80
 * sqft). The PATCH renumbers item ids server-side, so we read them back.
 */
export async function seedEstimateWithRooms(
  request: APIRequestContext
): Promise<{ siteMeasureId: number; kitchenId: number; diningId: number }> {
  const customer = await createCustomer(request, { name: "Estimate Customer" });
  const siteMeasure = await createSiteMeasure(request, customer.id);

  await request.patch(`/api/site-measures/${siteMeasure.id}`, {
    data: {
      items: [
        {
          id: 1,
          type: "room",
          name: "Kitchen",
          shape: "rect",
          w: 10,
          l: 12,
          note: "",
          sortOrder: 0,
        },
        {
          id: 2,
          type: "room",
          name: "Dining",
          shape: "rect",
          w: 8,
          l: 10,
          note: "",
          sortOrder: 1,
        },
      ],
    },
  });

  const res = await request.get(`/api/site-measures/${siteMeasure.id}`);
  const fetched = await res.json();
  const rooms = (
    fetched.items as Array<{ id: number; name: string; type: string }>
  ).filter((i) => i.type === "room");
  const kitchen = rooms.find((r) => r.name === "Kitchen");
  const dining = rooms.find((r) => r.name === "Dining");
  if (!kitchen || !dining)
    throw new Error("seed siteMeasure missing expected rooms");
  return {
    siteMeasureId: siteMeasure.id,
    kitchenId: kitchen.id,
    diningId: dining.id,
  };
}

// ── estimate ────────────────────────────────────────────────────────────────────

export async function createEstimate(
  request: APIRequestContext,
  siteMeasureId: number
): Promise<{ id: number }> {
  const res = await request.post("/api/estimates", { data: { siteMeasureId } });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

/**
 * Seed a draft estimate on `siteMeasureId` with one manual line item. The PATCH
 * renumbers line item ids, so we read them back.
 */
export async function seedEstimateWithLineItem(
  request: APIRequestContext,
  siteMeasureId: number
): Promise<{ estimateId: number; lineItemId: number }> {
  const estimate = await createEstimate(request, siteMeasureId);
  await request.patch(`/api/estimates/${estimate.id}`, {
    data: {
      lineItems: [
        {
          id: 9001,
          name: "Engineered hardwood",
          rate: 8.5,
          qtyMode: "manual",
          qty: null,
          wastePct: 0,
          unitLabel: "ft²",
          linkedRoomIds: [],
          sortOrder: 0,
        },
      ],
    },
  });
  const res = await request.get(`/api/estimates/${estimate.id}`);
  const fetched = await res.json();
  const li = (fetched.lineItems as Array<{ id: number; name: string }>).find(
    (i) => i.name === "Engineered hardwood"
  );
  if (!li) throw new Error("seed estimate missing expected line item");
  return { estimateId: estimate.id, lineItemId: li.id };
}

/** Rotate (and obtain) the public approval token for a estimate. */
export async function getApprovalToken(
  request: APIRequestContext,
  estimateId: number
): Promise<string> {
  const res = await request.post(`/api/estimates/${estimateId}/approval-token`);
  expect(res.ok()).toBeTruthy();
  const { approvalToken } = (await res.json()) as { approvalToken: string };
  return approvalToken;
}

/** Approve with exactly the version rendered to a logged-out customer. */
export async function approveAsCustomer(browser: Browser, token: string) {
  const page = await browser.newPage();
  try {
    await page.goto(`/estimate-review/${token}`);
    const response = page.waitForResponse((r) => r.url().endsWith("/approve"));
    await page.getByRole("button", { name: /Approve &/ }).click();
    const approved = await response;
    expect(approved.status()).toBe(200);
    return approved.request().headers()["x-estimate-version"];
  } finally {
    await page.close();
  }
}

export async function seedApprovedEstimate(
  browser: Browser,
  request: APIRequestContext,
  siteMeasureId: number
): Promise<{ estimateId: number; approvalToken: string }> {
  const { estimateId } = await seedEstimateWithLineItem(request, siteMeasureId);
  const approvalToken = await getApprovalToken(request, estimateId);
  await approveAsCustomer(browser, approvalToken);
  return { estimateId, approvalToken };
}

// ── invoices ─────────────────────────────────────────────────────────────────

/** Create an invoice for an estimate via the API (flat amount). */
export async function seedInvoice(
  request: APIRequestContext,
  estimateId: number,
  args: { amount?: number; pct?: number } = {}
): Promise<{ invoiceId: number }> {
  const data =
    args.amount !== undefined
      ? { amount: args.amount }
      : { pct: args.pct ?? 0.5 };
  const res = await request.post(`/api/estimates/${estimateId}/invoices`, {
    data,
  });
  expect(res.status()).toBe(201);
  const invoice = await res.json();
  return { invoiceId: invoice.id };
}

/** Rotate (and obtain) the public review token for an invoice. The invoice
 *  detail payload never carries the raw `publicToken` (#319), so this is the
 *  only sanctioned way to read a live token value in a test. */
export async function getInvoicePublicToken(
  request: APIRequestContext,
  invoiceId: number
): Promise<string> {
  const res = await request.post(`/api/invoices/${invoiceId}/public-token`);
  expect(res.ok()).toBeTruthy();
  const { publicToken } = (await res.json()) as { publicToken: string };
  return publicToken;
}

/** Seed an estimate and drive it to declined via the public decline endpoint. */
export async function seedDeclinedEstimate(
  request: APIRequestContext,
  siteMeasureId: number,
  reason = "Too expensive"
): Promise<{ estimateId: number; approvalToken: string }> {
  const { estimateId } = await seedEstimateWithLineItem(request, siteMeasureId);
  const approvalToken = await getApprovalToken(request, estimateId);
  const res = await request.post(
    `/api/estimate-review/${approvalToken}/decline`,
    {
      data: { reason },
    }
  );
  expect(res.status()).toBe(200);
  return { estimateId, approvalToken };
}
