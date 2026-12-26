"use client";

import { type ReactNode, useId } from "react";
import { type Density, ROW_PADDING } from "@/components/ui/DensityToggle";
import { type ColumnSize, listTableCss } from "@/components/ui/listTableLayout";
import { SortableHeader } from "@/components/ui/SortableHeader";
import { CELL, TABLE_HEAD_CELL, TABLE_SHELL } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import type { SortState } from "@/lib/sort";

export interface ListColumn<Row, SortKey extends string = never>
  extends ColumnSize {
  /** Header label. Use "" for a column that needs none, like a row arrow. */
  header: string;
  /** Makes the header a sort button. */
  sortKey?: SortKey;
  align?: "left" | "right";
  /** Give anything the folded row should leave out the class `lt-unfolded`. */
  cell: (row: Row) => ReactNode;
}

interface ListTableProps<Row, SortKey extends string> {
  columns: readonly ListColumn<Row, SortKey>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string | number;
  /** Makes each row a button. Leave out when the cells hold their own links. */
  onRowClick?: (row: Row) => void;
  /** The folded row's second line: whatever the hidden columns would have
   *  said. Shown only when the table is too narrow for columns. */
  foldedMeta: (row: Row) => ReactNode;
  sort?: SortState<SortKey> | null;
  onSort?: (key: SortKey) => void;
  density?: Density;
  /** Loading, error or empty content, shown in place of the rows. */
  placeholder?: ReactNode;
  /** Below the rows, usually `Pagination`. Hidden with a placeholder. */
  footer?: ReactNode;
  /** Inside a `Card flush`, which already draws the border. */
  embedded?: boolean;
}

/**
 * The list table every record list uses. Say how wide each column must be and
 * which may drop; the table shows as many as fit its own width, then folds the
 * rows, so columns can't run into each other whatever the sidebar is doing.
 */
export function ListTable<Row, SortKey extends string = never>({
  columns,
  rows,
  rowKey,
  onRowClick,
  foldedMeta,
  sort = null,
  onSort,
  density = "comfortable",
  placeholder,
  footer,
  embedded = false,
}: ListTableProps<Row, SortKey>) {
  const scope = `lt-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const rowPad = ROW_PADDING[density];
  const rowClass = cn(
    "lt-grid group w-full text-left items-center border-b border-[var(--line)] last:border-b-0 transition-colors duration-150 hover:bg-[var(--hover)]",
    onRowClick && "cursor-pointer focus-visible:outline-offset-[-2px]"
  );

  const cells = (row: Row) =>
    columns.map((col) => (
      <div
        key={col.id}
        className={cn(
          `lt-col-${col.id}`,
          CELL,
          rowPad,
          "min-w-0 overflow-x-clip break-words",
          col.align === "right" && "text-right"
        )}
      >
        {col.cell(row)}
        {col.grow && (
          <div className="lt-fold mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--muted)]">
            {foldedMeta(row)}
          </div>
        )}
      </div>
    ));

  return (
    <div className={cn(scope, embedded ? "overflow-hidden" : TABLE_SHELL)}>
      <style>{listTableCss(scope, columns)}</style>
      <div
        className={cn(
          "lt-grid lt-head border-b border-[var(--line)]",
          embedded && "border-t"
        )}
      >
        {columns.map((col) => (
          <div key={col.id} className={cn(`lt-col-${col.id}`, "min-w-0")}>
            {col.sortKey && onSort ? (
              <SortableHeader
                sortKey={col.sortKey}
                label={col.header}
                sort={sort}
                onSort={onSort}
                align={col.align}
              />
            ) : (
              <div
                className={cn(
                  TABLE_HEAD_CELL,
                  col.align === "right" && "text-right"
                )}
              >
                {col.header}
              </div>
            )}
          </div>
        ))}
      </div>

      {placeholder ?? (
        <>
          {rows.map((row) =>
            onRowClick ? (
              <button
                key={rowKey(row)}
                type="button"
                onClick={() => onRowClick(row)}
                className={rowClass}
              >
                {cells(row)}
              </button>
            ) : (
              <div key={rowKey(row)} className={rowClass}>
                {cells(row)}
              </div>
            )
          )}
          {footer}
        </>
      )}
    </div>
  );
}
