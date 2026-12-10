import {
	Component,
	MarkdownRenderChild,
	MarkdownRenderer,
	MarkdownView,
	Notice,
	setIcon,
	TFile,
	type Editor,
	type MarkdownPostProcessorContext,
} from 'obsidian';
import type BulletTimelinePlugin from './main';
import { buildCollapseKey, type CollapseKind } from './collapse';
import { displayOrder, owners, periodRuns, type PeriodRun, visibleLayout } from './layout';
import { escapeBlockSyntax } from './markdown';
import {
	type ParsedTimeline,
	parseTimeline,
	type TimelineEvent,
	type TimelinePeriod,
	type TimelineSection,
} from './parser';
import { buildScrollKey } from './scroll';
import { applyTaskEdit, planTaskToggle, taskLinesIn } from './tasks';

/** The rendered list, kept so toggles can update what's visible without rendering the Markdown again. */
interface ListView {
	parsed: ParsedTimeline;
	display: number[];
	runs: PeriodRun[];
	list: HTMLElement;
	items: Map<number, HTMLElement>;
	bands: Map<string, HTMLElement>;
	/** The expand/collapse-all button, when there's anything to collapse. */
	control: HTMLElement | null;
}

/** An arrow that shows or hides an event's details or a section's content. */
interface Toggle {
	kind: CollapseKind;
	item: HTMLElement;
	set: (collapsed: boolean) => void;
}

/** Renders one `bullet-timeline` code block and keeps it in sync with settings. */
export class TimelineRenderChild extends MarkdownRenderChild {
	private readonly sourceLines: string[];
	private readonly transientCollapse = new Map<string, boolean>();
	private collapseGeneration = -1;
	private scope: Component | null = null;
	private toggles: Toggle[] = [];
	/** Indices in `entries` of the collapsed sections. */
	private collapsedSections = new Set<number>();
	private view: ListView | null = null;
	private horizontal = false;
	private alternating = false;
	/** Markdown renders of the current draw, so the scroll position is restored once the widths are final. */
	private pending: Promise<void>[] = [];

	constructor(
		private readonly plugin: BulletTimelinePlugin,
		containerEl: HTMLElement,
		private readonly source: string,
		private readonly ctx: MarkdownPostProcessorContext,
	) {
		super(containerEl);
		this.sourceLines = source.replace(/\r\n?/g, '\n').split('\n');
	}

	onload(): void {
		this.plugin.timelines.add(this);
		this.render();
	}

	onunload(): void {
		this.plugin.timelines.delete(this);
	}

	render(): void {
		if (this.scope) this.removeChild(this.scope);
		this.scope = this.addChild(new Component());
		this.toggles = [];
		this.collapsedSections = new Set();
		this.view = null;
		this.pending = [];
		this.containerEl.empty();

		const parsed = parseTimeline(this.source);
		const layout = parsed.options.layout ?? this.plugin.settings.layout;
		this.horizontal = layout === 'horizontal' || layout === 'horizontal-alternating';
		this.alternating = layout === 'alternating';
		const collapsedByDefault = parsed.options.collapsed ?? this.plugin.settings.collapsed;
		const blockLine = this.ctx.getSectionInfo(this.containerEl)?.lineStart;
		if (this.collapseGeneration !== this.plugin.collapse.generation) {
			this.transientCollapse.clear();
			this.collapseGeneration = this.plugin.collapse.generation;
		}

		const root = this.containerEl.createDiv({ cls: ['bullet-timeline', `btl-layout-${layout}`] });
		// The alternating version builds on the horizontal layout's styles.
		if (layout === 'horizontal-alternating') root.addClass('btl-layout-horizontal');
		// Without the option, the timeline follows the note, including Obsidian's right-to-left setting.
		if (parsed.options.direction) root.setAttr('dir', parsed.options.direction);
		if (parsed.options.line) root.setAttr('data-line', parsed.options.line);
		if (parsed.options.spacing) root.setAttr('data-spacing', parsed.options.spacing);

		for (const warning of parsed.warnings) root.createDiv({ cls: 'btl-warning', text: warning });
		if (parsed.intro) void this.renderBlock(parsed.intro, parsed.introLine, root.createDiv({ cls: 'btl-intro' }));
		if (!parsed.entries.length) {
			if (!parsed.intro) {
				root.createDiv({
					cls: 'btl-empty',
					text: 'Add bullets to build the timeline, for example "- 2024-05-01 | Kickoff".',
				});
			}
			return;
		}

		const display = displayOrder(parsed.entries, parsed.options.order);
		const runs = periodRuns(parsed.periods, display);
		// Reversing can only split a period across sections; say so rather than silently drawing two bands.
		parsed.periods.forEach((period, index) => {
			if (runs.filter((run) => run.period === index).length < 2) return;
			const name = period.name || (period.color ? `{${period.color}}` : ':::');
			root.insertBefore(
				createDiv({ cls: 'btl-warning', text: `The period "${name}" is split into multiple bands in reverse order.` }),
				root.querySelector('.btl-intro'),
			);
		});

		const list = root.createDiv({ cls: 'btl-list', attr: { role: 'list' } });
		const items = new Map<number, HTMLElement>();
		const parents = new Set(owners(parsed.entries));
		for (const index of display) {
			const entry = parsed.entries[index];
			if (!entry) continue;
			if (entry.kind === 'event') items.set(index, this.renderEvent(list, entry, collapsedByDefault, blockLine));
			else if (entry.kind === 'section') {
				items.set(index, this.renderSection(list, entry, index, parents.has(index), blockLine));
			}
			else items.set(index, this.renderBreak(list));
		}
		const control = this.toggles.length ? this.renderControl(list) : null;
		this.view = { parsed, display, runs, list, items, bands: new Map(), control };
		this.sync();
		if (this.horizontal) this.keepScrollPosition(list, blockLine);
	}

	/** Scrolls back to where the user was once everything has rendered, then remembers where they scroll to. */
	private keepScrollPosition(list: HTMLElement, blockLine: number | undefined): void {
		list.setAttr('tabindex', '0');
		const key = buildScrollKey(this.ctx.sourcePath, blockLine);
		if (!key) return;
		const view = this.view;
		void Promise.all(this.pending).then(() => {
			if (this.view !== view) return;
			const saved = this.plugin.scroll.get(key);
			if (saved !== undefined) list.scrollLeft = saved;
			list.addEventListener('scroll', () => this.plugin.scroll.set(key, list.scrollLeft), { passive: true });
		});
	}

	get sourcePath(): string {
		return this.ctx.sourcePath;
	}

	/** Shows or hides the details of every event and the content of every section. */
	setAllCollapsed(collapsed: boolean): void {
		for (const toggle of this.toggles) toggle.set(collapsed);
		this.sync();
	}

	/**
	 * A button on the line above the first entry that expands everything when anything is collapsed, and
	 * collapses everything otherwise. It takes the first grid row, so `sync()` places bands one row lower.
	 */
	private renderControl(list: HTMLElement): HTMLElement {
		const row = createDiv({ cls: 'btl-item btl-controls' });
		list.prepend(row);
		const button = row.createDiv({ cls: 'btl-rail' }).createEl('button', {
			cls: 'btl-control clickable-icon',
			attr: { type: 'button' },
		});
		button.addEventListener('click', (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			this.setAllCollapsed(!this.toggles.some((toggle) => toggle.item.hasClass('btl-collapsed')));
		});
		return button;
	}

	/** Shows the visible entries, marks where the line starts and ends, and places the period bands. */
	private sync(): void {
		const view = this.view;
		if (!view) return;
		const layout = visibleLayout(view.parsed.entries, view.display, view.runs, this.collapsedSections);
		const shown = new Set(layout.visible);
		for (const [index, item] of view.items) {
			item.toggleClass('btl-hidden', !shown.has(index));
			item.removeClass('btl-first', 'btl-last');
			const side = layout.sides.get(index);
			if (side) item.setAttr('data-side', side);
			else item.removeAttribute('data-side');
			// On the start side of the alternating layout the arrow goes before the title, on the outer side.
			const toggle = item.querySelector(':scope > .btl-content > .btl-header > .btl-toggle');
			if (this.alternating && toggle?.parentElement) {
				if (side === 'start') toggle.parentElement.prepend(toggle);
				else toggle.parentElement.append(toggle);
			}
		}
		view.items.get(layout.visible[0] ?? -1)?.addClass('btl-first');
		view.items.get(layout.visible[layout.visible.length - 1] ?? -1)?.addClass('btl-last');

		if (view.control) {
			const expand = this.toggles.some((toggle) => toggle.item.hasClass('btl-collapsed'));
			setIcon(view.control, expand ? 'chevrons-up-down' : 'chevrons-down-up');
			const action = expand ? 'Expand' : 'Collapse';
			view.control.setAttr('aria-label', `${action} all details and sections in this timeline`);
		}

		const offset = view.control ? 1 : 0;
		for (const band of view.bands.values()) band.detach();
		for (const band of layout.bands) {
			const period = view.parsed.periods[band.period];
			const item = view.items.get(band.before);
			if (!period || !item) continue;
			const key = `${band.period}:${band.fragment}`;
			const el = view.bands.get(key) ?? this.renderPeriod(period);
			view.bands.set(key, el);
			el.setCssProps({
				'--btl-period-start': String(band.rowStart + offset),
				'--btl-period-end': String(band.rowEnd + offset),
			});
			// Placed before its first entry so it's read first; the grid rows put it beside its entries.
			view.list.insertBefore(el, item);
		}
	}

	/** A colored band beside the entries a period covers. `sync()` places it in the list. */
	private renderPeriod(period: TimelinePeriod): HTMLElement {
		const band = createDiv({ cls: 'btl-period', attr: { role: 'listitem' } });
		if (period.color) band.setAttr('data-color', period.color);
		if (period.name) void this.renderInline(period.name, band.createDiv({ cls: 'btl-period-name', attr: { dir: 'auto' } }));
		return band;
	}

	private renderEvent(
		list: HTMLElement,
		event: TimelineEvent,
		collapsedByDefault: boolean,
		blockLine: number | undefined,
	): HTMLElement {
		const item = list.createDiv({ cls: 'btl-item btl-event', attr: { role: 'listitem' } });
		if (event.label) void this.renderInline(event.label, item.createDiv({ cls: 'btl-label' }));
		this.renderMarker(item, event);

		const content = item.createDiv({ cls: 'btl-content' });
		const header = content.createDiv({ cls: 'btl-header' });
		// Like every line of text in Obsidian, a title reads in the direction of its own text.
		void this.renderInline(event.title, header.createDiv({ cls: 'btl-title', attr: { dir: 'auto' } }));
		if (event.details) this.renderDetails(item, header, content, event, collapsedByDefault, blockLine);
		return item;
	}

	/** The event's details, and the arrow button that shows or hides them. */
	private renderDetails(
		item: HTMLElement,
		header: HTMLElement,
		content: HTMLElement,
		event: TimelineEvent,
		collapsedByDefault: boolean,
		blockLine: number | undefined,
	): void {
		const label = 'Show or hide details (Alt+click for all)';
		this.addToggle(header, item, 'event', event.line, blockLine, collapsedByDefault, label);
		void this.renderBlock(event.details, event.detailsLine, this.scrollable(content.createDiv({ cls: 'btl-details' })));
	}

	/**
	 * An arrow button that collapses `item`. The state is remembered while Obsidian is open, and Alt+click
	 * sets every arrow of the same kind in this timeline.
	 */
	private addToggle(
		header: HTMLElement,
		item: HTMLElement,
		kind: CollapseKind,
		line: number,
		blockLine: number | undefined,
		collapsedByDefault: boolean,
		label: string,
		onChange?: (collapsed: boolean) => void,
	): void {
		const toggle = header.createEl('button', {
			cls: 'btl-toggle clickable-icon',
			attr: { type: 'button', 'aria-label': label },
		});
		setIcon(toggle, 'chevron-down');

		const key = buildCollapseKey(this.ctx.sourcePath, blockLine, kind, line);
		const transientKey = `${kind}\0${line}`;
		const show = (collapsed: boolean) => {
			item.toggleClass('btl-collapsed', collapsed);
			toggle.setAttr('aria-expanded', String(!collapsed));
			onChange?.(collapsed);
		};
		const set = (collapsed: boolean) => {
			show(collapsed);
			if (key) this.plugin.collapse.set(key, collapsed);
			else this.transientCollapse.set(transientKey, collapsed);
		};
		show((key ? this.plugin.collapse.get(key) : this.transientCollapse.get(transientKey)) ?? collapsedByDefault);
		this.toggles.push({ kind, item, set });

		toggle.addEventListener('click', (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			const collapsed = !item.hasClass('btl-collapsed');
			if (evt.altKey) this.toggles.filter((other) => other.kind === kind).forEach((other) => other.set(collapsed));
			else set(collapsed);
			this.sync();
		});
	}

	private renderSection(
		list: HTMLElement,
		section: TimelineSection,
		index: number,
		hasEntries: boolean,
		blockLine: number | undefined,
	): HTMLElement {
		const item = list.createDiv({ cls: 'btl-item btl-section btl-kind-section', attr: { role: 'listitem' } });
		item.setAttr('data-level', String(section.level));
		item.createDiv({ cls: 'btl-rail' }).createSpan({
			cls: 'btl-marker btl-marker-section',
			attr: { 'aria-hidden': 'true' },
		});

		const content = item.createDiv({ cls: 'btl-content' });
		const header = content.createDiv({ cls: 'btl-header' });
		const heading = header.createDiv({
			cls: 'btl-section-heading',
			attr: { role: 'heading', 'aria-level': String(section.level), dir: 'auto' },
		});
		void this.renderInline(section.heading, heading);
		// A section collapses only when it has something to hide; sections start expanded.
		if (section.body || hasEntries) {
			const label = 'Show or hide this section (Alt+click for all)';
			this.addToggle(header, item, 'section', section.line, blockLine, false, label, (collapsed) => {
				if (collapsed) this.collapsedSections.add(index);
				else this.collapsedSections.delete(index);
			});
		}
		if (section.body) {
			void this.renderBlock(
				section.body,
				section.bodyLine,
				this.scrollable(content.createDiv({ cls: 'btl-section-body' })),
			);
		}
		return item;
	}

	/** A `---` line: the line pauses around three dots. */
	private renderBreak(list: HTMLElement): HTMLElement {
		const item = list.createDiv({ cls: 'btl-item btl-break btl-kind-break', attr: { role: 'separator' } });
		item.createDiv({ cls: 'btl-rail' }).createSpan({ cls: 'btl-break-mark', attr: { 'aria-hidden': 'true' } });
		return item;
	}

	/** The item gets a `btl-kind-*` class so the line can stop at the marker's edge. */
	private renderMarker(item: HTMLElement, event: TimelineEvent): void {
		const rail = item.createDiv({ cls: 'btl-rail' });
		if (event.task !== null) {
			// As in Obsidian, a space means an open task and any other character means done.
			const done = event.task !== ' ';
			item.addClass('btl-kind-task');
			item.setAttr('data-task', event.task);
			const marker = rail.createEl('button', {
				cls: 'btl-marker btl-marker-task clickable-icon',
				attr: {
					type: 'button',
					role: 'checkbox',
					'aria-checked': String(done),
					'aria-label': done ? 'Mark as not done' : 'Mark as done',
				},
			});
			if (done) setIcon(marker, 'check');
			marker.addEventListener('click', (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				void this.toggleTask(event.line);
			});
		} else if (event.ordinal !== null) {
			item.addClass('btl-kind-number');
			rail.createSpan({ cls: 'btl-marker btl-marker-number' }).createSpan({ text: event.ordinal });
		} else {
			rail.createSpan({ cls: 'btl-marker btl-marker-dot', attr: { 'aria-hidden': 'true' } });
		}
	}

	/** In the horizontal layouts these boxes have a capped height, so the keyboard needs to reach them. */
	private scrollable(el: HTMLElement): HTMLElement {
		if (this.horizontal) el.setAttr('tabindex', '0');
		return el;
	}

	private renderInline(markdown: string, el: HTMLElement): Promise<void> {
		const done = this.drawInline(markdown, el);
		this.pending.push(done);
		return done;
	}

	private async drawInline(markdown: string, el: HTMLElement): Promise<void> {
		if (!markdown) return;
		await this.renderMarkdown(escapeBlockSyntax(markdown), el);
		// Rendered Markdown comes wrapped in a paragraph; keep only its inline content.
		const paragraph = el.querySelector(':scope > p:only-child, :scope > div:only-child > p:only-child');
		if (!paragraph) return;
		const nodes = Array.from(paragraph.childNodes);
		el.empty();
		el.append(...nodes);
	}

	private renderBlock(markdown: string, firstLine: number, el: HTMLElement): Promise<void> {
		const done = this.drawBlock(markdown, firstLine, el);
		this.pending.push(done);
		return done;
	}

	private async drawBlock(markdown: string, firstLine: number, el: HTMLElement): Promise<void> {
		await this.renderMarkdown(markdown, el);
		this.wireCheckboxes(el, markdown, firstLine);
	}

	private async renderMarkdown(markdown: string, el: HTMLElement): Promise<void> {
		try {
			await MarkdownRenderer.render(this.plugin.app, markdown, el, this.ctx.sourcePath, this.scope ?? this);
		} catch (error) {
			console.error('Bullet Timeline: failed to render Markdown', error);
			el.setText(markdown);
		}
	}

	/** Makes checkboxes rendered from Markdown update the note instead of only flipping visually. */
	private wireCheckboxes(container: HTMLElement, markdown: string, firstLine: number): void {
		const boxes = Array.from(container.querySelectorAll<HTMLInputElement>('input.task-list-item-checkbox')).filter(
			(box) => {
				const embed = box.closest('.markdown-embed, .internal-embed');
				return !embed || !container.contains(embed);
			},
		);
		if (!boxes.length) return;

		const lines = taskLinesIn(markdown, firstLine);
		const mapped = lines.length === boxes.length;
		boxes.forEach((box, index) => {
			box.addEventListener('click', (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				const line = lines[index];
				if (mapped && line !== undefined) void this.toggleTask(line);
				else new Notice('Couldn’t match this checkbox to a line in the note.');
			});
		});
	}

	private async toggleTask(blockLine: number): Promise<void> {
		const file = this.plugin.app.vault.getAbstractFileByPath(this.ctx.sourcePath);
		if (!(file instanceof TFile)) {
			this.notifyStale();
			return;
		}
		const hint = this.ctx.getSectionInfo(this.containerEl)?.lineStart;

		try {
			const editor = this.findEditor(file);
			if (editor) {
				const edit = planTaskToggle(editor.getValue(), this.sourceLines, blockLine, hint);
				if (!edit) {
					this.notifyStale();
					return;
				}
				editor.replaceRange(
					edit.to,
					{ line: edit.line, ch: edit.ch },
					{ line: edit.line, ch: edit.ch + edit.from.length },
				);
				return;
			}

			let applied = false;
			await this.plugin.app.vault.process(file, (data) => {
				const edit = planTaskToggle(data, this.sourceLines, blockLine, hint);
				if (!edit) return data;
				applied = true;
				return applyTaskEdit(data, edit);
			});
			if (!applied) this.notifyStale();
		} catch (error) {
			console.error('Bullet Timeline: failed to update task', error);
			this.notifyStale();
		}
	}

	/** An open editor holds the freshest text (including unsaved typing), so edit through it when possible. */
	private findEditor(file: TFile): Editor | null {
		for (const leaf of this.plugin.app.workspace.getLeavesOfType('markdown')) {
			const view = leaf.view;
			if (view instanceof MarkdownView && view.file === file && view.getMode() === 'source') return view.editor;
		}
		return null;
	}

	private notifyStale(): void {
		new Notice('Couldn’t find this item in the note. It may have just changed, so try again.');
	}
}
