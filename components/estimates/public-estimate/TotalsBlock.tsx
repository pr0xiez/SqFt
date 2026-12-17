import { fmtDollar } from "@/lib/utils";

interface Props {
  total: number;
  deposit: number;
  depositPct: number;
}

export function TotalsBlock(props: Props) {
  return (
    <div className="pt-4 border-t border-[var(--line-2)]">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-[15px] leading-[22px] font-semibold">
          Total due
        </div>
        <div className="type-stat text-[28px] sm:text-[32px] text-[var(--brand-ink)] text-right whitespace-nowrap">
          {fmtDollar(props.total)}
        </div>
      </div>
      {props.depositPct > 0 && (
        <div className="mt-2 text-[15px] leading-[22px] text-[var(--ink-2)]">
          Deposit due:{" "}
          <span className="type-figure">{fmtDollar(props.deposit)}</span> (
          <span className="type-figure">
            {Math.round(props.depositPct * 100)}%
          </span>
          )
        </div>
      )}
    </div>
  );
}
