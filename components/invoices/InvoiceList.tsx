"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { InvoiceStatusFilter } from "@/components/invoices/filterInvoices";
import { Button } from "@/components/ui/Button";
import { DensityToggle } from "@/components/ui/DensityToggle";
import {
  EmptyState,
  ErrorState,
  LoadingRows,
} from "@/components/ui/EmptyState";
import { FilterPill } from "@/components/ui/FilterPill";
import {
  CheckCircleIcon,
  ReceiptIcon,
  WarningCircleIcon,
} from "@/components/ui/icons";
import { type ListColumn, ListTable } from "@/components/ui/ListTable";
import { ListToolbar } from "@/components/ui/ListToolbar";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CELL_FIGURE, CELL_META, CELL_PRIMARY } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { type InvoiceListRow, useInvoiceList } from "@/lib/hooks/useInvoices";
import { useTableQueryState } from "@/lib/hooks/useTableQueryState";
import { isInvoiceOverdue } from "@/lib/invoices";
import { cycleSort } from "@/lib/sort";
import { fmtDollar } from "@/lib/utils";

const STATUS_FILTERS: { value: InvoiceStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "draft", label: "Draft" },
  { value: "paid", label: "Paid" },
  { value: "void", label: "Void" },
];

type SortKey = "number" | "customer" | "amount" | "dueDate" | "sentAt";

function fmtDate(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function overdueTitle(row: InvoiceListRow) {
  return isInvoiceOverdue(row) ? "Overdue" : undefined;
}

const COLUMNS: ListColumn<InvoiceListRow, SortKey>[] = [
  {
    id: "number",
    header: "#",
    sortKey: "number",
    width: 84,
    cell: (row) => (
      <span className={cn(CELL_FIGURE, "font-semibold text-[var(--ink)]")}>
        #{row.invoiceNumber}
      </span>
    ),
  },
  {
    id: "customer",
    header: "Customer",
    sortKey: "customer",
    width: 150,
    grow: true,
    cell: (row) => (
      <div className={CELL_PRIMARY}>{row.customerName ?? "-"}</div>
    ),
  },
  {
    id: "amount",
    header: "Amount",
    sortKey: "amount",
    width: 120,
    drop: 2,
    align: "right",
    cell: (row) => (
      <span className={cn(CELL_FIGURE, "font-semibold")}>
        {fmtDollar(row.amount)}
      </span>
    ),
  },
  {
    id: "balance",
    header: "Balance due",
    width: 120,
    align: "right",
    cell: (row) => (
      <span className={cn(CELL_FIGURE, "text-[var(--ink-2)]")}>
        {fmtDollar(row.balanceDue)}
      </span>
    ),
  },
  {
    id: "status",
    header: "Status",
    width: 128,
    cell: (row) => <StatusBadge status={row.status} />,
  },
  {
    id: "due",
    header: "Due",
    sortKey: "dueDate",
    width: 116,
    cell: (row) => (
      <span
        className={cn(
          "inline-flex items-center gap-1 text-[14px]",
          isInvoiceOverdue(row)
            ? "text-[var(--bad)] font-semibold"
            : "text-[var(--muted)]"
        )}
        title={overdueTitle(row)}
      >
        {isInvoiceOverdue(row) ? (
          <WarningCircleIcon
            aria-hidden="true"
            weight="bold"
            className="size-[14px] shrink-0"
          />
        ) : null}
        {fmtDate(row.dueDate)}
      </span>
    ),
  },
  {
    id: "sent",
    header: "Sent",
    sortKey: "sentAt",
    width: 116,
    drop: 1,
    cell: (row) => <span className={CELL_META}>{fmtDate(row.sentAt)}</span>,
  },
];

function foldedMeta(row: InvoiceListRow) {
  return (
    <>
      {/* split so the number isn't a second exact "#N" match */}
      <span className="type-figure text-[var(--ink-2)]">
        <span>#</span>
        {row.invoiceNumber}
      </span>
      <span
        className={cn(
          "type-figure inline-flex items-center gap-1",
          isInvoiceOverdue(row) && "text-[var(--bad)]"
        )}
        title={overdueTitle(row)}
      >
        {isInvoiceOverdue(row) ? (
          <WarningCircleIcon
            aria-hidden="true"
            weight="bold"
            className="size-[14px] shrink-0"
          />
        ) : null}
        {fmtDollar(row.balanceDue)} due
      </span>
      <StatusBadge status={row.status} />
    </>
  );
}

export function InvoiceListView() {
  const router = useRouter();
  const [query, setQueryState] = useState<string>("");
  const [status, setStatusState] = useState<InvoiceStatusFilter>("all");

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
    storageKey: "invoices",
    validSortKeys: ["number", "customer", "amount", "dueDate", "sentAt"],
    defaultSort: { key: "sentAt", direction: "desc" },
  });

  const setQuery = (v: string) => {
    setQueryState(v);
    setPage(1);
  };
  const setStatus = (v: InvoiceStatusFilter) => {
    setStatusState(v);
    setPage(1);
  };

  const debouncedQuery = useDebouncedValue(query, 300);
  const sortKey = sort?.key ?? "sentAt";
  const sortDir = sort?.direction ?? "desc";
  const { data, isLoading, isError, refetch } = useInvoiceList({
    page,
    perPage,
    sort: sortKey,
    dir: sortDir,
    q: debouncedQuery,
    status,
  });
  const total = data?.total ?? 0;
  const facets = data?.facets ?? {};
  const statusCounts = {
    all: facets.all ?? 0,
    open: facets.open ?? 0,
    draft: facets.draft ?? 0,
    paid: facets.paid ?? 0,
    void: facets.void ?? 0,
  } as Record<InvoiceStatusFilter, number>;

  const handleSort = (key: SortKey) => {
    const defaultDir = key === "customer" ? "asc" : "desc";
    setSort(cycleSort(sort, key, defaultDir));
  };

  const allCount = facets.all ?? 0;
  const isNarrowed = total !== allCount;

  return (
    <>
      <PageHeader
        title="Invoices"
        meta={
          <span>
            <span className="type-figure text-[var(--ink-2)]">{allCount}</span>{" "}
            invoice{allCount === 1 ? "" : "s"}
          </span>
        }
      />

      <ListToolbar
        search={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search invoice #, customer…"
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
        onRowClick={(row) => router.push(`/invoices/${row.id}`)}
        foldedMeta={foldedMeta}
        sort={sort}
        onSort={handleSort}
        density={density}
        placeholder={
          isLoading ? (
            <LoadingRows />
          ) : isError ? (
            <ErrorState
              message="Something went wrong loading invoices."
              action={
                <Button variant="default" size="sm" onClick={() => refetch()}>
                  Retry
                </Button>
              }
            />
          ) : allCount === 0 ? (
            <EmptyState
              icon={ReceiptIcon}
              title="No invoices yet."
              body="Invoices are billed from approved estimates."
            />
          ) : total === 0 ? (
            status === "open" && !query ? (
              <EmptyState
                icon={CheckCircleIcon}
                title="No open invoices. Everything sent has been paid."
              />
            ) : (
              <EmptyState noun="invoice" query={query} />
            )
          ) : undefined
        }
        footer={
          <Pagination
            total={total}
            page={page}
            perPage={perPage}
            onPageChange={setPage}
            onPerPageChange={setPerPage}
            noun="invoice"
          />
        }
      />
    </>
  );
}
