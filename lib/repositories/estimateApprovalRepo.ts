import { OPEN_ESTIMATE_STATUSES } from "@/lib/estimateStatus";
import { fromPrismaEstimate } from "@/lib/estimateView";
import { estimatePriceVersion } from "@/lib/estimateView/priceVersion";
import { snapshotEstimate, snapshotPricing } from "@/lib/estimateView/snapshot";
import { prisma } from "@/lib/prisma";
import { pricingInputs } from "./estimatePricing";
import { getEstimateByToken } from "./estimateRepo";
import { type Revision, revisionFamily } from "./estimateRevisions";

/**
 * Stored in EstimateApproval.ip/userAgent (NOT NULL) when client metadata is
 * absent. EstimateEvent keeps a real null. Drop this once those columns are
 * made nullable in a migration.
 */
export const APPROVAL_META_FALLBACK = "unknown";

export interface ApproveEstimateInput {
  token: string;
  priceVersion: string | null;
  // Client metadata is nullable (see lib/http/clientMeta.ts) to match the
  // nullable EstimateEvent.ip/userAgent columns. EstimateApproval.ip/
  // userAgent are NOT NULL, so a missing value is coerced to a fallback
  // string only at that write below — the EstimateEvent write keeps the
  // real null so approve/decline log identically when metadata is absent.
  ip: string | null;
  userAgent: string | null;
}

export type ApproveEstimateResult =
  | "ok"
  | "changed"
  | "already_approved"
  | "declined"
  | "not_found";

/** Lock the measure before its estimates to serialize decisions with room
 * edits, estimate saves, billing and scheduling. Recheck the token and the
 * price shown to the customer after waiting for any of those writers. */
export async function approveEstimateByToken(
  input: ApproveEstimateInput
): Promise<ApproveEstimateResult> {
  return prisma.$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<
      { id: number; orgId: string; siteMeasureId: number }[]
    >`
      SELECT e.id, e."orgId", e."siteMeasureId" FROM "SiteMeasure" sm
      JOIN "Estimate" e ON e."siteMeasureId" = sm.id AND e."orgId" = sm."orgId"
      WHERE e."approvalToken" = ${input.token}
      FOR NO KEY UPDATE OF sm
    `;
    if (!locked) return "not_found";
    const rows = await tx.$queryRaw<Revision[]>`
      SELECT id, "siteMeasureId", "revisedFromId", status
      FROM "Estimate"
      WHERE "orgId" = ${locked.orgId} AND "siteMeasureId" = ${locked.siteMeasureId}
      ORDER BY id FOR NO KEY UPDATE
    `;
    const e = await getEstimateByToken(input.token, tx);
    if (!e || e.id !== locked.id || !rows.some((row) => row.id === e.id))
      return "not_found";
    if (e.status === "approved" || e.status === "superseded")
      return "already_approved" as const;
    if (e.status === "declined") return "declined" as const;

    const pricing = fromPrismaEstimate(e);
    if (input.priceVersion !== estimatePriceVersion(input.token, pricing)) {
      return "changed";
    }
    const snapshot = snapshotEstimate(pricing, {
      estimateNumber: e.estimateNumber,
      date: e.date,
      customer: e.siteMeasure.location.customer
        ? {
            name: e.siteMeasure.location.customer.name,
            address: e.siteMeasure.location.address,
            email: e.siteMeasure.location.customer.email,
            phone: e.siteMeasure.location.customer.phone,
          }
        : null,
      org: e.org,
    });

    await tx.estimateApproval.create({
      data: {
        estimateId: e.id,
        ip: input.ip ?? APPROVAL_META_FALLBACK,
        userAgent: input.userAgent ?? APPROVAL_META_FALLBACK,
        snapshot,
      },
    });

    await tx.estimate.update({
      where: { id: e.id },
      data: {
        status: "approved",
        approvedAt: new Date(),
        total: e.lineItems.length ? snapshot.totals.total : null,
      },
    });

    await tx.estimateEvent.create({
      data: {
        estimateId: e.id,
        type: "approved",
        source: "customer",
        ip: input.ip ?? undefined,
        userAgent: input.userAgent ?? undefined,
      },
    });

    const metadata = {
      supersededByEstimateId: e.id,
      supersededByEstimateNumber: e.estimateNumber,
    };
    const replaced = revisionFamily(e, rows)
      .filter((row) => row.status === "approved")
      .map((row) => row.id);
    if (replaced.length) {
      await tx.estimate.updateMany({
        where: { orgId: e.orgId, id: { in: replaced }, status: "approved" },
        data: { status: "superseded" },
      });
      await tx.event.updateMany({
        where: { orgId: e.orgId, estimateId: { in: replaced }, type: "job" },
        data: { estimateId: e.id },
      });
      await tx.estimateEvent.createMany({
        data: replaced.map((estimateId) => ({
          estimateId,
          type: "superseded",
          source: "system_supersede",
          metadata,
        })),
      });
    }

    const declineReason = `Superseded — customer approved Estimate #${e.estimateNumber}`;
    // PostgreSQL rechecks the status guard while updating each locked row.
    // RETURNING supplies only changed ids, so concurrent terminal transitions
    // cannot be overwritten or receive a false supersede event.
    const closed = await tx.estimate.updateManyAndReturn({
      where: {
        orgId: e.orgId,
        siteMeasureId: e.siteMeasureId,
        id: { not: e.id },
        status: { in: [...OPEN_ESTIMATE_STATUSES] },
      },
      data: { status: "declined", declinedAt: new Date(), declineReason },
      select: { id: true },
    });
    if (closed.length > 0) {
      const siblings = await tx.estimate.findMany({
        where: { orgId: e.orgId, id: { in: closed.map((row) => row.id) } },
        select: { id: true, ...pricingInputs },
      });
      await tx.estimateEvent.createMany({
        data: siblings.map((sibling) => ({
          estimateId: sibling.id,
          type: "declined",
          source: "system_supersede",
          metadata: {
            pricing: snapshotPricing(fromPrismaEstimate(sibling)),
            ...metadata,
          },
        })),
      });
    }
    return "ok" as const;
  });
}

export function getEstimateApproval(estimateId: number, orgId: string) {
  return prisma.estimateApproval.findFirst({
    where: { estimateId, estimate: { orgId } },
  });
}
