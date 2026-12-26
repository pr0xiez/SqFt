import { ConflictError, NotFoundError } from "@/lib/api/errors";
import { publicRoute } from "@/lib/api/route";
import { isEstimateLocked } from "@/lib/estimateStatus";
import { estimateTokenParams } from "@/lib/estimates/schema";
import { fromPrismaEstimate } from "@/lib/estimateView";
import { snapshotEstimate } from "@/lib/estimateView/snapshot";
import { clientMeta } from "@/lib/http/clientMeta";
import { approveEstimateByToken, getEstimateByToken } from "@/lib/repositories";

export const POST = publicRoute({}, async ({ req, params }) => {
  const { token } = estimateTokenParams.parse(params);
  const estimate = await getEstimateByToken(token);
  if (!estimate) throw new NotFoundError();
  if (isEstimateLocked(estimate.status)) {
    throw new ConflictError(`Estimate already ${estimate.status}`);
  }

  const snap = snapshotEstimate(fromPrismaEstimate(estimate), {
    estimateNumber: estimate.estimateNumber,
    terms: estimate.terms,
    validityDays: estimate.validityDays,
    date: estimate.date,
    customer: estimate.siteMeasure.location.customer
      ? {
          name: estimate.siteMeasure.location.customer.name,
          address: estimate.siteMeasure.location.address,
          email: estimate.siteMeasure.location.customer.email,
          phone: estimate.siteMeasure.location.customer.phone,
        }
      : null,
    org: estimate.org,
  });

  const { ip, userAgent } = clientMeta(req);

  const result = await approveEstimateByToken({
    estimateId: estimate.id,
    ip,
    userAgent,
    snapshot: snap,
  });
  if (result === "not_found") throw new NotFoundError();
  if (result === "already_approved" || result === "declined") {
    throw new ConflictError(
      `Estimate already ${result === "already_approved" ? "approved" : "declined"}`
    );
  }
  return { ok: true };
});
