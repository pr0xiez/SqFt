import { describe, expect, it } from "vitest";
import { fromPrismaEstimate } from "@/lib/estimateView";
import { estimatePriceVersion } from "@/lib/estimateView/priceVersion";
import { prisma } from "@/lib/prisma";
import {
  APPROVAL_META_FALLBACK,
  approveEstimateByToken,
  getEstimateApproval,
} from "@/lib/repositories/estimateApprovalRepo";
import {
  declineEstimateByToken,
  getEstimateByToken,
  saveEstimate,
} from "@/lib/repositories/estimateRepo";
import { generateToken } from "@/lib/tokens";

async function reviewInput(token: string) {
  const estimate = await getEstimateByToken(token);
  if (!estimate) throw new Error("Missing test estimate");
  return {
    token,
    priceVersion: estimatePriceVersion(token, {
      ...fromPrismaEstimate(estimate),
      terms: estimate.terms,
      validityDays: estimate.validityDays,
    }),
    ip: null,
    userAgent: null,
  };
}

async function makeSentEstimate() {
  const token = generateToken();
  const org = await prisma.organization.create({
    data: {
      name: "Approve Co",
      slug: `appr-${Date.now()}-${Math.round(performance.now())}`,
    },
  });
  const customer = await prisma.customer.create({
    data: { orgId: org.id, name: "Pat" },
  });
  const location = await prisma.location.create({
    data: { orgId: org.id, customerId: customer.id, address: "12 Oak St" },
  });
  const siteMeasure = await prisma.siteMeasure.create({
    data: {
      orgId: org.id,
      locationId: location.id,
      siteMeasureNumber: 1,
    },
  });
  const estimate = await prisma.estimate.create({
    data: {
      orgId: org.id,
      siteMeasureId: siteMeasure.id,
      estimateNumber: 1,
      status: "sent",
      approvalToken: token,
    },
  });
  return {
    orgId: org.id,
    siteMeasureId: siteMeasure.id,
    estimateId: estimate.id,
    review: await reviewInput(token),
  };
}

// Integration test against the real database. Runs locally (DATABASE_URL is
// loaded from .env by vitest.setup.ts) and is skipped in CI's DB-less unit
// job, where database behavior is covered by the Playwright e2e suite instead.
describe.skipIf(!process.env.VITEST_DB_AVAILABLE)(
  "approveEstimateByToken",
  () => {
    it("missing client metadata: event keeps null, approval uses the fallback", async () => {
      const { estimateId, review } = await makeSentEstimate();
      await approveEstimateByToken(review);
      const ev = await prisma.estimateEvent.findFirstOrThrow({
        where: { estimateId, type: "approved" },
      });
      expect(ev.ip).toBeNull();
      expect(ev.userAgent).toBeNull();
      const a = await prisma.estimateApproval.findUniqueOrThrow({
        where: { estimateId },
      });
      expect(a.ip).toBe(APPROVAL_META_FALLBACK);
      expect(a.userAgent).toBe(APPROVAL_META_FALLBACK);
    });

    it("sets status=approved, writes EstimateApproval (no signature), logs event", async () => {
      const { estimateId, review } = await makeSentEstimate();
      const res = await approveEstimateByToken({
        ...review,
        ip: "1.2.3.4",
        userAgent: "jest",
      });
      expect(res).toBe("ok");
      const e = await prisma.estimate.findUnique({
        where: { id: estimateId },
        include: { approval: true, estimateEvents: true },
      });
      expect(e?.status).toBe("approved");
      expect(e?.approvedAt).toBeTruthy();
      expect(e?.approval?.ip).toBe("1.2.3.4");
      expect(e?.approval).not.toHaveProperty("signatureData");
      expect(e?.estimateEvents.some((ev) => ev.type === "approved")).toBe(true);
    });

    it("supersedes open sibling estimates under the same site measure", async () => {
      const { orgId, siteMeasureId, review } = await makeSentEstimate();
      const sibling = await prisma.estimate.create({
        data: {
          orgId,
          siteMeasureId,
          estimateNumber: 2,
          status: "sent",
          approvalToken: `tok-sib-${Date.now()}-${Math.round(performance.now())}`,
        },
      });

      const res = await approveEstimateByToken({
        ...review,
        ip: "5.6.7.8",
        userAgent: "jest",
      });
      expect(res).toBe("ok");

      const sib = await prisma.estimate.findUnique({
        where: { id: sibling.id },
        include: { estimateEvents: true },
      });
      expect(sib?.status).toBe("declined");
      expect(sib?.declineReason).toMatch(/Superseded/);
      expect(
        sib?.estimateEvents.some(
          (ev) => ev.type === "declined" && ev.source === "system_supersede"
        )
      ).toBe(true);
    });

    it("rejects a second approval", async () => {
      const { review } = await makeSentEstimate();
      expect(await approveEstimateByToken(review)).toBe("ok");
      expect(await approveEstimateByToken(review)).toBe("already_approved");
    });

    it("rejects another company's version, missing versions and rotated links", async () => {
      const a = await makeSentEstimate();
      const b = await makeSentEstimate();
      expect(
        await approveEstimateByToken({
          ...b.review,
          priceVersion: a.review.priceVersion,
        })
      ).toBe("changed");
      expect(
        await approveEstimateByToken({ ...b.review, priceVersion: null })
      ).toBe("changed");
      await prisma.estimate.update({
        where: { id: a.estimateId },
        data: { approvalToken: generateToken() },
      });
      expect(await approveEstimateByToken(a.review)).toBe("not_found");
      expect(
        await prisma.estimateApproval.count({
          where: { estimateId: { in: [a.estimateId, b.estimateId] } },
        })
      ).toBe(0);
    });

    it("rejects stale conditions and freezes the terms and validity reviewed after reload", async () => {
      const { estimateId, orgId, review } = await makeSentEstimate();
      const terms = "Deposit required.\nBalance due at completion.";
      await prisma.estimate.update({
        where: { id: estimateId },
        data: { terms },
      });
      expect(await approveEstimateByToken(review)).toBe("changed");

      const revised = await reviewInput(review.token);
      await prisma.estimate.update({
        where: { id: estimateId },
        data: { validityDays: 14 },
      });
      expect(await approveEstimateByToken(revised)).toBe("changed");
      expect(await getEstimateApproval(estimateId, orgId)).toBeNull();

      expect(
        await approveEstimateByToken(await reviewInput(review.token))
      ).toBe("ok");
      expect(await getEstimateApproval(estimateId, orgId)).toMatchObject({
        snapshot: { terms, validityDays: 14 },
      });
    });

    it("rejects room-only changes without side effects, then records exactly one fresh approval", async () => {
      const { estimateId, orgId, siteMeasureId, review } =
        await makeSentEstimate();
      const room = await prisma.siteMeasureItem.create({
        data: { siteMeasureId, type: "room", w: 10, l: 12 },
      });
      await prisma.lineItem.create({
        data: {
          estimateId,
          name: "Flooring",
          rate: 5,
          qtyMode: "linked_area",
          linkedRoomIds: [room.id],
        },
      });
      const sibling = await prisma.estimate.create({
        data: { orgId, siteMeasureId, estimateNumber: 2 },
      });
      const stale = await reviewInput(review.token);
      // Neither Estimate.total nor any other estimate column changes.
      await prisma.siteMeasureItem.update({
        where: { id: room.id },
        data: { l: 14 },
      });
      expect(await approveEstimateByToken(stale)).toBe("changed");
      const unchanged = await prisma.estimate.findUniqueOrThrow({
        where: { id: estimateId },
        include: { approval: true, estimateEvents: true, invoices: true },
      });
      expect(unchanged).toMatchObject({
        status: "sent",
        approvedAt: null,
        approval: null,
        estimateEvents: [],
        invoices: [],
      });
      expect(
        await prisma.estimate.findUnique({ where: { id: sibling.id } })
      ).toMatchObject({ status: "draft" });

      const fresh = await reviewInput(review.token);
      const outcomes = await Promise.all([
        approveEstimateByToken(fresh),
        approveEstimateByToken(fresh),
      ]);
      expect(outcomes.sort()).toEqual(["already_approved", "ok"]);
      expect(
        await prisma.estimateEvent.count({
          where: { estimateId, type: "approved" },
        })
      ).toBe(1);
      expect(await getEstimateApproval(estimateId, orgId)).toMatchObject({
        snapshot: { totals: { total: 700, deposit: 350 } },
      });
    });

    it("serializes a line-only save against approval of the previous price", async () => {
      const { estimateId, orgId, review } = await makeSentEstimate();
      const line = { name: "Flooring", rate: 10, qty: 1, linkedRoomIds: [] };
      await saveEstimate(estimateId, orgId, { lineItems: [line] });
      const shown = await reviewInput(review.token);
      const [decision, edit] = await Promise.all([
        approveEstimateByToken(shown),
        saveEstimate(estimateId, orgId, {
          lineItems: [{ ...line, qty: 2 }],
        }).catch((error) => {
          if (error.code !== "ESTIMATE_LOCKED") throw error;
          return "locked";
        }),
      ]);
      const row = await prisma.estimate.findUniqueOrThrow({
        where: { id: estimateId },
        include: { approval: true, lineItems: true },
      });
      if (decision === "ok") {
        expect(edit).toBe("locked");
        expect(row).toMatchObject({
          status: "approved",
          total: 10,
          lineItems: [{ qty: 1 }],
          approval: { snapshot: { totals: { total: 10, deposit: 5 } } },
        });
      } else {
        expect(decision).toBe("changed");
        expect(row).toMatchObject({
          status: "sent",
          total: 20,
          lineItems: [{ qty: 2 }],
          approval: null,
        });
      }
    });

    it("logs only the winning decision when approval and decline race", async () => {
      const { estimateId, review } = await makeSentEstimate();
      const results = await Promise.all([
        approveEstimateByToken(review),
        declineEstimateByToken(estimateId, {
          reason: null,
          ip: null,
          userAgent: null,
        }),
      ]);
      expect(results.filter((result) => result === "ok")).toHaveLength(1);
      const row = await prisma.estimate.findUniqueOrThrow({
        where: { id: estimateId },
        include: { approval: true, estimateEvents: true },
      });
      expect(row.estimateEvents.map((event) => event.type)).toEqual([
        row.status,
      ]);
      expect(row.approval !== null).toBe(row.status === "approved");
    });

    it("keeps concurrent sibling approvals and their supersede events consistent", async () => {
      const { orgId, siteMeasureId, review } = await makeSentEstimate();
      try {
        const token = generateToken();
        await prisma.estimate.create({
          data: {
            orgId,
            siteMeasureId,
            estimateNumber: 2,
            status: "sent",
            approvalToken: token,
          },
        });
        const other = await reviewInput(token);
        const outcomes = await Promise.all([
          approveEstimateByToken(review),
          approveEstimateByToken(other),
        ]);
        expect(outcomes.sort()).toEqual(["declined", "ok"]);
        const rows = await prisma.estimate.findMany({
          where: { orgId },
          include: { approval: true, estimateEvents: true },
        });
        expect(rows.filter((row) => row.status === "approved")).toHaveLength(1);
        expect(rows.filter((row) => row.status === "declined")).toHaveLength(1);
        for (const row of rows) {
          if (row.status === "approved") {
            expect(row.approval).not.toBeNull();
            expect(row.declinedAt).toBeNull();
            expect(
              row.estimateEvents.some(
                (event) => event.source === "system_supersede"
              )
            ).toBe(false);
          } else {
            expect(row.approval).toBeNull();
            expect(
              row.estimateEvents.filter(
                (event) => event.source === "system_supersede"
              )
            ).toHaveLength(1);
          }
        }
      } finally {
        await prisma.organization.delete({ where: { id: orgId } });
      }
    });

    it("returns 'declined' when the estimate is already declined", async () => {
      const { estimateId, review } = await makeSentEstimate();
      await prisma.estimate.update({
        where: { id: estimateId },
        data: { status: "declined", declinedAt: new Date() },
      });
      expect(
        await approveEstimateByToken({ ...review, ip: "1", userAgent: "j" })
      ).toBe("declined");
    });

    it("returns 'not_found' when the estimate doesn't exist", async () => {
      expect(
        await approveEstimateByToken({
          token: generateToken(),
          priceVersion: null,
          ip: "1",
          userAgent: "j",
        })
      ).toBe("not_found");
    });
  }
);

describe.skipIf(!process.env.VITEST_DB_AVAILABLE)("getEstimateApproval", () => {
  it("returns the approval when scoped to the owning org", async () => {
    const { orgId, estimateId, review } = await makeSentEstimate();
    const res = await approveEstimateByToken({
      ...review,
      ip: "1.2.3.4",
      userAgent: "jest",
    });
    expect(res).toBe("ok");

    const approval = await getEstimateApproval(estimateId, orgId);
    expect(approval?.estimateId).toBe(estimateId);
    expect(approval?.ip).toBe("1.2.3.4");
  });

  it("returns null when scoped to a different org (cross-tenant read blocked)", async () => {
    const { estimateId, review } = await makeSentEstimate();
    await approveEstimateByToken({
      ...review,
      ip: "1.2.3.4",
      userAgent: "jest",
    });

    const otherOrg = await prisma.organization.create({
      data: {
        name: "Other Co",
        slug: `other-${Date.now()}-${Math.round(performance.now())}`,
      },
    });

    const approval = await getEstimateApproval(estimateId, otherOrg.id);
    expect(approval).toBeNull();
  });
});
