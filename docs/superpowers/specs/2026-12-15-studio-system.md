# Studio: the SqFt design system (proposal)

Status: draft, 2026-12-15. Chosen direction from
[the redesign spec](2026-12-15-redesign-design.md). Boards on the design
canvas `Proposals` page, row "Studio system". When the App is built on it, this
replaces `docs/design-system.md`.

Calm and premium: the job in focus, everything else quiet. One colour means
"act": blueprint blue. Everything else is ink on warm white.

## Identity

- **Wordmark**: lowercase `sqft`, Geist 600, letter-spacing -0.04em, beside the
  room-corner mark: a rounded square outline (viewBox 20, rx 4, stroke 2)
  with its top-left corner filled. The mark is blueprint (`--accent`), the
  word is `--ink`, in both modes.
- **App icon**: the mark in white on a blueprint square (corner radius per
  platform). **Favicon**: blueprint mark on white with a 1px `--line` edge;
  at 16px the stroke goes to 3.
- **Motif**: a faint 24px blueprint grid (`rgba(35,71,209,.07)` lines). Only on
  the Marketing site, the login page and empty states. Never behind data.

## Colour

Every pair below was checked with WCAG 2 contrast: text 4.5:1, field edges
and focus rings 3:1.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#F7F7F5` | `#0F1012` | Page ground. |
| `--surface` | `#FFFFFF` | `#17181B` | Cards, lists, fields. |
| `--surface-2` | `#F0F0EC` | `#1F2024` | Secondary buttons, neutral badges, selected rows, skeletons. |
| `--paper` | `#FFFFFF` | `#1F2024` | Floating things: sheets, dialogs, menus, toasts. |
| `--ink` | `#17181A` | `#EDEDEF` | Primary text. |
| `--ink-2` | `#3F4247` | `#C4C6CC` | Secondary text. |
| `--muted` | `#686C73` | `#9A9EA6` | Labels, meta. 4.6:1 or better on every fill. |
| `--line` | `#E6E6E1` | `#2A2C31` | Hairlines, card edges in dark. |
| `--line-2` | `#D6D6D0` | `#383A40` | Stronger dividers. |
| `--field-border` | `#8A8E95` | `#70747C` | Input edges (3:1). |
| `--accent` | `#2347D1` | `#6E8BFF` | Blueprint **fills**: primary buttons, active nav, selection, the meter. |
| `--on-accent` | `#FFFFFF` | `#0F1012` | Text on `--accent`. |
| `--accent-hover` | `#1A3AA8` | `#8FA4FF` | Hover/pressed fill. |
| `--accent-ink` | `#2347D1` | `#8FA4FF` | Blueprint **text**: links, sent/viewed badges. |
| `--accent-wash` | `#EEF1FC` | `#1C2340` | Tint behind accent text, selected pills, plan callouts. |
| `--ok` / `--ok-wash` | `#1F7A4C` / `#E6F2EB` | `#4CC38A` / `#16291F` | Approved, paid. |
| `--warn` / `--warn-wash` | `#9A5B00` / `#FBF0DF` | `#E0A54A` / `#2E2414` | Partial, needs attention. |
| `--bad` / `--bad-wash` | `#C0362C` / `#FBE9E7` | `#FF7A6E` / `#331A18` | Declined, overdue, errors, destructive. |
| `--focus` | `#2347D1` | `#8FA4FF` | 2px focus ring, 2px offset. |
| `--scrim` | `rgba(15,16,18,.40)` | `rgba(0,0,0,.60)` | Behind sheets and dialogs. |

Rules:

- Blueprint is rationed: **one primary button per view**, the active nav item,
  selection and progress. The "+ New" launcher is ink, not blueprint. Never decorative fills, never headings.
- Status always pairs colour with an icon and a word, never colour alone.
- Hard-coded hex values stay banned in components; style with tokens.

## Type

**Geist** for everything, **Geist Mono** for figures only (money, areas,
quantities, rates, record numbers, times), always `tabular-nums`. Both are
OFL, on Google Fonts and `next/font`, and ship in native apps.

| Role | Size / line | Weight | Tracking | Use |
| --- | --- | --- | --- | --- |
| `display` | 40/44 (phone 34/38) | 600 | -0.025em | Marketing hero, big public headings. |
| `title` | 28/32 (phone 24/30) | 600 | -0.02em | Page titles (`PageHeader`). |
| `heading` | 18/24 | 600 | -0.01em | Card and section headings, dialog titles. |
| `body` | 16/24 | 400 | 0 | Default text, all inputs (no iOS zoom). |
| `body-sm` | 14/20 | 400 | 0 | Dense desktop tables, secondary lines. |
| `label` | 13/18 | 500 | 0 | Field, column and stat labels, in `--muted`. |
| `caption` | 12/16 | 400 | 0 | The floor. Nothing smaller. |
| `figure` | 14, 16 or 20 | 500 mono | 0 | Inline figures. |
| `stat` | 32/36 (phone 28/32) | 500 mono | -0.02em | KPIs, totals. |

Sentence case everywhere. No uppercase micro-labels, no section numbers.

## Space, shape, depth, motion

- **Space**: 4px grid: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. Phone page
  gutter 16, desktop 32. Cards pad 16 on phones, 20 on desktop.
- **Radius**: `--r-card` 16, `--r-field` 12, `--r-sm` 8 (thumbs, small
  chips, menus' items), `--r-sheet` 24 (top corners of sheets), pill
  (999) for buttons, badges, filter pills and the segmented control.
- **Depth**: cards are flat white on the warm ground with a soft shadow in
  light (`--shadow-sm`: `0 1px 2px rgba(23,24,26,.06), 0 8px 24px
  rgba(23,24,26,.06)`) and a 1px `--line` edge, no shadow, in dark.
  Floating things use `--shadow-lg`: `0 2px 4px rgba(23,24,26,.06), 0 16px
  48px rgba(23,24,26,.14)`. Never a card in a card.
- **Motion**: `cubic-bezier(.16,1,.3,1)`, 160ms for controls, 280ms for
  sheets. Press scales to 0.98. Transform and opacity only.
  `prefers-reduced-motion` turns it off.

## Accessibility floor

- Every tap target is at least **44×44** (dense desktop controls may draw
  36px but keep a 44px hit area).
- Visible `--focus` ring on every focusable element; a skip link in the App.
- Closed drawers and sheets are `inert`; open ones trap and return focus.

## Components

Names stay as in `components/ui/`, so the build restyles in place.

| Component | Studio look |
| --- | --- |
| `Button` | Pills. `primary` blueprint, `default` `--surface-2` fill, `ink` solid ink (also the "+ New" launcher), `ghost` no fill, `danger` `--bad` text with `--bad-wash` on hover. Sizes `lg` 52 (phone primary, full width in sheets), `md` 44, `sm` 36 desktop only; `icon` 44 circle. |
| `field` | 48px on phones, 44 on desktop, `--r-field`, `--surface` fill, 1px `--field-border`, 16px text; focus = 2px `--focus` ring; invalid = `--bad` edge + `field-error` with icon. Label above, 13/18 500. |
| `seg` | Pill track in `--surface-2`, white thumb with `--shadow-sm` (dark: `--line-2` thumb). |
| `FilterPill` | 36px pills (44 hit), `--surface` with `--line` edge; selected: `--ink` fill, `--surface` text. Scroll sideways on phones. |
| `SearchInput` | Field with a leading magnifier, pill-shaped. |
| `StatusBadge`, `Tag` | 28px pills: wash fill + tone text + 14px icon + word. Draft neutral, Sent and Viewed accent (paper-plane, eye), Partial warn, Approved and Paid ok, Declined and Overdue bad, Void neutral with the label struck through. |
| `Card`, `CardLink` | `--r-card`, `--surface`, `--shadow-sm` (dark: `--line` edge). Heading 18/24 + optional action at the right. |
| `Stat` | `label` over a `stat` figure, optional sub line in `--muted`. |
| `TapeMeter` | Becomes a plain meter: 8px pill track in `--surface-2`, `--accent` fill, optional target tick in `--ink` with a caption. Keeps its name and API. |
| `ListTable` | Phone: each row is a 64px+ list item (name 16/22 600, meta line in `--muted`, figure right in mono, chevron). Desktop: rows in one card, 52px rows, `label` headers, hairlines between rows. |
| `PageHeader` | Kicker (breadcrumbs or back link) 13/18, `title`, meta in `--muted`, actions right on desktop, below the title on phones. |
| `CrewAvatar` | 32px circles, initials 13/18 600 on a soft tint per person, 2px `--surface` ring and a 4px overlap when stacked. |
| `EmptyState`, `ErrorState`, `LoadingRows` | Empty: grid motif tile with the mark, a heading and one action. Error: `--bad-wash` icon disc. Loading: `--surface-2` skeleton bars, 1.2s shimmer off under reduced motion. |
| `Modal` | Desktop: centred dialog, `--paper`, `--r-card` 20, `--shadow-lg`. Phone: bottom sheet, `--r-sheet` top, grab handle, actions full width. |
| `SlidePanel` | Right panel on desktop, full-height sheet on phones. |
| `Toast` | Ink pill (dark: `--paper`), white text, optional action in `--accent` (dark text on dark). Bottom centre above the tab bar. |
| Nav | Desktop `SideNav`: `--bg` rail, items 44px pill-highlighted in `--surface` with `--shadow-sm` when active, active icon filled in blueprint. Phone `MobileTabBar`: `--paper` bar with a hairline, 4 shortcuts + More, active = blueprint icon + label; centre "+ New" is a 48px ink circle. `NavDrawer`: sheet from the bottom with the full menu. |
| `BrandMark` | Room-corner mark + `sqft`. |
| `ThemeToggle` | `seg` with System / Light / Dark. |

## Customer-facing pages: the contractor's colour

Customer-facing pages (estimate and invoice review, customer emails) use the
contractor's `Organization.brandColor` instead of blueprint. Any colour must
work, so the page derives four tokens from it (in OKLCH, keeping hue):

1. **`--brand`** (button fill) and **`--on-brand`**: the colour itself, with
   white or ink text, whichever passes 4.5:1. If neither does, darken it
   until white passes.
2. **`--brand-wash`**: lightness 0.965, chroma at most 0.03 (dark: 0.27,
   at most 0.04).
3. **`--brand-ink`** (the total, links, text on the wash): darken until it
   passes 4.5:1 on `--bg`, `--surface` and `--brand-wash`.
4. **Dark**: lift `--brand` until it stands 3:1 off `--surface`, with white
   or `#0F1012` text at 4.5:1; lift `--brand-ink` until it passes 4.5:1 on
   the dark `--bg`, `--surface` and wash.

No brand colour set: the page uses `--ink` as its accent, so it reads as
neutral, not as SqFt. The header shows the contractor's logo (slot reserved
until logo upload ships) or their initials in a `--brand` disc, then their
name and contact line. SqFt appears only as a small "Powered by sqft" footer.

Worked examples (light fill / text on fill / brand-ink · dark fill / brand-ink):

| Brand | Light | Dark |
| --- | --- | --- |
| Green `#2E6B4F` | `#2E6B4F` / white / `#2E6B4F` | `#347155` / `#5E9B7D` |
| Yellow `#FFD21F` | `#FFD21F` / ink / `#846B00` | `#FFD21F` / `#FFD21F` |
| Pink `#F7B5C8` | `#F7B5C8` / ink / `#985D6F` | `#F7B5C8` / `#F7B5C8` |
| Navy `#1B2A4A` | `#1B2A4A` / white / `#1B2A4A` | `#54668A` / `#7C8FB6` |
| Orange `#FF6A13` | `#FF6A13` / ink / `#B84C0F` | `#FF6A13` / `#FF6A13` |
| None | ink / white / ink | `#EDEDEF` / `#EDEDEF` |

## Carried over unchanged

From `docs/design-system.md`: labels, placeholders and accessible names don't
change (tests select by them); no em or en dashes in UI strings; empty values
render `-`; Phosphor icons only (regular, `fill` for active nav), never text
glyphs; grids beside the sidebar size with container queries; `ListTable` for
every list of records; the z-index scale.
