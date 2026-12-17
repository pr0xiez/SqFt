"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LoadingLine } from "@/components/ui/EmptyState";
import {
  CalendarCheckIcon,
  CheckCircleIcon,
  CurrencyDollarIcon,
  EyeIcon,
  FileTextIcon,
  type Icon,
  PaperPlaneTiltIcon,
  ProhibitIcon,
  ReceiptIcon,
  RulerIcon,
  UserPlusIcon,
  WarningCircleIcon,
  XCircleIcon,
} from "@/components/ui/icons";
import {
  type StatusTone,
  statusTone,
  TONE_TEXT,
} from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";
import type {
  TimelineEntry,
  TimelineKind,
  TimelineTone,
} from "@/lib/customers/activity";
import { fmtDollar } from "@/lib/utils";

const KIND_ICONS: Record<TimelineKind, Icon> = {
  customer: UserPlusIcon,
  siteMeasure: RulerIcon,
  drafted: FileTextIcon,
  sent: PaperPlaneTiltIcon,
  viewed: EyeIcon,
  approved: CheckCircleIcon,
  declined: XCircleIcon,
  closed: ProhibitIcon,
  invoice: ReceiptIcon,
  voided: ProhibitIcon,
  paymentFailed: WarningCircleIcon,
  payment: CurrencyDollarIcon,
  event: CalendarCheckIcon,
};

const TIMELINE_TONE: Record<TimelineTone, StatusTone> = {
  default: "neutral",
  info: "info",
  ok: "ok",
  warn: "pending",
  bad: "bad",
};

/** Milestones that are a document status take that status's tone, so the
 *  icon reads like the badge (sent and viewed are blueprint, not amber). */
const STATUS_KINDS: Partial<Record<TimelineKind, string>> = {
  sent: "sent",
  viewed: "viewed",
  approved: "approved",
  declined: "declined",
};

function entryTone(e: TimelineEntry): StatusTone {
  const status = STATUS_KINDS[e.kind];
  return status ? statusTone(status) : TIMELINE_TONE[e.tone];
}

/** How many entries show before "Show all". */
const COLLAPSED = 8;

function fmtWhen(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "-";
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/**
 * Everything that has happened with the customer, newest first: intake, site
 * measures, estimate and invoice milestones, payments and past visits. Each
 * entry links to the record it's about.
 */
export function CustomerTimeline({
  entries,
  loading,
}: {
  entries: TimelineEntry[] | undefined;
  loading: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const all = entries ?? [];
  const shown = showAll ? all : all.slice(0, COLLAPSED);

  return (
    <Card flush title="Activity" className="overflow-hidden">
      {loading && !entries ? (
        <div className="px-4 md:px-5 pb-5">
          <LoadingLine />
        </div>
      ) : (
        <>
          <ol>
            {shown.map((e) => {
              const KindIcon = KIND_ICONS[e.kind];
              const body = (
                <>
                  <span
                    className={cn(
                      "size-7 shrink-0 rounded-[var(--r-in)] bg-[var(--surface-2)] flex items-center justify-center",
                      TONE_TEXT[entryTone(e)]
                    )}
                  >
                    <KindIcon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="flex-1 min-w-0 pt-1">
                    <span className="block text-[14px] leading-5 font-medium text-[var(--ink)]">
                      {e.title}
                    </span>
                    {e.detail ? (
                      <span className="block mt-0.5 text-[13px] leading-[18px] text-[var(--muted)] break-words">
                        {e.detail}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 pt-1 text-right">
                    {e.amount != null ? (
                      <span className="block type-figure text-[14px] leading-5 text-[var(--ink)]">
                        {fmtDollar(e.amount)}
                      </span>
                    ) : null}
                    <span className="block text-[13px] leading-5 whitespace-nowrap text-[var(--muted)]">
                      {fmtWhen(e.at)}
                    </span>
                  </span>
                </>
              );
              const rowClass =
                "flex items-start gap-3 px-4 md:px-5 py-3 no-underline";
              return (
                <li key={e.id} className="border-t border-[var(--line)]">
                  {e.href ? (
                    <Link
                      href={e.href}
                      className={cn(
                        rowClass,
                        "transition-colors duration-[160ms] hover:bg-[var(--hover)]"
                      )}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className={rowClass}>{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
          {all.length > COLLAPSED ? (
            <div className="border-t border-[var(--line)] px-3 py-2">
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={showAll}
                onClick={() => setShowAll((v) => !v)}
              >
                {showAll ? "Show less" : `Show all ${all.length}`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}
