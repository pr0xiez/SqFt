import { describe, expect, it } from "vitest";
import {
  type BrandTokenSet,
  brandInitials,
  brandStyleSheet,
  brandTokens,
  contrastRatio,
  hexToOklch,
  NEUTRALS,
} from "@/lib/brand/brandTokens";

const WHITE = "#FFFFFF";
const DARK_TEXT = "#0F1012";

/** Smallest contrast of `fg` against every background in `bgs`. */
const minContrast = (fg: string, bgs: string[]) =>
  Math.min(...bgs.map((bg) => contrastRatio(fg, bg)));

/** Hue distance in degrees, wrapping at 360. */
const hueDelta = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/** The spec's numbers are a guide: same lightness to within 0.04 (OKLCH). */
function expectNear(actual: string, expected: string) {
  const a = hexToOklch(actual);
  const e = hexToOklch(expected);
  expect(
    Math.abs(a.l - e.l),
    `${actual} vs ${expected} lightness`
  ).toBeLessThanOrEqual(0.04);
  if (e.c > 0.03) {
    expect(hueDelta(a.h, e.h), `${actual} vs ${expected} hue`).toBeLessThan(12);
  }
}

/** The guarantees the spec makes for every colour, light and dark. */
function expectContrastRules(light: BrandTokenSet, dark: BrandTokenSet) {
  // Light: text on the fill passes 4.5:1, with white or ink.
  expect([WHITE, NEUTRALS.light.ink]).toContain(light.onBrand);
  expect(contrastRatio(light.onBrand, light.brand)).toBeGreaterThanOrEqual(4.5);
  // Light brand-ink passes 4.5:1 on bg, surface and wash.
  expect(
    minContrast(light.brandInk, [
      NEUTRALS.light.bg,
      NEUTRALS.light.surface,
      light.brandWash,
    ])
  ).toBeGreaterThanOrEqual(4.5);
  // Light wash: lightness 0.965, chroma at most 0.03.
  const lw = hexToOklch(light.brandWash);
  expect(Math.abs(lw.l - 0.965)).toBeLessThan(0.01);
  expect(lw.c).toBeLessThanOrEqual(0.032);

  // Dark: the fill stands 3:1 off the surface, with white or #0F1012 text.
  expect(
    contrastRatio(dark.brand, NEUTRALS.dark.surface)
  ).toBeGreaterThanOrEqual(3);
  expect([WHITE, DARK_TEXT]).toContain(dark.onBrand);
  expect(contrastRatio(dark.onBrand, dark.brand)).toBeGreaterThanOrEqual(4.5);
  // Dark brand-ink passes 4.5:1 on dark bg, surface and wash.
  expect(
    minContrast(dark.brandInk, [
      NEUTRALS.dark.bg,
      NEUTRALS.dark.surface,
      dark.brandWash,
    ])
  ).toBeGreaterThanOrEqual(4.5);
  // Dark wash: lightness 0.27, chroma at most 0.04.
  const dw = hexToOklch(dark.brandWash);
  expect(Math.abs(dw.l - 0.27)).toBeLessThan(0.01);
  expect(dw.c).toBeLessThanOrEqual(0.042);
}

describe("contrastRatio", () => {
  it("matches WCAG for the extremes", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });

  it("is symmetric", () => {
    expect(contrastRatio("#2E6B4F", "#FFFFFF")).toBeCloseTo(
      contrastRatio("#FFFFFF", "#2E6B4F"),
      10
    );
  });
});

describe("hexToOklch", () => {
  it("puts white at L 1 and black at L 0 with no chroma", () => {
    expect(hexToOklch("#FFFFFF").l).toBeCloseTo(1, 3);
    expect(hexToOklch("#000000").l).toBeCloseTo(0, 3);
    expect(hexToOklch("#808080").c).toBeLessThan(0.001);
  });
});

/**
 * The spec's worked examples (Studio system, "Customer-facing pages: the
 * contractor's colour"): light fill / text on fill / brand-ink, then dark
 * fill / brand-ink.
 */
const EXAMPLES = [
  {
    name: "Green",
    hex: "#2E6B4F",
    light: { brand: "#2E6B4F", onBrand: "white", brandInk: "#2E6B4F" },
    dark: { brand: "#347155", brandInk: "#5E9B7D" },
  },
  {
    name: "Yellow",
    hex: "#FFD21F",
    light: { brand: "#FFD21F", onBrand: "ink", brandInk: "#846B00" },
    dark: { brand: "#FFD21F", brandInk: "#FFD21F" },
  },
  {
    name: "Pink",
    hex: "#F7B5C8",
    light: { brand: "#F7B5C8", onBrand: "ink", brandInk: "#985D6F" },
    dark: { brand: "#F7B5C8", brandInk: "#F7B5C8" },
  },
  {
    name: "Navy",
    hex: "#1B2A4A",
    light: { brand: "#1B2A4A", onBrand: "white", brandInk: "#1B2A4A" },
    dark: { brand: "#54668A", brandInk: "#7C8FB6" },
  },
  {
    name: "Orange",
    hex: "#FF6A13",
    light: { brand: "#FF6A13", onBrand: "ink", brandInk: "#B84C0F" },
    dark: { brand: "#FF6A13", brandInk: "#FF6A13" },
  },
] as const;

describe("brandTokens: the spec's worked examples", () => {
  for (const ex of EXAMPLES) {
    describe(`${ex.name} ${ex.hex}`, () => {
      const t = brandTokens(ex.hex);

      it("keeps the colour itself as the light fill", () => {
        expect(t.light.brand).toBe(ex.light.brand);
      });

      it("picks the on-brand text the spec gives", () => {
        expect(t.light.onBrand).toBe(
          ex.light.onBrand === "white" ? WHITE : NEUTRALS.light.ink
        );
      });

      it("meets every contrast guarantee", () => {
        expectContrastRules(t.light, t.dark);
      });

      it("lands near the spec's brand-ink and dark values", () => {
        expectNear(t.light.brandInk, ex.light.brandInk);
        expectNear(t.dark.brand, ex.dark.brand);
        expectNear(t.dark.brandInk, ex.dark.brandInk);
      });

      it("keeps the hue", () => {
        const h = hexToOklch(ex.hex).h;
        for (const v of [t.light.brandInk, t.dark.brand, t.dark.brandInk]) {
          expect(hueDelta(hexToOklch(v).h, h)).toBeLessThan(12);
        }
      });
    });
  }

  it("leaves colours that already pass untouched", () => {
    expect(brandTokens("#2E6B4F").light.brandInk).toBe("#2E6B4F");
    expect(brandTokens("#1B2A4A").light.brandInk).toBe("#1B2A4A");
    expect(brandTokens("#FFD21F").dark.brand).toBe("#FFD21F");
    expect(brandTokens("#FF6A13").dark.brandInk).toBe("#FF6A13");
  });
});

describe("brandTokens: no brand colour", () => {
  for (const input of [
    null,
    undefined,
    "",
    "   ",
    "red",
    "#12345",
    "#GGHHII",
  ]) {
    it(`falls back to ink for ${JSON.stringify(input)}`, () => {
      const t = brandTokens(input);
      expect(t.isNeutral).toBe(true);
      expect(t.light.brand).toBe(NEUTRALS.light.ink);
      expect(t.light.onBrand).toBe(WHITE);
      expect(t.light.brandInk).toBe(NEUTRALS.light.ink);
      expect(t.dark.brand).toBe(NEUTRALS.dark.ink);
      expect(t.dark.brandInk).toBe(NEUTRALS.dark.ink);
      expect(t.dark.onBrand).toBe(DARK_TEXT);
      expectContrastRules(t.light, t.dark);
    });
  }
});

describe("brandTokens: input handling", () => {
  it("accepts lowercase and short hex, and normalises to #RRGGBB", () => {
    expect(brandTokens("#2e6b4f").light.brand).toBe("#2E6B4F");
    expect(brandTokens("  #2e6b4f ").light.brand).toBe("#2E6B4F");
    expect(brandTokens("#fd0").light.brand).toBe("#FFDD00");
    expect(brandTokens("#fd0").isNeutral).toBe(false);
  });

  it("darkens a mid colour that neither text passes on until white does", () => {
    // White and ink both sit near 4.2:1 on this blue.
    const hex = "#2C7BE5";
    expect(contrastRatio(WHITE, hex)).toBeLessThan(4.5);
    expect(contrastRatio(NEUTRALS.light.ink, hex)).toBeLessThan(4.5);
    const t = brandTokens(hex);
    expect(t.light.onBrand).toBe(WHITE);
    expect(contrastRatio(WHITE, t.light.brand)).toBeGreaterThanOrEqual(4.5);
    expect(hexToOklch(t.light.brand).l).toBeLessThan(hexToOklch(hex).l);
    expect(
      hueDelta(hexToOklch(t.light.brand).h, hexToOklch(hex).h)
    ).toBeLessThan(8);
    expectContrastRules(t.light, t.dark);
  });

  it("holds the rules for extreme colours", () => {
    for (const hex of [
      "#000000",
      "#FFFFFF",
      "#FF0000",
      "#00FF00",
      "#0000FF",
      "#00FFFF",
      "#FF00FF",
      "#808080",
      "#c0341a",
      "#3d6b4a",
      "#0a0a0a",
      "#f5f5f5",
    ]) {
      const t = brandTokens(hex);
      expectContrastRules(t.light, t.dark);
    }
  });

  it("only ever emits #RRGGBB values", () => {
    const t = brandTokens("#7B2FBE");
    for (const set of [t.light, t.dark]) {
      for (const v of Object.values(set)) {
        expect(v).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
  });
});

describe("brandStyleSheet", () => {
  const css = brandStyleSheet(brandTokens("#2E6B4F"));

  it("sets the light values on the page root", () => {
    expect(css).toMatch(
      /\[data-brand-root\]\s*\{[^}]*--brand:\s*#2E6B4F;[^}]*--on-brand:\s*#FFFFFF;/
    );
  });

  it("swaps in the dark values for the OS preference and an explicit choice", () => {
    expect(css).toContain("@media (prefers-color-scheme: dark)");
    expect(css).toContain(":root:not([data-theme=light]) [data-brand-root]");
    expect(css).toContain("[data-theme=dark] [data-brand-root]");
    const darkBrand = brandTokens("#2E6B4F").dark.brand;
    expect(css).toContain(`--brand: ${darkBrand};`);
  });

  it("points the accent tokens at the brand so shared components follow it", () => {
    expect(css).toContain("--accent: var(--brand);");
    expect(css).toContain("--on-accent: var(--on-brand);");
    expect(css).toContain("--accent-ink: var(--brand-ink);");
    expect(css).toContain("--accent-wash: var(--brand-wash);");
  });

  it("emits no quotes or markup, so it is safe as <style> text", () => {
    expect(css).not.toMatch(/["'<>&]/);
  });
});

describe("brandInitials", () => {
  it("takes the first letters of the first two words", () => {
    expect(brandInitials("Johnson Flooring Co.")).toBe("JF");
    expect(brandInitials("all about hardwood")).toBe("AA");
  });

  it("handles one word, punctuation and empty names", () => {
    expect(brandInitials("Acme")).toBe("A");
    expect(brandInitials("  & Sons Tile ")).toBe("ST");
    expect(brandInitials("")).toBe("");
  });
});
