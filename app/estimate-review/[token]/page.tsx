import { notFound } from "next/navigation";
import {
  type PublicEstimate,
  PublicEstimateView,
} from "@/components/estimates/PublicEstimateView";
import { isEstimateLocked } from "@/lib/estimateStatus";
import { fromPrismaEstimate } from "@/lib/estimateView";
import {
  estimateViewFromSnapshot,
  parseEstimateSnapshot,
  snapshotLineItemCalcs,
  snapshotRoomItems,
} from "@/lib/estimateView/parseSnapshot";
import { logError } from "@/lib/logger";
import { getEstimateByToken, markEstimateViewed } from "@/lib/repositories";
import { isValidTokenShape, trackPublicView } from "@/lib/tokens";

export const metadata = {
  title: "Estimate",
  // Public token URLs must not be indexed.
  robots: { index: false, follow: false },
};

interface Props {
  params: Promise<{ token: string }>;
}

export default async function PublicEstimatePage({ params }: Props) {
  const { token } = await params;

  // Reject any token shape that couldn't have been issued, before hitting the DB.
  if (!token || !isValidTokenShape(token)) notFound();

  const estimate = await getEstimateByToken(token);
  if (!estimate) notFound();

  await trackPublicView(
    !isEstimateLocked(estimate.status),
    (meta) => markEstimateViewed(estimate.id, estimate.orgId, meta),
    { type: "estimate", id: estimate.id }
  );

  // An approved estimate renders from the approval snapshot — the frozen
  // record of what the customer signed — not from the live rows, whose
  // computed view can still drift (the underlying site measure stays
  // editable after approval, and the area/markup math can change between
  // releases). A snapshot that fails validation falls back to the live
  // render rather than crashing the customer-facing page.
  const snap =
    estimate.status === "approved" && estimate.approval
      ? parseEstimateSnapshot(estimate.approval.snapshot)
      : null;
  if (estimate.status === "approved" && estimate.approval && snap === null) {
    logError({
      path: "/estimate-review",
      errorMessage: `approval snapshot for estimate ${estimate.id} failed validation; rendering live data`,
    });
  }

  // Choose the whole document once. Missing fields on historical approvals
  // must stay absent even if the live estimate now has a value.
  const source = snap ?? estimate;
  const customer = snap
    ? snap.customer
    : estimate.siteMeasure.location.customer;
  const input = snap
    ? { items: snapshotRoomItems(snap), lineItems: snapshotLineItemCalcs(snap) }
    : fromPrismaEstimate(estimate);

  const view: PublicEstimate = {
    id: estimate.id,
    estimateNumber: source.estimateNumber,
    status: estimate.status as PublicEstimate["status"],
    date: source.date,
    terms: source.terms,
    validityDays: source.validityDays,
    markupPct: source.markupPct,
    depositPct: source.depositPct,
    siteMeasure: {
      id: estimate.siteMeasure.id,
      siteMeasureNumber: estimate.siteMeasure.siteMeasureNumber,
    },
    customer: customer
      ? {
          name: customer.name ?? "",
          address: snap
            ? (snap.customer?.address ?? null)
            : estimate.siteMeasure.location.address,
          email: customer.email ?? null,
        }
      : null,
    // Only room geometry and names belong on the customer document.
    items: input.items
      .filter((item) => item.type === "room")
      .map(({ id, type, name, shape, w, l, segments }) => ({
        id,
        type,
        name,
        shape,
        w,
        l,
        segments,
      })),
    lineItems: input.lineItems,
    org: {
      name: source.org.name,
      phone: source.org.phone ?? null,
      address: source.org.address ?? null,
      licenseNumber: source.org.licenseNumber ?? null,
      logo: source.org.logo ?? null,
      ownerEmail: estimate.org.users[0]?.email ?? null,
      // Live, not from the approval snapshot: it's presentation, not terms.
      brandColor: estimate.org.brandColor,
    },
    sentAt: estimate.sentAt,
    viewedAt: estimate.viewedAt,
    approvedAt: estimate.approvedAt,
    declinedAt: estimate.declinedAt,
    declineReason: estimate.declineReason,
  };

  return (
    <PublicEstimateView
      estimate={view}
      token={token}
      frozenView={snap ? estimateViewFromSnapshot(snap) : undefined}
    />
  );
}
