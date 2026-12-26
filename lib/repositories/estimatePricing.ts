import type { Prisma } from "@/app/generated/prisma/client";
import { fromPrismaEstimate } from "@/lib/estimateView";
import type { EstimateWithPublicView } from "./estimateRepo";

/** Match the document fields used by PublicEstimateView when checking approval. */
export function reviewFromPrisma(
  estimate: Pick<
    EstimateWithPublicView,
    | "estimateNumber"
    | "terms"
    | "validityDays"
    | "siteMeasure"
    | "lineItems"
    | "markupPct"
    | "depositPct"
  >
) {
  const { customer, address } = estimate.siteMeasure.location;
  return {
    ...fromPrismaEstimate(estimate),
    estimateNumber: estimate.estimateNumber,
    terms: estimate.terms,
    validityDays: estimate.validityDays,
    customer: customer
      ? {
          name: customer.name,
          address,
          email: customer.email,
          phone: customer.phone,
        }
      : null,
  };
}

/** Use the same ordered lines and rooms for customer and automatic declines. */
export const pricingInputs = {
  markupPct: true,
  depositPct: true,
  lineItems: { orderBy: { sortOrder: "asc" } },
  siteMeasure: { select: { items: { orderBy: { sortOrder: "asc" } } } },
} as const;

export const pricingDecision = {
  approval: { select: { snapshot: true } },
  estimateEvents: {
    where: { type: { in: ["declined", "superseded"] } },
    orderBy: { createdAt: "desc" },
    take: 1,
    select: {
      id: true,
      type: true,
      createdAt: true,
      source: true,
      metadata: true,
    },
  },
} satisfies Prisma.EstimateSelect;
