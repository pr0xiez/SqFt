import type { Prisma } from "@/app/generated/prisma/client";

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
