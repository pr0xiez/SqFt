import { beforeEach, describe, expect, it, vi } from "vitest";
import { approveEstimateByToken } from "@/lib/repositories/estimateApprovalRepo";

vi.mock("@/lib/prisma", () => {
  const tx = {
    estimate: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      updateManyAndReturn: vi.fn(),
      updateMany: vi.fn(),
    },
    estimateApproval: {
      create: vi.fn(),
    },
    estimateEvent: {
      create: vi.fn(),
      createMany: vi.fn(),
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

beforeEach(() => vi.clearAllMocks());

const baseInput = {
  estimateId: 7,
  ip: "127.0.0.1",
  userAgent: "vitest",
  snapshot: { totals: {} },
};

describe("approveEstimateByToken — sibling auto-decline", () => {
  it("auto-declines open sibling estimates on the same siteMeasure", async () => {
    tx.estimate.findFirst.mockResolvedValueOnce({
      id: 7,
      status: "sent",
      siteMeasureId: 42,
      orgId: "org1",
      estimateNumber: 5002,
    });
    tx.estimate.updateManyAndReturn.mockResolvedValueOnce([
      { id: 8 },
      { id: 9 },
    ]);

    tx.estimate.findMany.mockResolvedValueOnce(
      [8, 9].map((id) => ({
        id,
        markupPct: 0,
        depositPct: 0.3,
        siteMeasure: { items: [] },
        lineItems: [
          {
            id,
            name: "Material",
            qtyMode: "manual",
            qty: 1,
            rate: id * 100,
            wastePct: 0,
            unitLabel: "ea",
            linkedRoomIds: [],
          },
        ],
      }))
    );
    const result = await approveEstimateByToken(baseInput);
    expect(tx.estimate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { orgId: "org1", id: { in: [8, 9] } },
      })
    );

    expect(result).toBe("ok");
    expect(tx.estimate.updateManyAndReturn).toHaveBeenCalledWith({
      where: {
        siteMeasureId: 42,
        orgId: "org1",
        id: { not: 7 },
        status: { in: ["draft", "sent", "viewed"] },
      },
      data: expect.objectContaining({ status: "declined" }),
      select: { id: true },
    });
    const data = tx.estimate.updateManyAndReturn.mock.calls[0][0].data;
    expect(data.status).toBe("declined");
    expect(data.declineReason).toMatch(
      /^Superseded — customer approved Estimate #5002/
    );
    // one EstimateEvent per affected sibling
    expect(tx.estimateEvent.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          estimateId: 8,
          metadata: expect.objectContaining({
            pricing: expect.objectContaining({
              totals: expect.objectContaining({ total: 800 }),
            }),
          }),
          type: "declined",
          source: "system_supersede",
        }),
        expect.objectContaining({
          estimateId: 9,
          metadata: expect.objectContaining({
            pricing: expect.objectContaining({
              totals: expect.objectContaining({ total: 900 }),
            }),
          }),
          type: "declined",
          source: "system_supersede",
        }),
      ]),
    });
  });

  it("does not touch already-terminal siblings", async () => {
    tx.estimate.findFirst.mockResolvedValueOnce({
      id: 7,
      status: "sent",
      siteMeasureId: 42,
      orgId: "org1",
      estimateNumber: 5002,
    });
    tx.estimate.updateManyAndReturn.mockResolvedValueOnce([]);

    await approveEstimateByToken(baseInput);

    expect(tx.estimate.updateManyAndReturn).toHaveBeenCalledOnce();
    expect(tx.estimate.updateMany).toHaveBeenCalledOnce(); // only the approved estimate
    expect(tx.estimateEvent.createMany).not.toHaveBeenCalled();
  });
});
