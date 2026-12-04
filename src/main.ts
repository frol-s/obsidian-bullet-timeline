import { type Editor, type EditorPosition, moment, Plugin } from 'obsidian';
import { CollapseMemory } from './collapse';
import { CODE_BLOCK_LANGUAGE } from './constants';
import { timelineTemplate, wrapInTimeline } from './insert';
import { BulletTimelineSettingTab, type BulletTimelineSettings, DEFAULT_SETTINGS, sanitizeSettings } from './settings';
import { TimelineRenderChild } from './timeline';

export default class BulletTimelinePlugin extends Plugin {
	settings: BulletTimelineSettings = { ...DEFAULT_SETTINGS };
	readonly timelines = new Set<TimelineRenderChild>();
	readonly collapse = new CollapseMemory();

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
		const block = timelineTemplate(moment().format('YYYY-MM-DD'));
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
