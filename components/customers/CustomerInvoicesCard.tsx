"use client";

import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { LoadingLine } from "@/components/ui/EmptyState";
import { CaretRightIcon } from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { ActivityInvoice } from "@/lib/customers/activity";
import {
  invoiceOutstanding,
  isInvoiceOverdue,
  OVERBILL_EPSILON,
} from "@/lib/invoices";
import { fmtDollar, formatShortDate } from "@/lib/utils";

/** Every invoice across the customer's estimates, newest first. */
export function CustomerInvoicesCard({
  invoices,
  loading,
}: {
  invoices: ActivityInvoice[] | undefined;
  loading: boolean;
}) {
  return (
    <Card flush title="Invoices" className="overflow-hidden">
      {loading && !invoices ? (
        <div className="px-4 md:px-5 pb-5">
          <LoadingLine />
        </div>
      ) : !invoices || invoices.length === 0 ? (
        <p className="px-4 md:px-5 pb-5 text-[15px] leading-[22px] text-[var(--muted)]">
          No invoices yet. Bill from an approved estimate.
        </p>
      ) : (
        <ul>
          {invoices.map((inv) => {
            const overdue = isInvoiceOverdue(inv);
            const balance = invoiceOutstanding(inv);
            const owing =
              inv.status !== "void" &&
              inv.status !== "draft" &&
              balance > OVERBILL_EPSILON;
            return (
              <li key={inv.id} className="border-t border-[var(--line)]">
                <Link
                  href={`/invoices/${inv.id}`}
                  className="group flex items-center gap-3 px-4 md:px-5 py-3 min-h-16 sm:min-h-14 no-underline transition-colors duration-[160ms] hover:bg-[var(--hover)]"
                >
                  {/* Phones stack the badge under the invoice; wider rows run inline. */}
                  <span className="flex-1 min-w-0 flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                    <span className="block w-full min-w-0 sm:flex-1">
                      <span className="block text-[15px] leading-5 font-semibold tracking-[-0.01em]">
                        Invoice{" "}
                        <span className="type-figure">
                          #{inv.invoiceNumber}
                        </span>
                      </span>
                      <span className="block mt-0.5 text-[13px] leading-[18px] text-[var(--muted)] truncate">
                        Estimate{" "}
                        <span className="type-figure">
                          #{inv.estimateNumber}
                        </span>
                        {inv.dueDate
                          ? `, due ${formatShortDate(inv.dueDate)}`
                          : ""}
                      </span>
                    </span>
                    <StatusBadge
                      status={overdue ? "overdue" : inv.status}
                      className="shrink-0"
                    />
                  </span>
                  <span className="shrink-0 sm:w-[104px] text-right">
                    <span className="block type-figure text-[14px] leading-5">
                      {fmtDollar(inv.amount)}
                    </span>
                    {owing ? (
                      <span className="block type-figure text-[13px] leading-[18px] text-[var(--muted)]">
                        {fmtDollar(balance)} due
                      </span>
                    ) : null}
                  </span>
                  <CaretRightIcon
                    aria-hidden="true"
                    className="size-4 sm:size-3.5 shrink-0 text-[var(--muted)] transition-transform duration-[160ms] ease-[var(--ease)] group-hover:translate-x-0.5 group-hover:text-[var(--ink)]"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
