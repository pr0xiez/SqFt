import type { Page } from "@playwright/test";

/**
 * Finds layout collisions a reader would notice: text drawn over other text,
 * and content cut off at the edge of a card, table or the page. Deliberate
 * truncation (`text-overflow: ellipsis`), scrollers, closed off-screen panels
 * and layers that float on purpose (sticky, fixed, absolute) are fine.
 */
export async function findLayoutCollisions(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type Box = {
      node: Node;
      layer: Element | null;
      text: string;
      l: number;
      t: number;
      r: number;
      b: number;
    };
    const root = document.querySelector("main") ?? document.body;
    const out = new Set<string>();
    const boxes: Box[] = [];

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.textContent?.trim();
      const parent = node.parentElement;
      if (!text || !parent?.checkVisibility({ visibilityProperty: true }))
        continue;
      if (parent.closest(".sr-only, option, textarea, style, script")) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        // Trim line-height slack so stacked lines don't count as touching.
        const slack = rect.height * 0.2;
        const box: Box = {
          node,
          layer: null,
          text: text.slice(0, 40),
          l: rect.left,
          t: rect.top + slack,
          r: rect.right,
          b: rect.bottom - slack,
        };
        let scrolls = false;
        for (
          let el: Element | null = parent;
          el && el !== root;
          el = el.parentElement
        ) {
          const style = getComputedStyle(el);
          if (!box.layer && !["static", "relative"].includes(style.position))
            box.layer = el;
          if (style.overflowX === "visible") continue;
          const edge = el.getBoundingClientRect();
          if (style.overflowX === "auto" || style.overflowX === "scroll")
            scrolls = true;
          else if (
            !scrolls &&
            style.textOverflow !== "ellipsis" &&
            box.r > edge.right + 1
          )
            out.add(`cut off: "${box.text}"`);
          box.l = Math.max(box.l, edge.left);
          box.r = Math.min(box.r, edge.right);
        }
        const pageRight = root.getBoundingClientRect().right;
        if (box.l >= pageRight) continue;
        if (!scrolls && box.r > pageRight + 1)
          out.add(`off the page: "${box.text}"`);
        if (box.r - box.l > 1) boxes.push(box);
      }
    }

    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        if (a.node === b.node || a.layer !== b.layer) continue;
        if (
          Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 &&
          Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2
        )
          out.add(`overlap: "${a.text}" / "${b.text}"`);
      }
    return [...out];
  });
}
