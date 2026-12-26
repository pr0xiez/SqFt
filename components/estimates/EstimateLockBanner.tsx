import { CheckCircleIcon, XCircleIcon } from "@/components/ui/icons";
import type { LockedEstimateStatus } from "@/lib/estimateStatus";

interface Props {
  status: LockedEstimateStatus;
  approvedAt?: Date | string | null;
  declinedAt?: Date | string | null;
  declineReason?: string | null;
  declineSource?: string | null; // "customer" | "system_supersede" | null
  supersededByEstimateNumber?: number | null;
}

export function EstimateLockBanner({
  status,
  approvedAt,
  declinedAt,
  declineReason,
  declineSource,
  supersededByEstimateNumber,
}: Props) {
  if (status === "superseded") {
    return (
      <div className="mb-6 rounded-[var(--r-in)] bg-[var(--surface-2)] px-4 py-3.5 text-[var(--ink-2)]">
        <strong className="font-semibold">
          Superseded
          {supersededByEstimateNumber
            ? ` by Estimate #${supersededByEstimateNumber}`
            : ""}
          .
        </strong>{" "}
        Use the latest approved revision for scheduling and invoices.
      </div>
    );
  }
  if (status === "approved") {
    const date = approvedAt
      ? new Date(approvedAt).toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        })
      : "";
    return (
      <div className="mb-6 flex items-start gap-3 px-4 py-3.5 rounded-[var(--r-in)] bg-[var(--ok-wash)] border border-[color-mix(in_oklab,var(--ok)_30%,transparent)]">
        <CheckCircleIcon
          aria-hidden="true"
          weight="fill"
          className="size-[22px] shrink-0 mt-px text-[var(--ok)]"
        />
        <div className="flex-1 min-w-0">
          <div className="text-[15px] leading-[22px] font-semibold text-[var(--ok)]">
            Approved{date ? ` on ${date}` : ""}
          </div>
          <div className="mt-0.5 text-[14px] leading-5 text-[var(--ink-2)]">
            This estimate is locked. Use Revise to make changes.
          </div>
        </div>
      </div>
    );
  }

  const date = declinedAt
    ? new Date(declinedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "";
  const isSuperseded = declineSource === "system_supersede";
  const heading = isSuperseded
    ? `Auto-declined${
        supersededByEstimateNumber
          ? ` when Estimate #${supersededByEstimateNumber} was approved`
          : ""
      }`
    : `Declined by customer${date ? ` on ${date}` : ""}`;

  return (
    <div className="mb-6 px-4 py-3.5 rounded-[var(--r-in)] bg-[var(--bad-wash)] border border-[color-mix(in_oklab,var(--bad)_30%,transparent)]">
      <div className="flex items-start gap-3">
        <XCircleIcon
          aria-hidden="true"
          weight="fill"
          className="size-[22px] shrink-0 text-[var(--bad)]"
        />
        <div className="flex-1 min-w-0">
          <div className="text-[15px] leading-[22px] font-semibold text-[var(--bad)]">
            {heading}
          </div>
          <div className="mt-0.5 text-[14px] leading-5 text-[var(--ink-2)]">
            This estimate is locked. Use Revise to send a new version.
          </div>
        </div>
      </div>
      {!isSuperseded && declineReason ? (
        <div className="mt-2.5 pl-[34px] text-[15px] italic text-[var(--ink)]">
          "{declineReason}"
        </div>
      ) : null}
    </div>
  );
}
