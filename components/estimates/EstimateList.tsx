"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { DensityToggle } from "@/components/ui/DensityToggle";
import {
  EmptyState,
  ErrorState,
  LoadingRows,
} from "@/components/ui/EmptyState";
import { FilterPill } from "@/components/ui/FilterPill";
import { ArrowCounterClockwiseIcon, FileTextIcon } from "@/components/ui/icons";
import { type ListColumn, ListTable } from "@/components/ui/ListTable";
import { ListToolbar } from "@/components/ui/ListToolbar";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { StatusBadge, Tag } from "@/components/ui/StatusBadge";
import {
  CELL_FIGURE,
  CELL_META,
  CELL_PRIMARY,
  CELL_SUB,
} from "@/components/ui/table";
import { cn } from "@/lib/cn";
import {
  ESTIMATE_STATUS_LABELS,
  ESTIMATE_STATUSES,
} from "@/lib/estimateStatus";
import type { EstimateStatusFilter } from "@/lib/estimates/statusFilter";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { type EstimateListItem, useEstimates } from "@/lib/hooks/useEstimates";
import { useTableQueryState } from "@/lib/hooks/useTableQueryState";
import { cycleSort } from "@/lib/sort";
import { fmtBig } from "@/lib/utils";

const STATUS_FILTERS: { value: EstimateStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  ...ESTIMATE_STATUSES.map((value) => ({
    value,
    label: ESTIMATE_STATUS_LABELS[value],
  })),
];

type SortKey =
  | "number"
  | "customer"
  | "siteMeasure"
  | "total"
  | "status"
  | "date";

const COLUMNS: ListColumn<EstimateListItem, SortKey>[] = [
  {
    id: "number",
    header: "#",
    sortKey: "number",
    width: 92,
    cell: (q) => (
      <div className="flex flex-col items-start gap-1">
        <span className={cn(CELL_FIGURE, "font-semibold text-[var(--ink)]")}>
          #{q.estimateNumber}
        </span>
        {q.revisedFromId && (
          <Tag
            icon={ArrowCounterClockwiseIcon}
            title="Revised estimate"
            className="h-6 px-2 text-[12px]"
          >
            Rev
          </Tag>
        )}
      </div>
    ),
  },
  {
    id: "customer",
    header: "Customer",
    sortKey: "customer",
    width: 124,
    grow: true,
    cell: (q) => (
      <>
        <div className={CELL_PRIMARY}>
          {q.siteMeasure.location?.customer?.name ?? "-"}
        </div>
        <div className={cn(CELL_SUB, "lt-unfolded")}>
          {q.siteMeasure.location?.address ?? ""}
        </div>
      </>
    ),
  },
  {
    id: "measure",
    header: "Site measure",
    sortKey: "siteMeasure",
    width: 120,
    drop: 1,
    cell: (q) => (
      <span className={cn(CELL_FIGURE, "text-[var(--ink-2)]")}>
        #{q.siteMeasure.siteMeasureNumber ?? q.siteMeasure.id}
      </span>
    ),
  },
  {
    id: "total",
    header: "Total",
    sortKey: "total",
    width: 120,
    align: "right",
    cell: (q) => (
      <span className={cn(CELL_FIGURE, "font-semibold")}>{totalLabel(q)}</span>
    ),
  },
  {
    id: "status",
    header: "Status",
    sortKey: "status",
    width: 124,
    cell: (q) => <StatusBadge status={q.status} />,
  },
  {
    id: "date",
    header: "Date",
    sortKey: "date",
    width: 120,
    cell: (q) => (
      <span className={CELL_META}>
        {new Date(q.date).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}
      </span>
    ),
  },
];

function totalLabel(q: EstimateListItem) {
  return q.total === null ? "-" : fmtBig(q.total);
}

function foldedMeta(q: EstimateListItem) {
  return (
    <>
      <span className="type-figure text-[var(--ink-2)]">
        #{q.estimateNumber}
      </span>
      <span className="type-figure">{totalLabel(q)}</span>
      <StatusBadge status={q.status} />
    </>
  );
}

export function EstimateListView() {
  const router = useRouter();
  const [query, setQueryState] = useState<string>("");
  const [status, setStatusState] = useState<EstimateStatusFilter>("all");

  const {
    sort,
    page,
    perPage,
    density,
    setSort,
    setPage,
    setPerPage,
    setDensity,
  } = useTableQueryState<SortKey>({
    storageKey: "estimates",
    validSortKeys: [
      "number",
      "customer",
      "siteMeasure",
      "total",
      "status",
      "date",
    ],
    defaultSort: { key: "date", direction: "desc" },
  });

  const setQuery = (v: string) => {
    setQueryState(v);
    setPage(1);
  };
  const setStatus = (v: EstimateStatusFilter) => {
    setStatusState(v);
    setPage(1);
  };

  const debouncedQuery = useDebouncedValue(query, 300);
  const sortKey = sort?.key ?? "date";
  const sortDir = sort?.direction ?? "desc";
  const { data, isLoading, isError, refetch } = useEstimates({
    page,
    perPage,
    sort: sortKey,
    dir: sortDir,
    q: debouncedQuery,
    status,
  });
  const total = data?.total ?? 0;
  const facets = data?.facets ?? {};
  const statusCounts: Record<EstimateStatusFilter, number> = {
    all: facets.all ?? 0,
    draft: facets.draft ?? 0,
    sent: facets.sent ?? 0,
    viewed: facets.viewed ?? 0,
    approved: facets.approved ?? 0,
    declined: facets.declined ?? 0,
    superseded: facets.superseded ?? 0,
  };

  const handleSort = (key: SortKey) => {
    const defaultDir =
      key === "date" || key === "total" || key === "number" ? "desc" : "asc";
    setSort(cycleSort(sort, key, defaultDir));
  };

  const allCount = facets.all ?? 0;
  const isNarrowed = total !== allCount;

  return (
    <>
      <PageHeader
        title="Estimates"
        meta={
          <span>
            <span className="type-figure text-[var(--ink-2)]">{allCount}</span>{" "}
            estimate{allCount === 1 ? "" : "s"}
          </span>
        }
      />

      <ListToolbar
        search={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search estimate #, customer, site measure…"
          />
        }
        filters={STATUS_FILTERS.map(({ value, label }) => (
          <FilterPill
            key={value}
            active={status === value}
            count={statusCounts[value]}
            onClick={() => setStatus(value)}
          >
            {label}
          </FilterPill>
        ))}
        trailing={
          <>
            {isNarrowed && (
              <span className="text-[13px] text-[var(--muted)]">
                <span className="type-figure">{total}</span> of{" "}
                <span className="type-figure">{allCount}</span>
              </span>
            )}
            <DensityToggle
              value={density}
              onChange={setDensity}
              className="hidden md:inline-flex"
            />
          </>
        }
      />

      <ListTable
        columns={COLUMNS}
        rows={data?.items ?? []}
        rowKey={(row) => row.id}
        onRowClick={(row) => router.push(`/estimates/${row.id}`)}
        foldedMeta={foldedMeta}
        sort={sort}
        onSort={handleSort}
        density={density}
        placeholder={
          isLoading ? (
            <LoadingRows />
          ) : isError ? (
            <ErrorState
              message="Something went wrong loading estimates."
              action={
                <Button variant="default" size="sm" onClick={() => refetch()}>
                  Retry
                </Button>
              }
            />
          ) : allCount === 0 ? (
            <EmptyState
              icon={FileTextIcon}
              title="No estimates yet."
              body="Estimates start from a site measure. Measure the rooms, then price the job."
            />
          ) : total === 0 ? (
            <EmptyState noun="estimate" query={query} />
          ) : undefined
        }
        footer={
          <Pagination
            total={total}
            page={page}
            perPage={perPage}
            onPageChange={setPage}
            onPerPageChange={setPerPage}
            noun="estimate"
          />
        }
      />
    </>
  );
}
