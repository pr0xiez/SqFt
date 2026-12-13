---
name: design-canvas
description: Refresh or edit SqFt's design canvas, the two private Claude artifacts where screens are reviewed outside the app. Use when asked to refresh, update or re-capture the canvas or the Design System artifact, to put a design proposal on it, or after a merged PR changes a captured screen, a design token or a shared `components/ui` component.
---

# SqFt design canvas

| Artifact | Holds |
| --- | --- |
| [SqFt Screens](https://claude.ai/artifact/Rv278pv5nyCPypL7NYkYFF) | `Current app`: copies of shipped screens. `Proposals`: changes under review. |
| [SqFt Design System](https://claude.ai/artifact/LHRTVbeaotkD6ppPvjTKpF) | Tokens, and the real `components/ui` components rendered live. |

Both are private to the repo owner. Reading or publishing them needs their
Claude account (the artifact tools, or the `claude-artifacts` MCP server).
Without it, say so and stop.

## Rules

- **The owner edits these by hand.** Before every publish, read the live files
  and comments. `published.sha256` records each file as last published; a live
  file with another `sha256` in the artifact's file list holds their edit. Ask
  before replacing it.
- **Shipped screens go on `Current app`, ideas go on `Proposals`.** Build an
  approved proposal in the app through a PR, then refresh `Current app`.
- **Capture screens, never redraw them.** The code is the source of truth.
- Each artifact carries its own `SKILL.md` with its file format. Read it before
  publishing.

## Refresh the screens

Run from the repo root, on merged `main`. The sample data deletes rows, so it
uses its own database and refuses any other.

```bash
export DATABASE_URL="postgresql://$(whoami)@localhost:5432/sqft_design_capture"
export AUTH_SECRET=local-design-capture
createdb sqft_design_capture
npx prisma migrate deploy
npx tsx prisma/seed.ts
psql -q -d sqft_design_capture -f .claude/skills/design-canvas/sample-data.sql
npx tsx scripts/backfillEstimateTotal.ts
npx next dev -p 3111          # leave running, in the background
```

```bash
node .claude/skills/design-canvas/capture.mjs
```

This fills the gitignored `design-canvas-out/`:

- `project/`: the boards and their stylesheets, at the paths the artifact uses.
- `shots/`: `<board>-app.png` beside `<board>-board.png`. **Look at each pair.**
  They should match; a difference means the capture lost something.
- `sizes.json`: each board's size.

Then publish:

1. Compare the live files with `published.sha256` (see Rules).
2. Read the live `project/canvas.json`. Change only the `h` of boards whose
   height in `sizes.json` differs. Keep everything else, including positions.
3. Publish `project/` as a patch against the live version.
4. Update `published.sha256` for every file you sent, to either artifact, and
   commit it.

To add a screen, add it to `SCREENS` in `capture.mjs`, and give it a `boards`
entry, an `order` slot and a title note in `canvas.json`.

## Refresh the design system

After a screen capture, when `components/ui` or the compiled CSS changed:

```bash
node .claude/skills/design-canvas/bundle.mjs <the artifact's tokens.css>
```

Publish `design-canvas-out/design-system/components/bundle.{js,css}` to
`project/components/`. The rest is edited in the artifact itself:

- A new component: add it to `COMPONENTS` in `bundle.mjs`, its props to
  `index.d.ts`, and a `README.md` and `preview.html` beside the others.
- A token changed in `app/globals.css`: change `tokens.json` and `tokens.css`
  together, and `project/ds/sqft/tokens.json` on the screens canvas.

## Clean up

Stop the dev server, then `dropdb sqft_design_capture`.

If `next dev` dies with a Turbopack `static_sorted_file` panic, delete
`.next/dev` and start it again.
