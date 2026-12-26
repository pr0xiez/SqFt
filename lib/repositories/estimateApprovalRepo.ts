import type { Prisma } from "@/app/generated/prisma/client";
import { OPEN_ESTIMATE_STATUSES } from "@/lib/estimateStatus";
import { prisma } from "@/lib/prisma";
import { type Revision, revisionFamily } from "./estimateRevisions";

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

/** Serialize approvals on a measure, also taking the row locks used by
 * createInvoice. A racing bill either precedes replacement or sees it. */
export async function approveEstimateByToken(
  input: ApproveEstimateInput
): Promise<ApproveEstimateResult> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      (Revision & { orgId: string; estimateNumber: number })[]
    >`
      SELECT e.id, e."orgId", e."siteMeasureId", e."estimateNumber", e."revisedFromId", e.status
      FROM "Estimate" e JOIN "Estimate" target
        ON e."orgId" = target."orgId" AND e."siteMeasureId" = target."siteMeasureId"
      WHERE target.id = ${input.estimateId}
      ORDER BY e.id FOR UPDATE OF e`;
    const e = rows.find((row) => row.id === input.estimateId);
    if (!e) return "not_found";
    if (e.status === "approved" || e.status === "superseded")
      return "already_approved";
    if (e.status === "declined") return "declined";

    await tx.estimateApproval.create({
      data: {
        estimateId: e.id,
        ip: input.ip ?? APPROVAL_META_FALLBACK,
        userAgent: input.userAgent ?? APPROVAL_META_FALLBACK,
        snapshot: input.snapshot,
      },
    });

    await tx.estimate.updateMany({
      where: {
        id: e.id,
        orgId: e.orgId,
        status: { in: [...OPEN_ESTIMATE_STATUSES] },
      },
      data: { status: "approved", approvedAt: new Date() },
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
      await tx.estimateEvent.createMany({
        data: closed.map(({ id }) => ({
          estimateId: id,
          type: "declined",
          source: "system_supersede",
          metadata,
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
