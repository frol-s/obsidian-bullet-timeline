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
import { buildCollapseKey } from './collapse';
import { escapeBlockSyntax } from './markdown';
import { parseTimeline, type TimelineEvent, type TimelinePeriod, type TimelineSection } from './parser';
import { applyTaskEdit, planTaskToggle, taskLinesIn } from './tasks';

/** Renders one `bullet-timeline` code block and keeps it in sync with settings. */
export class TimelineRenderChild extends MarkdownRenderChild {
	private readonly sourceLines: string[];
	private readonly transientCollapse = new Map<string, boolean>();
	private collapseGeneration = -1;
	private scope: Component | null = null;
	private setters: Array<(collapsed: boolean) => void> = [];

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
		this.setters = [];
		this.containerEl.empty();

		const parsed = parseTimeline(this.source);
		const layout = parsed.options.layout ?? this.plugin.settings.layout;
		const collapsedByDefault = parsed.options.collapsed ?? this.plugin.settings.collapsed;
		const blockLine = this.ctx.getSectionInfo(this.containerEl)?.lineStart;
		if (this.collapseGeneration !== this.plugin.collapse.generation) {
			this.transientCollapse.clear();
			this.collapseGeneration = this.plugin.collapse.generation;
		}

		const root = this.containerEl.createDiv({ cls: ['bullet-timeline', `btl-layout-${layout}`] });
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

		const list = root.createDiv({ cls: 'btl-list', attr: { role: 'list' } });
		const periodStarts = new Map(parsed.periods.map((period) => [period.first, period]));
		parsed.entries.forEach((entry, index) => {
			const period = periodStarts.get(index);
			if (period) this.renderPeriod(list, period);
			if (entry.kind === 'event') this.renderEvent(list, entry, collapsedByDefault, blockLine);
			else if (entry.kind === 'section') this.renderSection(list, entry);
			else this.renderBreak(list);
		});
	}

	/**
	 * A colored band beside the entries a period covers. It's placed before its first entry so it's read
	 * first, and spans their grid rows: entry `i` sits in row `i + 1`.
	 */
	private renderPeriod(list: HTMLElement, period: TimelinePeriod): void {
		const band = list.createDiv({ cls: 'btl-period', attr: { role: 'listitem' } });
		if (period.color) band.setAttr('data-color', period.color);
		band.setCssProps({
			'--btl-period-start': String(period.first + 1),
			'--btl-period-end': String(period.last + 2),
		});
		if (period.name) void this.renderInline(period.name, band.createDiv({ cls: 'btl-period-name', attr: { dir: 'auto' } }));
	}

	private renderEvent(
		list: HTMLElement,
		event: TimelineEvent,
		collapsedByDefault: boolean,
		blockLine: number | undefined,
	): void {
		const item = list.createDiv({ cls: 'btl-item btl-event', attr: { role: 'listitem' } });
		if (event.label) void this.renderInline(event.label, item.createDiv({ cls: 'btl-label' }));
		this.renderMarker(item, event);

		const content = item.createDiv({ cls: 'btl-content' });
		const header = content.createDiv({ cls: 'btl-header' });
		// Like every line of text in Obsidian, a title reads in the direction of its own text.
		void this.renderInline(event.title, header.createDiv({ cls: 'btl-title', attr: { dir: 'auto' } }));
		if (event.details) this.renderDetails(item, header, content, event, collapsedByDefault, blockLine);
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
		const toggle = header.createEl('button', {
			cls: 'btl-toggle clickable-icon',
			attr: { type: 'button', 'aria-label': 'Show or hide details (Alt+click for all)' },
		});
		setIcon(toggle, 'chevron-down');
		void this.renderBlock(event.details, event.detailsLine, content.createDiv({ cls: 'btl-details' }));

		const key = buildCollapseKey(this.ctx.sourcePath, blockLine, 'event', event.line);
		const transientKey = `event\0${event.line}`;
		const show = (collapsed: boolean) => {
			item.toggleClass('btl-collapsed', collapsed);
			toggle.setAttr('aria-expanded', String(!collapsed));
		};
		const setCollapsed = (collapsed: boolean) => {
			show(collapsed);
			if (key) this.plugin.collapse.set(key, collapsed);
			else this.transientCollapse.set(transientKey, collapsed);
		};
		show((key ? this.plugin.collapse.get(key) : this.transientCollapse.get(transientKey)) ?? collapsedByDefault);
		this.setters.push(setCollapsed);

		toggle.addEventListener('click', (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			const collapsed = !item.hasClass('btl-collapsed');
			if (evt.altKey) this.setters.forEach((set) => set(collapsed));
			else setCollapsed(collapsed);
		});
	}

	private renderSection(list: HTMLElement, section: TimelineSection): void {
		const item = list.createDiv({ cls: 'btl-item btl-section btl-kind-section', attr: { role: 'listitem' } });
		item.setAttr('data-level', String(section.level));
		item.createDiv({ cls: 'btl-rail' }).createSpan({
			cls: 'btl-marker btl-marker-section',
			attr: { 'aria-hidden': 'true' },
		});

		const content = item.createDiv({ cls: 'btl-content' });
		const heading = content.createDiv({
			cls: 'btl-section-heading',
			attr: { role: 'heading', 'aria-level': String(section.level), dir: 'auto' },
		});
		void this.renderInline(section.heading, heading);
		if (section.body) {
			void this.renderBlock(section.body, section.bodyLine, content.createDiv({ cls: 'btl-section-body' }));
		}
	}

	/** A `---` line: the line pauses around three dots. */
	private renderBreak(list: HTMLElement): void {
		const item = list.createDiv({ cls: 'btl-item btl-break btl-kind-break', attr: { role: 'separator' } });
		item.createDiv({ cls: 'btl-rail' }).createSpan({ cls: 'btl-break-mark', attr: { 'aria-hidden': 'true' } });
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

	private async renderInline(markdown: string, el: HTMLElement): Promise<void> {
		if (!markdown) return;
		await this.renderMarkdown(escapeBlockSyntax(markdown), el);
		// Rendered Markdown comes wrapped in a paragraph; keep only its inline content.
		const paragraph = el.querySelector(':scope > p:only-child, :scope > div:only-child > p:only-child');
		if (!paragraph) return;
		const nodes = Array.from(paragraph.childNodes);
		el.empty();
		el.append(...nodes);
	}

	private async renderBlock(markdown: string, firstLine: number, el: HTMLElement): Promise<void> {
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
