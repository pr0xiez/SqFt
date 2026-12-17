"use client";

import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { CardLink } from "@/components/ui/CardLink";
import { type ListColumn, ListTable } from "@/components/ui/ListTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CELL_FIGURE, CELL_PRIMARY, CELL_SUB } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import type { SiteMeasure } from "@/lib/hooks/useSiteMeasures";

function formatAge(dateStr: string): { label: string; overdue: boolean } {
  const diff = Math.floor(
    (Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diff === 0) return { label: "Today", overdue: false };
  if (diff === 1) return { label: "1d ago", overdue: false };
  return { label: `${diff}d ago`, overdue: diff > 10 };
}

function getLatestEstimate(est: SiteMeasure) {
  const estimates = est.estimates ?? [];
  if (estimates.length === 0) return null;
  return estimates.reduce((latest, q) =>
    new Date(q.createdAt) > new Date(latest.createdAt) ? q : latest
  );
}

function LatestEstimate({ siteMeasure }: { siteMeasure: SiteMeasure }) {
  const latest = getLatestEstimate(siteMeasure);
  return latest ? (
    <StatusBadge status={latest.status} />
  ) : (
    <span className="text-[14px] text-[var(--muted)]">No estimate yet</span>
  );
}

const COLUMNS: ListColumn<SiteMeasure>[] = [
  {
    id: "number",
    header: "#",
    width: 88,
    cell: (sm) => (
      <span className={cn(CELL_FIGURE, "font-semibold text-[var(--ink-2)]")}>
        #{sm.siteMeasureNumber ?? sm.id}
      </span>
    ),
  },
  {
    id: "customer",
    header: "Customer",
    width: 150,
    grow: true,
    cell: (sm) => (
      <>
        <div className={cn(CELL_PRIMARY, "truncate")}>
          {sm.location?.customer?.name ?? "-"}
        </div>
        {sm.location?.address && (
          <div className={CELL_SUB}>{sm.location.address.split(",")[0]}</div>
        )}
      </>
    ),
  },
  {
    id: "estimate",
    header: "Latest estimate",
    width: 220,
    cell: (sm) => {
      const versions = sm.estimates?.length ?? 0;
      return (
        <div className="flex items-center gap-2">
          <LatestEstimate siteMeasure={sm} />
          {versions > 1 && (
            <span className="text-[14px] text-[var(--muted)] whitespace-nowrap">
              {versions} versions
            </span>
          )}
        </div>
      );
    },
  },
  {
    id: "age",
    header: "Age",
    width: 96,
    align: "right",
    keepWhenFolded: true,
    cell: (sm) => {
      const age = formatAge(sm.createdAt);
      return (
        <span
          className={cn(
            "text-[14px] whitespace-nowrap",
            // a stale measure wants a follow-up: flagged, not an error
            age.overdue
              ? "text-[var(--accent-ink)] font-semibold"
              : "text-[var(--muted)]"
          )}
        >
          {age.label}
        </span>
      );
    },
  },
];

interface Props {
  siteMeasures: SiteMeasure[];
}

export function SiteMeasuresTable({ siteMeasures }: Props) {
  const router = useRouter();

  return (
    <Card
      flush
      title="Recent site measures"
      sub="The last 8 created"
      action={<CardLink href="/site-measures">View all</CardLink>}
    >
      <ListTable
        embedded
        columns={COLUMNS}
        rows={siteMeasures}
        rowKey={(sm) => sm.id}
        onRowClick={(sm) => router.push(`/site-measures/${sm.id}`)}
        foldedMeta={(sm) => <LatestEstimate siteMeasure={sm} />}
        placeholder={
          siteMeasures.length === 0 ? (
            <p className="px-4 md:px-5 py-6 text-[15px] text-[var(--muted)]">
              No site measures yet.
            </p>
          ) : undefined
        }
      />
    </Card>
  );
}
