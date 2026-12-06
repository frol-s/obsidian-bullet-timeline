# Feature & Improvement Plan

This plan covers the selected improvements for **Bullet Timeline** while adhering to the principles in [AGENTS.md](AGENTS.md): explicit syntax (never guessed), atomic features, strict lowercase options with visible warnings, first-class RTL support, zero runtime dependencies, and full unit-test + isolated Obsidian visual verification.

> **Status:** Decisions below are confirmed and locked in as the implementation specification. Ready to implement phase by phase per [AGENTS.md](AGENTS.md).

---

## Summary of Scope & Recommended Order

| # | Item | Area | Key Dependencies |
| --- | --- | --- | --- |
| 0 | Fix collapse state key collisions | State / Renderer | Prerequisite for section collapse & reverse order |
| 6 | Line style option (`line:`) | Parser, Renderer, CSS | Independent |
| 7 | Compact / dense spacing option (`spacing:`) | Parser, Renderer, CSS | Independent |
| 8 | Explicit gap / break marker (`---`) | Parser, Renderer, CSS | Interacts with periods, `:first-child`/`:last-child`, `order` |
| 1 | Reverse order (`order: reverse`) | Parser / Renderer | Interacts with periods, sections, breaks, task line mapping |
| 4 | Section-level collapsing (and its periods) | CollapseMemory, Renderer, CSS | Depends on Item 0; interacts with periods & row indices |
| 5 | Alternating layout (`layout: alternating`) | Parser, Settings, Renderer, CSS | Interacts with periods, sections, breaks, RTL |
| 9 | Expand all / Collapse all controls or command | Renderer / Commands, CSS | Depends on Item 4 (if sections are also collapsible) |
| 10 | Quick-insert event command | `insert.ts`, `main.ts` | Independent |

Implementing in this order keeps each PR/step small, testable, and easy to screenshot-verify in Obsidian without regressions.

---

## Item 0: Fix Collapse State Key Collisions

### Problem
In [src/timeline.ts](src/timeline.ts), the `CollapseMemory` key is currently:
```ts
const key = `${this.ctx.sourcePath}\n${event.label ?? ''}\n${event.title}`;
```
Collisions occur when:
1. One event title (with the same or empty label) appears more than once in the same timeline (e.g. two `- Review` bullets).
2. Two timelines in the same note have matching events.
3. With upcoming section collapsing (Item 4), two sections could also share a heading (e.g. `## Notes`).

### Design
1. **Per-block disambiguation:** Include a block identifier—preferably the block's opening line (`this.ctx.getSectionInfo(this.containerEl)?.lineStart`, falling back to a simple deterministic hash of `this.source` when `getSectionInfo()` returns `null`, such as in certain embeds or detached renders).
   - *Trade-off:* Using `lineStart` alone changes keys if lines are added above the block in the note, whereas a small occurrence index across identical blocks or `hash(source)` changes when the block itself is edited (which already re-renders). Combining `sourcePath` + `blockKey` (e.g., `lineStart` if available, or block content fallback) + `kind` (`event` | `section`) + `occurrence` of `(label, title)` within that block solves both within-block and cross-block collisions.
   - *Even simpler & more stable across edits inside the block:* Key = `${sourcePath}\n${blockIndexOrHash}\n${kind}\n${occurrenceIndex}\n${label}\n${title}`. Actually, when a user checks a task inside a block, `this.source` changes by 1 char (`[ ]` -> `[x]`), so a hash of `this.source` WOULD change on task toggle and lose collapse state! That is why `CollapseMemory` deliberately avoided hashing `this.source`.
   - **Recommended key:** Track `(kind, label, title)` occurrence count (`0, 1, 2…`) within the current timeline render, and disambiguate multiple timelines in the same note using `lineStart` from `ctx.getSectionInfo(this.containerEl)` (which does **not** change when toggling a checkbox inside the block). If `getSectionInfo` is unavailable (`null`), omit or use `0`.
     ```ts
     // e.g. `${sourcePath}\0${blockLine}\0${kind}\0${occurrence}\0${label}\0${title}`
     ```
2. **Helper module:** Keep key generation in [src/collapse.ts](src/collapse.ts) (pure function) so it can be unit-tested in `tests/collapse.test.ts`.

### Files & Tests
- `src/collapse.ts`: Add pure key-building helper (keeping `CollapseMemory` pure).
- `src/timeline.ts`: Track per-render occurrence counts per `(kind, label, title)` and include `lineStart`.
- `tests/collapse.test.ts`: Test duplicate titles in one block, multiple blocks, and stability across checkbox edits.

---

## Item 6: Line Style Option (`line:`)

### Goal
Allow changing the timeline rail's line appearance per block without writing CSS snippets.

### Proposed Syntax & Behavior
- **Block option:** `line: solid | dashed | dotted | none` (default `solid`).
- Invalid values (e.g. `line: Solid`, `line: wavy`) produce a warning via `listChoices`:
  `Unknown value "wavy" for line. Use "solid", "dashed", "dotted" or "none".`
- Sets `data-line="dashed"` (or class `.btl-line-dashed`) on `.bullet-timeline` only when set, or sets CSS custom property / class cleanly.

### Implementation Details
- **CSS hurdle to handle:** Currently `.btl-rail::before` and `.btl-rail::after` in [styles.css](styles.css) draw the line using `width: var(--btl-line-width); background-color: var(--btl-line-color);`. Background fill cannot be dashed or dotted.
- **Solution:** Replace `background-color` + `width` on `::before`/`::after` with `width: 0; border-inline-start: var(--btl-line-width) var(--btl-line-style, solid) var(--btl-line-color);` (positioning at `left: calc(50% - var(--btl-line-width) / 2)` for `ltr`/`rtl`, or centered in alternating mode).
  - For `line: none`, hide `::before` and `::after` (`display: none`).
  - Verify `dotted` and `dashed` rendering at `2px` width in Obsidian's Chromium 120 (minAppVersion 1.5.8). If `border-style: dotted` looks square/dense at `2px`, consider whether CSS `border-style` is acceptable (simplest, theme-native, no extra DOM) and document `--btl-line-style` in `reference.md` if appropriate.

### Confirmed Behavior
- **Block-option only:** `line` is configured per block only (no global plugin setting, following `AGENTS.md`: *"Never add a setting for something a block option or Obsidian already covers"*).

### Files & Tests
- `src/parser.ts`: Add `TimelineLine = 'solid' | 'dashed' | 'dotted' | 'none'` to `TimelineOptions` and `OPTION_VALUES`.
- `src/timeline.ts`: Apply class `.btl-line-${line}` (or `data-line`) on `.bullet-timeline`.
- `styles.css`: Switch `.btl-rail::before` / `::after` to border-based line drawing + rules for `dashed`, `dotted`, `none`.
- `tests/parser.test.ts`: Valid values + warning on invalid value.
- `docs/reference.md`, `README.md`: Document `line` option.

---

## Item 7: Compact / Dense Spacing Option (`spacing:`)

### Goal
Provide a concise way to make dense timelines (daily logs, schedules, checklists) tighter without writing CSS snippets.

### Proposed Syntax & Behavior
- **Block option:** `spacing: compact | normal | relaxed` (default `normal`).
- Sets `.btl-spacing-compact` / `.btl-spacing-relaxed` (or `data-spacing`) on `.bullet-timeline`.
- CSS overrides `--btl-spacing` (and optionally slightly tightens `--btl-gap` or padding in `compact`, e.g., `--btl-spacing: 0.45em` for `compact`, `1em` default `normal`, `1.6em` for `relaxed`) so user CSS snippet overrides on `.bullet-timeline` still remain predictable.

### Confirmed Behavior
- **Option name & values:** `spacing: compact | normal | relaxed` (default `normal`).
- **Strictly atomic:** Adjusting `spacing` changes only `--btl-spacing` (and spacing directly tied to item separation), leaving label scale, details margins, and markers unchanged.

### Files & Tests
- `src/parser.ts`: Add `spacing` to `TimelineOptions` and `OPTION_VALUES`.
- `src/timeline.ts`: Add class/attribute on `.bullet-timeline` when `spacing` is set.
- `styles.css`: Define `.btl-spacing-compact` and `.btl-spacing-relaxed` values for `--btl-spacing`.
- `tests/parser.test.ts`: Parsing + warning test.
- `docs/reference.md`, `README.md`: Document `spacing` option.

---

## Item 8: Explicit Gap / Break Marker (`---`)

### Goal
Let authors represent a break or skipped time on the timeline rail without splitting into two code blocks.

### Proposed Syntax & Behavior
- **Syntax:** A top-level line (outside code fences, `indentWidth(line) < baseIndent + 2`) containing `---` (or `--- Optional text`? See decision below).
  - Strictly `---` (at least 3 hyphens, matching Markdown thematic break, or strictly `---`? Let's decide). Note: `***` and `___` are also Markdown HRs, though keeping it to `---` (or `/^---+[ \t]*$/` vs `/^---[ \t]*(.*)$/`) avoids ambiguity.
- **Line mapping:** Pushes a `TimelineBreak` entry (`kind: 'break'`, `line: index`) into `entries` (does *not* belong to the previous event's `details`).
- **Rendering:**
  - `.btl-item.btl-break.btl-kind-break` occupying one grid row in `.btl-list`.
  - Rail shows a visual interruption: e.g., no marker dot, and the rail segment inside the break row is **dashed/dotted** or **hidden with small cap ticks / ellipsis** so the break is unmistakable even when `line: dashed` is used.
  - Note: If `line: dashed` is active, a break rendered purely as a dashed line wouldn't stand out—so rendering the break rail as **a clear gap with short end caps or an explicit small break glyph/bar** (or three vertical dots / gap) ensures it works across all `line:` styles!

### Confirmed Behavior
- **Syntax:** Strictly bare `---` (three or more hyphens, optional surrounding spaces, nothing else on the line), at top level and outside code fences. No optional inline text.
- **Leading / trailing / consecutive breaks:** If `---` appears before the first event/section, after the last event/section, or back-to-back with no entry between, emit a warning above the timeline (matching dangling `:::`) and drop/ignore it (pushing a blank line placeholder so task line numbers stay aligned).
- **Inside periods:** `---` is treated as an entry in `entries`, so periods (`:::`) naturally span across breaks.

### Files & Tests
- `src/parser.ts`: Add `TimelineBreak` to `TimelineEntry`, detect top-level `---` outside fences.
- `src/timeline.ts`: Add `renderBreak()`, ensuring `:first-child` / `:last-child` rail line-end rules still work properly.
- `styles.css`: Style `.btl-break` and its rail interruption (compatible with `split`, `stacked`, `alternating`, `rtl`, and `line:` variants).
- `tests/parser.test.ts`: Top-level `---` vs indented `---` inside details vs inside code fence.
- `docs/reference.md`, `README.md`: Document `---`.

---

## Item 1: Reverse Order (`order: reverse`)

### Goal
Display a timeline in reverse chronological / bottom-up order without rewriting the note, while keeping checkbox edits mapped to the original note lines.

### Proposed Syntax & Behavior
- **Block option:** `order: normal | reverse` (default `normal`).
- Invalid values warn: `Unknown value "..." for order. Use "normal" or "reverse".`

### Confirmed Behavior (Sections & Periods)
1. **Recursive reversal by heading hierarchy (`Case B`):**
   - Top-level entries before any heading reverse among themselves.
   - Sections reverse order (`## Q2`, then `## Q1`), keeping each `## Heading` at the top of its group, and entries/subsections inside each section reverse recursively by heading level (`##` → `###` → events).
2. **Periods under `order: reverse` (`Option 1`):**
   - Recompute period spans over the rendered entry order.
   - If a period stays contiguous in the rendered order, map it to `[renderedFirst, renderedLast]`.
   - If a period crossed a section boundary and splits into non-contiguous runs under recursive reversal, render each contiguous run and emit a warning so users get clear feedback per `AGENTS.md`.

### Technical Notes
- **Task editing:** Because `TimelineEvent.line` and `detailsLine` always store the **0-based source line inside the code block** (never the display index), `toggleTask(line)` and `wireCheckboxes()` continue to work with zero changes!
- **Intro text:** `intro` always stays at the top above `.btl-list`.
- **Numbered lists (`1.`, `2.`, `3.`):** Keep their `ordinal` as written (`3`, `2`, `1`), per `AGENTS.md` (*"The number, as written"*).

### Files & Tests
- `src/parser.ts`: Add `TimelineOrder = 'normal' | 'reverse'` to `TimelineOptions` and `OPTION_VALUES`. (Or keep `parseTimeline` returning source-order data plus a pure ordering helper `orderEntries()` so parser stays straightforward and both can be unit-tested.)
- `src/timeline.ts`: Render entries in resolved display order; map periods to display rows.
- `tests/parser.test.ts`: Ordering of events, sections, periods, and preserved `line` / `detailsLine` values.
- `docs/reference.md`, `README.md`: Document `order`.

---

## Item 4: Section-Level Collapsing (with Collapsed Periods)

### Goal
Allow collapsing a `## Section` (hiding its `section.body` and all entries belonging to that section, **including periods scoped to those entries**).

### Behavior Specification (including user's requirement)
- **Which entries belong to a section:** A section at `level` owns all subsequent entries until the next section with `entry.level <= section.level` (or end of timeline). Thus collapsing `## 2025` also hides nested `### Q1` subsections and their events; collapsing `### Q1` only hides `### Q1` up to `### Q2` or `## 2026`.
- **UI control:** A `.btl-toggle` chevron button next to `.btl-section-heading` (same icon, animation, RTL rotation, and `Alt+click` behavior—wait: decide whether `Alt+click` on a section toggles all sections, or all toggles; see Item 9).
- **Period behavior (user-specified):**
  - *"when section is collapsed, it's periods are collapsed as well, we can think later on how to show collapsed periods."*
  - Concretely:
    - Any period whose covered entries are **all** hidden by collapsed section(s) is hidden (`display: none` or omitted from visible grid).
    - Any period that **partially** overlaps a collapsed section (starts before or ends after it) adjusts its grid span to cover only its remaining visible entries!
- **Default state:** Keep `collapsed: true` collapsing event details only (preserving backwards compatibility for existing timelines), while sections start expanded and expose their collapse toggle persisted in `CollapseMemory`.

### Critical CSS Grid & DOM Detail
From [AGENTS.md](AGENTS.md) and [styles.css](styles.css):
- `.btl-list` auto-places each visible entry in row `1, 2, 3…`, and `.btl-period` uses `--btl-period-start` / `--btl-period-end` plus DOM placement right before its first entry.
- CSS `:first-child`, `.btl-period:first-child + .btl-item`, and `:last-child` hide the top and bottom line ends.
- **Implication:** If a section at the end is collapsed and its child `.btl-item` elements are merely `display: none`, `.btl-item:last-child` in CSS still matches the *hidden* last DOM child—leaving a dangling line tail sticking out below the last visible section! Same if a hidden period sits before the first visible entry, or if grid row numbers shift when entries are `display: none`.
- **Clean Solution:** Manage a lightweight `updateVisibility()` helper (or re-layout rows on section toggle) in `TimelineRenderChild`:
  1. Compute which entries are visible (not hidden by any ancestor collapsed section).
  2. Hide hidden entries & hidden section bodies (`btl-hidden` / `display: none`), OR mark `.btl-first-visible` / `.btl-last-visible` classes on the first and last **visible** `.btl-item` so rail line caps always stop cleanly at the first and last visible markers!
  3. Recompute each period's visible row range `[visFirst + 1, visLast + 2]` and move/hide the `.btl-period` element right before its first visible entry (or re-render the list when a section toggles—wait: `render()` is fast, though toggling a class + updating `--btl-period-start`/`--btl-period-end` and `.btl-first-visible`/`.btl-last-visible` avoids re-running `MarkdownRenderer` and preserves scroll/focus!).
  - **Recommended approach:** Keep rendered DOM intact, toggle `.btl-collapsed` / `.btl-hidden-by-section`, and run a tiny `syncGridVisibility()` pass that updates `.btl-first-visible` / `.btl-last-visible` classes and recalculates `--btl-period-start` / `--btl-period-end` (and `hidden` state on periods with 0 visible entries). No re-render needed, instant animation/focus preservation, and works cleanly with `CollapseMemory`!

### Files & Tests
- `src/collapse.ts`: Pure helper `computeSectionVisibility(entries, periods, isSectionCollapsed)` returning visible entry indices, first/last visible indices, and adjusted period spans! Fully unit-testable without DOM.
- `src/timeline.ts`: Render `.btl-toggle` on `.btl-section-heading`, persist section state via `CollapseMemory` (with collision-free keys from Item 0), call `syncGridVisibility()` on init and toggle.
- `styles.css`: Style section toggle button, `.btl-section-body` collapse, `.btl-hidden-by-section`, and replace `:first-child`/`:last-child` rail cap selectors with `.btl-first-visible` / `.btl-last-visible`.
- `tests/collapse.test.ts`: Test nested headings (`##` containing `###`), periods fully inside a collapsed section, periods spanning across a collapsed section, and last-section collapsed.
- `docs/reference.md`: Document section collapsing.

---

## Item 5: Alternating Layout (`layout: alternating`)

### Goal
Add a third layout where the timeline rail sits in the center and events alternate on opposite sides, while **periods stay on just one side**.

### Proposed Syntax & Behavior
- **Option:** `layout: split | stacked | alternating`
- **Settings tab ([src/settings.ts](src/settings.ts)):** Add `alternating: 'Alternating sides'` to `LAYOUT_OPTIONS` and `isLayout()`.

### Layout Geometry & Confirmed Behavior
1. **Grid columns in `.btl-layout-alternating .btl-list`:**
   - Column 1: `auto` — period bands (kept on one side: the **start** side, i.e., left in LTR, right in RTL, just like `split` and `stacked`! Keeping periods on one outer side avoids splitting the timeline asymmetrically across both outer edges and keeps RTL mirroring natural).
   - Column 2: `minmax(0, 1fr)` — left-of-rail slot (or start-of-rail slot).
   - Column 3: `var(--btl-rail-width)` — centered rail.
   - Column 4: `minmax(0, 1fr)` — right-of-rail slot (or end-of-rail slot).
2. **Where labels and content go for each entry (`Option A`):**
   - Using CSS `grid-column` + `subgrid` (matching the existing pattern in [styles.css](styles.css)):
     - **Start-to-end event (even / `data-side="end"`):** `.btl-content` in col 4, `.btl-label` in col 2 (`text-align: end`, hugging the rail).
     - **Flipped event (odd / `data-side="start"`):** `.btl-content` in col 2, `.btl-label` in col 4 (`text-align: start`, hugging the rail).
   - **Internal alignment & RTL (`Option A`):** Keep `.btl-content` aligned with `text-align: var(--btl-start)` internally so bulleted details, code blocks, and quotes remain readable; align `.btl-header` / `.btl-title` + `.btl-label` toward the centered rail (using `flex-direction: row-reverse` on the start-side `.btl-header` so the title hugs the rail and the chevron stays cleanly at the edge).
3. **Sections (`## Heading`) and Breaks (`---`) in `alternating` (`Option A`):**
   - Sections sit consistently on the `end` side (col 4) with the rail centered, and reset the event alternation counter so the first event under each section starts consistently on the same side.
   - Breaks (`---`) sit on the centered rail without advancing the alternation counter.
   - Assign `data-side="start" | "end"` (or `.btl-alt-a` / `.btl-alt-b`) explicitly in `timeline.ts` on **visible** events (updated during `syncGridVisibility()` when sections collapse) so two adjacent visible events never land on the same side.
4. **Narrow panes rule:**
   - Remember `AGENTS.md`: *"Wrong: switching to the stacked layout in narrow panes."* So `alternating` must stay alternating at all widths (with `minmax(0, 1fr)` and `overflow-wrap: anywhere`), never auto-collapsing into `stacked`.

### Files & Tests
- `src/parser.ts`: Add `'alternating'` to `TimelineLayout` and `OPTION_VALUES`.
- `src/settings.ts`: Add `'alternating'` to `LAYOUT_OPTIONS` and `isLayout`.
- `src/timeline.ts`: Assign alternating side attribute/class on entries (updated in `syncGridVisibility()` if sections collapse so two adjacent visible events never land on the same side!).
- `styles.css`: Grid layout for `.btl-layout-alternating` + RTL mirroring + `.btl-period` pinned to column 1.
- `tests/parser.test.ts`: Option parsing + settings sanitization tests.
- `docs/reference.md`, `README.md`, `docs/examples.md`: Document and screenshot `alternating` in light/dark + RTL.

---

## Item 9: Expand All / Collapse All Controls or Command

### Goal
Make toggling all details (and/or sections) discoverable on mobile and without needing `Alt+click`.

### Confirmed Behavior (`Option C`)
- **Inline control:** Render a subtle, unobtrusive icon-only toggle button in `.btl-controls` at the top corner of `.bullet-timeline` whenever the timeline has at least one collapsible event or section (hidden in print via `@media print`).
- **Commands:** Register Obsidian commands (`Expand all details in note` / `Collapse all details in note`) acting on all timelines in the active file (`this.timelines` filtered by `sourcePath`).

### Behavior Rules
- Respects `CollapseMemory`: updates all keys in that timeline (and persists them).
- Works for both event details AND collapsible sections (Item 4)—or separate? (Toggling all events' details, or toggling sections + events; let's make the tooltip/aria-label crystal clear).
- Mirrors in RTL (`justify-content: flex-end` / logical inset).

### Files & Tests
- `src/timeline.ts`: Render control button (if enabled/applicable), wire click to expand/collapse all tracked setters in `this`.
- `src/main.ts`: (If commands chosen) register command(s) acting on timelines in the active file (`this.timelines` filtered by `sourcePath`).
- `styles.css`: Style `.btl-controls` using Obsidian's `--icon-size` / `clickable-icon` conventions.
- `docs/reference.md`: Document the control / option / command.

---

## Item 10: Quick-Insert / Append Event Command

### Goal
Allow inserting a new timeline event quickly when the cursor is already inside a `bullet-timeline` block (or anywhere in a note).

### Design (Strict `AGENTS.md` Compliance)
- **No guessing from surrounding text:** Do **not** inspect sibling bullets to infer whether to add a task checkbox or guess date format. Always insert a clean, predictable line matching `timelineTemplate`: `- YYYY-MM-DD | Event` (or `Kickoff` / `Event` selected so typing replaces it immediately).
- **Pure helper in [src/insert.ts](src/insert.ts):**
  - `findEnclosingTimeline(lines: string[], cursorLine: number)` (reusing fence/callout logic from `markdown.ts` / `tasks.ts`):
    - Determines if `cursorLine` is inside an open `bullet-timeline` fence, and detects any blockquote/callout prefix (e.g. `> `) and base bullet indentation inside that block.
  - `eventLine(date: string, indent?: string, prefix?: string): string` -> `${prefix}${indent}- ${date} | New event` (with selection range on `New event`).
- **Command behavior in [src/main.ts](src/main.ts):**
  - New command: **Insert timeline event** (separate from **Insert timeline or wrap selection**, or context-aware? Keeping it a dedicated command is clearer and lets users bind its own hotkey, while inside a `bullet-timeline` block it inserts on a new line after the cursor line—or at the end of the current line/block—preserving callout prefix and block indentation).
  - *If cursor is outside a `bullet-timeline` block:* Either insert `- YYYY-MM-DD | New event` at cursor (useful when drafting) or show a brief Notice / wrap? Inserting `- YYYY-MM-DD | New event` at cursor line (or newline) is harmless and useful even when building a list before wrapping it!

### Confirmed Behavior
- When the cursor is inside an existing `bullet-timeline` block, **Insert timeline event** inserts on a new line right after the cursor line (matching `Enter` behavior), at the block's top-level bullet indent + any callout/blockquote prefix, with the sample title selected.
- When outside a `bullet-timeline` block, it inserts `- YYYY-MM-DD | New event` at the cursor line (or on a new line if the line isn't empty).

### Files & Tests
- `src/insert.ts`: Add `findEnclosingTimeline()`, `timelineEventTemplate()`.
- `src/main.ts`: Register `insert-timeline-event` command.
- `tests/insert.test.ts`: Unit tests for fenced blocks, callouts (`> `), indented blocks, and outside-block behavior.
- `docs/reference.md`: Document the new command.

---

## Verification & Documentation Plan (Across All Items)

After each item (and again after all items):
1. **Automated checks:**
   - `npm test` (Vitest unit tests for `parser.ts`, `collapse.ts`, `insert.ts`, `tasks.ts`)
   - `npm run lint` (`eslint-plugin-obsidianmd`, zero warnings/errors, no disabled rules, no regex lookbehind, no static inline styles, no `column-gap`, no `instanceof` on DOM nodes)
   - `npm run build` (`tsc -noEmit` + production `esbuild` bundle)
2. **Real Obsidian visual verification (isolated profile on CDP port 9333 per `AGENTS.md`):**
   - Light (`moonstone`) and Dark (`obsidian`) themes
   - All layouts: `split`, `stacked`, `alternating`
   - `direction: rtl` + Obsidian's global RTL setting
   - Both Reading view and Live Preview
   - Capture screenshots of all existing examples (`docs/examples.md`) before and after to prove zero unintended regressions on existing timelines.
   - Kill isolated Obsidian process promptly when finished.
3. **Documentation updates:**
   - Update `docs/reference.md` for every new option, syntax rule, CSS class/attribute, and command.
   - Update `README.md` syntax/options table cleanly for beginner-facing additions (`order`, `layout: alternating`, `line`, `spacing`, `---`).
   - Add an example / screenshot in `docs/examples.md` (and `README.md` if helpful) for `alternating` or new features, taken at 2x with 16 px padding per `AGENTS.md`.
