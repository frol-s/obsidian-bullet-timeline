# Bullet Timeline reference

Every rule, setting and styling hook, plus notes for developers. For a short introduction, see the [README](../README.md). For timelines to copy, see the [examples](examples.md).

**Contents**

- [How a timeline is built](#how-a-timeline-is-built)
- [Labels](#labels)
- [Markers](#markers)
- [Sections and intro text](#sections-and-intro-text)
- [Periods](#periods)
- [Breaks](#breaks)
- [Options](#options)
  - [Alternating layout](#alternating-layout)
  - [Horizontal layout](#horizontal-layout)
  - [Horizontal alternating layout](#horizontal-alternating-layout)
  - [Reverse order](#reverse-order)
- [Right-to-left languages](#right-to-left-languages)
- [Using a timeline](#using-a-timeline)
- [Commands](#commands)
- [Settings](#settings)
- [Styling](#styling)
- [Troubleshooting](#troubleshooting)
- [Development](#development)

## How a timeline is built

Every part of a timeline comes from one rule:

| You write | It becomes |
| --- | --- |
| A top-level bullet: `-`, `*`, `+` or `1.` | An event on the line |
| Text before the first `\|` in that bullet | The event's [label](#labels), beside the line |
| The rest of the bullet | The event's title |
| Lines after the bullet, up to the next top-level bullet or heading | The event's details |
| A heading, `#` to `######` | A [section](#sections-and-intro-text) on the line |
| A `::: Name` line | The start of a [period](#periods): a colored band beside the bullets that follow |
| A `:::` line on its own | The end of the current period |
| A `---` line between bullets | A [break](#breaks): a gap in the line |
| Lines before the first bullet or heading | An intro above the timeline |
| [Option](#options) lines at the very top | Settings for this timeline |

The rules don't affect each other: a label never changes the marker, the marker never changes the title, a period or break never changes the bullets around it, and an option only changes what it names. Nothing is guessed from your text.

- **Top-level bullets** are the outermost ones, normally not indented at all. Indent sub-bullets with a tab or spaces, as usual in Markdown.
- **Details can be any Markdown**: nested bullets, paragraphs, quotes, tables, code blocks, images, embeds, links, tags and checkboxes. Obsidian renders them, so they look like the rest of your note.
- **Labels, titles and headings are one line of Markdown**: bold, italics, highlights, links, tags and inline code all work.
- **Bullets inside a code block** in the details stay code.

## Labels

A label is the text before the first `|` in a bullet. It's shown beside the line, or above the title in the [stacked layout](#options). The rest of the bullet is the title.

```markdown
- 2024-01-15 | Kickoff
- Q3 2024 | Launch
- Day 3 | Hiking
- v1.2.0 | Dark mode
- Before launch | Final checks
- No label on this one
```

The plugin doesn't read labels, so any text works, in any format or language: dates, times, steps, versions or names. It's shown exactly as you write it.

- **Only the first `|` counts.** Any later `|` stays in the title.
- **A `|` inside a link or code doesn't count**, as in `[[Note|alias]]`, `[text](url)` or `` `a | b` ``.
- **`\|` is a pipe that doesn't split.** It shows as `|`.
- **Spaces around the `|` don't matter.**
- **A bullet that starts with `|`** has no label, and **one that ends with `|`** has a label and an empty title.

## Markers

| You write | Marker |
| --- | --- |
| `- Event` (or `*`, `+`) | A dot |
| `1. Event` | The number, as written |
| `- [ ] Event` | An open checkbox |
| `- [x] Event` | A checked checkbox. As in Obsidian, any character other than a space means done: `[x]`, `[/]`, `[-]`, `[!]`… |
| `## Heading` | A square, for a section |

Emoji and other text in a bullet belong to its label or title; they never change the marker. To give task characters their own look, style them with CSS, as shown in [Task states](#task-states).

## Sections and intro text

Headings inside the block become sections: squares on the line. Text right after a heading is shown under it. Text before the first bullet or heading is shown above the timeline.

A section owns everything after it up to the next heading of the same level or higher, so `## 2025` owns its `### Q1` and `### Q2`. A section with text or entries under it gets an arrow: click it to hide all of them, including subsections and the parts of periods beside them. Sections start expanded; `collapsed: true` only hides event details.

````markdown
```bullet-timeline
Our first two years.

## 2023
The early days
- Jan | Company founded
- Jun 12 | First customer
## 2024
- Mar | Series A
```
````

## Periods

A period marks a stretch of the timeline, such as an era in history or a phase of a project. It's drawn as a colored band on the outer side of the timeline, with its name turned on its side.

A `::: Name` line starts a period, and the next `:::` line ends it. A `:::` line with a name ends the current period and starts a new one; on its own, it only ends the current one.

````markdown
```bullet-timeline
::: Renaissance {orange}
- 1450 | Printing press
- 1503 | Mona Lisa
::: Industrial Revolution {blue}
- 1769 | Watt's steam engine
- 1879 | Electric light bulb
:::
- 1914 | World War I
```
````

- **A period covers the bullets and headings between its `:::` lines.** Bullets after a `:::` on its own aren't in any period.
- **Periods come one after another.** They don't overlap or sit inside each other.
- **A period without a closing `:::` runs to the end of the timeline**, like a code block without its closing fence.
- **To pick a color, end the line with it in braces:** `{red}`, `{orange}`, `{yellow}`, `{green}`, `{cyan}`, `{blue}`, `{purple}` or `{pink}`, written exactly like that. These are your theme's colors. A period without one uses the default period color, orange, which you can [change](#styling).
- **The name is one line of Markdown**, so bold, links and tags work. `::: {green}` without a name draws a band with no text.
- **The whole name is always shown.** If it's longer than the bullets beside it, their rows get taller to make room.
- **A `:::` line starts at the beginning of the line**, like a top-level bullet, and has exactly three colons. An indented one, or one inside a code block, is ordinary text.
- **A `:::` line doesn't change where text belongs.** Lines after it still belong to the bullet above, so put `:::` lines between bullets.

A warning above the timeline points out a color that isn't listed, a period without bullets, or a `:::` with no period to end. In right-to-left timelines, the bands are on the right and their names read downward.

## Breaks

A `---` line between two bullets draws a break: the line pauses around three dots, to show skipped time.

````markdown
```bullet-timeline
- 2019 | Founded
- 2020 | First hire
---
- 2023 | Series A
```
````

- **A break is exactly `---`, or more hyphens, alone on its line.** `***`, `___` and `--- text` stay ordinary text.
- **It starts at the beginning of the line**, like a top-level bullet. An indented one, or one inside a code block, is ordinary text.
- **It must be between two bullets or headings.** A break at the start or end of the timeline, or right after another break, shows a warning and is left out.
- **A break doesn't change where text belongs.** Lines after it still belong to the bullet above, as with `:::` lines.
- **Periods can cover breaks.** A band beside a break spans its row too.

## Options

Options go on the first lines of the block, before anything else, one per line:

````markdown
```bullet-timeline
layout: stacked
collapsed: true
direction: rtl
line: dashed
spacing: compact
order: reverse
- …
```
````

| Option | Values | Default | What it does |
| --- | --- | --- | --- |
| `layout` | `split`, `stacked`, `alternating`, `horizontal`, `horizontal-alternating` | `split`\* | `split` puts labels in a column beside the line. `stacked` puts each label above its title. `alternating` puts the line in the middle, with events on alternating sides. `horizontal` runs the line left to right, with one column per entry. `horizontal-alternating` does the same with events above and below the line. |
| `collapsed` | `true`, `false` | `false`\* | Start with every event's details hidden. |
| `direction` | `ltr`, `rtl` | The note's direction | Draw the timeline left to right or right to left. |
| `line` | `solid`, `dashed`, `dotted`, `none` | `solid` | Change or hide the timeline's rail line. |
| `spacing` | `compact`, `normal`, `relaxed` | `normal` | Change only the space between timeline entries. |
| `order` | `normal`, `reverse` | `normal` | `reverse` shows the timeline from the last entry to the first. See [Reverse order](#reverse-order). |

\* You can change these defaults in [Settings](#settings). An option in a timeline always wins over the setting.

Write options exactly as shown, in lowercase. A value that isn't listed, such as `layout: sideways` or `collapsed: yes`, shows a warning above the timeline and is ignored. A line with any other name, such as `Status: in progress`, isn't an option: it starts the intro text.

### Alternating layout

`layout: alternating` puts the line in the middle. Events take turns on either side, each with its label on the other side of the line, and their titles and details sit next to the line.

- **Sections stay on one side**, and the first event after each section starts on that same side.
- **Breaks sit on the line** and don't change whose turn it is.
- **Periods stay on the outer side**, as in the other layouts.
- **Collapsing a section** lets the events that are still visible take turns again.
- **It stays alternating at every width.** In a narrow pane, use `layout: stacked` instead.

### Horizontal layout

`layout: horizontal` runs the line along the top, with one column per entry: first the period bands, then the line with the markers, then the labels, then the titles and details.

- **It scrolls sideways** inside its own box when the entries don't fit. The intro and warnings stay put. Redrawing, for example after you check a task, keeps the scroll position while Obsidian is open.
- **Keyboard:** Tab to the timeline, or to a details box with its own scrollbar, and scroll with the arrow keys.
- **Each event is as wide as its content**, up to `--btl-event-max-width`. Longer titles wrap.
- **Details** show below the title, up to `--btl-details-max-height` tall, and scroll inside. A section's text is capped the same way. Hiding them makes the timeline shorter, but each column keeps its width, so nothing moves sideways.
- **Each marker sits at the start of its column**, and a light stem drops from it along the label, title and details. The stem ends where the text ends, so you can see what belongs to which marker. It's drawn like the line, so `line` changes or hides it too.
- **Sections** get their own column, with the square marker on the line and the heading below. Collapsing one removes its columns.
- **Arrows point where the content goes** when you click them: down to show details and up to hide them (the other way above the line in the alternating version), and toward the end to show a section's columns and toward the start to hide them.
- **Periods** are bands above the line, across their entries' columns. A long name widens them.
- **Breaks** pause the line around three dots, as in the other layouts.
- **`spacing` sets the space between columns**, and `line` works as in the other layouts.
- **Right to left** mirrors everything, including where scrolling starts.
- **It stays horizontal at every width.** In a narrow pane, use `layout: stacked` instead.
- **In print and PDF export**, a timeline wider than the page is cut off at its edge.

### Horizontal alternating layout

`layout: horizontal-alternating` works like `horizontal`, but the line runs through the middle and events take turns below and above it, starting below.

- **Labels go on the other side of the line**, so an event above the line has its label just below it. Stems run up or down from the marker along whatever is on each side.
- **Above the line, the title sits next to the line** and the details open upward, so opening them never moves the title.
- **Sections stay below the line**, and the first event after each section starts below.
- **Breaks sit on the line** and don't change whose turn it is.
- **Collapsing a section** lets the events that are still visible take turns again.
- **Periods are bands along the top**, above every event.
- Scrolling, widths, details and right to left work as in the [horizontal layout](#horizontal-layout).

### Reverse order

`order: reverse` shows the newest entry first without changing your note. Checking a task still edits the right line.

- **Sections keep their entries.** Each heading stays at the top of its own group, and the groups and the entries in each are reversed: `## 2025` comes before `## 2024`, each followed by its own entries, newest first. A `###` heading under `##` is reversed inside it.
- **Entries before the first heading** are reversed among themselves and come after the sections.
- **Numbers stay as written.** `1.` and `2.` show as 2 then 1.
- **Breaks stay between the same entries.** A break that would end up at either end is left out.
- **Periods follow their entries.** If reversing splits a period across sections, it's drawn as one band per part, with a warning.
- **The intro stays at the top.**

## Right-to-left languages

A timeline follows the direction of its note. With Obsidian's **Right-to-left (RTL)** editor setting on, the line, markers, labels and period bands are on the right, and the arrows of collapsed events point left. To set the direction of one timeline, add `direction: rtl` or `direction: ltr` at the top.

Each title reads in the direction of its own text, like every line in Obsidian, so an English title in an Arabic timeline stays readable and still lines up with the others. Labels can be in any language and use any digits.

## Using a timeline

| Action | Result |
| --- | --- |
| Click the arrow next to a title | Show or hide that event's details |
| Alt+click (Option+click on a Mac) an arrow | Show or hide the details of every event in the timeline |
| Click the arrow next to a section heading | Show or hide everything in that section |
| Alt+click (Option+click on a Mac) a section's arrow | Show or hide every section in the timeline |
| Click the double arrow on the line, above the first entry | Collapse every event and section in the timeline, or expand them all again if any is collapsed |
| Click a checkbox on the line | Check or uncheck that task in your note |
| Click a checkbox in the details | Check or uncheck that task in your note |
| Click a link or tag | Opens it as usual |

Events and sections you show or hide stay that way while Obsidian is open, even when the note changes, for example after you check a task. Each one is remembered by its line, so adding or removing lines inside a timeline, or above it in the note, can return some events to the default. Changing the **Collapse details** setting resets them all to the new default.

Checking a task edits that line of your note. Before changing anything, the plugin checks that the block in the note still matches what's on screen; if the note changed in the meantime, it shows a notice and changes nothing. Tasks inside callouts and embedded notes work too.

Timelines work in Live Preview and Reading view, inside callouts and in embedded notes. In Source mode you see the Markdown.

## Commands

**Bullet Timeline: Insert timeline or wrap selection**

- **With a selection:** wraps the selected lines in a `bullet-timeline` block. Partly selected lines are included in full. If the selection contains code fences, a longer fence is used so they stay intact.
- **Without a selection:** inserts a starter timeline whose first event is labeled with today's date, with the sample title selected so you can type over it.

**Bullet Timeline: Insert timeline event**

Adds `- YYYY-MM-DD | New event` with today's date, and selects `New event` so you can type over it.

- **Inside a timeline:** the event goes after the entry the cursor is in, after its details, so it never takes over the lines below the cursor. On the options, intro or opening fence, it goes before the first entry. It uses the timeline's indentation and callout prefix (`> `).
- **Inside a code block in a timeline:** nothing is inserted, and a notice asks you to move the cursor out of it.
- **Outside a timeline:** the event goes on the cursor's line if it's empty, otherwise on a new line after it.

It always inserts the same line; it doesn't copy the checkbox, number or date format of the bullets around it.

**Bullet Timeline: Expand all details and sections in note** and **Collapse all details and sections in note**

Act on every timeline in the open note, like the double arrow does for one timeline. They're offered only when the note has a timeline.

Assign hotkeys to any of these in **Settings → Hotkeys**.

## Settings

**Settings → Bullet Timeline**:

| Setting | Options | Default |
| --- | --- | --- |
| Layout | Labels beside the line (`split`), Labels above the title (`stacked`), Events on alternating sides (`alternating`), Events along a horizontal line (`horizontal`), Events on alternating sides of a horizontal line (`horizontal-alternating`) | Labels beside the line |
| Collapse details | On or off | Off |

Changing a setting updates every open timeline. To draw timelines right to left, use Obsidian's own **Right-to-left (RTL)** editor setting, or `direction: rtl` in a timeline.

## Styling

Timelines use your theme's colors and fonts. To change them, add a [CSS snippet](https://help.obsidian.md/snippets) that sets any of these variables:

| Variable | Default | What it controls |
| --- | --- | --- |
| `--btl-accent` | `var(--color-accent)` | Marker color |
| `--btl-line-color` | `var(--background-modifier-border)` | Line color |
| `--btl-line-width` | `2px` | Line thickness |
| `--btl-line-style` | `solid` | Line style: `solid`, `dashed` or `dotted`. The `line` option sets it |
| `--btl-break-color` | `var(--text-faint)` | Color of the dots in a [break](#breaks) |
| `--btl-marker-size` | `0.75em` | Size of the dots |
| `--btl-rail-width` | `1.6em` | Width of the column holding the line |
| `--btl-gap` | `0.7em` | Space between the label, the line and the content |
| `--btl-spacing` | `1em` | Space between events |
| `--btl-label-color` | `var(--text-muted)` | Label color |
| `--btl-label-max-width` | `30%` | Widest the label column can get in the split layout |
| `--btl-label-scale` | `0.85` | Label size relative to the title |
| `--btl-event-max-width` | `14em` | Widest an event can get in the horizontal layout |
| `--btl-details-max-height` | `12em` | Tallest details can get in the horizontal layout before they scroll |
| `--btl-period-color` | `var(--color-orange)` | Color of periods without a `{color}` |

For every timeline:

```css
.bullet-timeline {
	--btl-accent: var(--color-purple);
	--btl-line-width: 3px;
	--btl-spacing: 1.25em;
}
```

For timelines in some notes only, give those notes a class with the `cssclasses` property (for example `cssclasses: green-timeline`) and use it in the selector:

```css
.green-timeline .bullet-timeline {
	--btl-accent: var(--color-green);
	--btl-line-color: var(--color-green);
	--btl-line-width: 3px;
	--btl-marker-size: 0.9em;
	--btl-label-color: var(--color-green);
}
```

Classes and attributes for more detailed styling:

| Class or attribute | Element |
| --- | --- |
| `.bullet-timeline` | The whole timeline; has `dir="ltr"` or `dir="rtl"` when the `direction` option is set |
| `.bullet-timeline[data-line="dashed"]` | A timeline with the `line` option, by its value |
| `.bullet-timeline[data-spacing="compact"]` | A timeline with the `spacing` option, by its value |
| `.btl-layout-split`, `.btl-layout-stacked`, `.btl-layout-alternating`, `.btl-layout-horizontal`, `.btl-layout-horizontal-alternating` | The layout in use. The horizontal alternating layout has both horizontal classes |
| `[data-side="start"]`, `[data-side="end"]` | An event's side of the line in the alternating layouts: `end` is below the line in the horizontal one |
| `.btl-event`, `.btl-section`, `.btl-break` | An event, a section or a break |
| `.btl-label`, `.btl-title`, `.btl-details` | Parts of an event |
| `.btl-marker-dot`, `.btl-marker-number`, `.btl-marker-task`, `.btl-marker-section` | Marker kinds |
| `[data-task="/"]` | A task event, by its checkbox character |
| `.btl-period`, `.btl-period-name` | A period's band and its name |
| `.btl-period[data-color="blue"]` | A period's band, by the color in its `{…}` |
| `.btl-collapsed` | An event whose details are hidden, or a collapsed section |
| `.btl-hidden` | An entry hidden inside a collapsed section |
| `.btl-controls`, `.btl-control` | The row above the first entry, and its expand/collapse-all button |

### Task states

Every task whose character isn't a space shows as done. To give characters such as `/` (in progress) or `-` (cancelled) their own look, target `data-task`:

```css
/* - [/] in progress: half filled */
.bullet-timeline [data-task='/'] .btl-marker-task {
	background: linear-gradient(90deg, var(--btl-accent) 50%, transparent 50%);
}

/* - [-] cancelled: grey, with the title struck through */
.bullet-timeline [data-task='-'] .btl-marker-task {
	border-color: var(--text-faint);
	background: var(--text-faint);
}

.bullet-timeline [data-task='-'] .btl-title {
	color: var(--text-faint);
	text-decoration: line-through;
}

/* Only [x] keeps its check mark */
.bullet-timeline :is([data-task='/'], [data-task='-']) .btl-marker-task .svg-icon {
	display: none;
}
```

## Troubleshooting

- **The timeline shows as a code block.** Check that the plugin is turned on and that the block's language is exactly `bullet-timeline`. In Source mode, Obsidian always shows the Markdown; switch to Live Preview or Reading view.
- **A date isn't shown beside the line.** Put a `|` after it: `- 2024-01-15 | Kickoff`. Without a `|`, the whole bullet is the title.
- **A `|` split my title.** Write it as `\|`, or put that part in `code`.
- **An option has no effect.** Options must be lowercase, on the first lines of the block, before anything else. A wrong value shows a warning, and a misspelled name shows the line as intro text.
- **My Arabic timeline isn't right to left.** Turn on Obsidian's **Right-to-left (RTL)** editor setting, or add `direction: rtl` to the timeline.
- **Sub-bullets show up as separate events.** Indent them; only the outermost bullets are events.
- **A `---` line shows up as text, or disappears with a warning.** Start it at the beginning of the line, alone, between two bullets.
- **A `:::` line shows up as text.** Start it at the beginning of the line, with exactly three colons, outside any code block.
- **A period's bullets are spread out.** The period's name is longer than its bullets, so their rows grow to fit it. Shorten the name, or leave it out: `::: {blue}`.
- **Checking a task shows "Couldn't find this item in the note".** The note changed between rendering and clicking (for example, through sync). Click again once the timeline has refreshed.

## Development

Before changing the plugin, read [AGENTS.md](../AGENTS.md): the approach this project follows, and how to add or change a feature.

Requires Node.js 20.19+ or 22.13+ (22 LTS recommended).

```bash
npm install
npm run dev        # rebuild main.js on every change
npm run build      # type-check, then build a production main.js
npm test           # unit tests (vitest)
npm run lint       # ESLint with Obsidian's plugin rules
npm run deploy -- "/path/to/your/vault"   # copy main.js, manifest.json and styles.css into the vault
```

After deploying, reload the plugin in Obsidian: turn it off and on in **Settings → Community plugins**, or restart Obsidian.

Each file has one job:

| File | Purpose |
| --- | --- |
| `src/main.ts` | Registers the code block processor, the commands and the settings tab |
| `src/parser.ts` | Splits a block into options, intro, events, sections, breaks and periods. Pure and unit tested |
| `src/layout.ts` | Display order, visible entries, period bands and alternating sides. Pure and unit tested |
| `src/label.ts` | The label rule: the text before the first `\|`. Pure and unit tested |
| `src/period.ts` | The period line rule: `::: Name {color}` and `:::`. Pure and unit tested |
| `src/tasks.ts` | Finds task lines and plans safe checkbox edits. Pure and unit tested |
| `src/insert.ts` | Text for the insert commands. Pure and unit tested |
| `src/markdown.ts` | Small Markdown helpers: indentation, code fences, escaping. Pure and unit tested |
| `src/collapse.ts` | Remembers which events you showed or hid |
| `src/scroll.ts` | Remembers how far each horizontal timeline was scrolled. Pure and unit tested |
| `src/timeline.ts` | Renders a timeline and handles its buttons |
| `src/settings.ts` | The settings and settings tab |
| `styles.css` | All styling |
| `docs/` | The examples, this reference and the screenshots |
| `.github/workflows/release.yml` | Builds and drafts a GitHub release when a version tag is pushed |

Changes reach `main` only through pull requests. Force pushes to `main` and deleting it are blocked, and only the maintainer can create, move or delete tags.

To release a new version:

1. On a branch, run `npm version patch --no-git-tag-version` (or `minor`/`major`). It updates `package.json`, `manifest.json` and `versions.json`. Commit them, open a pull request and merge it.
2. Tag the merged commit with the bare version number, which is what Obsidian expects: `git switch main && git pull`, then `git tag -a 1.0.1 -m 1.0.1 && git push origin 1.0.1`.
3. The tag starts the release workflow in `.github/workflows/release.yml`, which waits for approval. On GitHub, open **Actions**, select the run, select **Review deployments**, check **release** and approve. The workflow checks that the tag matches `manifest.json`, runs the tests, lint and build, signs the files, and creates a draft GitHub release with `main.js`, `manifest.json` and `styles.css` attached.
4. Open **Releases**, edit the draft's notes, and select **Publish release**. Obsidian offers the new version to users once it's published.

To list the plugin in the community directory, submit it at [community.obsidian.md](https://community.obsidian.md).
