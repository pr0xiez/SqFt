"use client";

import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  BuildingsIcon,
  CheckCircleIcon,
  CircleDashedIcon,
  ClockIcon,
  type Icon,
  ProhibitIcon,
  WarningCircleIcon,
} from "@/components/ui/icons";
import { type ListColumn, ListTable } from "@/components/ui/ListTable";
import { type StatusTone, Tag } from "@/components/ui/StatusBadge";
import {
  CELL_FIGURE,
  CELL_META,
  CELL_PRIMARY,
  CELL_SUB,
} from "@/components/ui/table";
import { cn } from "@/lib/cn";
import type { AdminOrgRow, SubscriptionStatus } from "./types";

const STATUS_TONES: Record<SubscriptionStatus, StatusTone> = {
  manual: "neutral",
  trialing: "pending",
  active: "ok",
  past_due: "bad",
  unpaid: "bad",
  canceled: "neutral",
};

const STATUS_ICONS: Record<SubscriptionStatus, Icon> = {
  manual: CircleDashedIcon,
  trialing: ClockIcon,
  active: CheckCircleIcon,
  past_due: WarningCircleIcon,
  unpaid: WarningCircleIcon,
  canceled: ProhibitIcon,
};

function formatDate(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function OrgStatus({ status }: { status: SubscriptionStatus }) {
  return (
    <Tag tone={STATUS_TONES[status]} icon={STATUS_ICONS[status]}>
      {status === "canceled" ? (
        <span className="line-through">{status}</span>
      ) : (
        status
      )}
    </Tag>
  );
}

const COLUMNS: ListColumn<AdminOrgRow>[] = [
  {
    id: "org",
    header: "Org",
    width: 200,
    grow: true,
    cell: (row) => (
      <>
        <Link
          href={`/admin/orgs/${row.id}`}
          className={cn(
            CELL_PRIMARY,
            "text-[var(--ink)] underline-offset-2 hover:text-[var(--accent-ink)] hover:underline"
          )}
        >
          {row.name}
        </Link>
        <div className={CELL_SUB}>{row.slug}</div>
      </>
    ),
  },
  {
    id: "status",
    header: "Status",
    width: 120,
    cell: (row) => <OrgStatus status={row.subscriptionStatus} />,
  },
  {
    id: "renews",
    header: "Renews / Trial ends",
    width: 160,
    drop: 1,
    cell: (row) => (
      <span className={CELL_META}>
        {formatDate(row.currentPeriodEndsAt ?? row.trialEndsAt)}
      </span>
    ),
  },
  {
    id: "created",
    header: "Created",
    width: 140,
    cell: (row) => (
      <span className={CELL_META}>{formatDate(row.createdAt)}</span>
    ),
  },
  {
    id: "users",
    header: "Users",
    width: 80,
    align: "right",
    cell: (row) => <span className={CELL_FIGURE}>{row.userCount}</span>,
  },
];

export function OrgsTable({ rows }: { rows: AdminOrgRow[] }) {
  return (
    <ListTable
      columns={COLUMNS}
      rows={rows}
      rowKey={(row) => row.id}
      foldedMeta={(row) => (
        <>
          <OrgStatus status={row.subscriptionStatus} />
          <span>
            <span className="type-figure text-[var(--ink-2)]">
              {row.userCount}
            </span>{" "}
            users
          </span>
          <span>Created {formatDate(row.createdAt)}</span>
        </>
      )}
      placeholder={
        rows.length === 0 ? (
          <EmptyState icon={BuildingsIcon} title="No organizations yet." />
        ) : undefined
      }
    />
  );
}
