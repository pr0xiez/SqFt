import { isEstimateLocked } from "@/lib/estimateStatus";
import { QtyMode } from "@/lib/utils";
import { computeEstimateView } from "./compute";
import { fromPrismaEstimate, type PrismaEstimateForView } from "./fromPrisma";
import {
  estimateViewFromSnapshot,
  parsePricing,
  snapshotLineItemCalcs,
  snapshotRoomItems,
} from "./parseSnapshot";
import type { EstimateInput, EstimateView } from "./types";

export type PricingSource = PrismaEstimateForView & {
  status?: string;
  total?: number | null;
  approval?: { snapshot: unknown } | null;
  estimateEvents?: { metadata: unknown }[];
};

export function decisionSnapshot(
  estimate: Pick<PricingSource, "status" | "approval" | "estimateEvents">
) {
  if (!estimate.status || !isEstimateLocked(estimate.status)) return null;
  const metadata = estimate.estimateEvents?.[0]?.metadata;
  return parsePricing(
    estimate.status === "approved" || estimate.status === "superseded"
      ? estimate.approval?.snapshot
      : metadata && typeof metadata === "object" && "pricing" in metadata
        ? metadata.pricing
        : null
  );
}

/** Read the decision's prices, including per-line quantities and room labels.
 * No approval identity or audit data belongs in the builder payload. */
export function lockedPricing(
  estimate: PricingSource
): (EstimateInput & { view: EstimateView }) | null {
  if (!estimate.status || !isEstimateLocked(estimate.status)) return null;
  const snapshot = decisionSnapshot(estimate);
  if (snapshot)
    return {
      items: snapshotRoomItems(snapshot),
      lineItems: snapshotLineItemCalcs(snapshot),
      markupPct: snapshot.markupPct,
      depositPct: snapshot.depositPct,
      view: estimateViewFromSnapshot(snapshot),
    };

  // A legacy record may lack a snapshot. Immutable manual lines can still
  // explain the stored amount. Never use current rooms to guess old prices.
  const saved = fromPrismaEstimate({ ...estimate, siteMeasure: { items: [] } });
  const view = computeEstimateView(saved);
  if (
    estimate.total == null ||
    (view.total === estimate.total && !view.hasUnresolvedLines)
  ) {
    return { ...saved, view };
  }

  // The old breakdown is unavailable. Keep the recorded contract amount
  // together so proration cannot assign it to a surviving manual line.
  const input: EstimateInput = {
    items: [],
    markupPct: 0,
    depositPct: estimate.depositPct,
    lineItems: [
      {
        id: 0,
        name: "Estimate",
        qtyMode: QtyMode.Manual,
        qty: 1,
        rate: estimate.total,
        unitLabel: "job",
        linkedRoomIds: [],
        wastePct: 0,
      },
    ],
  };
  return { ...input, view: computeEstimateView(input) };
}
