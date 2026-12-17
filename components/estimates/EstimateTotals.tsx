"use client";

import type { ReactNode } from "react";
import { DecimalInput } from "@/components/ui/DecimalInput";
import { cn } from "@/lib/cn";
import { fmtDollar } from "@/lib/utils";

interface Props {
  subtotal: number;
  markupPct: number;
  depositPct: number; // depositPctState
  markupAmt: number;
  total: number;
  deposit: number;
  readOnly: boolean;
  onCommitMarkup: (nextPct: number) => void;
  onCommitDeposit: (nextPct: number) => void;
}

/**
 * Totals under the line items: their own card on phones, the foot of the
 * line-item card at xl. Figures right-align with the line subtotal digits
 * at xl (row padding 20 + remove column 44 + gap 12 + field padding 12).
 */
const ROW = "flex items-center justify-between gap-4 px-4 xl:pl-5 xl:pr-[88px]";

/** Subtotal, markup and deposit rows: hairlines on phones, quiet at xl. */
const SIDE_GROUP =
  "divide-y divide-[var(--line)] xl:divide-y-0 xl:ml-auto xl:max-w-[460px]";

export function EstimateTotals({
  subtotal,
  markupPct,
  depositPct,
  markupAmt,
  total,
  deposit,
  readOnly,
  onCommitMarkup,
  onCommitDeposit,
}: Props) {
  return (
    <div className="mt-1 overflow-hidden bg-[var(--surface)] border border-[var(--card-border)] rounded-[var(--r-card)] shadow-[var(--shadow-sm)] xl:mt-0 xl:pt-2 xl:bg-transparent xl:border-0 xl:rounded-none xl:shadow-none">
      <div className={SIDE_GROUP}>
        <TotalsRow label="Subtotal" figure={fmtDollar(subtotal)} />
        <TotalsRow
          label="Markup"
          control={
            <PctInline
              label="Markup"
              value={markupPct}
              readOnly={readOnly}
              onCommit={onCommitMarkup}
            />
          }
          figure={fmtDollar(markupAmt)}
        />
      </div>

      {/* Total: the one strong moment on the page */}
      <div
        className={cn(
          ROW,
          "mt-1 py-4 xl:mt-2 bg-[var(--ink)] text-[var(--bg)] items-baseline"
        )}
      >
        <span className="text-[15px] leading-[22px] font-semibold">
          Estimate total
        </span>
        <span className="type-stat whitespace-nowrap text-[28px] leading-8 md:text-[32px] md:leading-9">
          {fmtDollar(total)}
        </span>
      </div>

      {/* Deposit */}
      <div className={cn(SIDE_GROUP, "xl:pt-1.5 xl:pb-4")}>
        <TotalsRow
          label="Deposit"
          control={
            <PctInline
              label="Deposit"
              value={depositPct}
              readOnly={readOnly}
              onCommit={onCommitDeposit}
            />
          }
          figure={fmtDollar(deposit)}
          figureClassName="font-semibold"
        />
      </div>
    </div>
  );
}

function TotalsRow({
  label,
  control,
  figure,
  figureClassName,
}: {
  label: string;
  control?: ReactNode;
  figure: string;
  figureClassName?: string;
}) {
  return (
    <div className={cn(ROW, "py-3 xl:py-1.5")}>
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-[14px] text-[var(--ink-2)]">{label}</span>
        {control}
      </div>
      <span
        className={cn(
          "type-figure text-[15px] text-[var(--ink)] whitespace-nowrap",
          figureClassName
        )}
      >
        {figure}
      </span>
    </div>
  );
}

interface PctInlineProps {
  label: string;
  value: number;
  readOnly: boolean;
  onCommit: (next: number) => void;
}

function PctInline({ label, value, readOnly, onCommit }: PctInlineProps) {
  return (
    <span className="inline-flex items-center gap-1">
      <DecimalInput
        aria-label={`${label} percent`}
        value={value}
        onCommit={(next) => {
          if (next === null) return;
          const clamped = Math.max(0, Math.min(100, next));
          if (clamped !== value) onCommit(clamped);
        }}
        formatOnBlur={false}
        disabled={readOnly}
        className="field type-figure min-h-0 h-11 md:h-9 w-[64px] px-2.5 text-right font-semibold disabled:h-auto disabled:bg-transparent disabled:border-transparent disabled:text-[var(--ink)] disabled:cursor-default disabled:w-auto disabled:field-sizing-content disabled:px-0 disabled:font-medium disabled:text-[14px] disabled:text-left"
      />
      <span
        className={cn(
          "type-figure",
          readOnly
            ? "text-[14px] text-[var(--ink)]"
            : "text-[13px] text-[var(--muted)]"
        )}
      >
        %
      </span>
    </span>
  );
}
