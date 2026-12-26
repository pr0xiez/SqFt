import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { loginAsSecondaryOrg, loginAsWorkerOrg } from "./fixtures/org";
import {
  createCustomerAndEstimate,
  createEstimate,
  reloadFresh,
  seedEstimateWithRooms,
} from "./fixtures/seed";

// ── 3.1 SiteMeasure Builder ──────────────────────────────────────────────────────
//
// Coverage for the heart of the app: editing rooms on
// `/site-measures/[id]`. Two layers:
//   • Direct PATCH /api/site-measures/[id] tests pin down the wire contract — they
//     are the regression for the "every save returns 400" bug where the zod
//     schema rejected the nulls Prisma returns for nullable columns.
//   • UI tests exercise the same flows through the page so we catch the next
//     time the client and server drift apart.
//
// ── 3.1 PATCH /api/site-measures/[id] — wire contract ───────────────────────────

test.describe
  .serial("3.1 SiteMeasure PATCH wire contract", () => {
    let ctx: BrowserContext;
    let siteMeasureId: number;

    test.beforeAll(async ({ browser }) => {
      ctx = await browser.newContext();
      await loginAsWorkerOrg(browser, ctx);
      const ids = await createCustomerAndEstimate(ctx.request);
      siteMeasureId = ids.siteMeasureId;
    });

    test.afterAll(async () => {
      await ctx.close();
    });

    test("3.1.1 PATCH accepts a brand-new room with null w/l", async () => {
      // This is exactly the payload `RoomSection.addRoom()` produces — the
      // shape that previously broke every save in the UI.
      const res = await ctx.request.patch(
        `/api/site-measures/${siteMeasureId}`,
        {
          data: {
            items: [
              {
                id: Date.now(),
                type: "room",
                name: "New Room",
                shape: "rect",
                w: null,
                l: null,
                note: "",
              },
            ],
          },
        }
      );
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(1);
      expect(body.items[0]).toMatchObject({
        type: "room",
        name: "New Room",
        shape: "rect",
        w: null,
        l: null,
      });
    });

    test("3.1.2 PATCH accepts items round-tripped from GET", async () => {
      // Seed two rect rooms.
      const seed = await ctx.request.patch(
        `/api/site-measures/${siteMeasureId}`,
        {
          data: {
            items: [
              {
                id: 1,
                type: "room",
                name: "Living",
                shape: "rect",
                w: 12,
                l: 14,
                note: "",
                sortOrder: 0,
              },
              {
                id: 2,
                type: "room",
                name: "Bedroom",
                shape: "rect",
                w: 10,
                l: 11,
                note: "",
                sortOrder: 1,
              },
            ],
          },
        }
      );
      expect(seed.status()).toBe(200);

      // GET → PATCH the response back unchanged.
      const get = await ctx.request.get(`/api/site-measures/${siteMeasureId}`);
      const fetched = await get.json();
      const patch = await ctx.request.patch(
        `/api/site-measures/${siteMeasureId}`,
        {
          data: { items: fetched.items },
        }
      );
      expect(patch.status()).toBe(200);
    });

    test("3.1.5 PATCH rejects items with missing id (zod still enforces shape)", async () => {
      const res = await ctx.request.patch(
        `/api/site-measures/${siteMeasureId}`,
        {
          data: { items: [{ type: "room", name: "no-id" }] },
        }
      );
      expect(res.status()).toBe(400);
    });

    test("3.1.6 PATCH on another org's siteMeasure returns 404", async ({
      browser,
    }) => {
      // Different user → different org. Their session can't see our siteMeasure.
      const otherCtx = await browser.newContext();
      await loginAsSecondaryOrg(browser, otherCtx);
      const res = await otherCtx.request.patch(
        `/api/site-measures/${siteMeasureId}`,
        {
          data: { items: [] },
        }
      );
      expect(res.status()).toBe(404);
      await otherCtx.close();
    });

    test("3.1.7 PATCH unauthenticated returns 401", async ({ browser }) => {
      const anonCtx = await browser.newContext();
      const res = await anonCtx.request.patch(
        `/api/site-measures/${siteMeasureId}`,
        {
          data: { items: [] },
        }
      );
      expect(res.status()).toBe(401);
      await anonCtx.close();
    });
  });

// ── 3.2 SiteMeasure Builder UI — rooms ──────────────────────────────────────────

test.describe
  .serial("3.2 SiteMeasure Builder UI — rooms", () => {
    let ctx: BrowserContext;
    let page: Page;
    let siteMeasureId: number;

    test.beforeAll(async ({ browser }) => {
      ctx = await browser.newContext();
      page = await loginAsWorkerOrg(browser, ctx);
      const ids = await createCustomerAndEstimate(ctx.request);
      siteMeasureId = ids.siteMeasureId;
    });

    test.afterAll(async () => {
      await ctx.close();
    });

    test("3.2.1 Add Room triggers a successful PATCH (regression for 400-on-add)", async () => {
      await page.goto(`/site-measures/${siteMeasureId}`);
      await expect(
        page.getByRole("button", { name: /add room/i })
      ).toBeVisible();

      const [response] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().endsWith(`/api/site-measures/${siteMeasureId}`) &&
            r.request().method() === "PATCH"
        ),
        page.getByRole("button", { name: /add room/i }).click(),
      ]);
      expect(response.status()).toBe(200);
      await expect(page.getByPlaceholder("Room name")).toHaveValue("New Room");
    });

    test("3.2.2 the new room persists across reload", async () => {
      // Confirm the add-room PATCH from 3.2.1 has actually landed before
      // reloading — under CI load the React Query refetch can race the test.
      await expect
        .poll(async () => {
          const r = await ctx.request.get(
            `/api/site-measures/${siteMeasureId}`
          );
          const body = await r.json();
          return (body.items as Array<{ type: string }>).filter(
            (i) => i.type === "room"
          ).length;
        })
        .toBeGreaterThan(0);

      await reloadFresh(page);
      await expect(page.getByPlaceholder("Room name")).toHaveValue("New Room");
    });

    test("3.2.3 editing the room name and blurring saves successfully", async () => {
      await page.goto(`/site-measures/${siteMeasureId}`);
      const input = page.getByPlaceholder("Room name");
      // Leaving the editor flushes the pending name.
      await input.fill("Living Room");
      await input.blur();

      await expect
        .poll(async () => {
          const r = await ctx.request.get(
            `/api/site-measures/${siteMeasureId}`
          );
          const body = await r.json();
          const room = (
            body.items as Array<{ type: string; name: string }>
          ).find((i) => i.type === "room");
          return room?.name;
        })
        .toBe("Living Room");

      await reloadFresh(page);
      await expect(page.getByPlaceholder("Room name")).toHaveValue(
        "Living Room"
      );
    });

    test("3.2.4 editing dimensions saves and updates sqft display", async () => {
      await page.goto(`/site-measures/${siteMeasureId}`);
      // Moving between dimensions keeps the local draft. Leaving flushes both.
      await page.getByPlaceholder("L").fill("12");
      await page.getByPlaceholder("W").fill("10");
      await page.getByPlaceholder("W").blur();

      await expect(page.getByText(/120 sqft/).first()).toBeVisible();

      // Confirm the server has both fields by hitting the API directly —
      // immune to React render order.
      await expect
        .poll(async () => {
          const r = await ctx.request.get(
            `/api/site-measures/${siteMeasureId}`
          );
          const body = await r.json();
          const room = (body.items as Array<{ w: number; l: number }>).find(
            (i) => i.w != null && i.l != null
          );
          return room ? `${room.l}x${room.w}` : null;
        })
        .toBe("12x10");

      await reloadFresh(page);
      await expect(page.getByPlaceholder("L")).toHaveValue("12");
      await expect(page.getByPlaceholder("W")).toHaveValue("10");
    });

    test("3.2.6 Add Note creates a note that persists", async () => {
      await page.goto(`/site-measures/${siteMeasureId}`);
      const [response] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().endsWith(`/api/site-measures/${siteMeasureId}`) &&
            r.request().method() === "PATCH"
        ),
        page.getByRole("button", { name: /add note/i }).click(),
      ]);
      expect(response.status()).toBe(200);

      const note = page.getByPlaceholder("Field note…");
      await note.fill("Tile in entryway only");
      await note.blur();

      await expect
        .poll(async () => {
          const r = await ctx.request.get(
            `/api/site-measures/${siteMeasureId}`
          );
          const body = await r.json();
          const noteItem = (
            body.items as Array<{ type: string; text: string | null }>
          ).find((i) => i.type === "note");
          return noteItem?.text;
        })
        .toBe("Tile in entryway only");

      await reloadFresh(page);
      // The note is already confirmed persisted via the API poll above; this
      // only re-checks it rehydrates into the input. Allow extra time for the
      // post-reload React Query fetch on slower CI.
      await expect(page.getByPlaceholder("Field note…")).toHaveValue(
        "Tile in entryway only",
        { timeout: 15000 }
      );
    });

    test("3.2.7 removing a room saves and the room disappears after reload", async () => {
      await page.goto(`/site-measures/${siteMeasureId}`);
      const removeBtn = page.getByRole("button", { name: "Remove" }).first();
      await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().endsWith(`/api/site-measures/${siteMeasureId}`) &&
            r.request().method() === "PATCH" &&
            r.status() === 200
        ),
        removeBtn.click(),
      ]);

      await reloadFresh(page);
      // After removing the only room, no room-name input remains.
      await expect(page.getByPlaceholder("Room name")).toHaveCount(0);
    });

    test("3.2.8 creates a estimate from the siteMeasure page and lands on the estimate builder", async () => {
      await page.goto(`/site-measures/${siteMeasureId}`);
      await expect(
        page.getByText("Estimates for this site measure")
      ).toBeVisible();

      // Click "+ Create Estimate" in the SiteMeasureEstimatesCard header
      const [response] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes("/api/estimates") &&
            r.request().method() === "POST" &&
            r.status() === 201
        ),
        page
          .getByRole("button", { name: /\+ Create Estimate/ })
          .first()
          .click(),
      ]);
      expect(response.status()).toBe(201);

      // Should navigate to the estimate builder
      await expect(page).toHaveURL(/\/estimates\/\d+/);
      await expect(
        page.getByRole("heading", { name: /^Estimate #/ })
      ).toBeVisible();
    });
  });

test("editing a newly linked room note keeps Oak's quantity, price and estimate total", async ({
  browser,
  context,
}) => {
  const page = await loginAsWorkerOrg(browser, context);
  const { request } = context;
  const { siteMeasureId } = await createCustomerAndEstimate(request);
  const measureUrl = `/api/site-measures/${siteMeasureId}`;
  const hall = await request.patch(measureUrl, {
    data: {
      items: [{ id: Date.now(), type: "room", name: "Hall", w: 5, l: 12 }],
    },
  });
  expect(hall.ok()).toBeTruthy();

  // Keep this editor open while the estimate is priced in another tab.
  await page.goto(`/site-measures/${siteMeasureId}`);
  async function save(edit: () => Promise<void>) {
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith(measureUrl) && r.request().method() === "PATCH"
      ),
      edit(),
    ]);
    expect(response.status()).toBe(200);
    return (await response.json()).items as {
      id: number;
      name: string;
      note: string;
    }[];
  }
  await save(() => page.getByRole("button", { name: /add room/i }).click());
  await save(() =>
    page.getByPlaceholder("Room name").last().fill("Living room")
  );
  const length = page.getByPlaceholder("L", { exact: true }).last();
  const width = page.getByPlaceholder("W", { exact: true }).last();
  await length.fill("20");
  await save(() => length.blur());
  await width.fill("12");
  const rooms = await save(() => width.blur());
  expect(rooms.map((r) => r.name)).toEqual(["Hall", "Living room"]);
  const linkedRoomIds = rooms.map((r) => r.id);
  const estimate = await createEstimate(request, siteMeasureId);
  const estimateUrl = `/api/estimates/${estimate.id}`;
  const priced = await request.patch(estimateUrl, {
    data: {
      markupPct: 0,
      lineItems: [
        {
          name: "Oak",
          qtyMode: "linked_area",
          linkedRoomIds,
          wastePct: 10,
          rate: 6.25,
        },
        { name: "Installation", qty: 1, rate: 3690.08, sortOrder: 1 },
      ],
    },
  });
  expect(priced.ok()).toBeTruthy();

  const quote = await context.newPage();
  async function checkPrice() {
    await quote.goto(`/estimates/${estimate.id}`);
    await expect(quote.getByText("330.0", { exact: true })).toBeVisible();
    await expect(quote.getByTitle(/Edit subtotal/).first()).toHaveValue(
      "2062.50"
    );
    await expect(
      quote.getByText("Estimate total", { exact: true }).locator("..")
    ).toContainText("$5,752.58");
    const stored = await (await request.get(estimateUrl)).json();
    expect(stored.total).toBe(5752.58);
    expect(stored.lineItems[0]).toMatchObject({
      name: "Oak",
      linkedRoomIds,
      rate: 6.25,
      wastePct: 10,
    });
  }
  await checkPrice();
  const edited = await save(() =>
    page.getByLabel("Room note").last().fill("Protect trim")
  );
  expect(edited[1]).toMatchObject({
    note: "Protect trim",
    id: linkedRoomIds[1],
  });
  await checkPrice();
});

test("room edits and price reconciliation stay within the owning company", async ({
  browser,
  context,
}) => {
  await loginAsWorkerOrg(browser, context);
  const { request } = context;
  const { siteMeasureId, kitchenId, diningId } =
    await seedEstimateWithRooms(request);
  const url = `/api/site-measures/${siteMeasureId}`;
  const estimate = await createEstimate(request, siteMeasureId);
  const priceUrl = `/api/estimates/${estimate.id}`;
  const price = await request.patch(priceUrl, {
    data: {
      lineItems: [
        {
          name: "Oak",
          rate: 5,
          qtyMode: "linked_area",
          linkedRoomIds: [kitchenId, diningId],
        },
      ],
    },
  });
  expect(price.ok()).toBeTruthy();

  const other = await browser.newContext();
  try {
    await loginAsSecondaryOrg(browser, other);
    const denied = await other.request.patch(url, { data: { items: [] } });
    expect(denied.status()).toBe(404);
    // A foreign id submitted on the caller's own measure must never target
    // the original row. Unknown ids get fresh local ids like other new rooms.
    const own = await createCustomerAndEstimate(other.request);
    const copied = await other.request.patch(
      `/api/site-measures/${own.siteMeasureId}`,
      {
        data: {
          items: [
            { id: kitchenId, type: "room", name: "Different room", w: 1, l: 1 },
          ],
        },
      }
    );
    expect(copied.ok()).toBeTruthy();
    expect((await copied.json()).items[0].id).not.toBe(kitchenId);
  } finally {
    await other.close();
  }

  const { items } = await (await request.get(url)).json();
  expect(items[0]).toMatchObject({
    id: kitchenId,
    name: "Kitchen",
    w: 10,
    l: 12,
  });
  async function checkStored(total: number, linkedRoomIds: number[]) {
    const stored = await (await request.get(priceUrl)).json();
    expect(stored).toMatchObject({ total, lineItems: [{ linkedRoomIds }] });
  }
  await checkStored(1000, [kitchenId, diningId]);
  // Resize the kitchen to 60 sqft, then remove the 80 sqft dining room.
  const resized = { ...items[0], w: 5 };
  expect(
    (await request.patch(url, { data: { items: [resized, items[1]] } })).ok()
  ).toBeTruthy();
  await checkStored(700, [kitchenId, diningId]);
  expect(
    (await request.patch(url, { data: { items: [resized] } })).ok()
  ).toBeTruthy();
  await checkStored(300, [kitchenId]);
});

test("rapid phone entry keeps four rooms, 460 sqft and their estimate links", async ({
  browser,
  context,
}) => {
  const page = await loginAsWorkerOrg(browser, context);
  await page.setViewportSize({ width: 390, height: 844 });
  const { request } = context;
  const { siteMeasureId } = await createCustomerAndEstimate(request);
  const url = `/api/site-measures/${siteMeasureId}`;
  await page.goto(`/site-measures/${siteMeasureId}`);
  let saves = 0;
  page.on("request", (r) => {
    if (r.method() === "PATCH" && r.url().endsWith(url)) saves++;
  });
  await page.evaluate(() => {
    document.body.dataset.saved = "0";
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (
            node instanceof HTMLElement &&
            node.matches('[role="status"]') &&
            node.textContent === "Saved"
          ) {
            document.body.dataset.saved = String(
              Number(document.body.dataset.saved) + 1
            );
          }
        }
    }).observe(document.body, { childList: true, subtree: true });
  });
  const names = page.getByPlaceholder("Room name");
  for (const [name, length] of [
    ["Kitchen", "12"],
    ["Dining", "10"],
    ["Bedroom", "14"],
    ["Hallway", "10"],
  ]) {
    await page.getByRole("button", { name: /add room/i }).click();
    await names.last().selectText();
    await names.last().pressSequentially(name, { delay: 35 });
    await page.getByPlaceholder("L", { exact: true }).last().fill(length);
    await page.getByPlaceholder("W", { exact: true }).last().fill("10");
  }
  await page.getByPlaceholder("W", { exact: true }).last().blur();
  const read = async () =>
    (await (await request.get(url)).json()).items as {
      id: number;
      name: string;
      l: number;
      w: number;
      note: string;
    }[];
  await expect
    .poll(async () => (await read()).map((r) => r.l * r.w))
    .toEqual([120, 100, 140, 100]);
  const ids = (await read()).map((r) => r.id);
  const toasts = Number(await page.locator("body").getAttribute("data-saved"));
  expect(saves).toBeGreaterThan(0);
  expect.soft(saves).toBeLessThanOrEqual(6);
  expect(toasts).toBe(0);
  const estimate = await createEstimate(request, siteMeasureId);
  const priceUrl = `/api/estimates/${estimate.id}`;
  expect(
    (
      await request.patch(priceUrl, {
        data: {
          lineItems: [
            {
              name: "Oak",
              rate: 5,
              qtyMode: "linked_area",
              linkedRoomIds: ids,
            },
          ],
        },
      })
    ).ok()
  ).toBeTruthy();
  await page.getByLabel("Room note").last().fill("Protect trim");
  await page.getByLabel("Room note").last().blur();
  await expect.poll(async () => (await read())[3]?.note).toBe("Protect trim");
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(names).toHaveCount(4);
    await expect(page.getByText("Gross area").locator("..")).toContainText(
      "460 sqft"
    );
    await expect(page.getByLabel("Room note").last()).toHaveValue(
      "Protect trim"
    );
    expect((await read()).map((r) => r.id)).toEqual(ids);
  }
  expect(await (await request.get(priceUrl)).json()).toMatchObject({
    total: 2300,
    lineItems: [{ linkedRoomIds: ids }],
  });
});

test("racing room snapshots preserve temporary identities and ignore late saves", async ({
  browser,
  context,
}) => {
  await loginAsWorkerOrg(browser, context);
  const { request } = context;
  const { siteMeasureId } = await createCustomerAndEstimate(request);
  const url = `/api/site-measures/${siteMeasureId}`;
  const first = {
    id: Date.now(),
    type: "room",
    name: "Bedroom",
    w: 10,
    l: 12,
    sortOrder: 0,
  };
  const second = { ...first, id: first.id + 1, sortOrder: 1 };
  const editorId = crypto.randomUUID();
  const patch = (revision: number, items: (typeof first)[]) =>
    request.patch(url, {
      data: { items, roomSave: { editorId, baseRevision: 0, revision } },
    });
  const [a, b] = await Promise.all([patch(1, [first]), patch(1, [first])]);
  expect(a.ok() && b.ok()).toBeTruthy();
  const original = (await a.json()).items[0].id;
  expect.soft((await b.json()).items[0].id).toBe(original);
  const latest = await patch(3, [first, second]);
  expect(latest.ok()).toBeTruthy();
  const { items } = await latest.json();
  expect(items).toHaveLength(2);
  expect.soft(items[0].id).toBe(original);
  expect(items[1].id).not.toBe(items[0].id);
  expect((await patch(2, [first])).ok()).toBeTruthy();
  const stale = await request.patch(url, {
    data: {
      items: [],
      roomSave: { editorId: crypto.randomUUID(), baseRevision: 0, revision: 4 },
    },
  });
  expect(stale.status()).toBe(409);
  const duplicate = await patch(4, [first, first]);
  expect(duplicate.status()).toBe(400);
  // A list containing both temporary and assigned ids for the same rooms
  // must roll back as a whole, even though the raw numbers are distinct.
  const doubled = await patch(4, [...items, first, second]);
  expect(doubled.status()).toBe(409);
  expect((await (await request.get(url)).json()).items).toEqual(items);
});

test("reload flushes the last focused dimension before the debounce expires", async ({
  browser,
  context,
}) => {
  const page = await loginAsWorkerOrg(browser, context);
  await page.setViewportSize({ width: 390, height: 844 });
  const { siteMeasureId } = await createCustomerAndEstimate(context.request);
  await page.goto(`/site-measures/${siteMeasureId}`);
  await page.getByRole("button", { name: /add room/i }).click();
  await page.getByPlaceholder("L", { exact: true }).fill("12");
  await page.getByPlaceholder("W", { exact: true }).fill("10");
  await page.reload();
  await expect(page.getByText("Gross area").locator("..")).toContainText(
    "120 sqft"
  );
});

test("Back during a slow room save keeps Kitchen and lets Hall save without a conflict", async ({
  browser,
  context,
}) => {
  const page = await loginAsWorkerOrg(browser, context);
  await page.setViewportSize({ width: 390, height: 844 });
  const { siteMeasureId, customerId } = await createCustomerAndEstimate(
    context.request
  );
  const path = `/site-measures/${siteMeasureId}`;
  const url = `/api${path}`;
  await page.goto(path);
  const add = page.getByRole("button", { name: /add room/i });
  const names = page.getByPlaceholder("Room name");
  async function enterRoom(name: string, l: string, w: string) {
    await add.click();
    await names.last().fill(name);
    await page.getByPlaceholder("L", { exact: true }).last().fill(l);
    await page.getByPlaceholder("W", { exact: true }).last().fill(w);
  }
  await expect(add).toBeVisible();
  const nextSave = () =>
    page.waitForResponse(
      (r) => r.url().endsWith(url) && r.request().method() === "PATCH"
    );
  // Keep the first PATCH in flight across Back even on slower preview builds.
  let returned!: () => void;
  const back = new Promise<void>((resolve) => {
    returned = resolve;
  });
  await page.route(
    `**${url}`,
    async (route) => {
      if (route.request().method() === "PATCH") {
        await Promise.all([
          back,
          new Promise((resolve) => setTimeout(resolve, 900)),
        ]);
      }
      await route.continue();
    },
    { times: 1 }
  );
  const kitchenSave = nextSave();
  await enterRoom("Kitchen", "12", "9");
  await page.getByRole("button", { name: "View customer" }).click();
  await page.waitForURL(`/customers/${customerId}`);
  await page.goBack();
  await page.waitForURL(path);
  returned();
  const kitchen = await kitchenSave;
  expect(kitchen.status()).toBe(200);
  const { items } = await kitchen.json();
  await expect(
    page.locator("header").filter({ hasText: "Site Measure #" })
  ).toContainText("108 sqft");
  await expect.soft(names.first()).toHaveValue("Kitchen");
  const hallSave = nextSave();
  await enterRoom("Hall", "5", "10");
  await page.getByPlaceholder("W", { exact: true }).last().blur();
  const hall = await hallSave;
  expect.soft(hall.status()).toBe(200);
  await page.reload();
  await expect(names).toHaveCount(2);
  await expect(names.first()).toHaveValue("Kitchen");
  await expect(names.last()).toHaveValue("Hall");
  await expect(page.getByText("Gross area").locator("..")).toContainText(
    "158 sqft"
  );
  const saved = await (await context.request.get(url)).json();
  expect(saved.items[0].id).toBe(items[0].id);
});
