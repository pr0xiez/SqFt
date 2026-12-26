import { createHash } from "node:crypto";
import { computeEstimateView } from "./compute";
import { foldMarkupIntoLines } from "./markup";
import type { EstimateInput } from "./types";

type ReviewInput = EstimateInput & {
  estimateNumber: number;
  customer: { name: string; address: string | null } | null;
  terms?: string;
  validityDays?: number;
};

/** Bind the review link to the displayed scope, conditions and pricing.
 * Both reads use fromPrismaEstimate. Viewing the page changes status, which
 * must not invalidate the price. This is a precondition, never authorization. */
export function estimatePriceVersion(
  token: string,
  input: ReviewInput,
  view = computeEstimateView(input)
): string {
  const { lineItems, items, markupPct, depositPct } = input;
  // Rooms included lists every room, even when all prices are manual.
  const rooms = items
    .filter((item) => item.type === "room")
    .map(({ id, name, w, l, segments }) => ({ id, name, w, l, segments }));
  return createHash("sha256")
    .update(
      JSON.stringify([
        token,
        input.estimateNumber,
        input.customer?.name,
        input.customer?.address,
        lineItems,
        input.terms,
        input.validityDays,
        rooms,
        markupPct,
        depositPct,
        view,
        foldMarkupIntoLines(view),
      ])
    )
    .digest("base64url");
}
