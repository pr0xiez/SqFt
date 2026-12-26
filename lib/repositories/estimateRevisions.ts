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

// Keep each invoice on the document that priced it (including on resend).
// Batch the lookup for quick-create, and skip it entirely for ordinary estimates.
export async function priorBilling(
  db: Prisma.TransactionClient,
  orgId: string,
  estimates: Revision[]
) {
  const revisions = estimates.filter(
    (e) => e.status === "approved" && e.revisedFromId != null
  );
  const prior = new Map<number, BilledVersion[]>();
  if (!revisions.length) return prior;
  const rows = await db.estimate.findMany({
    where: {
      orgId,
      siteMeasureId: { in: revisions.map((e) => e.siteMeasureId) },
    },
    select: {
      id: true,
      siteMeasureId: true,
      revisedFromId: true,
      status: true,
      invoices: { where: { orgId }, select: { amount: true, status: true } },
    },
  });
  for (const revision of revisions) {
    prior.set(
      revision.id,
      revisionFamily(revision, rows).filter((e) => e.status === "superseded")
    );
  }
  return prior;
}

export async function includePriorInvoices<T extends Revision & BilledVersion>(
  db: Prisma.TransactionClient,
  orgId: string,
  rows: T[]
) {
  const prior = await priorBilling(db, orgId, rows);
  return rows.map((row) => ({
    ...row,
    invoices: [
      ...row.invoices,
      ...(prior.get(row.id) ?? []).flatMap((version) => version.invoices),
    ],
  }));
}
