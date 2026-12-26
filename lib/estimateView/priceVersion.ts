import { createHash } from "node:crypto";
import { computeEstimateView } from "./compute";
import { foldMarkupIntoLines } from "./markup";
import type { EstimateInput } from "./types";

type ReviewInput = EstimateInput & {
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
  const linked = new Set(lineItems.flatMap((line) => line.linkedRoomIds));
  const rooms = items
    .filter((item) => item.type === "room" && linked.has(item.id))
    .map(({ id, w, l, segments }) => ({ id, w, l, segments }));
  return createHash("sha256")
    .update(
      JSON.stringify([
        token,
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
