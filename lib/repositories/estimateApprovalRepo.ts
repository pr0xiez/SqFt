import type { Prisma } from "@/app/generated/prisma/client";
import { OPEN_ESTIMATE_STATUSES } from "@/lib/estimateStatus";
import { fromPrismaEstimate } from "@/lib/estimateView/fromPrisma";
import { parsePricing } from "@/lib/estimateView/parseSnapshot";
import { snapshotPricing } from "@/lib/estimateView/snapshot";
import { prisma } from "@/lib/prisma";
import { pricingInputs } from "./estimatePricing";

/**
 * Stored in EstimateApproval.ip/userAgent (NOT NULL) when client metadata is
 * absent. EstimateEvent keeps a real null. Drop this once those columns are
 * made nullable in a migration.
 */
export const APPROVAL_META_FALLBACK = "unknown";

export interface ApproveEstimateInput {
  estimateId: number;
  // Client metadata is nullable (see lib/http/clientMeta.ts) to match the
  // nullable EstimateEvent.ip/userAgent columns. EstimateApproval.ip/
  // userAgent are NOT NULL, so a missing value is coerced to a fallback
  // string only at that write below — the EstimateEvent write keeps the
  // real null so approve/decline log identically when metadata is absent.
  ip: string | null;
  userAgent: string | null;
  snapshot: Prisma.InputJsonValue;
}

export type ApproveEstimateResult =
  | "ok"
  | "already_approved"
  | "declined"
  | "not_found";

/**
 * Atomically record a one-click customer approval: write the EstimateApproval
 * row, flip Estimate.status to "approved", append an "approved" EstimateEvent,
 * and supersede (auto-decline) any open sibling estimates on the same site
 * measure. Concurrent calls for the same estimate fail at the
 * EstimateApproval.estimateId @unique constraint and return "already_approved".
 */
export async function approveEstimateByToken(
  input: ApproveEstimateInput
): Promise<ApproveEstimateResult> {
  return prisma.$transaction(async (tx) => {
    const e = await tx.estimate.findFirst({
      where: { id: input.estimateId },
      select: {
        id: true,
        status: true,
        siteMeasureId: true,
        orgId: true,
        estimateNumber: true,
      },
    });
    if (!e) return "not_found" as const;
    if (e.status === "approved") return "already_approved" as const;
    if (e.status === "declined") return "declined" as const;

    try {
      await tx.estimateApproval.create({
        data: {
          estimateId: input.estimateId,
          // NOT NULL columns (changing them needs a migration): the one
          // place a missing value becomes a sentinel; see the constant.
          ip: input.ip ?? APPROVAL_META_FALLBACK,
          userAgent: input.userAgent ?? APPROVAL_META_FALLBACK,
          snapshot: input.snapshot,
        },
      });
    } catch (err) {
      // EstimateApproval.estimateId is @unique, so a concurrent double-approval
      // races to insert and one loses with P2002. Match on the stable error
      // code, not the human-readable message.
      if (
        typeof err === "object" &&
        err !== null &&
        (err as { code?: string }).code === "P2002"
      ) {
        return "already_approved" as const;
      }
      throw err;
    }

    // Lists and booked revenue read the same amount as the signed document.
    const pricing = parsePricing(input.snapshot);
    await tx.estimate.updateMany({
      where: {
        id: input.estimateId,
        status: { in: [...OPEN_ESTIMATE_STATUSES] },
      },
      data: {
        status: "approved",
        approvedAt: new Date(),
        total: pricing
          ? pricing.lineItems.length
            ? pricing.totals.total
            : null
          : undefined,
      },
    });

    await tx.estimateEvent.create({
      data: {
        estimateId: input.estimateId,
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
        siteMeasureId: e.siteMeasureId,
        orgId: e.orgId,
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
