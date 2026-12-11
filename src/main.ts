import { type Editor, type EditorPosition, Notice, Plugin } from 'obsidian';
import { CollapseMemory } from './collapse';
import { CODE_BLOCK_LANGUAGE } from './constants';
import { isoDate, planEventInsert, timelineTemplate, wrapInTimeline } from './insert';
import { ScrollMemory } from './scroll';
import { BulletTimelineSettingTab, type BulletTimelineSettings, DEFAULT_SETTINGS, sanitizeSettings } from './settings';
import { TimelineRenderChild } from './timeline';

export default class BulletTimelinePlugin extends Plugin {
	settings: BulletTimelineSettings = { ...DEFAULT_SETTINGS };
	readonly timelines = new Set<TimelineRenderChild>();
	readonly collapse = new CollapseMemory();
	readonly scroll = new ScrollMemory();

	async onload(): Promise<void> {
		await this.loadSettings();

		this.registerMarkdownCodeBlockProcessor(CODE_BLOCK_LANGUAGE, (source, el, ctx) => {
			ctx.addChild(new TimelineRenderChild(this, el, source, ctx));
		});

		this.addCommand({
			id: 'insert-timeline',
			name: 'Insert timeline or wrap selection',
			editorCallback: (editor) => this.insertTimeline(editor),
		});

		this.addCommand({
			id: 'insert-event',
			name: 'Insert timeline event',
			editorCallback: (editor) => this.insertEvent(editor),
		});

		this.addCommand({
			id: 'expand-all',
			name: 'Expand all details and sections in note',
			checkCallback: (checking) => this.setAllCollapsed(false, checking),
		});
		this.addCommand({
			id: 'collapse-all',
			name: 'Collapse all details and sections in note',
			checkCallback: (checking) => this.setAllCollapsed(true, checking),
		});

		this.addSettingTab(new BulletTimelineSettingTab(this.app, this));
	}

	async onExternalSettingsChange(): Promise<void> {
		await this.loadSettings();
		this.refreshTimelines();
	}

	async loadSettings(): Promise<void> {
		this.settings = sanitizeSettings(await this.loadData());
	}

	async updateSettings(patch: Partial<BulletTimelineSettings>): Promise<void> {
		this.settings = { ...this.settings, ...patch };
		// A new default applies to every event again, including ones the user toggled.
		if (patch.collapsed !== undefined) this.collapse.clear();
		await this.saveData(this.settings);
		this.refreshTimelines();
	}

	private refreshTimelines(): void {
		for (const timeline of this.timelines) timeline.render();
	}

	/** Acts on every rendered timeline of the active note; the command is offered only when there is one. */
	private setAllCollapsed(collapsed: boolean, checking: boolean): boolean {
		const path = this.app.workspace.getActiveFile()?.path;
		const timelines = [...this.timelines].filter((timeline) => timeline.sourcePath === path);
		if (!timelines.length) return false;
		if (!checking) timelines.forEach((timeline) => timeline.setAllCollapsed(collapsed));
		return true;
	}

	private insertEvent(editor: Editor): void {
		const plan = planEventInsert(editor.getValue().split('\n'), editor.getCursor().line, isoDate(new Date()));
		if (plan.kind === 'in-code') {
			new Notice('Move the cursor outside the fenced code before inserting a timeline event.');
			return;
		}
		const { from, to, text, select } = plan.edit;
		editor.replaceRange(text, from, to);
		editor.setSelection({ line: select.line, ch: select.from }, { line: select.line, ch: select.to });
	}

	private insertTimeline(editor: Editor): void {
		if (editor.somethingSelected()) {
			const selection = editor.listSelections()[0];
			if (!selection) return;
			const [from, to] = [selection.anchor, selection.head].sort((a, b) => a.line - b.line || a.ch - b.ch);
			if (!from || !to) return;
			// A selection ending at the start of a line doesn't include that line.
			const lastLine = to.ch === 0 && to.line > from.line ? to.line - 1 : to.line;
			const start: EditorPosition = { line: from.line, ch: 0 };
			const end: EditorPosition = { line: lastLine, ch: editor.getLine(lastLine).length };
			editor.replaceRange(wrapInTimeline(editor.getRange(start, end)), start, end);
			return;
		}

		const cursor = editor.getCursor();
		const lineText = editor.getLine(cursor.line);
		const block = timelineTemplate(isoDate(new Date()));
		let firstLine = cursor.line;
		if (lineText.trim() === '') {
			editor.replaceRange(block, { line: cursor.line, ch: 0 }, { line: cursor.line, ch: lineText.length });
		} else {
			editor.replaceRange(`\n${block}`, { line: cursor.line, ch: lineText.length });
			firstLine++;
		}
		// Select the sample title so typing replaces it.
		const titleLine = firstLine + 1;
		const titleText = editor.getLine(titleLine);
		const titleStart = titleText.lastIndexOf('Kickoff');
		editor.setSelection({ line: titleLine, ch: titleStart }, { line: titleLine, ch: titleText.length });
	}
}
