import type { Prisma } from "@/app/generated/prisma/client";

type BilledVersion = {
  id: number;
  invoices: { amount: number; status: string }[];
};

export interface Revision {
  id: number;
  siteMeasureId: number;
  revisedFromId: number | null;
  status: string;
}

// A declined revision can itself be revised. Follow the whole family, including
// forks, but never join independent jobs that happen to share a site measure.
export function revisionFamily<T extends Revision>(
  target: Revision,
  rows: T[]
) {
  const siblings = rows.filter(
    (row) => row.siteMeasureId === target.siteMeasureId
  );
  const byId = new Map(siblings.map((row) => [row.id, row]));
  function root(row: Revision) {
    const seen = new Set<number>();
    while (row.revisedFromId != null && !seen.has(row.id)) {
      seen.add(row.id);
      const parent = byId.get(row.revisedFromId);
      if (!parent) break;
      row = parent;
    }
    return row.id;
  }
  const familyId = root(target);
  return siblings.filter((row) => root(row) === familyId);
}

type BillingEstimate = Revision & { revisedBy?: { id: number }[] };
type RevisionBilling = { replaced: boolean; prior: BilledVersion[] };

// Keep each invoice on the document that priced it (including on resend).
// Batch the lookup for quick-create, and skip it entirely for ordinary estimates.
export async function revisionBilling(
  db: Prisma.TransactionClient,
  orgId: string,
  estimates: BillingEstimate[]
) {
  const revisions = estimates.filter(
    (e) =>
      (e.status === "approved" && e.revisedFromId != null) ||
      e.revisedBy?.length
  );
  const billing = new Map<number, RevisionBilling>();
  if (!revisions.length) return billing;
  const rows = await db.estimate.findMany({
    where: {
      orgId,
      siteMeasureId: { in: revisions.map((e) => e.siteMeasureId) },
    },
    orderBy: [{ approvedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      siteMeasureId: true,
      revisedFromId: true,
      status: true,
      invoices: { where: { orgId }, select: { amount: true, status: true } },
    },
  });
  for (const revision of revisions) {
    // Declined originals retain their history. Approval of a descendant
    // transfers billing even if the original never had an approval to replace.
    const family = revisionFamily(revision, rows);
    const active = family.find(
      (e) => e.status === "approved" && e.revisedFromId != null
    );
    if (!active) continue;
    billing.set(revision.id, {
      replaced: active.id !== revision.id,
      prior:
        active.id === revision.id
          ? family.filter((e) => e.id !== active.id)
          : [],
    });
  }
  return billing;
}

export async function includePriorInvoices<
  T extends BillingEstimate & BilledVersion,
>(db: Prisma.TransactionClient, orgId: string, rows: T[]) {
  const billing = await revisionBilling(db, orgId, rows);
  return rows.map((row) => ({
    ...row,
    hasApprovedRevision: billing.get(row.id)?.replaced ?? false,
    invoices: [
      ...row.invoices,
      ...(billing.get(row.id)?.prior ?? []).flatMap(
        (version) => version.invoices
      ),
    ],
  }));
}
