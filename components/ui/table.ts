/**
 * Class recipes for list tables. Lists of records use `ListTable`, which
 * composes these; lists whose rows are forms (members, templates) lay out
 * their own grid with them.
 */

/** The bordered container around a list. */
export const TABLE_SHELL = "card overflow-hidden";

/** Plain (non-sortable) header cell; matches SortableHeader. */
export const TABLE_HEAD_CELL =
  "px-3.5 py-2.5 text-[13px] font-[500] text-[var(--muted)]";

/** Horizontal cell padding; vertical comes from ROW_PADDING (density). */
export const CELL = "px-3.5";

/** The row's main text (customer name, title). */
export const CELL_PRIMARY = "text-[14.5px] font-[600] tracking-[-0.01em]";

/** Secondary line under the primary text (address, contact). */
export const CELL_SUB =
  "text-[13px] text-[var(--muted)] mt-0.5 truncate whitespace-nowrap";

/** Figures: money, record numbers, counts. Right-align numeric columns. */
export const CELL_FIGURE = "type-figure text-[13.5px]";

/** Dates and other quiet metadata. */
export const CELL_META = "text-[13.5px] text-[var(--muted)]";
