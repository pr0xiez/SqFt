import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError } from "@/lib/api/errors";
import { reviseEstimate } from "@/lib/repositories/estimateRepo";

vi.mock("@/lib/prisma", () => {
  const tx = {
    estimate: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    lineItem: {
      createMany: vi.fn(),
    },
    estimateEvent: {
      create: vi.fn(),
    },
    organization: {
      update: vi.fn(),
    },
  };
  return {
    prisma: {
      $transaction: vi.fn((cb: (t: typeof tx) => unknown) => cb(tx)),
      __tx: tx,
    },
  };
});

import { prisma } from "@/lib/prisma";

// biome-ignore lint/suspicious/noExplicitAny: test helper
const tx = (prisma as any).__tx;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("reviseEstimate", () => {
  it("copies the original terms and validity into the linked draft", async () => {
    // First findFirst → the original estimate being revised.
    tx.estimate.findFirst.mockResolvedValueOnce({
      id: 7,
      orgId: "org_1",
      siteMeasureId: 42,
      estimateNumber: 5001,
      status: "approved",
      terms: "Deposit required.\nBalance due on completion.",
      validityDays: 35,
      markupPct: 35,
      depositPct: 0.5,
      items: [{ id: "r1", type: "room", name: "Kitchen", area: 200 }],
      lineItems: [
        {
          name: "Hardwood",
          unitLabel: "sqft",
          rate: 9.5,
          qtyMode: "auto",
          qtyManual: null,
          roomLinks: [],
        },
      ],
    });
    // Second findFirst → the hydrate the repo reads to sync Estimate.total on
    // the cloned draft (lineItems + siteMeasure.items).
    tx.estimate.findFirst.mockResolvedValueOnce({
      id: 99,
      markupPct: 35,
      depositPct: 0.5,
      lineItems: [],
      siteMeasure: { items: [] },
    });
    tx.organization.update.mockResolvedValue({ nextEstimateNumber: 5002 });
    tx.estimate.create.mockResolvedValue({ id: 99 });

    const result = await reviseEstimate(7, "org_1");

    expect(result).toEqual({ id: 99 });
    expect(tx.estimate.create).toHaveBeenCalledTimes(1);
    const createArgs = tx.estimate.create.mock.calls[0][0];
    expect(createArgs.data.status).toBe("draft");
    expect(createArgs.data.revisedFromId).toBe(7);
    expect(createArgs.data.terms).toBe(
      "Deposit required.\nBalance due on completion."
    );
    expect(createArgs.data.validityDays).toBe(35);
    expect(createArgs.data.approvedAt).toBeUndefined();
    expect(createArgs.data.declinedAt).toBeUndefined();
    expect(createArgs.data.approvalToken).toBeDefined();
    expect(tx.lineItem.createMany).toHaveBeenCalledTimes(1);
    expect(tx.estimateEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          estimateId: 99,
          type: "revised_from",
          source: "builder",
          metadata: { revisedFromId: 7, revisedFromEstimateNumber: 5001 },
        }),
      })
    );
  });

  it("clones a declined estimate too", async () => {
    tx.estimate.findFirst.mockResolvedValueOnce({
      id: 8,
      orgId: "org_1",
      siteMeasureId: 42,
      estimateNumber: 5003,
      status: "declined",
      markupPct: 35,
      depositPct: 0.5,
      lineItems: [],
    });
    tx.estimate.findFirst.mockResolvedValueOnce({
      id: 100,
      markupPct: 35,
      depositPct: 0.5,
      lineItems: [],
      siteMeasure: { items: [] },
    });
    tx.organization.update.mockResolvedValue({ nextEstimateNumber: 5004 });
    tx.estimate.create.mockResolvedValue({ id: 100 });

    const result = await reviseEstimate(8, "org_1");

    expect(result).toEqual({ id: 100 });
    expect(tx.estimate.create).toHaveBeenCalledTimes(1);
  });

  it.each([
    "draft",
    "sent",
    "viewed",
  ] as const)("rejects revising a %s-status estimate with ConflictError, even called directly (bypassing the route)", async (status) => {
    tx.estimate.findFirst.mockResolvedValueOnce({
      id: 9,
      orgId: "org_1",
      siteMeasureId: 42,
      estimateNumber: 5005,
      status,
      markupPct: 35,
      depositPct: 0.5,
      lineItems: [],
    });

    await expect(reviseEstimate(9, "org_1")).rejects.toBeInstanceOf(
      ConflictError
    );
    expect(tx.organization.update).not.toHaveBeenCalled();
    expect(tx.estimate.create).not.toHaveBeenCalled();
  });

  it("returns null when the original estimate is missing or wrong org", async () => {
    tx.estimate.findFirst.mockResolvedValue(null);
    const result = await reviseEstimate(7, "org_1");
    expect(result).toBeNull();
    expect(tx.estimate.create).not.toHaveBeenCalled();
  });
});
