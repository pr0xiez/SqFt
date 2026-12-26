import { expect, it } from "vitest";
import { lockedPricing } from "@/lib/estimateView/lockedPricing";
import { snapshotPricing } from "@/lib/estimateView/snapshot";
import { QtyMode } from "@/lib/utils";

const lineItems = [
  {
    id: 1,
    name: "Oak",
    rate: 6.25,
    qtyMode: QtyMode.LinkedArea,
    linkedRoomIds: [10, 11],
    wastePct: 10,
    unitLabel: "sqft",
    qty: null,
  },
  {
    id: 2,
    name: "Trim",
    rate: 19.99,
    qtyMode: QtyMode.Manual,
    linkedRoomIds: [],
    wastePct: 0,
    unitLabel: "ea",
    qty: 3,
  },
];
const pricing = snapshotPricing({
  markupPct: 0,
  depositPct: 0.3,
  lineItems,
  items: [
    { id: 10, type: "room", name: "Living Room", w: 12, l: 20 },
    { id: 11, type: "room", name: "Hall", w: 5, l: 12 },
  ],
});
const record = {
  markupPct: 0,
  depositPct: 0.3,
  lineItems,
  siteMeasure: { items: [] },
  total: 2122.47,
};

it.each([
  "approved",
  "declined",
])("preserves the %s decision even if live rooms and rates change", (status) => {
  const decision =
    status === "approved"
      ? { approval: { snapshot: pricing } }
      : { estimateEvents: [{ metadata: { pricing } }] };
  const result = lockedPricing({
    ...record,
    status,
    ...decision,
    lineItems: [],
  });
  expect(result?.items.map((item) => item.name)).toEqual([
    "Living Room",
    "Hall",
  ]);
  expect(result?.view).toMatchObject({
    total: 2122.47,
    deposit: 636.74,
    lines: [{ effectiveQty: 330, subtotal: 2062.5 }, { subtotal: 59.97 }],
  });
});

it("keeps a legacy decline's stored price without assigning missing room charges to trim", () => {
  const result = lockedPricing({
    ...record,
    status: "declined",
    estimateEvents: [{ metadata: { reason: "declined" } }],
  });
  expect(result?.view).toMatchObject({ total: 2122.47, deposit: 636.74 });
  expect(result?.lineItems.map((line) => line.name)).toEqual(["Estimate"]);
});

it.each(["draft", "sent", "viewed"])("leaves %s pricing live", (status) => {
  expect(
    lockedPricing({ ...record, status, approval: { snapshot: pricing } })
  ).toBeNull();
});
