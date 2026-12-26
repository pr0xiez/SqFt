import { NotFoundError } from "@/lib/api/errors";
import { apiRoute } from "@/lib/api/route";
import { estimateIdParams, estimateUpdateSchema } from "@/lib/estimates/schema";
import { lockedPricing } from "@/lib/estimateView/lockedPricing";
import {
  deleteEstimate,
  estimateHasApprovalToken,
  getEstimate,
  saveEstimate,
} from "@/lib/repositories";

export const GET = apiRoute({ minRole: "lead" }, async ({ orgId, params }) => {
  const { id } = estimateIdParams.parse(params);
  const estimate = await getEstimate(id, orgId);
  if (!estimate) throw new NotFoundError();
  const hasApprovalToken = await estimateHasApprovalToken(id, orgId);
  const frozen = lockedPricing(estimate);
  const { approval: _approval, ...detail } = estimate;
  if (!frozen) return { ...detail, hasApprovalToken };
  return {
    ...detail,
    hasApprovalToken,
    total: frozen.view.total,
    siteMeasure: { ...estimate.siteMeasure, items: frozen.items },
    lineItems: frozen.lineItems,
    markupPct: frozen.markupPct,
    depositPct: frozen.depositPct,
    frozenView: frozen.view,
    estimateEvents: estimate.estimateEvents.map((event) => {
      const metadata = event.metadata;
      if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
        return event;
      const { pricing: _pricing, ...rest } = metadata;
      return { ...event, metadata: rest };
    }),
  };
});

export const PATCH = apiRoute(
  { minRole: "lead", input: estimateUpdateSchema },
  async ({ orgId, input, params }) => {
    const { id } = estimateIdParams.parse(params);
    const estimate = await saveEstimate(id, orgId, input);
    if (!estimate) throw new NotFoundError();
    const hasApprovalToken = await estimateHasApprovalToken(id, orgId);
    return { ...estimate, hasApprovalToken };
  }
);

export const DELETE = apiRoute(
  { minRole: "lead" },
  async ({ orgId, params }) => {
    const { id } = estimateIdParams.parse(params);
    const deleted = await deleteEstimate(id, orgId);
    if (!deleted) throw new NotFoundError();
    return null;
  }
);
