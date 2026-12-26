import { describe, expect, it } from "vitest";
import { computeEstimateView } from "@/lib/estimateView";
import { estimatePriceVersion } from "@/lib/estimateView/priceVersion";
import { QtyMode } from "@/lib/utils";

const flooring = {
  id: 1,
  name: "Flooring",
  rate: 5,
  qtyMode: QtyMode.LinkedArea,
  wastePct: 0,
  unitLabel: "ft²",
  linkedRoomIds: [1],
};
const tax = {
  id: 2,
  name: "Tax",
  rate: 45,
  qtyMode: QtyMode.Manual,
  qty: 1,
  wastePct: 0,
  unitLabel: "ea",
  linkedRoomIds: [],
};
const input: Parameters<typeof estimatePriceVersion>[1] = {
  estimateNumber: 5001,
  customer: { name: "Test customer", address: "1 Main St" },
  lineItems: [flooring, tax],
  items: [
    { id: 1, type: "room", w: 10, l: 12 },
    { id: 2, type: "room", w: 8, l: 9 },
  ],
  markupPct: 0,
  depositPct: 0.3,
};
const version = estimatePriceVersion("link", input);

describe("estimatePriceVersion", () => {
  it.each<[string, Partial<typeof input>]>([
    ["estimate number", { estimateNumber: 5002 }],
    [
      "job address",
      { customer: { name: "Test customer", address: "2 Main St" } },
    ],
    [
      "customer",
      { customer: { name: "Other customer", address: "1 Main St" } },
    ],
    ["unlinked room removed", { items: input.items.slice(0, 1) }],
    ["scope", { lineItems: [{ ...flooring, description: "3 doorways" }, tax] }],
    ["quantity", { lineItems: [flooring, { ...tax, qty: 2 }] }],
    ["tax line rate", { lineItems: [flooring, { ...tax, rate: 46 }] }],
    ["removed line", { lineItems: [flooring] }],
    ["markup", { markupPct: 10 }],
    ["deposit alone", { depositPct: 0.5 }],
    ["waste", { lineItems: [{ ...flooring, wastePct: 10 }, tax] }],
    ["room link", { lineItems: [{ ...flooring, linkedRoomIds: [2] }, tax] }],
    ["lost room", { items: [] }],
    [
      "multi-box room",
      {
        items: [
          {
            id: 1,
            type: "room",
            segments: [
              { w: 10, l: 10 },
              { w: 3, l: 4 },
            ],
          },
        ],
      },
    ],
    [
      "perimeter",
      { lineItems: [{ ...flooring, qtyMode: QtyMode.LinkedPerimeter }, tax] },
    ],
  ])("invalidates on a change to %s", (_, patch) => {
    expect(estimatePriceVersion("link", { ...input, ...patch })).not.toBe(
      version
    );
  });

  it("rejects offsetting line changes even when total and deposit match", () => {
    const edited = {
      ...input,
      lineItems: [
        { ...flooring, rate: 5.25 },
        { ...tax, rate: 15 },
      ],
    };
    expect(computeEstimateView(edited).total).toBe(
      computeEstimateView(input).total
    );
    expect(estimatePriceVersion("link", edited)).not.toBe(version);
  });

  it.each([
    1, 2,
  ])("invalidates a rename of displayed room %i, linked or not", (id) => {
    const items = input.items.map((room) =>
      room.id === id ? { ...room, name: "Bedroom" } : room
    );
    expect(estimatePriceVersion("link", { ...input, items })).not.toBe(version);
  });

  it("ignores private room notes", () => {
    const items = input.items.map((room) => ({
      ...room,
      note: "Protect trim",
    }));
    expect(estimatePriceVersion("link", { ...input, items })).toBe(version);
  });

  it("does not expire when opening the link changes sent to viewed", () => {
    const opened = { ...input, status: "viewed", viewedAt: new Date() };
    expect(estimatePriceVersion("link", opened)).toBe(version);
  });
});
