# Bullet Timeline

An [Obsidian](https://obsidian.md) plugin that turns a bullet list into a timeline, down the page or across it. Each bullet is an event, the text before a `|` is its label, and the lines indented under a bullet are its details.

![The same project timeline twice: first vertical, with dates beside the line and period bands on the side, then horizontal, with period bands above the line and each event in its own column](docs/images/showcase.png)

## Quick start

Put a bullet list in a code block whose language is `bullet-timeline`. This is the Markdown for the timelines above. For the horizontal one, add `layout: horizontal` as the first line.

````markdown
```bullet-timeline
::: Planning {blue}
- 2024-01-15 | Kickoff
	- Met the team, notes in [[Kickoff notes]]
	- Agreed on scope: **MVP by June**
- 2024-02-01 | Design review
	> Keep onboarding to three screens.
::: Build {green}
- [x] 2024-03-10 | Beta launch 🚀
	- 50 testers invited
- [ ] 2024-06-01 | Public release
:::
- Retrospective
```
````

The timeline shows in Live Preview and Reading view. To start one quickly, run **Bullet Timeline: Insert timeline or wrap selection** from the command palette. It inserts a starter timeline, or turns the list you selected into one. Inside a timeline, **Bullet Timeline: Insert timeline event** adds a new event dated today.

## Syntax

| Write | To get |
| --- | --- |
| `- Title` | An event on the line |
| `- Label \| Title` | A label next to the marker, such as a date |
| Lines indented under a bullet | The event's details. Click the arrow to hide or show them |
| `- [ ] Title` or `- [x] Title` | A checkbox on the line that checks off the task in your note |
| `1. Title` | A numbered marker |
| `## Heading` | A section on the line. Click its arrow to hide what's under it |
| `::: Name` … `:::` | A [period](#periods) beside the bullets in between |
| `---` between bullets | A break: a gap in the line, for skipped time |
| Text before the first bullet | An intro above the timeline |

Nothing is guessed from your text. A bullet has a label only when it has a `|`, and emoji stay part of the title.

## Periods

A `::: Name` line starts a period: a colored band beside its events, with its name turned on its side. In horizontal timelines the band runs above the line. The next `:::` line ends it, and if that line has a name, it also starts the next period. To pick a color, add `{red}`, `{orange}`, `{yellow}`, `{green}`, `{cyan}`, `{blue}`, `{purple}` or `{pink}`.

````markdown
```bullet-timeline
::: Renaissance {orange}
- 1450 | Printing press
- 1503 | Mona Lisa
- 1543 | Heliocentric model
::: Industrial Revolution {blue}
- 1769 | Watt's steam engine
- 1825 | First public railway
- 1856 | Bessemer steel
- 1879 | Electric light bulb
:::
- 1914 | World War I
```
````

<img src="docs/images/periods.png" alt="An orange Renaissance band and a blue Industrial Revolution band, with names written sideways, beside the events of each era; World War I comes after both" width="306">

## Options

Options on the first lines of a block change that timeline only:

````markdown
```bullet-timeline
layout: stacked
collapsed: true
line: dashed
spacing: compact
- 2024-01-15 | Kickoff
	- Met the team
```
````

| Option | Values |
| --- | --- |
| `layout` | `split` (default) puts labels beside the line. `stacked` puts them above the titles. `alternating` puts the line in the middle, with events on alternating sides. `horizontal` runs the line left to right, with one column per entry. `horizontal-alternating` puts events above and below it |
| `collapsed` | `true` starts with the details hidden. `false` (default) shows them |
| `direction` | `ltr` or `rtl`. Without it, a timeline follows the note's direction |
| `line` | `solid` (default), `dashed`, `dotted` or `none` |
| `spacing` | `compact`, `normal` (default) or `relaxed` |
| `order` | `reverse` shows the newest entry first. `normal` (default) keeps the order you wrote |

A horizontal timeline scrolls sideways when it doesn't fit. You can change the defaults for `layout` and `collapsed` in **Settings → Bullet Timeline**. The [examples](docs/examples.md) show every `line` and `spacing` value in use.

## Right-to-left languages

With Obsidian's **Right-to-left (RTL)** editor setting on, timelines are drawn right to left: the line, labels and period bands are on the right, and horizontal timelines start on the right. To draw one timeline right to left, add `direction: rtl`.

````markdown
```bullet-timeline
direction: rtl
::: التخطيط {blue}
- ١٥ يناير | انطلاق المشروع
	- اجتماع مع الفريق
- ١ فبراير | مرحلة التصميم
:::
- [x] ١٠ مارس | 🚀 الإطلاق التجريبي
- [ ] يونيو | الإطلاق العام
```
````

<img src="docs/images/arabic.png" alt="An Arabic project timeline drawn right to left, with the line, the dates and a blue period band on the right" width="304">

## Styling

Timelines use your theme's colors and fonts. To change them, set variables in a [CSS snippet](https://help.obsidian.md/snippets):

```css
.bullet-timeline {
	--btl-accent: var(--color-green);
	--btl-line-width: 3px;
}
```

The [reference](docs/reference.md#styling) lists every variable and class.

## Installation

Install **Bullet Timeline** from Obsidian's **Community plugins** directory.

Developers can run `npm install`, then `npm run build`. To test a build locally, copy `main.js`,
`manifest.json` and `styles.css` into `<your vault>/.obsidian/plugins/bullet-timeline/`.
`npm run deploy -- "/path/to/vault"` does that copy for you.

Requires Obsidian 1.5.8 or newer. The plugin doesn't use desktop-only features, so it loads on mobile too.

## Learn more

- **[Examples](docs/examples.md):** eight timelines to copy, covering every layout, option and kind of entry.
- **[Reference](docs/reference.md):** every rule and setting, styling, troubleshooting and development.

## License

Released under the [BSD Zero Clause License](LICENSE) (0BSD).
