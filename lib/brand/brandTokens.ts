/**
 * The contractor's colour on customer-facing pages and emails.
 *
 * `Organization.brandColor` can be any colour, so the review pages and the
 * customer emails don't use it raw: they derive four tokens from it, in OKLCH,
 * keeping its hue (spec: docs/superpowers/specs/2026-12-15-studio-system.md,
 * "Customer-facing pages: the contractor's colour").
 *
 * - `brand` / `onBrand`: the button fill and its text. Light: the colour
 *   itself with white or ink text, whichever passes 4.5:1; if neither does,
 *   darken it until white passes. Dark: lift it until it stands 3:1 off the
 *   surface, with white or `#0F1012` text at 4.5:1.
 * - `brandWash`: a tint at lightness 0.965, chroma at most 0.03 (dark: 0.27,
 *   at most 0.04).
 * - `brandInk`: the total, links, text on the wash. Darken (dark: lift) until
 *   it passes 4.5:1 on the page ground, the surface and the wash.
 *
 * No colour, or one that doesn't parse: the page uses ink as its accent, so
 * it reads as neutral, not as SqFt.
 *
 * Pure and dependency-free: sRGB <-> OKLCH (Björn Ottosson's OKLab) and WCAG 2
 * contrast are implemented here. Every search tests the final, 8-bit rounded
 * hex, so the guarantees hold for exactly what is emitted.
 */

export interface BrandTokenSet {
  /** Button fill (and the header disc). */
  brand: string;
  /** Text on `brand`. */
  onBrand: string;
  /** Soft tint behind brand text. */
  brandWash: string;
  /** Brand-coloured text: the total, links, text on the wash. */
  brandInk: string;
}

export interface BrandTokens {
  light: BrandTokenSet;
  dark: BrandTokenSet;
  /** True when no usable brand colour was given and the tokens fall back to ink. */
  isNeutral: boolean;
}

/** The Studio neutrals the tokens are checked against. Mirrors app/globals.css. */
export const NEUTRALS = {
  light: { bg: "#F7F7F5", surface: "#FFFFFF", ink: "#17181A" },
  dark: { bg: "#0F1012", surface: "#17181B", ink: "#EDEDEF" },
} as const;

const WHITE = "#FFFFFF";
/** Dark-mode text on a light brand fill (the dark `--bg`). */
const DARK_ON_BRAND = "#0F1012";

const TEXT_MIN = 4.5;
const FILL_MIN = 3;
const STEP = 0.002;

// ── Colour math ─────────────────────────────────────────────────────────────

type Rgb = [number, number, number];
export interface Oklch {
  l: number;
  c: number;
  /** Hue in degrees, 0 to 360. 0 for greys. */
  h: number;
}

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#RGB` / `#RRGGBB` (any case, optional `#`) to `#RRGGBB`, or null. */
function normalizeHex(input: string | null | undefined): string | null {
  if (typeof input !== "string") return null;
  const m = HEX_RE.exec(input.trim());
  if (!m) return null;
  const body =
    m[1].length === 3
      ? m[1]
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : m[1];
  return `#${body.toUpperCase()}`;
}

function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function rgbToHex(rgb: Rgb): string {
  return `#${rgb
    .map((v) =>
      Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")
    .toUpperCase()}`;
}

const toLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

function linearToOklch([r, g, b]: Rgb): Oklch {
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const c = Math.hypot(A, B);
  const h = c < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return { l: L, c, h };
}

function oklchToLinear({ l, c, h }: Oklch): Rgb {
  const rad = (h * Math.PI) / 180;
  const A = c * Math.cos(rad);
  const B = c * Math.sin(rad);
  const l_ = l + 0.3963377774 * A + 0.2158037573 * B;
  const m_ = l - 0.1055613458 * A - 0.0638541728 * B;
  const s_ = l - 0.0894841775 * A - 1.291485548 * B;
  const L3 = l_ ** 3;
  const M3 = m_ ** 3;
  const S3 = s_ ** 3;
  return [
    4.0767416621 * L3 - 3.3077115913 * M3 + 0.2309699292 * S3,
    -1.2684380046 * L3 + 2.6097574011 * M3 - 0.3413193965 * S3,
    -0.0041960863 * L3 - 0.7034186147 * M3 + 1.707614701 * S3,
  ];
}

export function hexToOklch(hex: string): Oklch {
  return linearToOklch(hexToRgb(hex).map(toLinear) as Rgb);
}

const inGamut = (rgb: Rgb) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

/**
 * OKLCH to hex, keeping lightness and hue: a colour outside sRGB loses chroma
 * (binary search) until it fits, rather than shifting hue by clipping.
 */
function oklchToHex({ l, c, h }: Oklch): string {
  const L = Math.min(1, Math.max(0, l));
  let lin = oklchToLinear({ l: L, c, h });
  if (!inGamut(lin)) {
    let lo = 0;
    let hi = c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear({ l: L, c: mid, h }))) lo = mid;
      else hi = mid;
    }
    lin = oklchToLinear({ l: L, c: lo, h });
  }
  return rgbToHex(lin.map((v) => toGamma(Math.min(1, Math.max(0, v)))) as Rgb);
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two `#RRGGBB` colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const passesOn = (fg: string, bgs: readonly string[], min: number) =>
  bgs.every((bg) => contrastRatio(fg, bg) >= min);

/**
 * Walk the colour's OKLCH lightness up or down (hue and chroma kept, chroma
 * trimmed only to stay in sRGB) until `ok` holds. Returns the colour itself
 * when it already passes. Always terminates: white or black satisfies every
 * check this module asks of it.
 */
function adjustLightness(
  hex: string,
  direction: "darken" | "lighten",
  ok: (candidate: string) => boolean
): string {
  if (ok(hex)) return hex;
  const start = hexToOklch(hex);
  const sign = direction === "darken" ? -1 : 1;
  for (let l = start.l + sign * STEP; l >= 0 && l <= 1; l += sign * STEP) {
    const candidate = oklchToHex({ ...start, l });
    if (ok(candidate)) return candidate;
  }
  return direction === "darken" ? "#000000" : WHITE;
}

function wash(hex: string, lightness: number, maxChroma: number): string {
  const { c, h } = hexToOklch(hex);
  return oklchToHex({ l: lightness, c: Math.min(c, maxChroma), h });
}

// ── Tokens ──────────────────────────────────────────────────────────────────

function lightTokens(hex: string): BrandTokenSet {
  const { bg, surface, ink } = NEUTRALS.light;
  let brand = hex;
  let onBrand: string;
  if (contrastRatio(WHITE, brand) >= TEXT_MIN) onBrand = WHITE;
  else if (contrastRatio(ink, brand) >= TEXT_MIN) onBrand = ink;
  else {
    brand = adjustLightness(
      hex,
      "darken",
      (c) => contrastRatio(WHITE, c) >= TEXT_MIN
    );
    onBrand = WHITE;
  }
  const brandWash = wash(hex, 0.965, 0.03);
  const brandInk = adjustLightness(hex, "darken", (c) =>
    passesOn(c, [bg, surface, brandWash], TEXT_MIN)
  );
  return { brand, onBrand, brandWash, brandInk };
}

function darkTokens(hex: string): BrandTokenSet {
  const { bg, surface } = NEUTRALS.dark;
  const textOn = (c: string) =>
    contrastRatio(WHITE, c) >= TEXT_MIN ||
    contrastRatio(DARK_ON_BRAND, c) >= TEXT_MIN;
  // Lift until the fill stands off the surface; if it then lands in the narrow
  // band where neither white nor dark text reaches 4.5:1, keep lifting until
  // dark text does.
  const brand = adjustLightness(
    hex,
    "lighten",
    (c) => contrastRatio(c, surface) >= FILL_MIN && textOn(c)
  );
  const onBrand =
    contrastRatio(WHITE, brand) >= TEXT_MIN ? WHITE : DARK_ON_BRAND;
  const brandWash = wash(hex, 0.27, 0.04);
  const brandInk = adjustLightness(hex, "lighten", (c) =>
    passesOn(c, [bg, surface, brandWash], TEXT_MIN)
  );
  return { brand, onBrand, brandWash, brandInk };
}

/**
 * The contractor's colour as light and dark token sets. Accepts whatever
 * `Organization.brandColor` holds: empty, null or unparseable input falls back
 * to ink (neutral).
 */
export function brandTokens(
  brandColor: string | null | undefined
): BrandTokens {
  const hex = normalizeHex(brandColor);
  if (!hex) {
    return {
      light: lightTokens(NEUTRALS.light.ink),
      dark: darkTokens(NEUTRALS.dark.ink),
      isNeutral: true,
    };
  }
  return { light: lightTokens(hex), dark: darkTokens(hex), isNeutral: false };
}

// ── CSS ─────────────────────────────────────────────────────────────────────

/** The attribute that marks a customer-facing page root. */
export const BRAND_ROOT_ATTR = "data-brand-root";
const ROOT = `[${BRAND_ROOT_ATTR}]`;

/** A token set as CSS custom properties, e.g. for a `style` prop. */
export function brandCssVariables(set: BrandTokenSet): Record<string, string> {
  return {
    "--brand": set.brand,
    "--on-brand": set.onBrand,
    "--brand-wash": set.brandWash,
    "--brand-ink": set.brandInk,
  };
}

const declarations = (set: BrandTokenSet) =>
  Object.entries(brandCssVariables(set))
    .map(([k, v]) => `${k}: ${v};`)
    .join(" ");

/**
 * The page root's stylesheet: light values on `[data-brand-root]`, dark values
 * under the same two selectors app/globals.css uses for dark (the OS
 * preference unless light was picked, and an explicit dark choice). It also
 * points the blueprint `--accent*` and `--focus` tokens at the brand, so the
 * shared components inside (primary `Button`, `StatusBadge`, focus rings)
 * take the contractor's colour without knowing about it.
 *
 * Inline styles can't hold media queries, so render this in a `<style>`
 * element. Every value is a normalised hex this module built, never the raw
 * input, and the text has no quotes or markup.
 */
export function brandStyleSheet(tokens: BrandTokens): string {
  const accents = [
    "--accent: var(--brand);",
    "--on-accent: var(--on-brand);",
    "--accent-hover: color-mix(in oklab, var(--brand) 86%, var(--ink));",
    "--accent-ink: var(--brand-ink);",
    "--accent-wash: var(--brand-wash);",
    "--focus: var(--brand-ink);",
  ].join(" ");
  const dark = declarations(tokens.dark);
  return [
    `${ROOT} { ${declarations(tokens.light)} ${accents} }`,
    `@media (prefers-color-scheme: dark) { :root:not([data-theme=light]) ${ROOT} { ${dark} } }`,
    `[data-theme=dark] ${ROOT} { ${dark} }`,
  ].join("\n");
}

/**
 * Up to two initials for the header disc: the first letter of each of the
 * first two words that start with a letter or digit ("Johnson Flooring Co."
 * gives "JF").
 */
export function brandInitials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
