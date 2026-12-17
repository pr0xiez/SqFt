"use client";

import { WarningCircleIcon } from "@/components/ui/icons";
import { Stat } from "@/components/ui/Stat";
import { cn } from "@/lib/cn";
import type { CustomerMoneySummary } from "@/lib/customers/activity";
import { relativeTime } from "@/lib/estimateStatus";
import { fmtBig, fmtDollar, formatShortDate } from "@/lib/utils";

/**
 * Four figures in one card, divided by hairlines (like the dashboard KPI
 * strip); folds to a 2-column grid on phones. The estimate figures come with
 * the customer; the balance waits for their invoices (`moneyReady`).
 */

// Stat figures grow with the room they have: 24 in the phone's 2-column
// grid, 28 once the four sit in a row, 32 at full desktop width.
const VALUE_SIZE =
  "@[680px]:text-[28px] @[920px]:text-[32px] @[920px]:leading-9";
export function CustomerStatStrip({
  summary: s,
  moneyReady,
  lastActivity,
}: {
  summary: CustomerMoneySummary;
  moneyReady: boolean;
  lastActivity: string | null;
}) {
  const approvedSub =
    [
      s.approvedValue > 0 ? `${fmtBig(s.approvedValue)} won` : null,
      s.declinedCount > 0 ? `${s.declinedCount} declined` : null,
    ]
      .filter(Boolean)
      .join(", ") || undefined;

  const cells = [
    {
      label: "Open estimates",
      value: s.openCount,
      sub:
        s.openValue > 0
          ? `${fmtBig(s.openValue)} awaiting reply`
          : s.openCount > 0
            ? "Awaiting reply"
            : "Nothing pending",
      tone: s.openCount > 0 ? "text-[var(--warn)]" : "text-[var(--muted)]",
    },
    {
      label: "Approved",
      value: s.approvedCount,
      sub: approvedSub,
      tone: s.approvedCount > 0 ? "text-[var(--ok)]" : "text-[var(--muted)]",
    },
    {
      label: "Balance due",
      value: moneyReady ? fmtDollar(s.balanceDue) : "-",
      sub: !moneyReady ? undefined : s.overdueCount > 0 ? (
        <span className="inline-flex items-center gap-1 font-medium text-[var(--bad)]">
          <WarningCircleIcon
            aria-hidden="true"
            weight="bold"
            className="size-3.5 shrink-0"
          />
          {s.overdueCount} overdue
        </span>
      ) : s.invoiced > 0 ? (
        `${fmtBig(s.paid)} of ${fmtBig(s.invoiced)} paid`
      ) : (
        "Nothing invoiced yet"
      ),
      tone: !moneyReady
        ? "text-[var(--muted)]"
        : s.overdueCount > 0
          ? "text-[var(--bad)]"
          : s.balanceDue > 0
            ? "text-[var(--ink)]"
            : "text-[var(--muted)]",
    },
    {
      label: "Last activity",
      value: lastActivity ? relativeTime(lastActivity) : "-",
      sub: lastActivity ? formatShortDate(lastActivity) : undefined,
      tone: "text-[var(--ink)]",
    },
  ];

  return (
    <div data-testid="customer-stats" className="@container mb-6">
      <div className="card grid grid-cols-2 @[680px]:grid-cols-4 overflow-hidden">
        {cells.map((cell, i) => (
          <div
            key={cell.label}
            className={cn(
              "p-4 @[680px]:px-6 @[680px]:py-5 border-[var(--line)]",
              // hairlines between cells: 2 columns on phones, 4 when there's room
              i % 2 === 0 && "border-r",
              i === 1 && "@[680px]:border-r",
              i >= 2 && "border-t @[680px]:border-t-0"
            )}
          >
            <Stat
              label={cell.label}
              value={cell.value}
              size="md"
              valueClassName={cn(VALUE_SIZE, cell.tone)}
              sub={cell.sub}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
