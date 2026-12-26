# SqFt app design system

The App and the marketing site (`www/`) share the **Studio** system; its spec,
with the reasoning behind each choice, is
`docs/superpowers/specs/2026-12-15-studio-system.md`. In short: Geist for
everything and Geist Mono for figures, a warm white (light) or near black
(dark) ground with white cards, and one blueprint blue accent that is rationed.
Customer-facing pages swap blueprint for the contractor's colour. Tokens and
utilities live in `app/globals.css`; shared components in `components/ui/`.
When in doubt, copy the reference screens: `components/estimates/EstimateList.tsx`
(list page), `components/dashboard/*` (cards, stats, meters) and
`app/(auth)/login/page.tsx` (forms).

## Design canvas

Screens are reviewed and edited outside the app in two private Claude artifacts:

- [SqFt Screens](https://claude.ai/artifact/Rv278pv5nyCPypL7NYkYFF): the `Current app`
  page holds copies of shipped screens at 1280px and 390px, the `Proposals` page
  holds changes under review.
- [SqFt Design System](https://claude.ai/artifact/LHRTVbeaotkD6ppPvjTKpF): tokens and
  the real `components/ui` components, rendered live.

The code stays the source of truth. Approved proposals are built here through a
PR, and the artifacts are refreshed after the UI or tokens change. The boards use
the app's own Tailwind classes, so markup maps back directly.

The owner edits both by hand, so **read the live files and comments before
changing anything**, and ask before replacing an edit. How to refresh them, with
the capture script and sample data, is in
[`.claude/skills/design-canvas/SKILL.md`](../.claude/skills/design-canvas/SKILL.md).

## Tokens

Always reference tokens as `var(--x)` (e.g. `text-[var(--muted)]`) or their
Tailwind names (`text-muted`, `bg-ok-wash`). Never hard-code hex values or
`text-white` / `bg-black`.

| Token | Use |
| --- | --- |
| `--bg` | The warm page ground. |
| `--surface` | Cards, panels, list containers, fields. |
| `--surface-2` | Soft fills: `default` buttons, neutral badges, seg tracks, meter tracks, skeletons, inner groups inside a card. |
| `--paper` | Things that float: dialogs, sheets, slide panels, menus, the tab bar. |
| `--ink` / `--ink-2` / `--muted` | Primary text / secondary text / labels and meta. |
| `--line` / `--line-2` | Hairlines and dark-mode card edges / stronger dividers. |
| `--field-border` | The 3:1 edge every input gets. |
| `--hover` / `--press` | Translucent washes for hover / pressed rows and ghost buttons. |
| `--accent` | Blueprint **fills**: the one primary button per view, active indicators, selection, meters. Text on it is `--on-accent`. |
| `--accent-ink` | Blueprint **text**: links, the active tab, `info` badges. |
| `--accent-wash` | Blueprint tint behind `info` badges and selected things. |
| `--ok` / `--warn` / `--bad` + `-wash` | Status only, always with an icon and a word: approved/paid, partial/needs attention, declined/overdue/errors/destructive. Never decoration. |
| `--focus` | The focus ring. |
| `--card-border` / `--shadow-sm` | What the `card` class uses: no edge + soft shadow in light, a `--line` edge and no shadow in dark. |
| `--shadow` (`--shadow-md`) | Floating things only (menus, dialogs, sheets, toasts). |
| `--scrim` | Backdrop behind dialogs and sheets. |
| `--toast-bg` / `--toast-fg` | The ink toast pill. |
| `--grid` | The blueprint grid motif (`bg-grid`): sign-in and empty states only. |
| `--r` 12 / `--r-in` 8 / `--r-card` 16 / `--r-sheet` 24 | Controls and fields / small nested things / cards / sheet tops. Pills use `rounded-full`. |
| `--ease` | `cubic-bezier(.16,1,.3,1)`, the only easing curve. |

Dark mode follows the OS by default; `ThemeToggle` stores an explicit choice and
sets `<html data-theme>`. Every token has a dark value, so styling with tokens is
dark-mode safe by construction.

## Type

- **Geist** for all text, weights 400 / 500 / 600 only (`font-normal`,
  `font-medium`, `font-semibold`).
- **Mono (`type-figure`) is for figures only**: money, areas, quantities, rates,
  percentages, record numbers (`#5001`), times (`09:30`). Never for labels,
  buttons, headings or sentences.
- **No uppercase micro-labels or eyebrows.** Labels are sentence case, 13px,
  `--muted`. (`type-eyebrow` survives only as an alias of a muted label.)
- Nothing smaller than 12px. Body 15 to 16px (inputs 16px on phones), dense
  desktop tables 14px, labels and meta 13px.

| Utility | Use |
| --- | --- |
| `type-title` | Page titles (24 phone, 28 desktop). Use `<PageHeader>` rather than applying it by hand. |
| `type-display` | Big public headings (review pages, sign-in, error pages). |
| `type-heading` | Card and section headings, dialog titles (18/24). |
| `type-label` | Field, column and stat labels. |
| `type-figure` | Mono + tabular numerals for figures. |
| `type-stat` | Big figures (KPIs, totals). Set size alongside. |

## Shape and surfaces

- Pills (`rounded-full`): buttons, badges, tags, filter pills, segmented
  controls, avatars, search fields, the toast.
- 12 (`rounded-[var(--r)]`, Tailwind `rounded`/`-md`/`-lg`): fields and other
  controls. 8 (`--r-in`, `rounded-sm`): small things inside them, menu items.
  16 (`--r-card`, `rounded-xl`/`-2xl`): cards. 24 (`--r-sheet`, `rounded-3xl`):
  the top corners of sheets.
- Cards: the `card` class (or `<Card>`). White on the warm ground, soft shadow
  in light, a line in dark. Never put a card inside a card: group inner
  content with a `--surface-2` fill or hairlines.
- Overlays (`Modal`, `SlidePanel`, `NavDrawer`, menus) use `--paper` +
  `--shadow`. On phones, dialogs and the nav menu are bottom sheets.

## Width: follow the container, not the window

From 768px the sidebar takes 236px of the window, so a page has 450px at 768 and
706px at 1024. `md:`/`lg:` can't see that. Any grid beside the sidebar sizes its
columns with container queries: `@container` on a wrapper, `@[600px]:grid-cols-…`
on the grid. Don't put `@container` around a dialog or slide-over; it can trap
their `position: fixed`. Lists of records use `ListTable`, which does all this.

`__tests__/app/window-sized-grids.test.ts` rejects window-sized grids, and
`tests/e2e/narrow-layout.spec.ts` checks every page for overlapping or cut-off
text from 390 to 1280px. Add new pages to its list.

## Components (`components/ui/`)

| Component | Notes |
| --- | --- |
| `Button`, `buttonClasses()` | Pills. Variants: `primary` (blueprint: **one main action per view**), `default` (`--surface-2` fill, most actions), `ink` (solid ink: a strong secondary, and the "+ New" launcher), `ghost` (tertiary, icon buttons), `danger` (`--bad` text, wash on hover). Sizes `sm` (36 on desktop, 44 on phones), `md` 44, `lg` 52, plus round `icon` (44) and `icon-sm` (36 desktop, 44 phones) for icon-only buttons (always with an `aria-label`). SVG icons inside are auto-sized; don't override them. Use `buttonClasses()` for links that look like buttons. |
| `icons.ts` | Phosphor icons (regular weight; `fill` for active nav, `bold` inside badges). Import from `@/components/ui/icons`, never hand-draw SVGs or use text glyphs (`→ ✓ ✕ ▾ ☾`) as icons. Decorative icons get `aria-hidden="true"`; icon-only buttons get `aria-label`. |
| `PageHeader`, `BackLink`, `MetaSep` | Title + optional `kicker` (back link / date), `meta` line and `actions`. `MetaSep` hides itself on phones, where meta lines wrap. |
| `Breadcrumbs`, `recordTrail` | The record trail in a detail page's `kicker` (Customers → customer → site measure → estimate). Ancestors only; phones collapse it to a back link to the nearest parent. |
| `Card`, `CardLink` | Card with optional `title`, `sub`, `action`; `flush` for edge-to-edge lists. `CardLink` is the blueprint "View all" link. |
| `Stat` | Label + mono figure + optional sub line. The figure inherits its colour, so `valueClassName` can tint it. |
| `TapeMeter` | A plain 8px meter (blueprint fill on a `--surface-2` track) with an optional ink target tick. Keeps its tape-era name. Use it for progress toward a total, not for decoration. |
| `StatusBadge`, `Tag`, `statusMeta`, `statusTone`, `TONE_CLASSES`, `TONE_TEXT` | 28px pills: wash + icon + word. Tones: `neutral` (draft, void struck through), `info` (sent, viewed: blueprint), `pending` (partial: amber), `ok` (approved, paid), `bad` (declined, overdue). Every estimate/invoice status renders through `StatusBadge`; `Tag` is the same pill for non-status labels. |
| `SourceBadge`, `CrewAvatar` | Neutral source pill; initials on a soft per-person tint with a `--surface` ring. |
| `ListToolbar`, `SearchInput`, `FilterPill`, `DensityToggle` | List page toolbar: pill search, filter pills (ink when on). On phones the pills scroll sideways. |
| `ListTable` | **Every list of records.** Declare columns with a `width`, mark the one that names the row `grow`, and give the expendable ones a `drop` order. It shows as many columns as fit the table, then folds each row to the main cell plus `foldedMeta`. |
| `table.ts` | Text classes for cells (`CELL_PRIMARY`, `CELL_SUB`, `CELL_FIGURE`, `CELL_META`; numeric columns right-align), plus `TABLE_SHELL`, `TABLE_HEAD_CELL` and `CELL` for lists whose rows are forms (members, templates), which lay out their own grid. |
| `SortableHeader`, `Pagination` | Sortable column header; paginator with the page ruler. |
| `EmptyState`, `LoadingRows`, `LoadingLine`, `ErrorState` | Every list/card has loading, empty and error states. Empty: a grid-motif tile, a heading, one action. Error: a `--bad-wash` icon disc. `LoadingRows`/`LoadingLine` keep a screen-reader "Loading…" string (e2e waits on it). |
| `Modal`, `SlidePanel`, `Toast` | Dialog (bottom sheet with a grab handle on phones), right-hand panel (full-height sheet on phones), ink toast pill at the bottom centre. |
| `SideNav`, `NavMenu`, `MobileTabBar`, `NavDrawer`, `AccountBlock` | Desktop rail on `--bg` with the active item as a white raised pill; phone tab bar on `--paper` with a 48px ink "+ New" circle in the middle; the full menu as a bottom sheet. |
| `ThemeToggle`, `BrandMark` | System/light/dark segmented control; the room-corner mark + lowercase `sqft` lockup. |

### CSS classes (`app/globals.css`, components layer)

- `field` on every text `input`, `select` and `textarea` (48px on phones, 44 on
  desktop, white, 12px corners, 16px text on phones so iOS doesn't zoom,
  `--field-border`, `--focus` ring, invalid via `aria-invalid` in `--bad`).
  Dense grids (the estimate builder) may shrink on desktop only.
- `field-label` above a field (never placeholder-as-label), `field-hint` and
  `field-error` below it.
- `seg` for segmented controls: a pill track; children with
  `aria-pressed="true"` (or `aria-checked` / `aria-selected` / `data-active`)
  get the raised pill thumb.
- `card` for cards (see above).
- `tape-blade` for the meter's fill (used by `TapeMeter`).
- `bg-grid` (utility) for the blueprint grid motif; `no-scrollbar` for
  horizontal scrollers.

## Customer-facing pages

The estimate and invoice review pages and customer emails use the contractor's
`Organization.brandColor` in place of blueprint, derived into `--brand`,
`--on-brand`, `--brand-wash` and `--brand-ink` (light and dark) so any colour
passes contrast; see the Studio spec. No colour set: they use ink.

## Copy and content rules

- Keep existing labels, placeholders and accessible names: e2e and unit tests
  select by them. Restyling never changes what a control says.
- No em dashes (`—`) or en dashes (`–`) in UI-authored strings; use a hyphen,
  comma, colon or a new sentence. Empty values render `-`.
- No decorative dots, no section numbers (`01`, `02`) as labels, no fake data
  (static sparkbars, placeholder columns that never fill).

## Motion

Motion is feedback, not decoration: press (`active:scale-[0.98]`), hover shifts
on arrows, overlays sliding in with `--ease` (160ms for controls, 280ms for
sheets), meters filling once. Animate `transform` and `opacity` only. `prefers-reduced-motion` collapses all
of it globally.

## Z-index scale

Sticky app chrome 60, menus 300, slide panels 400/401, modals 500, toasts 900.
