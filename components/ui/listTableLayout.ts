/**
 * Works out which columns of a `ListTable` fit, from the widths the columns
 * ask for. Pure: no DOM, so the "columns never collide" rule is unit-tested.
 */

export interface ColumnSize {
  /** Letters, digits and dashes; names the column in the generated CSS. */
  id: string;
  /** Pixels the column needs, cell padding included. The `grow` column treats
   *  it as a minimum; every other column gets exactly this. */
  width: number;
  /** Takes the leftover space. Exactly one column, the one naming the row. */
  grow?: boolean;
  /** Can be left out when space is short. 1 goes first, then 2, and so on. */
  drop?: number;
  /** Stays beside the `grow` column when the rows fold. */
  keepWhenFolded?: boolean;
}

export interface LayoutStep {
  /** The step applies from this table width up to the next step's. */
  minWidth: number;
  /** Ids of the columns shown, in order. */
  columns: string[];
  template: string;
}

export interface ListTableLayout {
  /** Widest first; the last step's `minWidth` is where rows start to fold. */
  steps: LayoutStep[];
  folded: { columns: string[]; template: string };
}

export function listTableLayout(
  columns: readonly ColumnSize[]
): ListTableLayout {
  const grow = columns.filter((c) => c.grow);
  if (grow.length !== 1)
    throw new Error(`ListTable needs one grow column, got ${grow.length}`);
  if (grow[0].drop !== undefined)
    throw new Error("ListTable's grow column can't drop");

  const step = (shown: readonly ColumnSize[]): LayoutStep => ({
    minWidth: shown.reduce((sum, c) => sum + c.width, 0),
    columns: shown.map((c) => c.id),
    template: shown
      .map((c) => (c.grow ? "minmax(0,1fr)" : `${c.width}px`))
      .join(" "),
  });

  const steps = [step(columns)];
  let shown = columns;
  const drops = new Set(columns.flatMap((c) => c.drop ?? []));
  for (const drop of [...drops].sort((a, b) => a - b)) {
    shown = shown.filter((c) => c.drop !== drop);
    steps.push(step(shown));
  }

  const kept = columns.filter((c) => c.grow || c.keepWhenFolded);
  return {
    steps,
    folded: {
      columns: kept.map((c) => c.id),
      template: kept.map((c) => (c.grow ? "minmax(0,1fr)" : "auto")).join(" "),
    },
  };
}

/**
 * The layout as container queries on the table itself, so it follows the space
 * the table has rather than the window, which ignores the open sidebar.
 * Full layout is the base; narrower tables override it.
 */
export function listTableCss(
  scope: string,
  columns: readonly ColumnSize[]
): string {
  const { steps, folded } = listTableLayout(columns);
  const hide = (shown: string[]) => {
    const hidden = columns.filter((c) => !shown.includes(c.id));
    return hidden.length === 0
      ? ""
      : `${hidden.map((c) => `.${scope} .lt-col-${c.id}`).join(",")}{display:none}`;
  };
  const below = (width: number, css: string) =>
    `@container list-table (max-width:${width - 0.02}px){${css}}`;

  return [
    `.${scope}{container:list-table / inline-size}`,
    `.${scope} .lt-grid{display:grid;grid-template-columns:${steps[0].template}}`,
    ...steps
      .slice(1)
      .map((s, i) =>
        below(
          steps[i].minWidth,
          `.${scope} .lt-grid{grid-template-columns:${s.template}}${hide(s.columns)}`
        )
      ),
    `@container list-table (min-width:${steps[steps.length - 1].minWidth}px){.${scope} .lt-fold{display:none}}`,
    below(
      steps[steps.length - 1].minWidth,
      `.${scope} .lt-grid{grid-template-columns:${folded.template}}.${scope} .lt-head,.${scope} .lt-unfolded{display:none}${hide(folded.columns)}`
    ),
  ].join("\n");
}
