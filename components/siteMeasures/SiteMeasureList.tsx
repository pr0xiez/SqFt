"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SiteMeasureStatus } from "@/components/siteMeasures/filterSiteMeasures";
import { Button } from "@/components/ui/Button";
import { DensityToggle } from "@/components/ui/DensityToggle";
import {
  EmptyState,
  ErrorState,
  LoadingRows,
} from "@/components/ui/EmptyState";
import { FilterPill } from "@/components/ui/FilterPill";
import { CaretRightIcon, RulerIcon } from "@/components/ui/icons";
import { type ListColumn, ListTable } from "@/components/ui/ListTable";
import { ListToolbar } from "@/components/ui/ListToolbar";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  CELL_FIGURE,
  CELL_META,
  CELL_PRIMARY,
  CELL_SUB,
} from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { type SiteMeasure, useSiteMeasures } from "@/lib/hooks/useSiteMeasures";
import { useTableQueryState } from "@/lib/hooks/useTableQueryState";
import { cycleSort } from "@/lib/sort";

const STATUS_FILTERS: { value: SiteMeasureStatus; label: string }[] = [
  { value: "all", label: "All" },
  { value: "empty", label: "No rooms" },
  { value: "measured", label: "Measured" },
  { value: "estimated", label: "Estimated" },
];

type SortKey = "id" | "customer" | "date";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const COLUMNS: ListColumn<SiteMeasure, SortKey>[] = [
  {
    id: "number",
    header: "#",
    sortKey: "id",
    width: 92,
    cell: (sm) => (
      <span className={cn(CELL_FIGURE, "font-semibold text-[var(--ink)]")}>
        #{sm.id}
      </span>
    ),
  },
  {
    id: "customer",
    header: "Customer",
    sortKey: "customer",
    width: 180,
    grow: true,
    cell: (sm) => (
      <>
        <div className={CELL_PRIMARY}>{sm.location?.customer?.name || "-"}</div>
        <div className={CELL_SUB}>{sm.location?.address ?? ""}</div>
      </>
    ),
  },
  {
    id: "date",
    header: "Date",
    sortKey: "date",
    width: 140,
    cell: (sm) => <span className={CELL_META}>{fmtDate(sm.date)}</span>,
  },
  {
    id: "arrow",
    header: "",
    width: 56,
    cell: () => (
      <div className="flex justify-end text-[var(--muted)] group-hover:text-[var(--ink)]">
        <CaretRightIcon
          aria-hidden="true"
          className="size-4 transition-transform duration-300 ease-[var(--ease)] group-hover:translate-x-0.5"
        />
      </div>
    ),
  },
];

function foldedMeta(sm: SiteMeasure) {
  return (
    <>
      <span className="type-figure text-[var(--ink-2)]">#{sm.id}</span>
      <span>{fmtDate(sm.date)}</span>
    </>
  );
}

export function SiteMeasureListView() {
  const router = useRouter();
  const [query, setQueryState] = useState<string>("");
  const [status, setStatusState] = useState<SiteMeasureStatus>("all");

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
    storageKey: "siteMeasures",
    validSortKeys: ["id", "customer", "date"],
    defaultSort: { key: "date", direction: "desc" },
  });

  const setQuery = (v: string) => {
    setQueryState(v);
    setPage(1);
  };
  const setStatus = (v: SiteMeasureStatus) => {
    setStatusState(v);
    setPage(1);
  };

  const debouncedQuery = useDebouncedValue(query, 300);
  const sortKey = sort?.key ?? "date";
  const sortDir = sort?.direction ?? "desc";
  const { data, isLoading, isError, refetch } = useSiteMeasures({
    page,
    perPage,
    sort: sortKey,
    dir: sortDir,
    q: debouncedQuery,
    status,
  });
  const total = data?.total ?? 0;
  const facets = data?.facets ?? {};
  const allCount = facets.all ?? 0;
  const statusCounts = {
    all: allCount,
    empty: facets.empty ?? 0,
    measured: facets.measured ?? 0,
    estimated: facets.estimated ?? 0,
  } as Record<SiteMeasureStatus, number>;

  const handleSort = (key: SortKey) => {
    setSort(cycleSort(sort, key, key === "date" ? "desc" : "asc"));
  };

  const isNarrowed = total !== allCount;

  return (
    <>
      <PageHeader
        title="Site Measures"
        meta={
          <span>
            <span className="type-figure text-[var(--ink-2)]">{allCount}</span>{" "}
            site measure{allCount === 1 ? "" : "s"}
          </span>
        }
      />

      <ListToolbar
        search={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search by # or customer name…"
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
        onRowClick={(row) => router.push(`/site-measures/${row.id}`)}
        foldedMeta={foldedMeta}
        sort={sort}
        onSort={handleSort}
        density={density}
        placeholder={
          isLoading ? (
            <LoadingRows />
          ) : isError ? (
            <ErrorState
              message="Something went wrong loading site measures."
              action={
                <Button variant="default" size="sm" onClick={() => refetch()}>
                  Retry
                </Button>
              }
            />
          ) : allCount === 0 ? (
            <EmptyState
              icon={RulerIcon}
              title="No site measures yet."
              body="Create one from a customer record."
            />
          ) : total === 0 ? (
            <EmptyState noun="site measure" query={query} />
          ) : undefined
        }
        footer={
          <Pagination
            total={total}
            page={page}
            perPage={perPage}
            onPageChange={setPage}
            onPerPageChange={setPerPage}
            noun="site measure"
          />
        }
      />
    </>
  );
}
