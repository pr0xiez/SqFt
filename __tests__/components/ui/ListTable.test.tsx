// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { type ListColumn, ListTable } from "@/components/ui/ListTable";

type Row = { id: number; name: string; total: number };
const ROWS: Row[] = [
  { id: 1, name: "Okafor", total: 12 },
  { id: 2, name: "Delgado", total: 7 },
];
const COLUMNS: ListColumn<Row, "name">[] = [
  {
    id: "name",
    header: "Customer",
    sortKey: "name",
    width: 150,
    grow: true,
    cell: (r) => r.name,
  },
  {
    id: "total",
    header: "Total",
    width: 100,
    align: "right",
    cell: (r) => `$${r.total}`,
  },
];
const base = {
  columns: COLUMNS,
  rows: ROWS,
  rowKey: (r: Row) => r.id,
  foldedMeta: (r: Row) => `${r.total} due`,
};

describe("ListTable", () => {
  it("opens the clicked row", () => {
    const onRowClick = vi.fn();
    render(<ListTable {...base} onRowClick={onRowClick} />);
    fireEvent.click(screen.getByRole("button", { name: /Delgado/ }));
    expect(onRowClick).toHaveBeenCalledWith(ROWS[1]);
  });

  it("renders plain rows when the cells carry their own links", () => {
    render(<ListTable {...base} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Okafor")).toBeDefined();
  });

  it("makes only columns with a sort key sortable", () => {
    const onSort = vi.fn();
    render(<ListTable {...base} onSort={onSort} />);
    const sortable = screen.getAllByRole("button", { name: /^Sort by/ });
    expect(sortable).toHaveLength(1);
    fireEvent.click(sortable[0]);
    expect(onSort).toHaveBeenCalledWith("name");
  });

  it("shows the placeholder in place of the rows and footer", () => {
    render(<ListTable {...base} placeholder="No rows" footer="Page 1" />);
    expect(screen.getByText("No rows")).toBeDefined();
    expect(screen.queryByText("Okafor")).toBeNull();
    expect(screen.queryByText("Page 1")).toBeNull();
  });
});
