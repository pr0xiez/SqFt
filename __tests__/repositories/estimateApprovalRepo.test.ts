import { describe, expect, it } from "vitest";
import { summarizeCustomerActivity } from "@/lib/customers/activity";
import { getDashboardRevenue } from "@/lib/dashboard/revenue";
import { estimatePriceVersion } from "@/lib/estimateView/priceVersion";
import { prisma } from "@/lib/prisma";
import { getCustomerActivity } from "@/lib/repositories/customerActivityRepo";
import {
  APPROVAL_META_FALLBACK,
  approveEstimateByToken,
  getEstimateApproval,
} from "@/lib/repositories/estimateApprovalRepo";
import { reviewFromPrisma } from "@/lib/repositories/estimatePricing";
import {
  declineEstimateByToken,
  deleteEstimate,
  getEstimateByToken,
  listInvoiceableEstimates,
  listSchedulableEstimates,
  reviseEstimate,
  saveEstimate,
} from "@/lib/repositories/estimateRepo";
import { createEvent, listEvents } from "@/lib/repositories/eventRepo";
import {
  createInvoice,
  listInvoicesForEstimate,
  recordPayment,
  voidInvoice,
} from "@/lib/repositories/invoiceRepo";
import { generateToken } from "@/lib/tokens";

async function reviewInput(token: string) {
  const estimate = await getEstimateByToken(token);
  if (!estimate) throw new Error("Missing test estimate");
  return {
    token,
    priceVersion: estimatePriceVersion(token, reviewFromPrisma(estimate)),
    ip: null,
    userAgent: null,
  };
}

async function makeSentEstimate() {
  const token = generateToken();
  const org = await prisma.organization.create({
    data: {
      name: "Approve Co",
      nextEstimateNumber: 2,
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
    customerId: customer.id,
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

async function approve(estimateId: number) {
  const { approvalToken } = await prisma.estimate.findUniqueOrThrow({
    where: { id: estimateId },
    select: { approvalToken: true },
  });
  if (!approvalToken) throw new Error("Missing review link");
  return approveEstimateByToken(await reviewInput(approvalToken));
}

function price(orgId: string, id: number, rate: number) {
  return saveEstimate(id, orgId, {
    status: "sent",
    depositPct: 0.3,
    lineItems: [
      {
        name: "Install",
        rate,
        qty: 1,
        qtyMode: "manual",
        unitLabel: "job",
        wastePct: 0,
        linkedRoomIds: [],
        sortOrder: 0,
      },
    ],
  });
}

describe.skipIf(!process.env.VITEST_DB_AVAILABLE)("approved revisions", () => {
  it("counts a declined original's draft deposit through a declined intermediate revision", async () => {
    const { orgId, estimateId } = await makeSentEstimate();
    try {
      const decline = (id: number) =>
        declineEstimateByToken(id, { reason: null, ip: null, userAgent: null });
      await price(orgId, estimateId, 5752.58);
      await decline(estimateId);
      const deposit = await createInvoice(orgId, { estimateId, pct: 0.3 });
      expect(deposit).toMatchObject({ amount: 1725.77, status: "draft" });
      const second = await reviseEstimate(estimateId, orgId);
      if (!second) throw new Error("Missing second revision");
      await decline(second.id);
      const third = await reviseEstimate(second.id, orgId);
      if (!third) throw new Error("Missing third revision");
      await price(orgId, third.id, 5952.58);
      const candidates = async () =>
        (await listInvoiceableEstimates(orgId, "Pat")).items;
      expect(await candidates()).toMatchObject([
        { id: estimateId, unbilled: 4026.81 },
      ]);
      await approve(third.id);
      expect(await candidates()).toMatchObject([
        { id: third.id, unbilled: 4226.81 },
      ]);
      expect(await listInvoicesForEstimate(third.id, orgId)).toMatchObject([
        { id: deposit?.id, estimateId, amount: 1725.77 },
      ]);
      for (const id of [estimateId, second.id]) {
        await expect(
          createInvoice(orgId, { estimateId: id, amount: 1 })
        ).rejects.toMatchObject({ status: 409 });
      }
      await expect(
        createInvoice(orgId, { estimateId: third.id, amount: 4226.82 })
      ).rejects.toMatchObject({ code: "INVOICE_OVERBILL" });
      await createInvoice(orgId, { estimateId: third.id, amount: 4226.81 });
      expect(await candidates()).toEqual([]);
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  });

  it("carries a deposit, payments and a scheduled job through two replacements without rebilling", async () => {
    const { orgId, estimateId, customerId } = await makeSentEstimate();
    try {
      const candidates = async () =>
        (await listInvoiceableEstimates(orgId, "Pat")).items;
      await price(orgId, estimateId, 5752.58);
      await approve(estimateId);
      const original = await getEstimateApproval(estimateId, orgId);
      const job = await createEvent(orgId, {
        type: "job",
        estimateId,
        title: "Install",
        date: new Date("2030-05-13"),
        startTime: "08:30",
        endTime: "15:00",
      });
      const deposit = await createInvoice(orgId, {
        estimateId,
        pct: 0.3,
        memo: "Deposit",
      });
      if (!deposit) throw new Error("Missing deposit");
      expect(deposit.amount).toBe(1725.77);
      const payment = {
        method: "cash",
        recordedByEmail: "test@example.org",
        recordedByName: "Test",
      };
      await recordPayment(deposit.id, orgId, { ...payment, amount: 100 });
      const second = await reviseEstimate(estimateId, orgId);
      if (!second) throw new Error("Missing revision");
      expect(await candidates()).toMatchObject([
        { id: estimateId, unbilled: 4026.81 },
      ]);
      await price(orgId, second.id, 5952.58);
      expect(await candidates()).toMatchObject([
        { id: estimateId, unbilled: 4026.81 },
      ]);
      expect((await getDashboardRevenue(orgId)).mtdTotal).toBe(5752.58);
      await expect(
        createInvoice(orgId, { estimateId: second.id, amount: 1 })
      ).rejects.toMatchObject({ status: 409 });
      await approve(second.id);
      expect(
        (await getDashboardRevenue(orgId)).weeks.reduce(
          (sum, week) => sum + week.amount,
          0
        )
      ).toBe(5952.58);
      expect(await getEstimateApproval(estimateId, orgId)).toEqual(original);
      expect(await candidates()).toMatchObject([
        { id: second.id, total: 5952.58, unbilled: 4226.81 },
      ]);
      await expect(
        createInvoice(orgId, { estimateId, amount: 1 })
      ).rejects.toMatchObject({ code: "ESTIMATE_LOCKED" });
      await expect(
        createInvoice(orgId, { estimateId: second.id, amount: 4226.82 })
      ).rejects.toMatchObject({ code: "INVOICE_OVERBILL" });
      await recordPayment(deposit.id, orgId, { ...payment, amount: 1625.77 });
      const draft = await createInvoice(orgId, {
        estimateId: second.id,
        amount: 500,
      });
      const third = await reviseEstimate(second.id, orgId);
      if (!third || !draft) throw new Error("Missing third estimate or draft");
      await price(orgId, third.id, 6000);
      await approve(third.id);
      expect(await candidates()).toMatchObject([
        { id: third.id, unbilled: 3774.23 },
      ]);
      await voidInvoice(draft.id, orgId);
      expect(await candidates()).toMatchObject([
        { id: third.id, unbilled: 4274.23 },
      ]);
      expect(await listInvoicesForEstimate(third.id, orgId)).toMatchObject([
        {
          id: deposit.id,
          estimateId,
          status: "paid",
          payments: [{ amount: 100 }, { amount: 1625.77 }],
        },
        { id: draft.id, estimateId: second.id, status: "void" },
      ]);
      expect(await listEvents(orgId)).toMatchObject([
        {
          id: job.id,
          estimateId: third.id,
          date: job.date,
          startTime: job.startTime,
        },
      ]);
      expect(await listSchedulableEstimates(orgId)).toEqual([]);
      const activity = await getCustomerActivity(orgId, customerId);
      if (!activity) throw new Error("Missing customer");
      expect(summarizeCustomerActivity(activity)).toMatchObject({
        approvedCount: 1,
        approvedValue: 6000,
        declinedCount: 0,
      });
      await expect(deleteEstimate(second.id, orgId)).rejects.toMatchObject({
        code: "HAS_INVOICES",
      });
      await createInvoice(orgId, { estimateId: third.id, amount: 4274.23 });
      expect(await candidates()).toEqual([]);
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  });

  it("serializes a racing invoice against the replacement and caps a reduced price at zero unbilled", async () => {
    const { orgId, estimateId } = await makeSentEstimate();
    try {
      await price(orgId, estimateId, 500);
      await approve(estimateId);
      await createInvoice(orgId, { estimateId, amount: 300 });
      const revision = await reviseEstimate(estimateId, orgId);
      if (!revision) throw new Error("Missing revision");
      await price(orgId, revision.id, 250);
      const [bill, approval] = await Promise.allSettled([
        createInvoice(orgId, { estimateId, amount: 50 }),
        approve(revision.id),
      ]);
      expect(approval).toEqual({ status: "fulfilled", value: "ok" });
      if (bill.status === "rejected")
        expect(bill.reason).toMatchObject({ code: "ESTIMATE_LOCKED" });
      expect(await listInvoicesForEstimate(revision.id, orgId)).toHaveLength(
        bill.status === "fulfilled" ? 2 : 1
      );
      expect((await listInvoiceableEstimates(orgId, "Pat")).items).toEqual([]);
      await expect(
        createInvoice(orgId, { estimateId: revision.id, amount: 0.01 })
      ).rejects.toMatchObject({ code: "INVOICE_OVERBILL" });
    } finally {
      await prisma.organization.delete({ where: { id: orgId } });
    }
  });

  it("ignores unrelated approvals and foreign revision links and rejects stale job writes", async () => {
    const a = await makeSentEstimate();
    const b = await makeSentEstimate();
    try {
      await approve(a.estimateId);
      await approve(b.estimateId);
      const separate = await prisma.estimate.create({
        data: {
          orgId: a.orgId,
          siteMeasureId: a.siteMeasureId,
          estimateNumber: 10,
          status: "approved",
        },
      });
      const second = await reviseEstimate(a.estimateId, a.orgId);
      if (!second) throw new Error("Missing revision");
      // Simulate a bad legacy link. Even sharing a measure must not cross orgs.
      await prisma.estimate.update({
        where: { id: b.estimateId },
        data: { siteMeasureId: a.siteMeasureId, revisedFromId: a.estimateId },
      });
      const foreignDraft = await prisma.estimate.create({
        data: {
          orgId: b.orgId,
          siteMeasureId: a.siteMeasureId,
          estimateNumber: 2,
        },
      });
      await approve(second.id);
      expect(
        await prisma.estimate.findUnique({
          where: { id: foreignDraft.id },
          select: { status: true },
        })
      ).toEqual({ status: "draft" });
      expect(
        await prisma.estimate.count({
          where: {
            id: { in: [separate.id, b.estimateId] },
            status: "approved",
          },
        })
      ).toBe(2);
      expect(
        await createInvoice(b.orgId, { estimateId: a.estimateId, amount: 1 })
      ).toBeNull();
      expect(await listInvoicesForEstimate(second.id, b.orgId)).toEqual([]);
      await expect(
        createEvent(a.orgId, {
          type: "job",
          estimateId: a.estimateId,
          title: "Install",
          date: new Date("2030-05-13"),
          startTime: "08:30",
          endTime: "15:00",
        })
      ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
      await expect(deleteEstimate(a.estimateId, a.orgId)).rejects.toMatchObject(
        { code: "CONFLICT" }
      );
    } finally {
      await prisma.organization.deleteMany({
        where: { id: { in: [a.orgId, b.orgId] } },
      });
    }
  });
});
