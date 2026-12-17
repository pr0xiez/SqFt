"use client";

import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { CaretRightIcon } from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { SiteMeasureEstimateSummary } from "@/lib/hooks/useSiteMeasures";

interface Props {
  estimates: SiteMeasureEstimateSummary[];
}

export function SiteMeasureEstimatesCard({ estimates }: Props) {
  return (
    <Card
      flush
      title={
        <>
          Estimates for this site measure{" "}
          <span className="type-figure text-[15px] font-medium text-[var(--muted)]">
            ({estimates.length})
          </span>
        </>
      }
    >
      {estimates.length === 0 ? (
        <p className="px-4 md:px-5 pb-4 md:pb-5 text-[15px] text-[var(--muted)]">
          No estimates yet. Create one to start pricing.
        </p>
      ) : (
        <ul>
          {estimates.map((q) => (
            <li key={q.id} className="border-t border-[var(--line)]">
              <Link
                href={`/estimates/${q.id}`}
                className="group flex items-center gap-3 px-4 md:px-5 min-h-[52px] py-2 no-underline text-[var(--ink)] transition-colors duration-[160ms] ease-[var(--ease)] hover:bg-[var(--hover)]"
              >
                <span className="type-figure text-[14px] font-semibold w-14 shrink-0">
                  #{q.estimateNumber}
                </span>
                <span className="text-[14px] text-[var(--muted)] flex-1 min-w-0">
                  <span className="type-figure">{q._count.lineItems}</span> line
                  item
                  {q._count.lineItems === 1 ? "" : "s"}
                </span>
                <StatusBadge status={q.status} />
                <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--muted)] group-hover:text-[var(--ink)]">
                  <span className="hidden sm:inline">Open</span>
                  <CaretRightIcon
                    aria-hidden="true"
                    className="size-[14px] transition-transform duration-300 ease-[var(--ease)] group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
