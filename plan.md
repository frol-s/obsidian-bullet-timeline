# Feature & Improvement Plan

This plan covers the selected improvements for **Bullet Timeline** while adhering to the principles in [AGENTS.md](AGENTS.md): explicit syntax (never guessed), atomic features, strict lowercase options with visible warnings, first-class RTL support, zero runtime dependencies, and full unit-test + isolated Obsidian visual verification.

> **Status:** The behavior below is locked as the implementation specification. A feature is ready for
> implementation only after its parser/render/state edge cases and user-visible warnings are explicit below.
> Implement phase by phase per [AGENTS.md](AGENTS.md).

---

## Summary of Scope & Recommended Order

| # | Item | Area | Key Dependencies | Status |
| --- | --- | --- | --- | --- |
| 0 | Fix collapse state key collisions | State / Renderer | Prerequisite for section collapse & reverse order | Done |
| 6 | Line style option (`line:`) | Parser, Renderer, CSS | Independent | Done |
| 7 | Compact / dense spacing option (`spacing:`) | Parser, Renderer, CSS | Independent | Done |
| 8 | Explicit gap / break marker (`---`) | Parser, Renderer, CSS | Interacts with periods, `:first-child`/`:last-child`, `order` | Done |
| 1 | Reverse order (`order: reverse`) | Parser / Renderer | Interacts with periods, sections, breaks, task line mapping | Done |
| 4 | Section-level collapsing (and its periods) | CollapseMemory, Renderer, CSS | Depends on Item 0; interacts with periods & row indices | Done |
| 5 | Alternating layout (`layout: alternating`) | Parser, Settings, Renderer, CSS | Interacts with periods, sections, breaks, RTL | Done |
| 9 | Expand all / Collapse all controls and commands | Renderer / Commands, CSS | Depends on Item 4 | Done |
| 10 | Quick-insert event command | `insert.ts`, `main.ts` | Independent | Done |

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
1. **Stable, source-relative identity:** Use the source line of the entry, not its rendered text, as the
   within-block identifier. Different blocks are identified by the opening line returned by
   `ctx.getSectionInfo(this.containerEl)?.lineStart`.
   - Key shape: `${sourcePath}\0${blockLine}\0${kind}\0${entry.line}`.
   - The entry's source line is stable when a checkbox changes from `[ ]` to `[x]`.
   - It is unique for duplicate labels/titles and avoids parsing user text into an identifier.
   - A source edit that inserts or removes lines inside the block may legitimately reset the affected
     remembered state. Adding lines above the block may change `blockLine` and reset the block's remembered
     state; this is safer than sharing state between unrelated blocks.
2. **No unsafe fallback:** A content hash of `this.source` is not acceptable because task toggles change the
   source and erase remembered state. A constant fallback such as `0` is also not acceptable because identical
   detached timelines would collide.
   - If `getSectionInfo()` has no line, the render must work without collision-prone persistent state: read
     the default state and retain user toggles only in that mounted render, not in `CollapseMemory`.
   - If Obsidian later provides a stable block identifier, use it instead of this temporary-state fallback.
3. **Helper module:** Keep key generation in [src/collapse.ts](src/collapse.ts) as a pure function. It returns
   `null` when no block line is available, so callers cannot accidentally create a shared fallback key.
4. **Separate identity from behavior:** `kind` and `entry.line` identify the row; there is no need for an
   occurrence counter over label/title text. The key never stores rendered Markdown.

### Files & Tests
- `src/collapse.ts`: Add pure key-building helper (keeping `CollapseMemory` pure).
- `src/timeline.ts`: Use the source-relative entry line and section-info block line. Keep transient state on
  the render child when key generation returns `null`.
- `tests/collapse.test.ts`: Test duplicate titles in one block, multiple blocks, stability across checkbox
  edits, source lines added inside a block, and a missing `blockLine` (which must return `null`).

---

## Item 6: Line Style Option (`line:`)

### Goal
Allow changing the timeline rail's line appearance per block without writing CSS snippets.

### Proposed Syntax & Behavior
- **Block option:** `line: solid | dashed | dotted | none` (default `solid`).
- Invalid values (e.g. `line: Solid`, `line: wavy`) produce a warning via `listChoices`:
  `Unknown value "wavy" for line. Use "solid", "dashed", "dotted" or "none".`
- The renderer sets `data-line` on `.bullet-timeline` when the option is present. Without the option, the
  existing solid line remains the default.

### Implementation Details
- **CSS hurdle to handle:** Currently `.btl-rail::before` and `.btl-rail::after` in [styles.css](styles.css) draw the line using `width: var(--btl-line-width); background-color: var(--btl-line-color);`. Background fill cannot be dashed or dotted.
- **Solution:** Replace `background-color` + `width` on `::before`/`::after` with `width: 0; border-inline-start: var(--btl-line-width) var(--btl-line-style, solid) var(--btl-line-color);` (positioning at `left: calc(50% - var(--btl-line-width) / 2)` for `ltr`/`rtl`, or centered in alternating mode).
  - For `line: none`, hide `::before` and `::after` (`display: none`).
  - Verify `dotted` and `dashed` rendering at `2px` width in Obsidian's Chromium 120 (minAppVersion 1.5.8).
    Use CSS borders with no extra DOM; include `--btl-line-style` only if a runtime custom property is
    needed for the final implementation.

### Confirmed Behavior
- **Block-option only:** `line` is configured per block only (no global plugin setting, following `AGENTS.md`: *"Never add a setting for something a block option or Obsidian already covers"*).

### Files & Tests
- `src/parser.ts`: Add `TimelineLine = 'solid' | 'dashed' | 'dotted' | 'none'` to `TimelineOptions` and `OPTION_VALUES`.
- `src/timeline.ts`: Set `data-line` on `.bullet-timeline`.
- `styles.css`: Switch `.btl-rail::before` / `::after` to border-based line drawing + rules for `dashed`, `dotted`, `none`.
- `tests/parser.test.ts`: Valid values + warning on invalid value.
- `docs/reference.md`, `README.md`: Document `line` option.

---

## Item 7: Compact / Dense Spacing Option (`spacing:`)

### Goal
Provide a concise way to make dense timelines (daily logs, schedules, checklists) tighter without writing CSS snippets.

### Proposed Syntax & Behavior
- **Block option:** `spacing: compact | normal | relaxed` (default `normal`).
- Sets `data-spacing` on `.bullet-timeline` when the option is present.
- CSS maps `compact` to `--btl-spacing: 0.45em`, `normal` to the existing `1em` default and `relaxed` to
  `1.6em`. The option changes no other variable.

### Confirmed Behavior
- **Option name & values:** `spacing: compact | normal | relaxed` (default `normal`).
- **Strictly atomic:** Adjusting `spacing` changes only `--btl-spacing` (and spacing directly tied to item separation), leaving label scale, details margins, and markers unchanged.

### Files & Tests
- `src/parser.ts`: Add `spacing` to `TimelineOptions` and `OPTION_VALUES`.
- `src/timeline.ts`: Set `data-spacing` on `.bullet-timeline`.
- `styles.css`: Define `[data-spacing='compact']` and `[data-spacing='relaxed']` values for `--btl-spacing`.
- `tests/parser.test.ts`: Parsing + warning test.
- `docs/reference.md`, `README.md`: Document `spacing` option.

---

## Item 8: Explicit Gap / Break Marker (`---`)

### Goal
Let authors represent a break or skipped time on the timeline rail without splitting into two code blocks.

### Proposed Syntax & Behavior
- **Syntax:** A top-level line (outside code fences, `indentWidth(line) < baseIndent + 2`) whose trimmed
  text matches three or more hyphens and no other text: `/^---+$/`. `***`, `___`, and text after `---`
  remain ordinary Markdown details or intro text.
- **Line mapping:** Pushes a `TimelineBreak` entry (`kind: 'break'`, `line: index`) into `entries` (does *not* belong to the previous event's `details`).
- **Rendering:**
  - `.btl-item.btl-break.btl-kind-break` occupying one grid row in `.btl-list`.
  - The break has no marker dot. Its rail ends before the row and resumes after it, leaving a clear gap
    centered on three vertical dots. The dots are independent of the selected `line:` style, so a dashed
    line and a break cannot be confused.

### Confirmed Behavior
- **Syntax:** Strictly bare `---` (three or more hyphens, optional surrounding spaces, nothing else on the line), at top level and outside code fences. No optional inline text.
- **Leading / trailing / consecutive breaks:** A break must have at least one event or section before it
  and at least one event or section after it. Two breaks with no event or section between them are
  consecutive, so only the first can be retained.
  - Emit one warning per invalid line: `A "---" break must be between timeline entries.`
  - Drop the break entry and push a blank placeholder in its place so task line numbers remain aligned.
  - Period delimiter lines and ordinary Markdown do not satisfy the “entry before/after” rule.
- **Inside periods:** `---` is treated as an entry in `entries`, so periods (`:::`) naturally span across breaks.
- **Line ends:** A break row creates an intentional rail gap. It must expose clear start/end caps independent
  of the selected `line:` style; the existing first/last-entry selectors must not make breaks look connected.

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
1. **Recursive reversal by heading hierarchy:**
   - Parse headings into a hierarchy using the existing Markdown levels. A heading owns following entries
     until the next heading of the same or a lower level.
   - Keep every section heading at the top of its own group.
   - Reverse sibling entries within each group, and recursively reverse each section's child group.
   - Entries before the first heading form an unheaded root group and reverse among themselves.
   - Period delimiters and breaks are not headings and remain attached to the entry sequence they cover.
2. **Periods under `order: reverse`:**
   - Keep source-order period membership with each entry, then derive one rendered period fragment for every
     contiguous run in display order.
   - A period that remains contiguous produces one fragment with the same name and color.
   - A period split by recursive section reversal produces one band per fragment plus this warning once per
     source period: `The period "Name" is split into multiple bands in reverse order.`
   - Give every fragment a source-period identity plus a fragment index, so re-renders and tests do not rely
     on fragment DOM position.

### Technical Notes
- **Task editing:** Because `TimelineEvent.line` and `detailsLine` always store the **0-based source line inside the code block** (never the display index), `toggleTask(line)` and `wireCheckboxes()` continue to work with zero changes!
- **Intro text:** `intro` always stays at the top above `.btl-list`.
- **Numbered lists (`1.`, `2.`, `3.`):** Keep their `ordinal` as written (`3`, `2`, `1`), per `AGENTS.md` (*"The number, as written"*).

### Files & Tests
- `src/parser.ts`: Add `TimelineOrder = 'normal' | 'reverse'` to `TimelineOptions` and `OPTION_VALUES`. (Or keep `parseTimeline` returning source-order data plus a pure ordering helper `orderEntries()` so parser stays straightforward and both can be unit-tested.)
- `src/timeline.ts`: Render entries in resolved display order and render all derived period fragments at
  their first visible rows.
- `tests/parser.test.ts` (or a dedicated pure ordering module's tests): Cover top-level reversal, nested
  section groups, sibling headings at different levels, contiguous periods, split periods, breaks, and
  preserved `line` / `detailsLine` values.
- `docs/reference.md`, `README.md`: Document `order`.

---

## Item 4: Section-Level Collapsing (with Collapsed Periods)

### Goal
Allow collapsing a `## Section` (hiding its `section.body` and all entries belonging to that section, **including periods scoped to those entries**).

### Behavior Specification (including user's requirement)
- **Which entries belong to a section:** A section at `level` owns all subsequent entries until the next section with `entry.level <= section.level` (or end of timeline). Thus collapsing `## 2025` also hides nested `### Q1` subsections and their events; collapsing `### Q1` only hides `### Q1` up to `### Q2` or `## 2026`.
- **UI control:** A `.btl-toggle` chevron button next to `.btl-section-heading`, using the event toggle's
  icon, animation and RTL rotation. A normal click toggles that section. `Alt+click` toggles every section
  in the current timeline, to match the scope of an event toggle's existing `Alt+click` behavior.
- **Period behavior (user-specified):**
  - A period whose covered entries are all hidden is hidden with `display: none`; no collapsed-period
    placeholder is shown.
  - A period partly hidden by a collapsed section is split into its contiguous visible runs and adjusts
    its rendered bands to cover only those entries, using the same visible-fragment model as reverse order.
  - A collapsed section heading itself remains visible unless an ancestor hides it, and remains part of a
    period if that period covered the heading in source order.
- **Default state:** Keep `collapsed: true` collapsing event details only (preserving backwards compatibility for existing timelines), while sections start expanded and expose their collapse toggle persisted in `CollapseMemory`.

### Critical CSS Grid & DOM Detail
From [AGENTS.md](AGENTS.md) and [styles.css](styles.css):
- `.btl-list` auto-places each visible entry in row `1, 2, 3…`, and `.btl-period` uses `--btl-period-start` / `--btl-period-end` plus DOM placement right before its first entry.
- CSS `:first-child`, `.btl-period:first-child + .btl-item`, and `:last-child` hide the top and bottom line ends.
- **Implication:** If a section at the end is collapsed and its child `.btl-item` elements are merely `display: none`, `.btl-item:last-child` in CSS still matches the *hidden* last DOM child—leaving a dangling line tail sticking out below the last visible section! Same if a hidden period sits before the first visible entry, or if grid row numbers shift when entries are `display: none`.
- **Clean Solution:** Manage a lightweight `updateVisibility()` helper in `TimelineRenderChild`:
  1. Compute which entries are visible (not hidden by any ancestor collapsed section).
  2. Hide hidden entries and hidden section bodies with `.btl-hidden-by-section` / `display: none`, and mark
     `.btl-first-visible` / `.btl-last-visible` on the first and last **visible** `.btl-item` so rail line
     caps always stop cleanly at the visible markers.
  3. Recompute each period fragment's visible row range `[visFirst + 1, visLast + 2]` and move it directly
     before its first visible entry. Hide fragments with no visible entries.
  4. Reassign `.btl-first-visible` / `.btl-last-visible` and the final visible row's spacing. Hidden
     entries must not contribute margins, grid rows, rail caps or a false `:last-child` match.
  - **Required approach:** Keep rendered DOM intact, toggle `.btl-collapsed` / `.btl-hidden-by-section`, and
    run `syncGridVisibility()`. It updates visible-row indices, spacing, first/last classes, alternating
    sides and period spans/visibility. No re-render is needed, so focus and scroll position are preserved.

### Files & Tests
- `src/collapse.ts`: Pure helper `computeSectionVisibility(entries, periods, isSectionCollapsed)` returning visible entry indices, first/last visible indices, and adjusted period spans! Fully unit-testable without DOM.
- `src/timeline.ts`: Render `.btl-toggle` on `.btl-section-heading`, persist section state via `CollapseMemory` (with collision-free keys from Item 0), call `syncGridVisibility()` on init and toggle.
- `styles.css`: Style section toggle button, `.btl-section-body` collapse, `.btl-hidden-by-section`, and replace `:first-child`/`:last-child` rail cap selectors with `.btl-first-visible` / `.btl-last-visible`.
- `tests/collapse.test.ts`: Test nested headings (`##` containing `###`), periods fully inside a collapsed
  section, periods spanning across a collapsed section, last-section collapsed, no visible child entries,
  and alternating side reassignment after visibility changes.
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
2. **Where labels and content go for each entry:**
   - Using CSS `grid-column` + `subgrid` (matching the existing pattern in [styles.css](styles.css)):
     - **Start-to-end event (even / `data-side="end"`):** `.btl-content` in col 4, `.btl-label` in col 2 (`text-align: end`, hugging the rail).
     - **Flipped event (odd / `data-side="start"`):** `.btl-content` in col 2, `.btl-label` in col 4 (`text-align: start`, hugging the rail).
   - **Internal alignment & RTL:** Keep `.btl-content` aligned with
     `text-align: var(--btl-start)` internally so bulleted details, code blocks and quotes remain readable;
     align `.btl-header` / `.btl-title` + `.btl-label` toward the centered rail. Reverse the flex direction
     on start-side headers so the title hugs the rail and the chevron stays at the outer edge.
3. **Sections (`## Heading`) and breaks (`---`) in `alternating`:**
   - Sections sit consistently on the `end` side (col 4) with the rail centered, and reset the event
     alternation counter so the first event under each section starts on the `end` side.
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
Make toggling all details and sections discoverable on mobile and without needing `Alt+click`.

### Confirmed Behavior
- **Inline control:** Render a subtle icon-only button in `.btl-controls` whenever the timeline has at
  least one collapsible event or collapsible section. *Refined during implementation:* it sits on the line,
  in its own first grid row above the first entry, so it follows the line in every layout and in RTL without
  widening the timeline; period bands are offset by that row. In print it's kept invisible
  (`visibility: hidden`) so the rows of period bands don't shift.
  - If any event detail or section is collapsed, the button expands all; otherwise it collapses all.
  - Its label states the exact action and the scope: `Expand all details and sections in this timeline` or
    `Collapse all details and sections in this timeline`.
- **Commands:** Register `Expand all details and sections in note` and
  `Collapse all details and sections in note`. Each command acts on every rendered timeline whose
  `sourcePath` is the active Markdown file.

### Behavior Rules
- Respects `CollapseMemory`: updates every persistent event and section key in scope. Transient renders
  update their local state for that mounted instance only.
- The inline control affects both event details and sections.
- Existing event `Alt+click` continues to affect event details only; section `Alt+click` affects sections
  only. This avoids changing the meaning of an existing interaction.
- Add public methods on `TimelineRenderChild` for setting all states and exposing its `sourcePath`; the
  command must not reach into renderer-private fields.
- Mirrors in RTL (`justify-content: flex-end` / logical inset).

### Files & Tests
- `src/timeline.ts`: Render control button (if enabled/applicable), wire click to expand/collapse all tracked setters in `this`.
- `src/main.ts`: Register both commands and dispatch them to the render children for the active file.
- `styles.css`: Style `.btl-controls` using Obsidian's `--icon-size` / `clickable-icon` conventions.
- `docs/reference.md`: Document the control / option / command.

---

## Item 10: Quick-Insert / Append Event Command

### Goal
Allow inserting a new timeline event quickly when the cursor is already inside a `bullet-timeline` block (or anywhere in a note).

### Design (Strict `AGENTS.md` Compliance)
- **No guessing from surrounding text:** Do **not** inspect sibling bullets to infer task state, numbering,
  labels or date format. Always insert exactly `- YYYY-MM-DD | New event`, with `New event` selected.
- **Pure helper in [src/insert.ts](src/insert.ts):**
  - `findEnclosingTimeline(lines: string[], cursorLine: number)` (reusing fence/callout logic from
    `markdown.ts` / `tasks.ts`):
    - Determines if `cursorLine` is inside an open `bullet-timeline` fence, whether it is inside a nested
      fence in event details, and detects any blockquote/callout prefix (e.g. `> `) and the top-level bullet
      indentation inside that timeline.
  - `timelineEventTemplate(date: string, indent?: string, prefix?: string): string` ->
    `${prefix}${indent}- ${date} | New event`.
  - Return the insertion text plus the title selection offsets from the same pure helper so editor command
    code cannot calculate them inconsistently.
- **Command behavior in [src/main.ts](src/main.ts):**
  - Register a dedicated **Insert timeline event** command so it can have its own hotkey and never changes
    the scope of **Insert timeline or wrap selection**.
  - Preserve callout/blockquote prefixes and the timeline's explicit top-level indentation.

### Confirmed Behavior
- When the cursor is inside a normal line of an existing `bullet-timeline` block, **Insert timeline event**
  inserts after the entry the cursor is in (after its details, before the next top-level bullet, heading,
  `:::` or `---` line), at the block's top-level bullet indent plus any callout/blockquote prefix, with
  `New event` selected. *Refined during implementation:* inserting directly after the cursor line would
  turn the remaining details below the cursor into the new event's details. On the options, intro or
  opening fence, the event goes before the first entry.
- When the cursor is inside a nested fenced block in event details, insert nothing and show:
  `Move the cursor outside the fenced code before inserting a timeline event.` This avoids silently adding
  source that the parser cannot see as an event.
- When outside a `bullet-timeline` block, insert `- YYYY-MM-DD | New event` at the cursor line when the line
  is empty, otherwise on a new line after it, and select `New event`.
- The command never inspects nearby events for task state, numbering, labels, dates or indentation style.
  The only inherited structure is the explicit timeline/blockquote indentation required to remain at the
  block's top level.

### Files & Tests
- `src/insert.ts`: Add `findEnclosingTimeline()`, `timelineEventTemplate()`.
- `src/main.ts`: Register `insert-timeline-event` command.
- `tests/insert.test.ts`: Unit tests for fenced blocks, nested detail fences, callouts (`> `), indented
  blocks, empty/non-empty lines outside a block, duplicate timelines, and the exact selection range.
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

## Definition of Ready for Each Phase

Before implementing an item, its section must include:

1. Exact source syntax and whether each invalid form is ignored, rendered as ordinary Markdown or warned
   about.
2. Exact warning text for invalid syntax where a warning is required.
3. Parser data shape and every source-line mapping that must be preserved.
4. Renderer/DOM state transitions, including reverse order, collapsed sections, visible rows and periods.
5. Focused unit cases that fail without the feature, plus the Obsidian combinations needed to verify it.
6. The complete user-visible behavior for mouse, keyboard, RTL and print where applicable.

If implementation exposes a new behavior not listed in the plan, stop and ask before adding it rather than
silently widening the syntax or automating a choice from the text.
