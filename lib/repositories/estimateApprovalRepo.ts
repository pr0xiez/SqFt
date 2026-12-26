import { OPEN_ESTIMATE_STATUSES } from "@/lib/estimateStatus";
import { fromPrismaEstimate } from "@/lib/estimateView";
import { estimatePriceVersion } from "@/lib/estimateView/priceVersion";
import { snapshotEstimate, snapshotPricing } from "@/lib/estimateView/snapshot";
import { prisma } from "@/lib/prisma";
import { pricingInputs } from "./estimatePricing";
import { getEstimateByToken } from "./estimateRepo";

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

/**
 * Atomically record a one-click customer approval: write the EstimateApproval
 * row, flip Estimate.status to "approved", append an "approved" EstimateEvent,
 * and supersede (auto-decline) any open sibling estimates on the same site
 * measure. Lock the shared measure first to serialize sibling approvals,
 * then the estimate. Both editor save paths lock the corresponding parent
 * before replacing children. Re-read by token after waiting for any writer.
 */
export async function approveEstimateByToken(
  input: ApproveEstimateInput
): Promise<ApproveEstimateResult> {
  return prisma.$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<{ id: number }[]>`
      SELECT e.id FROM "SiteMeasure" sm
      JOIN "Estimate" e ON e."siteMeasureId" = sm.id AND e."orgId" = sm."orgId"
      WHERE e."approvalToken" = ${input.token}
      FOR NO KEY UPDATE OF sm, e
    `;
    if (!locked) return "not_found";
    const e = await getEstimateByToken(input.token, tx);
    if (!e || e.id !== locked.id) return "not_found";
    if (e.status === "approved") return "already_approved" as const;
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

    const declineReason = `Superseded — customer approved Estimate #${e.estimateNumber}`;
    // PostgreSQL rechecks the status guard while updating each locked row.
    // RETURNING supplies only changed ids, so concurrent terminal transitions
    // cannot be overwritten or receive a false supersede event.
    const superseded = await tx.estimate.updateManyAndReturn({
      where: {
        orgId: e.orgId,
        siteMeasureId: e.siteMeasureId,
        id: { not: e.id },
        status: { in: [...OPEN_ESTIMATE_STATUSES] },
      },
      data: { status: "declined", declinedAt: new Date(), declineReason },
      select: { id: true },
    });
    if (superseded.length > 0) {
      const siblings = await tx.estimate.findMany({
        where: { orgId: e.orgId, id: { in: superseded.map((row) => row.id) } },
        select: { id: true, ...pricingInputs },
      });
      await tx.estimateEvent.createMany({
        data: siblings.map((sibling) => ({
          estimateId: sibling.id,
          type: "declined",
          source: "system_supersede",
          metadata: {
            pricing: snapshotPricing(fromPrismaEstimate(sibling)),
            supersededByEstimateId: e.id,
            supersededByEstimateNumber: e.estimateNumber,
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
