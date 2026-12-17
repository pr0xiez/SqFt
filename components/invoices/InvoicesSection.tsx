"use client";

import Link from "next/link";
import { useState } from "react";
import { CreateInvoiceDialog } from "@/components/invoices/CreateInvoiceDialog";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LoadingLine } from "@/components/ui/EmptyState";
import {
  ArrowRightIcon,
  PlusIcon,
  WarningCircleIcon,
} from "@/components/ui/icons";
import { type ListColumn, ListTable } from "@/components/ui/ListTable";
import { Stat } from "@/components/ui/Stat";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TapeMeter } from "@/components/ui/TapeMeter";
import { CELL_FIGURE, CELL_PRIMARY } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { useInvoices } from "@/lib/hooks/useInvoices";
import { computeEstimateBilling, paymentsPaidTotal } from "@/lib/invoices";
import { fmtDollar } from "@/lib/utils";

type InvoiceRow = NonNullable<ReturnType<typeof useInvoices>["data"]>[number];

const COLUMNS: ListColumn<InvoiceRow>[] = [
  {
    id: "number",
    header: "#",
    width: 92,
    cell: (row) => (
      <span className={cn(CELL_FIGURE, "font-semibold text-[var(--ink)]")}>
        {/* split so the cell's own text is the bare number */}
        <span>#</span>
        {row.invoiceNumber}
      </span>
    ),
  },
  {
    id: "memo",
    header: "Memo",
    width: 120,
    grow: true,
    cell: (row) => <div className={CELL_PRIMARY}>{row.memo ?? "-"}</div>,
  },
  {
    id: "status",
    header: "Status",
    width: 128,
    drop: 2,
    cell: (row) => <StatusBadge status={row.status} />,
  },
  {
    id: "amount",
    header: "Amount",
    width: 116,
    align: "right",
    drop: 3,
    cell: (row) => <span className={CELL_FIGURE}>{fmtDollar(row.amount)}</span>,
  },
  {
    id: "paid",
    header: "Paid",
    width: 116,
    align: "right",
    drop: 1,
    cell: (row) => (
      <span className={CELL_FIGURE}>
        {fmtDollar(paymentsPaidTotal(row.payments))}
      </span>
    ),
  },
  {
    id: "open",
    header: "",
    width: 96,
    align: "right",
    keepWhenFolded: true,
    cell: (row) => (
      <Link
        href={`/invoices/${row.id}`}
        className="group inline-flex items-center justify-end gap-1 min-h-11 sm:min-h-9 text-[14px] font-medium text-[var(--accent-ink)] no-underline hover:underline underline-offset-[3px]"
      >
        Open
        <ArrowRightIcon
          aria-hidden="true"
          className="size-[14px] transition-transform duration-[160ms] ease-[var(--ease)] group-hover:translate-x-0.5"
        />
      </Link>
    ),
  },
];

/** The folded row's second line: number, status and money. */
function foldedMeta(row: InvoiceRow) {
  return (
    <>
      <span className="type-figure text-[var(--ink-2)]">
        #{row.invoiceNumber}
      </span>
      <span className="type-figure">{fmtDollar(row.amount)}</span>
      <StatusBadge status={row.status} />
    </>
  );
}

export function InvoicesSection({
  estimateId,
  estimateTotal,
  defaultDepositPct,
  className = "mt-8",
}: {
  estimateId: number;
  estimateTotal: number;
  /** The estimate's own deposit share, seeding the dialog's % option. */
  defaultDepositPct: number;
  className?: string;
}) {
  const { data, isLoading, error } = useInvoices(estimateId);
  const [createOpen, setCreateOpen] = useState(false);

  const invoices = data ?? [];
  const billing = computeEstimateBilling(
    estimateTotal,
    invoices.map((i) => ({
      amount: i.amount,
      status: i.status,
      paidAmount: paymentsPaidTotal(i.payments),
    }))
  );
  const invoicedShare =
    estimateTotal > 0 ? billing.invoiced / estimateTotal : 0;

  return (
    <Card
      title="Invoices"
      flush
      className={className}
      action={
        <Button
          variant="default"
          size="sm"
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={billing.unbilled <= 0}
        >
          <PlusIcon aria-hidden="true" />
          Create invoice
        </Button>
      }
    >
      <div className="px-4 md:px-5 pb-4 md:pb-5">
        <div className="@container">
          <div className="grid grid-cols-3 gap-x-3 @[480px]:gap-x-4 gap-y-4">
            <Stat
              label="Invoiced"
              size="sm"
              value={fmtDollar(billing.invoiced)}
              valueClassName="@[480px]:text-[22px]"
            />
            <Stat
              label="Unbilled"
              size="sm"
              value={fmtDollar(billing.unbilled)}
              valueClassName="@[480px]:text-[22px]"
            />
            <Stat
              label="Outstanding"
              size="sm"
              value={fmtDollar(billing.outstanding)}
              valueClassName="@[480px]:text-[22px]"
            />
          </div>
        </div>
        <TapeMeter
          value={invoicedShare}
          label="Invoiced share of the estimate total"
          className="mt-5"
        />
        <div aria-hidden="true" className="type-label font-normal mt-2">
          Invoiced share of the estimate total
        </div>

        {isLoading ? <LoadingLine /> : null}
        {error ? (
          <p className="mt-4 flex items-start gap-1.5 text-[14px] leading-5 font-medium text-[var(--bad)]">
            <WarningCircleIcon
              aria-hidden="true"
              weight="bold"
              className="mt-0.5 size-4 shrink-0"
            />
            {(error as Error).message}
          </p>
        ) : null}
        {!isLoading && invoices.length === 0 ? (
          <p className="mt-4 border-t border-[var(--line)] pt-4 text-[14px] leading-5 text-[var(--muted)]">
            No invoices yet.
          </p>
        ) : null}
      </div>

      {invoices.length > 0 ? (
        <ListTable
          embedded
          columns={COLUMNS}
          rows={invoices}
          rowKey={(row) => row.id}
          foldedMeta={foldedMeta}
        />
      ) : null}

      <CreateInvoiceDialog
        estimateId={estimateId}
        unbilled={billing.unbilled}
        defaultDepositPct={defaultDepositPct}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </Card>
  );
}
