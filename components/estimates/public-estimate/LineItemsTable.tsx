import { fmtDollar, type LineItemCalc } from "@/lib/utils";

interface Props {
  lineItems: LineItemCalc[];
  /** Per-line resolved subtotal keyed by `LineItem.id`. `null` = unresolvable. */
  subtotals: Map<number, number | null>;
}

const ROW = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 sm:gap-x-6";

export function LineItemsTable({ lineItems, subtotals }: Props) {
  if (lineItems.length === 0) return null;
  return (
    <section className="mb-6">
      <h2 className="type-heading">Line items</h2>
      <div className="card mt-3 px-4 sm:px-6 py-1 print:shadow-none">
        <div
          className={`${ROW} pt-3 pb-2 border-b border-[var(--line-2)] type-label`}
        >
          <div>Description</div>
          <div className="text-right min-w-[96px]">Subtotal</div>
        </div>
        {lineItems.map((li, i) => {
          const sub = subtotals.get(li.id) ?? null;
          return (
            <div
              key={li.id}
              className={`${ROW} min-h-[52px] py-3.5 items-baseline ${i > 0 ? "border-t border-[var(--line)]" : ""}`}
            >
              <div className="min-w-0 wrap-anywhere">
                <div className="text-[16px] leading-6 font-medium">
                  {li.name}
                </div>
                {li.description?.trim() ? (
                  <div className="mt-0.5 text-[14px] leading-5 text-[var(--muted)] whitespace-pre-wrap">
                    {li.description}
                  </div>
                ) : null}
              </div>
              <div className="type-figure text-[16px] leading-6 text-right min-w-[96px] whitespace-nowrap">
                {sub != null ? fmtDollar(sub) : "-"}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
