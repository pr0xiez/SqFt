import { listApprovedEstimatesForRevenue } from "@/lib/repositories/estimateRepo";

export { approvedRevenueSelect } from "@/lib/repositories/approvedRevenueSelect";

export interface ApprovedRevenueRow {
  approvedAt: Date | null;
  total: number;
}

/** Shared by the KPI and weekly revenue buckets. An estimate without
 * priced lines has a null stored total and contributes no revenue. */
export async function getApprovedEstimateRevenueRows(
  orgId: string,
  range: { gte: Date; lte?: Date }
): Promise<ApprovedRevenueRow[]> {
  const rows = await listApprovedEstimatesForRevenue(orgId, range);

  return rows.map((q) => ({
    approvedAt: q.approvedAt,
    total: q.total ?? 0,
  }));
}

/** Approved estimates from `monthStart` through now (month-to-date). */
export function getMtdApprovedEstimates(
  orgId: string,
  monthStart: Date
): Promise<ApprovedRevenueRow[]> {
  return getApprovedEstimateRevenueRows(orgId, { gte: monthStart });
}
