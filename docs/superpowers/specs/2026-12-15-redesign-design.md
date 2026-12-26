# Redesign: marketing site and app

Status: approved scope, 2026-12-15. **Direction chosen: Studio.** System in
progress: [Studio system](2026-12-15-studio-system.md).

## Why

The October restyle (PRs #341, #342) gave the **Marketing site** and the **App**
one look, but the owner wants a new visual direction, and both have drifted:

- Tokens differ between `www/styles.css` and `app/globals.css` (dark
  `surface-2`, `--scrim` format, body size 17px vs 15px, dark-mode mechanism).
- The App breaks its own design rules: 351 arbitrary `text-[Npx]` sizes in 99
  files (worst: `InvoiceDetail`, `PublicInvoiceView`), three hand-rolled tables,
  `/customers/[id]` without `PageHeader`.
- Accessibility gaps: no skip link in the App, `NavDrawer` stays tabbable when
  closed and has no focus management, tap targets under 44px, the Marketing
  site's light-mode primary-button hover fails contrast and its "Sign in" link
  is ~23px tall.

## Decisions

1. **Full visual redesign.** Only the name SqFt is fixed. Logo, palette, type
   and the tape-measure motif may all go.
2. **Visuals and layout only.** Flows, navigation destinations, features and
   Marketing site copy stay as they are. Usability problems found along the way
   go on a follow-up list (below), not into this change.
3. **Phone first, native-ready.** Native iOS and Android apps come next and
   will be built on this design. Every screen is designed at phone width
   first, and nothing may rely on what a native app can't do (hover-only
   affordances, fixed-width tables). Field screens get the most design
   attention: My Schedule, site measure, estimate builder, estimate send, the
   customer and job pages. Admin-only screens must work on a phone but get
   less attention.
4. **One identity, two implementations.** The Marketing site and the App share
   logo, palette and type, but not a token file. The Marketing site may be more
   expressive.
5. **Customer-facing pages carry the contractor's brand.** The estimate review
   page, invoice review page and customer emails lead with the contractor's
   name in their accent colour (`Organization.brandColor`, set today but
   unused there), with a reserved logo slot and a small "powered by SqFt" mark.
   The design defines how any accent colour is made safe for contrast in light
   and dark. Logo upload is a separate feature, after the redesign.
6. **Light and dark both stay**, light is the primary target.
7. **Marketing site stays early access.** No signup or pricing; it ships first,
   on its own.
8. **The App ships at once**, on one branch, reviewed on the canvas and a
   preview deployment, merged when lint, typecheck, unit and E2E pass.

## Process

1. **Directions.** Three contrasting directions on the canvas `Proposals`
   page, each with a wordmark, app icon and favicon, shown on the same four
   screens:
   - Marketing site hero (phone and desktop)
   - My Schedule (phone)
   - Estimate builder (phone)
   - Customer estimate review page (phone)

   Starting range: **Field** (rugged, high contrast, sun-readable, big
   targets), **Workshop** (warm, crafted, trade-catalogue material), **Studio**
   (calm, premium, restrained). The owner picks one or mixes.
   **Chosen: Studio** (2026-12-15), unmixed.
2. **System.** The chosen direction becomes tokens, type, components and rules:
   written in [the Studio system spec](2026-12-15-studio-system.md) and drawn
   as boards on the canvas `Proposals` page. The Design System artifact renders
   the real `components/ui` code, so it is refreshed from the code once the App
   is built, and the spec then replaces `docs/design-system.md`.
3. **Screens.** Every App screen and the Marketing site redesigned on the
   canvas. **Drawn** (2026-12-16): 44 boards on the canvas `Studio screens`
   page, phone beside desktop, open sheets and dialogs below each screen.
4. **Build.** Marketing site PR first (branch `redesign/marketing-site`); then
   the App on one branch (`redesign/app`): the shared tokens and
   `components/ui` first, then each domain's screens against its boards.
   Customer-facing pages take the contractor's colour via `lib/brand/`.

## Usability follow-ups

Found during the redesign, deliberately not fixed in it:

- **Schedule:** on `/schedule` the tab bar highlights More, because the
  Schedule shortcut points at `/my-schedule`. The "My" scope shows only the
  crew member's own events. Phone grid chips truncate to one line.
- **Site measures:** room name and note save on every keystroke, each with a
  "Saved" toast. Room "Remove" deletes with no confirmation. After entry the
  L and W fields have no label. The list has no status column and no create
  action. `CustomerPickerPanel` is not rendered anywhere. Room perimeter is
  computed but never shown.
- **Estimate builder:** the message placeholder says "Hi Janet". Every line
  shows a template picker and description even when unused. No saving state.
  `ReviseButton` reports errors with `alert()`. Remove sits next to Subtotal.
- **Customers:** no sort on phone. The desktop "Est." column counts site
  measures. New customer Save is disabled with no hint why. Contact fields
  save on blur with no visible save.
- **Dashboard:** "Booked this month" says "vs last week" but compares with last
  month. Win rate shows no period. The revenue goal is hard-coded at $65,000.
  Future weeks read "$0 to go".
- **Invoices:** a mistaken payment can't be undone or voided. Paid rows read
  "$0.00 due". Dates are "Dec 14, 2026" in the list and "12/22/2026" on the
  invoice. Overdue replaces Sent in the badge. Activity labels are raw event
  types. Record payment defaults to "check". Dialogs have no close button.
- **Customer-facing:** greetings use the stored "Last, F." name ("Hi Delgado,
  M."). The invoice page uses numeric dates. The invoice email prints
  "INVOICE #1044". `CustomerEstimateEmail` has an em dash in its preview text.
- **Settings and admin:** workspace edits are lost on in-app navigation. Role
  changes and archive apply with no confirm or undo. Temporary passwords are
  typed in plain-text fields. Template delete uses `confirm()`. Org status
  shows raw values (`past_due`). Quick invoice rows show raw lowercase status.
- **Found while building the App:** the QuickBooks badge reads "QuickBooks
  ✓" (a text glyph; tests select by it). Email labels are uppercase
  ("ESTIMATE #", "DUE") and the invoice review page has no "Powered by sqft"
  footer, both copy changes. `ListTable`'s folded phone row can't put a
  figure on the right, so the phone estimates list keeps the total on the
  second line. On phones the estimate's next-step button sits below Revise
  (the board has it above), to keep tab order. The seeded invoices have no
  full snapshot and 44-character tokens, so their review pages 404 locally.
- **Sign-in and Marketing site:** sign-in has no "Forgot password" and no
  hint that accounts are invite-only; its error uses the accent wash. The
  Marketing site's contact form only opens the email app.

## Decisions made while drawing

- Event types (Job, Visit, Other) get an icon and a word, not only a colour
  stripe.
- `NavDrawer` becomes a bottom sheet on phones (it is a left panel today).
- Customer emails take the contractor's colour (they hard-code SqFt orange
  today), per decision 5.
- Green, amber and red mean status only; room-link and waste chips are
  neutral.
