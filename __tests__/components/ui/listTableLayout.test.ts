import { describe, expect, it } from "vitest";
import {
  type ColumnSize,
  listTableCss,
  listTableLayout,
} from "@/components/ui/listTableLayout";

const COLUMNS: ColumnSize[] = [
  { id: "number", width: 84 },
  { id: "customer", width: 150, grow: true },
  { id: "amount", width: 120, drop: 2 },
  { id: "age", width: 96, keepWhenFolded: true },
  { id: "sent", width: 116, drop: 1 },
];

describe("listTableLayout", () => {
  it("drops columns in order, then folds", () => {
    const { steps, folded } = listTableLayout(COLUMNS);
    expect(steps.map((s) => [s.minWidth, s.columns.join(" ")])).toEqual([
      [566, "number customer amount age sent"],
      [450, "number customer amount age"],
      [330, "number customer age"],
    ]);
    expect(folded.columns).toEqual(["customer", "age"]);
  });

  it("never shows columns wider than the table", () => {
    for (let width = 250; width <= 1400; width++) {
      const step = listTableLayout(COLUMNS).steps.find(
        (s) => width >= s.minWidth
      );
      if (!step) continue; // folded
      const needed = COLUMNS.filter((c) => step.columns.includes(c.id)).reduce(
        (sum, c) => sum + c.width,
        0
      );
      expect(needed).toBeLessThanOrEqual(width);
    }
  });

  it("drops columns that share a number together", () => {
    const { steps } = listTableLayout([
      { id: "a", width: 100, grow: true },
      { id: "b", width: 50, drop: 1 },
      { id: "c", width: 50, drop: 1 },
    ]);
    expect(steps.map((s) => s.columns)).toEqual([["a", "b", "c"], ["a"]]);
  });

  it("rejects a table without exactly one grow column, or one that drops", () => {
    expect(() => listTableLayout([{ id: "a", width: 10 }])).toThrow(/one grow/);
    expect(() =>
      listTableLayout([{ id: "a", width: 10, grow: true, drop: 1 }])
    ).toThrow(/can't drop/);
  });
});

describe("listTableCss", () => {
  it("has nothing React would escape, which would break hydration", () => {
    expect(listTableCss("lt-r1", COLUMNS)).not.toMatch(/[<>&"']/);
  });
});
