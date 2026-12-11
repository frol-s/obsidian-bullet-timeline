# Bullet Timeline: guide for coding agents

Bullet Timeline is an Obsidian plugin that draws `bullet-timeline` code blocks as vertical timelines. This file describes how the maintainer wants it built and how to add or change a feature. Read it before changing anything.

## The approach

1. **Explicit, never automatic.** The plugin never guesses from the text. Everything on screen comes from one of these:
   - Markdown written on purpose: bullets, indentation, `- [ ]`, `1.` and headings.
   - The plugin's own syntax: `label | title`, `::: Name {color}` and the options.
   - Obsidian itself: the theme and the right-to-left setting.

   If code decides something the user didn't write, it's wrong. Check every behavior for hidden automation, including behaviors nobody has noticed yet.
   - Wrong: treating `- 2024-01-15 Kickoff` as dated because it starts with a date. Right: only `- 2024-01-15 | Kickoff` has a label.
   - Wrong: switching to the stacked layout in narrow panes. Right: the layout changes only through `layout:` or the setting.
   - Wrong: an emoji becomes the marker, or the text's script sets the direction. Right: emoji stay in the title, and direction comes from `direction:` or Obsidian's setting.
2. **Simple and easy to debug.** Use small modules, plain rules and little code. A rule the user can predict beats a clever one.
3. **Atomic features.** Each feature changes only its own output. A label never changes the marker, a period never changes the bullets it covers, and an option only changes what it names.
4. **Strict syntax, visible feedback.** Options, values and colors must be written exactly as documented, in lowercase. Invalid input shows a warning above the timeline and is ignored; nothing is silently corrected.
5. **Follow Markdown and Obsidian.** Where Obsidian already has a rule, use it:
   - Any task character other than a space means done.
   - Titles get `dir="auto"`.
   - Colors come from theme variables.
   - Timelines follow Obsidian's right-to-left setting.
6. **Right-to-left is first-class.** Every visual feature mirrors in right-to-left timelines.
7. **Ask before deciding.** For new syntax or behavior, propose concrete options with a recommendation and let the maintainer choose before you implement. Don't widen the scope without asking.
8. **Concise docs for new users.** See [Docs](#docs).

Never:
- Detect dates, emoji, numbers, languages or scripts in the text.
- Add classes based on what the content looks like, or layouts that change by themselves.
- Add click targets beyond explicit controls. Only the arrow collapses details, and clicking a title does nothing.
- Add a setting for something a block option or Obsidian already covers.
- Add runtime dependencies.

## Project map

| Path | Job |
| --- | --- |
| `src/main.ts` | Registers the `bullet-timeline` code block processor, the commands and the settings tab |
| `src/parser.ts` | Pure: turns block text into options, intro, entries (events, sections and breaks), periods and warnings |
| `src/layout.ts` | Pure: display order, which entries are visible, period bands and alternating sides |
| `src/label.ts`, `src/period.ts` | Pure: one syntax rule each, `label \| title` and `::: Name {color}` |
| `src/tasks.ts` | Pure: finds task lines and plans checkbox edits that apply only if the note still matches |
| `src/insert.ts`, `src/markdown.ts` | Pure: text for the insert commands, and Markdown helpers for indentation, fences and escaping |
| `src/collapse.ts` | Remembers which events the user showed or hid |
| `src/scroll.ts` | Remembers how far each horizontal timeline was scrolled |
| `src/timeline.ts` | Renders a parsed timeline and handles its buttons |
| `src/settings.ts` | The `layout` and `collapsed` settings and the settings tab |
| `styles.css` | All styling, driven by `--btl-*` variables |
| `tests/` | Vitest unit tests for the pure modules |
| `docs/` | `examples.md`, `reference.md` and the screenshots in `images/` |

Data flows one way: `parseTimeline(source)` returns plain data, `layout.ts` works out what goes where, and `TimelineRenderChild.render()` draws it. Keep the pure modules free of Obsidian imports so they stay unit-testable.

## Adding or changing a feature

1. **Agree on the behavior.** Write down the exact syntax, what it draws, and what happens with wrong input. Make sure it guesses nothing and leaves every other feature unchanged. Ask the maintainer whenever there's more than one reasonable choice.
2. **Parse it.** Give new syntax its own pure module, like `label.ts` or `period.ts`, and wire it into `parser.ts` as data.
   - Invalid input adds a warning in the existing style, `Unknown value "Stacked" for layout. Use "split" or "stacked".`, using `listChoices`.
   - When the parser drops a line, push a blank placeholder in its place. Details must keep mapping to the right lines of the note, because task checkboxes depend on it.
   - New line syntax counts only at the top level and outside code fences, like bullets and headings.
3. **Render it** in `timeline.ts`:
   - Use Obsidian's DOM helpers: `createDiv`, `setAttr`, and `setCssProps` for dynamic values.
   - Render any user text with `MarkdownRenderer`.
   - Add a class or a `data-*` attribute so users can style it.
4. **Style it** in `styles.css`:
   - Use `--btl-*` variables that default to theme variables (`--color-*`, `--text-*`, `--background-*`).
   - Use logical properties, plus `--btl-dir` and `--btl-start`, so it mirrors in right-to-left.
5. **Test it.** Add a few focused cases in `tests/` for the new behavior and its edge cases. Don't test constants, defaults or trivial code.
6. **Look at it in Obsidian.** See [Checking in Obsidian](#checking-in-obsidian).
7. **Update the docs.** See [Docs](#docs).
8. **Run the checks** below, then deploy to a test vault.

## Checks

```bash
npm test          # unit tests
npm run lint      # Obsidian's plugin rules; must be clean
npm run build     # type-check and bundle main.js
npm run deploy -- "/path/to/vault"   # or set OBSIDIAN_VAULT; then turn the plugin off and on in Obsidian
```

Lint rules to know:
- Never disable a rule in a comment; the Obsidian config forbids it.
- `prefer-instanceof` flags `instanceof` on DOM nodes and events, and `Node.instanceOf()` is deprecated in current typings. Avoid type-checking DOM nodes; use `contains()` instead, for example.
- Static inline styles are flagged. Use classes, or `setCssProps` with `--custom` properties.
- No regex lookbehind, because older iOS versions don't support it.
- No API newer than `minAppVersion` (1.5.8), unless it's an optional override with a fallback, like `getSettingDefinitions`.
- CSS is checked against the Chrome built into the Obsidian `minAppVersion` names (1.5.8 has Chrome 120). `column-gap` is reported as "multicolumn", so use `gap`.

Bump the version only when releasing, and only when the maintainer asks. See the release steps at the end of `docs/reference.md`: bump on a branch with `npm version patch --no-git-tag-version`, merge it, then tag `main`. The tag starts `.github/workflows/release.yml`, which waits for the maintainer's approval and then creates a draft release for them to publish.

Changes reach `main` only through pull requests: push a branch and open one for the maintainer to merge. Never push to `main` or create tags unless asked.

## Checking in Obsidian

Unit tests don't cover rendering, so check every visual change in a real Obsidian.

- **Set up an isolated instance.** Never use the maintainer's running app or vault. Launch a separate instance in the background: `open -g -n -a Obsidian --args --user-data-dir=<temp profile> --remote-debugging-port=9333`.
  - The temp profile needs a copy of `obsidian-<version>.asar` from `~/Library/Application Support/obsidian/`.
  - It also needs an `obsidian.json` pointing at a throwaway vault with the plugin installed.
- **Drive it** with playwright-core over CDP (`chromium.connectOverCDP`). Click the vault's trust button, then call `app.plugins.setEnable(true)` and `app.plugins.enablePluginAndSave('bullet-timeline')`.
- **Look at every combination that applies:**
  - light and dark themes, using `app.changeTheme('moonstone' | 'obsidian')`
  - both layouts
  - `direction: rtl`, and Obsidian's RTL setting
  - Reading view and Live Preview
- **Prove nothing else changed.** Capture every example with the old build and the new one, and compare the images.
- **Close it promptly.** Kill it by PID as soon as you're done. The maintainer doesn't want windows popping up or long waits.

## Docs

New users come first, so keep everything short.

| File | Contents | Screenshots |
| --- | --- | --- |
| `README.md` | What the plugin is, a quick start, one syntax table, short sections | Three at most: the top image, periods and right-to-left |
| `docs/examples.md` | About six real-world examples, each with its code | One per example |
| `docs/reference.md` | The fine print: exact rules, settings, styling variables and classes, troubleshooting, development | None |

- **What to update:**
  - Every user-visible change updates `reference.md`.
  - Update the README only if beginners need the change; often that's just a row in the syntax table.
  - Add an example only when a new real-world case helps.
- **Screenshots:**
  - Take them at 2x and crop them to the content with 16 px of padding.
  - Set `<img width>` to the CSS width, which is half the pixel width.
  - The README's top image uses Markdown image syntax. Obsidian's plugin listing shows only the start of the README and rewrites its relative images.
- **Style:** short sentences, "you write → you get", no jargon.

## Pitfalls

- **Node:** on the maintainer's Mac, Node comes from nvm. If `node` isn't found, run commands through a login shell, for example `zsh -lic 'npm test'`.
- **Lazy rendering:** Reading view and Live Preview render lazily. In Live Preview, a block shows as Markdown while the cursor is inside it.
- **Right-to-left:** Obsidian's RTL setting reaches the timeline as `--direction` and `--inset-start`, and as `.markdown-rendered.rtl` in Reading view. `styles.css` maps these to `--btl-dir` and `--btl-start`.
- **Grid layout:**
  - `.btl-list` is a grid whose first column holds period bands. With no periods, that column is empty and takes no width.
  - Entries are drawn once in display order. `layout.ts` decides which are visible, and `sync()` applies it after every toggle without rendering the Markdown again.
  - Hidden entries get `.btl-hidden` (`display: none`), so visible entry `i` is in row `i + 1`.
  - A period band is placed by those rows and sits in the DOM right before its first visible entry.
  - The line's ends are hidden on the items marked `.btl-first` and `.btl-last`, never with `:first-child` or `:last-child`, which would match hidden entries.
- **Build output:** `main.js` is built, not committed. Releases attach `main.js`, `manifest.json` and `styles.css`.
