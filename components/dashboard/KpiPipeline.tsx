import { Stat } from "@/components/ui/Stat";
import type { DashboardKpis } from "@/lib/hooks/useDashboardKPIs";

/** `attention`: a count worth acting on (expiring soon), not a change. */
type Trend = "up" | "down" | "flat" | "attention";

interface KpiCell {
  label: string;
  value: string;
  delta: string;
  trend: Trend;
}

function formatRevenue(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

function formatDelta(n: number, unit = " vs last week"): string {
  if (n > 0) return `+${n}${unit}`;
  if (n < 0) return `${n}${unit}`.replace("-", "−");
  return "Same as last week";
}

function trendOf(n: number): Trend {
  return n > 0 ? "up" : n < 0 ? "down" : "flat";
}

function buildCells(kpis: DashboardKpis): KpiCell[] {
  return [
    {
      label: "Site measures",
      value: String(kpis.estimatesTotal),
      delta: formatDelta(kpis.estimatesDelta),
      trend: trendOf(kpis.estimatesDelta),
    },
    {
      label: "Estimates sent",
      value: String(kpis.estimatesSentTotal),
      delta: formatDelta(kpis.estimatesSentDelta),
      trend: trendOf(kpis.estimatesSentDelta),
    },
    {
      label: "Awaiting signature",
      value: String(kpis.awaitingSignature),
      delta:
        kpis.expiringSoonCount > 0
          ? `${kpis.expiringSoonCount} expiring soon`
          : "None expiring soon",
      trend: kpis.expiringSoonCount > 0 ? "attention" : "flat",
    },
    {
      label: "Win rate, 30 days",
      value: `${kpis.winRate30d}%`,
      delta:
        kpis.winRateDelta === 0
          ? "Same as last week"
          : formatDelta(kpis.winRateDelta, " pts"),
      trend: trendOf(kpis.winRateDelta),
    },
    {
      label: "Booked this month",
      value: formatRevenue(kpis.bookedRevenueMtd),
      delta:
        kpis.bookedRevenueDelta === 0
          ? "Same as last week"
          : kpis.bookedRevenueDelta > 0
            ? `+${formatRevenue(kpis.bookedRevenueDelta)} vs last week`
            : `−${formatRevenue(Math.abs(kpis.bookedRevenueDelta))} vs last week`,
      trend: trendOf(kpis.bookedRevenueDelta),
    },
  ];
}

const trendColor: Record<Trend, string> = {
  up: "text-[var(--ok)]",
  down: "text-[var(--ink-2)]",
  flat: "text-[var(--muted)]",
  attention: "text-[var(--accent-ink)]",
};

interface Props {
  kpis: DashboardKpis;
}

/**
 * The KPI strip. On phones each figure is its own card, two per row with the
 * last one full width; when the container has room the five figures share
 * one card, divided by hairlines.
 */
export function KpiPipeline({ kpis }: Props) {
  const cells = buildCells(kpis);

  return (
    <div className="@container mb-6">
      <div
        className={[
          "grid grid-cols-2 gap-3",
          "@[700px]:grid-cols-5 @[700px]:gap-0 @[700px]:overflow-hidden",
          "@[700px]:bg-[var(--surface)] @[700px]:rounded-[var(--r-card)]",
          "@[700px]:border @[700px]:border-[var(--card-border)] @[700px]:shadow-[var(--shadow-sm)]",
        ].join(" ")}
      >
        {cells.map((cell, i) => {
          const isLast = i === cells.length - 1;
          return (
            <div
              key={cell.label}
              className={[
                "card p-4 min-w-0",
                "@[700px]:rounded-none @[700px]:shadow-none @[700px]:bg-transparent",
                "@[700px]:px-6 @[700px]:py-5 @[700px]:border-y-0 @[700px]:border-l-0",
                isLast
                  ? "col-span-2 @[700px]:col-span-1 @[700px]:border-r-0"
                  : "@[700px]:border-r @[700px]:border-[var(--line)]",
              ].join(" ")}
            >
              <Stat
                label={cell.label}
                value={cell.value}
                size="lg"
                sub={
                  <span
                    className={`text-[14px] leading-5 ${trendColor[cell.trend]}`}
                  >
                    {cell.delta}
                  </span>
                }
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
