import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `md:grid-cols-…` follows the window, but pages beside the open sidebar have
 * 236px less than that, which is how columns ended up on top of each other.
 * Only layouts that never sit beside the sidebar may size columns that way.
 */
const NOT_BESIDE_THE_SIDEBAR = [
  "app/(auth)/layout.tsx",
  "components/customers/NewCustomerPanel.tsx",
  "components/invoices/CreateInvoiceDialog.tsx",
  "components/invoices/PublicInvoiceView.tsx",
];

// xl: is left out: from 1280px a page has 960px even with the sidebar open.
const WINDOW_SIZED = /(?<![\w@-])(?:max-)?(?:sm|md|lg):grid-cols-/;

const root = join(__dirname, "../..");
const files = ["app", "components"].flatMap((dir) =>
  readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => `${dir}/${f}`)
);

describe("grids beside the sidebar", () => {
  it("size their columns to their container, not the window", () => {
    const offenders = files.filter(
      (f) =>
        !NOT_BESIDE_THE_SIDEBAR.includes(f) &&
        WINDOW_SIZED.test(readFileSync(join(root, f), "utf8"))
    );
    expect(
      offenders,
      "Use ListTable for a list of records. For anything else, put @container on a wrapper and @[600px]:grid-cols-… on the grid. See docs/design-system.md."
    ).toEqual([]);
  });
});
