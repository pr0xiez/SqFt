import { BrandMark } from "@/components/ui/BrandMark";
import { brandStyleSheet, brandTokens } from "@/lib/brand/brandTokens";
import { type EstimateStatus, isEstimateLocked } from "@/lib/estimateStatus";
import {
  computeEstimateView,
  type EstimateView,
  foldMarkupIntoLines,
} from "@/lib/estimateView";
import type {
  RoomItem as _RoomItem,
  LineItemCalc,
  RoomItem,
} from "@/lib/utils";
import { Letterhead } from "./public-estimate/Letterhead";
import { LineItemsTable } from "./public-estimate/LineItemsTable";
import { PartiesBlock } from "./public-estimate/PartiesBlock";
import { PublicEstimateAcceptBlockWithDecline } from "./public-estimate/PublicEstimateAcceptBlockWithDecline";
import { PublicEstimateHeader } from "./public-estimate/PublicEstimateHeader";
import { PublicEstimateStatusBar } from "./public-estimate/PublicEstimateStatusBar";
import { RoomsList } from "./public-estimate/RoomsList";
import { TotalsBlock } from "./public-estimate/TotalsBlock";

export interface PublicEstimate {
  id: number;
  estimateNumber: number;
  terms?: string;
  validityDays?: number;
  status: EstimateStatus;
  date: string | Date;
  markupPct: number;
  depositPct: number;
  siteMeasure: { id: number; siteMeasureNumber: number | null };
  customer: {
    name: string;
    address: string | null;
    email: string | null;
  } | null;
  items: _RoomItem[];
  lineItems: LineItemCalc[];
  org: {
    name: string;
    phone: string | null;
    address: string | null;
    licenseNumber: string | null;
    logo: string | null;
    ownerEmail: string | null;
    /** `Organization.brandColor`, read live. Missing or invalid: neutral. */
    brandColor?: string | null;
  };
  sentAt?: Date | string | null;
  viewedAt?: Date | string | null;
  approvedAt?: Date | string | null;
  declinedAt?: Date | string | null;
  declineReason?: string | null;
}

interface Props {
  estimate: PublicEstimate;
  token: string;
  /** Frozen view (per-line qty/subtotal + signed totals) reconstructed from
   *  the approval snapshot. When present, rendering uses these stored numbers
   *  instead of recomputing from `estimate.lineItems`, so an approved
   *  document can never drift from what the customer signed. */
  frozenView?: EstimateView;
}

export function PublicEstimateView({ estimate, token, frozenView }: Props) {
  const rooms = estimate.items.filter((i): i is RoomItem => i.type === "room");
  const view =
    frozenView ??
    computeEstimateView({
      lineItems: estimate.lineItems,
      items: estimate.items,
      markupPct: estimate.markupPct,
      depositPct: estimate.depositPct,
    });
  const { total, deposit } = view;
  const foldedLineAmounts = foldMarkupIntoLines(view);

  return (
    <div
      data-brand-root=""
      className="min-h-dvh bg-[var(--bg)] text-[var(--ink)] px-4 pt-5 pb-16 sm:px-8 sm:pt-12 print:p-0 print:bg-transparent"
    >
      <style>{brandStyleSheet(brandTokens(estimate.org.brandColor))}</style>
      <div className="max-w-[760px] mx-auto">
        <PublicEstimateHeader org={estimate.org}>
          <PublicEstimateStatusBar
            status={estimate.status}
            sentAt={estimate.sentAt}
            approvedAt={estimate.approvedAt}
            declinedAt={estimate.declinedAt}
          />
        </PublicEstimateHeader>
        <article>
          <Letterhead
            estimateNumber={estimate.estimateNumber}
            date={estimate.date}
            org={estimate.org}
          />
          <PartiesBlock customer={estimate.customer} />
          <RoomsList rooms={rooms} />
          <LineItemsTable
            lineItems={estimate.lineItems}
            subtotals={
              new Map(
                view.lines.map((l, idx) => [l.id, foldedLineAmounts[idx]])
              )
            }
          />
          <TotalsBlock
            total={total}
            deposit={deposit}
            depositPct={estimate.depositPct}
          />
          {estimate.validityDays != null && (
            <p className="mt-2 text-[15px] leading-[22px] text-[var(--ink-2)]">
              Valid {estimate.validityDays}{" "}
              {estimate.validityDays === 1 ? "day" : "days"}
            </p>
          )}
          {estimate.terms?.trim() && (
            <section className="mt-6">
              <h2 className="type-heading">Terms</h2>
              <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-[16px] leading-6 text-[var(--ink-2)]">
                {estimate.terms}
              </p>
            </section>
          )}
          {isEstimateLocked(estimate.status) ? null : (
            <PublicEstimateAcceptBlockWithDecline token={token} />
          )}
          {estimate.status === "declined" && (
            <section className="mt-8 pt-6 border-t border-[var(--line)]">
              <p className="text-[16px] leading-6 text-[var(--ink-2)]">
                This estimate was declined on{" "}
                {new Date(
                  estimate.declinedAt ?? Date.now()
                ).toLocaleDateString()}
                .
              </p>
              {estimate.declineReason ? (
                <p className="mt-2 italic text-[var(--muted)] text-[15px] leading-[22px]">
                  "{estimate.declineReason}"
                </p>
              ) : null}
              {(estimate.org.phone || estimate.org.ownerEmail) && (
                <div className="mt-5 text-[15px] leading-[22px] text-[var(--ink-2)]">
                  Changed your mind or have questions? Contact{" "}
                  <span className="font-semibold text-[var(--ink)]">
                    {estimate.org.name}
                  </span>
                  :
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    {estimate.org.phone && (
                      <span className="type-figure text-[var(--ink)]">
                        {estimate.org.phone}
                      </span>
                    )}
                    {estimate.org.phone && estimate.org.ownerEmail && (
                      <span aria-hidden="true" className="text-[var(--muted)]">
                        ·
                      </span>
                    )}
                    {estimate.org.ownerEmail && (
                      <a
                        href={`mailto:${estimate.org.ownerEmail}`}
                        className="text-[var(--brand-ink)] underline underline-offset-[3px] break-all"
                      >
                        {estimate.org.ownerEmail}
                      </a>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}
        </article>
        {/* SqFt stays a quiet footer mark, in neutral, on the contractor's page. */}
        <footer className="mt-10 [--accent:var(--muted)] [--ink:var(--muted)] print:hidden">
          <BrandMark size="sm" />
        </footer>
      </div>
    </div>
  );
}
