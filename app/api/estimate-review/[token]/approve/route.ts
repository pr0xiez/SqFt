import { ApiError, ConflictError, NotFoundError } from "@/lib/api/errors";
import { publicRoute } from "@/lib/api/route";
import { estimateTokenParams } from "@/lib/estimates/schema";
import { clientMeta } from "@/lib/http/clientMeta";
import { approveEstimateByToken } from "@/lib/repositories";

export const POST = publicRoute({}, async ({ req, params }) => {
  const { token } = estimateTokenParams.parse(params);
  const priceVersion = req.headers.get("X-Estimate-Version");
  const result = await approveEstimateByToken({
    token,
    priceVersion,
    ...clientMeta(req),
  });
  if (result === "changed") {
    // Older tabs silently refresh on 409. A missing precondition must
    // show the reload prompt in those clients too.
    throw new ApiError({
      status: priceVersion ? 409 : 428,
      code: "ESTIMATE_CHANGED",
      message:
        "This estimate was updated. Reload to review the new price before approving.",
    });
  }
  if (result === "not_found") throw new NotFoundError();
  if (result === "already_approved" || result === "declined") {
    throw new ConflictError(
      `Estimate already ${result === "already_approved" ? "approved" : "declined"}`
    );
  }
  return { ok: true };
});
