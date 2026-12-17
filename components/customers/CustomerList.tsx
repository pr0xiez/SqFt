"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuickCreate } from "@/components/quick-create/QuickCreateProvider";
import { Button } from "@/components/ui/Button";
import { DensityToggle } from "@/components/ui/DensityToggle";
import {
  EmptyState,
  ErrorState,
  LoadingRows,
} from "@/components/ui/EmptyState";
import { FilterPill } from "@/components/ui/FilterPill";
import { PlusIcon, UsersIcon } from "@/components/ui/icons";
import { type ListColumn, ListTable } from "@/components/ui/ListTable";
import { ListToolbar } from "@/components/ui/ListToolbar";
import { MetaSep, PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { SourceBadge } from "@/components/ui/SourceBadge";
import { Tag } from "@/components/ui/StatusBadge";
import {
  CELL_FIGURE,
  CELL_META,
  CELL_PRIMARY,
  CELL_SUB,
} from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { isOpenEstimate } from "@/lib/estimateStatus";
import {
  type CustomerListEstimateSummary,
  type CustomerListItem,
  useCustomers,
} from "@/lib/hooks/useCustomers";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useTableQueryState } from "@/lib/hooks/useTableQueryState";
import { cycleSort } from "@/lib/sort";
import { formatShortDate, sourceName } from "@/lib/utils";

const SOURCES = [
  "all",
  "phone",
  "online",
  "referral",
  "walkin",
  "website",
] as const;

const PIPELINE_FILTERS = [
  { id: "any", label: "Any pipeline" },
  { id: "open", label: "Open estimate" },
  { id: "accepted", label: "Won" },
  { id: "cold", label: "No activity" },
] as const;

type PipelineFilter = (typeof PIPELINE_FILTERS)[number]["id"];

type SortKey = "name" | "source" | "siteMeasures" | "open" | "createdAt";

interface CustomerSummary {
  open: number;
  accepted: number;
  total: number;
  siteMeasures: number;
}

function summarize(customer: CustomerListItem): CustomerSummary {
  const siteMeasures = (customer.locations ?? []).flatMap(
    (loc) => loc.siteMeasures
  );
  const estimates: CustomerListEstimateSummary[] = siteMeasures.flatMap(
    (sm) => sm.estimates
  );
  const open = estimates.filter(isOpenEstimate).length;
  const accepted = estimates.filter((q) => q.status === "approved").length;
  return {
    open,
    accepted,
    total: estimates.length,
    siteMeasures: siteMeasures.length,
  };
}

const COLUMNS: ListColumn<CustomerListItem, SortKey>[] = [
  {
    id: "name",
    header: "Customer",
    sortKey: "name",
    width: 180,
    grow: true,
    cell: (c) => {
      const contact = [c.phone, c.email].filter(Boolean).join(" · ");
      return (
        <>
          <div className="flex items-center gap-2 min-w-0">
            <span className={cn(CELL_PRIMARY, "truncate")}>{c.name}</span>
            {summarize(c).accepted > 0 && (
              <Tag tone="ok" className="shrink-0">
                Won
              </Tag>
            )}
          </div>
          {contact && <div className={CELL_SUB}>{contact}</div>}
        </>
      );
    },
  },
  {
    id: "source",
    header: "Source",
    sortKey: "source",
    width: 128,
    cell: (c) => <SourceBadge source={c.source} />,
  },
  {
    id: "measures",
    header: "Est.",
    sortKey: "siteMeasures",
    width: 88,
    drop: 1,
    align: "right",
    cell: (c) => (
      <span className={cn(CELL_FIGURE, "font-semibold")}>
        {summarize(c).siteMeasures}
      </span>
    ),
  },
  {
    id: "open",
    header: "Open",
    sortKey: "open",
    width: 80,
    align: "right",
    cell: (c) => {
      const { open } = summarize(c);
      return (
        <span
          className={cn(
            CELL_FIGURE,
            "font-semibold",
            open > 0 ? "text-[var(--warn)]" : "text-[var(--muted)]"
          )}
        >
          {open || "-"}
        </span>
      );
    },
  },
  {
    id: "added",
    header: "Added",
    sortKey: "createdAt",
    width: 120,
    cell: (c) => (
      <span className={CELL_META}>{formatShortDate(c.createdAt)}</span>
    ),
  },
];

const PHONE_LG_BUTTON = "max-sm:w-full max-sm:h-[52px] max-sm:text-[16px]";

function foldedMeta(c: CustomerListItem) {
  const { open } = summarize(c);
  return (
    <>
      <SourceBadge source={c.source} />
      {open > 0 && (
        <span className="font-medium text-[var(--warn)]">
          <span className="type-figure">{open}</span> open
        </span>
      )}
      <span>Added {formatShortDate(c.createdAt)}</span>
    </>
  );
}

export function CustomerListView() {
  const router = useRouter();
  const [filter, setFilterState] = useState<string>("all");
  const [pipeline, setPipelineState] = useState<PipelineFilter>("any");
  const [query, setQueryState] = useState<string>("");
  const { open: openQuickCreate } = useQuickCreate();
  const debouncedQuery = useDebouncedValue(query, 300);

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
    storageKey: "customers",
    validSortKeys: ["name", "source", "siteMeasures", "open", "createdAt"],
    defaultSort: { key: "createdAt", direction: "desc" },
  });

  const { data, isLoading, isError, refetch } = useCustomers({
    page,
    perPage,
    sort: sort?.key ?? "createdAt",
    dir: sort?.direction ?? "desc",
    q: debouncedQuery,
    source: filter,
    pipeline,
  });

  const setQuery = (v: string) => {
    setQueryState(v);
    setPage(1);
  };
  const setFilter = (v: string) => {
    setFilterState(v);
    setPage(1);
  };
  const setPipeline = (v: PipelineFilter) => {
    setPipelineState(v);
    setPage(1);
  };

  const sourceCounts: Record<string, number> = {};
  for (const s of SOURCES) sourceCounts[s] = data?.facets[`source:${s}`] ?? 0;
  const pipelineCounts = {
    any: data?.facets["pipeline:any"] ?? 0,
    open: data?.facets["pipeline:open"] ?? 0,
    accepted: data?.facets["pipeline:accepted"] ?? 0,
    cold: data?.facets["pipeline:cold"] ?? 0,
  };

  const totals = data?.summary ?? { openEstimates: 0, won: 0, withOpen: 0 };
  const total = data?.total ?? 0;
  const unfiltered =
    query.trim() === "" && filter === "all" && pipeline === "any";

  const handleSort = (key: SortKey) => {
    setSort(cycleSort(sort, key, key === "createdAt" ? "desc" : "asc"));
  };

  return (
    <>
      <PageHeader
        title="Customers"
        meta={
          <>
            <span>
              <span className="type-figure text-[var(--ink-2)]">{total}</span>{" "}
              total
            </span>
            <MetaSep />
            <span>
              <span
                className={cn(
                  "type-figure",
                  totals.openEstimates > 0
                    ? "text-[var(--warn)]"
                    : "text-[var(--ink-2)]"
                )}
              >
                {totals.openEstimates}
              </span>{" "}
              open
            </span>
            <MetaSep />
            <span>
              <span
                className={cn(
                  "type-figure",
                  totals.won > 0 ? "text-[var(--ok)]" : "text-[var(--ink-2)]"
                )}
              >
                {totals.won}
              </span>{" "}
              won
            </span>
          </>
        }
        actions={
          <Button
            variant="primary"
            onClick={() => openQuickCreate("customer")}
            className={PHONE_LG_BUTTON}
          >
            <PlusIcon aria-hidden="true" />
            New Customer
          </Button>
        }
      />

      <ListToolbar
        className="mb-2.5"
        search={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search name, phone, email…"
          />
        }
        filters={SOURCES.map((src) => (
          <FilterPill
            key={src}
            active={filter === src}
            count={sourceCounts[src] ?? 0}
            onClick={() => setFilter(src)}
          >
            {src === "all" ? "All" : sourceName(src)}
          </FilterPill>
        ))}
        trailing={
          <DensityToggle
            value={density}
            onChange={setDensity}
            className="hidden md:inline-flex"
          />
        }
      />
      <ListToolbar
        filters={
          <>
            <span className="type-label shrink-0 mr-1">Pipeline</span>
            {PIPELINE_FILTERS.map((p) => (
              <FilterPill
                key={p.id}
                active={pipeline === p.id}
                count={pipelineCounts[p.id]}
                onClick={() => setPipeline(p.id)}
              >
                {p.label}
              </FilterPill>
            ))}
          </>
        }
      />

      <ListTable
        columns={COLUMNS}
        rows={data?.items ?? []}
        rowKey={(row) => row.id}
        onRowClick={(row) => router.push(`/customers/${row.id}`)}
        foldedMeta={foldedMeta}
        sort={sort}
        onSort={handleSort}
        density={density}
        placeholder={
          isLoading ? (
            <LoadingRows />
          ) : isError ? (
            <ErrorState
              message="Something went wrong loading customers."
              action={
                <Button variant="default" size="sm" onClick={() => refetch()}>
                  Retry
                </Button>
              }
            />
          ) : total === 0 && unfiltered ? (
            <EmptyState
              icon={UsersIcon}
              title="No customers yet."
              body="Add a lead with New Customer, then measure their site."
            />
          ) : total === 0 ? (
            <EmptyState noun="customer" query={query} />
          ) : undefined
        }
        footer={
          <Pagination
            total={total}
            page={page}
            perPage={perPage}
            onPageChange={setPage}
            onPerPageChange={setPerPage}
            noun="customer"
          />
        }
      />
    </>
  );
}
