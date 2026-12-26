import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { todayStr } from "../../lib/utils";
import { loginAsFreshOrg } from "./fixtures/org";
import {
  createCustomer,
  createEstimate,
  createLocation,
} from "./fixtures/seed";
import { addUserToOrg, loginAsTestUser } from "./fixtures/users";

// Flight uses "$" for references. Match currency amounts separately from
// those references, and check both money keys and seeded numeric values.
const financial =
  /[€£¥]|\$[ ,]*\d+[.,]\d{2}|1,?725\.77|5,?752\.58|476\.38|4\.75|quoted|allowance|collect a check|9876\.54|7654\.39|deposit|invoic|payment|margin|markup|subtotal|currency|pricing|price|billing|\b(?:rate|tax|total|amount|balanceDue)\b/i;

const privateSite = /Morgan|Linden|Private Way|5550199|back bell/i;
const street = "100 North Sycamore Heights Boulevard";
const address = `${street}, Columbus, OH 43215`;

async function createSite(
  api: APIRequestContext,
  name: string,
  phone: string,
  street: string
) {
  const { id: customerId } = await createCustomer(api, { name });
  await expect(
    await api.patch(`/api/customers/${customerId}`, { data: { phone } })
  ).toBeOK();
  const { id: locationId } = await createLocation(api, customerId, { street });
  const res = await api.post("/api/site-measures", { data: { locationId } });
  await expect(res).toBeOK();
  return { customerId, siteMeasureId: (await res.json()).id };
}

async function checkLinks(page: Page, allowed: string[]) {
  await expect(page.locator("a:visible")).toHaveCount(allowed.length);
  const links = await page
    .locator("a:visible")
    .evaluateAll((nodes) => nodes.map((a) => a.getAttribute("href")));
  expect(links.sort()).toEqual(allowed.sort());
}

test.use({ serviceWorkers: "block" });

for (const width of [1280, 390]) {
  test(`crew can open both work order links at ${width}px`, async ({
    browser,
    page,
  }) => {
    const office = await browser.newContext();
    const { org } = await loginAsFreshOrg(browser, office);
    const user = await addUserToOrg(browser, org, "crew");
    const api = office.request;
    const { customerId, siteMeasureId } = await createSite(
      api,
      "Test Customer",
      "6145550142",
      street
    );
    const rooms = [
      {
        name: "Living room",
        w: 15,
        l: 12,
        note: "Protect the fireplace surround. Tax $7654.39.",
      },
      { name: "Kitchen", w: 12, l: 10 },
      { name: "Dining room", w: 10, l: 10 },
      { name: "Hall", w: 5, l: 12 },
    ];
    expect(
      (
        await api.patch(`/api/site-measures/${siteMeasureId}`, {
          data: {
            items: [
              ...rooms.map((room, i) => ({
                ...room,
                id: i + 1,
                sortOrder: i,
                type: "room",
              })),
              {
                id: 5,
                sortOrder: 4,
                type: "note",
                text: "Stairs have 13 treads. Bring matching nosing. Invoice $7654.39.",
              },
            ],
          },
        })
      ).ok()
    ).toBeTruthy();
    const { id: estimateId } = await createEstimate(api, siteMeasureId);
    expect(
      (
        await api.patch(`/api/estimates/${estimateId}`, {
          data: {
            lineItems: [
              {
                name: "White oak planks",
                description: "Glue down. Unit price $7654.39.",
                rate: 9876.54,
                qty: 460,
                unitLabel: "ft²",
              },
            ],
          },
        })
      ).ok()
    ).toBeTruthy();
    const job = {
      type: "job",
      title: "Oak flooring installation",
      estimateId,
      customerId,
      date: todayStr(),
      startTime: "08:00",
      endTime: "15:30",
      notes: [
        "Use the side entrance. Deposit $7654.39.",
        "13 oak treads; balance subfloor before laying LVP.",
        "Use 1/4-round trim, no charge for closet threshold.",
        "Homeowner paid deposit — leave 2 extra boxes in garage.",
        "Collect a check for 1,725.77 before starting.",
        "Quoted 5,752.58 for oak. Allowance 476.38 for stair kit.",
        "COD 1725.77. Labor: 4.75 per square foot.",
        "5,752.58 due on completion. Deposit due. 1,725.77",
      ].join("\n"),
      assigneeIds: [user.id],
    };
    const booking = await api.post("/api/events", { data: job });
    expect(booking.status()).toBe(201);
    const { id } = await booking.json();
    const hidden = await createSite(
      api,
      "Morgan Linden",
      "6145550199",
      "217 Private Way"
    );
    const hiddenEstimate = await createEstimate(api, hidden.siteMeasureId);
    const other = await api.post("/api/events", {
      data: {
        ...job,
        customerId: hidden.customerId,
        estimateId: hiddenEstimate.id,
        title: "Install: Morgan Linden",
        notes: "Ring the back bell",
        assigneeIds: [],
      },
    });
    expect(other.status()).toBe(201);
    const otherId = (await other.json()).id;
    await office.close();
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await loginAsTestUser(page, user);
    await expect(
      page.getByRole("button", { name: /Oak flooring installation/ })
    ).toBeVisible();
    const bodies: string[] = [];
    const errors: string[] = [];
    await page.route(/\/(my-schedule|api)(?:[/?]|$)/, async (route) => {
      const response = await route.fetch({ maxRedirects: 0 });
      if (!response.ok()) errors.push(new URL(response.url()).pathname);
      if (
        /json|text\/(html|x-component)/.test(
          response.headers()["content-type"] ?? ""
        )
      ) {
        bodies.push(await response.text());
      }
      await route.fulfill({ response });
    });
    // Include a cold HTML load as well as client navigations and the agenda JSON.
    await page.goto("/my-schedule");
    const card = page.getByRole("button", {
      name: /Oak flooring installation/,
    });
    await expect(card).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const cardAddress = card.getByText(address, { exact: true });
    await expect(cardAddress).toBeVisible();
    expect(
      await cardAddress.evaluate((el) => el.scrollWidth - el.clientWidth)
    ).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
    expect(
      await cardAddress.evaluate((el) => el.getBoundingClientRect().right)
    ).toBeLessThanOrEqual(width);
    const home = "/my-schedule";
    const order = `${home}/${id}`;
    const agenda = await page.request.get("/api/events");
    await expect(agenda).toBeOK();
    const json = await agenda.text();
    expect(json).not.toMatch(privateSite);
    expect(json).not.toMatch(financial);
    const denied = `${home}/${otherId}`;
    for (const path of [home, order, denied]) {
      for (const rsc of [false, true]) {
        const res = await page.request.get(path, {
          headers: rsc ? { RSC: "1" } : undefined,
          maxRedirects: 0,
        });
        // Next can stream a notFound() result over an already-started 200.
        const body = await res.text();
        if (path === denied && rsc) {
          expect(body).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
        } else {
          expect(res.status()).toBe(path === denied ? 404 : 200);
        }
        expect(res.headers()["content-type"]).toContain(
          rsc ? "text/x-component" : "text/html"
        );
        expect(body).not.toMatch(privateSite);
        if (path === order) {
          expect(body).toContain("13 treads");
          expect(body).not.toMatch(financial);
        }
      }
    }
    const nav = width === 390 ? [] : [home, home];
    const contact = [
      "tel:6145550142",
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
    ];
    if (width === 390) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await checkLinks(page, [home]);
      await page.getByRole("link", { name: "My Schedule" }).click();
    } else {
      await page.getByRole("link", { name: "SqFt home" }).click();
      await page.getByRole("link", { name: "My Schedule" }).click();
    }
    await checkLinks(page, nav);
    for (const [name, target] of [
      ["Open work order", order],
      ["View rooms", `${order}#rooms`],
    ]) {
      await card.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await checkLinks(page, [...nav, ...contact, order, `${order}#rooms`]);
      const sheet = page.getByRole("dialog");
      expect(
        await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)
      ).toBe(true);
      for (const instruction of [
        "balance subfloor before laying LVP",
        "Use 1/4-round trim",
        "leave 2 extra boxes in garage",
      ]) {
        await expect(sheet).toContainText(instruction);
        expect(json).toContain(instruction);
      }
      expect(await page.content()).not.toMatch(financial);
      await page.getByRole("link", { name }).click();
      await expect(page).toHaveURL(target);
      await expect(
        page.getByRole("heading", { name: "4 rooms" })
      ).toBeVisible();
      await expect(page.getByText("460 sq ft", { exact: true })).toBeVisible();
      await expect(page.getByText(/Stairs have 13 treads/)).toBeVisible();
      await expect(page.getByText(/Use the side entrance/)).toBeVisible();
      await expect(
        page.getByText(/balance subfloor before laying LVP/)
      ).toBeVisible();
      await expect(page.getByText(/Use 1\/4-round trim/)).toBeVisible();
      await expect(
        page.getByText(/leave 2 extra boxes in garage/)
      ).toBeVisible();
      await expect(page.getByText(/Protect the fireplace/)).toBeVisible();
      await expect(page.getByText("White oak planks")).toBeVisible();
      await expect(page.getByText("7.5 hours")).toBeVisible();
      for (const { name, w, l } of rooms) {
        const row = page.locator("#rooms li").filter({ hasText: name });
        await expect(row).toContainText(`${w} ft × ${l} ft`);
        await expect(row).toContainText(`${w * l} sq ft`);
      }
      await checkLinks(page, [...nav, home, ...contact]);
      expect(await page.content()).not.toMatch(financial);
      expect(await page.locator("body").innerText()).not.toMatch(/[$€£¥]/);

      await page
        .getByRole("main")
        .getByRole("link", { name: "My Schedule" })
        .click();
      await expect(page).toHaveURL(home);
      await expect(card).toBeVisible();
    }
    await page.getByRole("button", { name: "Team" }).click();
    await page.getByRole("button", { name: /Scheduled job/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await checkLinks(page, nav);
    expect(await page.content()).not.toMatch(privateSite);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    expect(errors).toEqual([]);

    expect(bodies.some((body) => body.includes("13 treads"))).toBe(true);
    expect(bodies.some((body) => body.includes("canOpenWorkOrder"))).toBe(true);
    for (const body of bodies) {
      expect(body).not.toMatch(financial);
      expect(body).not.toMatch(privateSite);
    }
    for (const path of [
      "/api/org",
      `/api/estimates/${estimateId}`,
      `/api/customers/${customerId}/activity`,
      `/api/site-measures/${siteMeasureId}`,
      "/api/invoices",
      "/api/invoices/1",
      `/api/estimates/${estimateId}/invoices`,
      "/api/dashboard/revenue",
      "/api/line-item-templates",
    ]) {
      expect((await page.request.get(path)).status(), path).toBe(403);
    }
  });
}
