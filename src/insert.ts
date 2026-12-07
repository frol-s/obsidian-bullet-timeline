/** Pure text helpers for the "Insert timeline or wrap selection" and "Insert timeline event" commands. */
import { CODE_BLOCK_LANGUAGE } from './constants';
import { closesFence, type Fence, openFence } from './markdown';
import { parseTimeline } from './parser';

/** Wraps Markdown (typically an existing bullet list) in a timeline code block. */
export function wrapInTimeline(markdown: string): string {
	const innerFences = Array.from(markdown.matchAll(/^[\s>]*(`{3,})/gm), (match) => match[1]?.length ?? 0);
	const fence = '`'.repeat(Math.max(3, ...innerFences.map((length) => length + 1)));
	return `${fence}${CODE_BLOCK_LANGUAGE}\n${markdown}\n${fence}`;
}

/** A date as YYYY-MM-DD in local time. */
export function isoDate(date: Date): string {
	const pad = (value: number) => String(value).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A starter timeline whose first event is labeled with `date`. */
export function timelineTemplate(date: string, indent = '\t'): string {
	return wrapInTimeline([`- ${date} | Kickoff`, `${indent}- Details go in sub-bullets`, '- Next milestone'].join('\n'));
}

export interface EditorPoint {
	line: number;
	ch: number;
}

/** Where to insert a new event, and which part of it to select so typing replaces the title. */
export interface EventInsert {
	from: EditorPoint;
	to: EditorPoint;
	text: string;
	select: { line: number; from: number; to: number };
}

export type EventInsertPlan = { kind: 'insert'; edit: EventInsert } | { kind: 'in-code' };

const FENCE_LINE_RE = /^([ \t]*(?:>[ \t]?)*[ \t]*)(`{3,}|~{3,})[ \t]*([^\s`]*)/;
const EVENT_TITLE = 'New event';

interface Block {
	/** Lines of the opening and closing fences; `end` is `lines.length` when the block isn't closed. */
	start: number;
	end: number;
	/** What comes before the fence on its line, such as `> ` in a callout. */
	prefix: string;
}

/** The `bullet-timeline` block whose fences or content include `line`, if any. */
function enclosingTimeline(lines: string[], line: number): Block | null {
	let open: (Block & { char: string; length: number; timeline: boolean }) | null = null;
	for (let i = 0; i < lines.length; i++) {
		const match = FENCE_LINE_RE.exec(lines[i] ?? '');
		if (!open) {
			if (!match) continue;
			const marker = match[2] ?? '';
			const timeline = (match[3] ?? '').toLowerCase() === CODE_BLOCK_LANGUAGE;
			const prefix = match[1] ?? '';
			open = { start: i, end: lines.length, prefix, char: marker.charAt(0), length: marker.length, timeline };
			continue;
		}
		const marker = match?.[2] ?? '';
		const closes = match && !match[3] && marker.charAt(0) === open.char && marker.length >= open.length;
		if (!closes) continue;
		if (open.timeline && open.start <= line && line <= i) return { start: open.start, end: i, prefix: open.prefix };
		open = null;
	}
	return open?.timeline && open.start <= line ? { start: open.start, end: open.end, prefix: open.prefix } : null;
}

function eventEdit(at: EditorPoint, replaceLine: boolean, lineText: string, text: string): EventInsert {
	const select = { from: text.lastIndexOf(EVENT_TITLE), to: text.length };
	if (replaceLine) {
		const to = { line: at.line, ch: lineText.length };
		return { from: { line: at.line, ch: 0 }, to, text, select: { line: at.line, ...select } };
	}
	const end = { line: at.line, ch: lineText.length };
	return { from: end, to: end, text: `\n${text}`, select: { line: at.line + 1, ...select } };
}

/**
 * Plans the "Insert timeline event" command. Outside a timeline, the event goes on the cursor's line if
 * it's empty, otherwise on a new line after it. Inside a timeline, it goes after the entry the cursor is in,
 * so it never takes over the lines below the cursor, at the block's own indentation and callout prefix.
 * Inside a code block within the timeline it does nothing, because the event wouldn't be an event there.
 */
export function planEventInsert(lines: string[], cursorLine: number, date: string): EventInsertPlan {
	const event = `- ${date} | ${EVENT_TITLE}`;
	const block = enclosingTimeline(lines, cursorLine);
	if (!block) {
		const lineText = lines[cursorLine] ?? '';
		const edit = eventEdit({ line: cursorLine, ch: 0 }, lineText.trim() === '', lineText, event);
		return { kind: 'insert', edit };
	}

	const trimmedPrefix = block.prefix.trimEnd();
	const content = lines.slice(block.start + 1, block.end).map((line) => {
		if (line.startsWith(block.prefix)) return line.slice(block.prefix.length);
		return line.startsWith(trimmedPrefix) ? line.slice(trimmedPrefix.length) : line;
	});
	const cursor = Math.min(Math.max(cursorLine - block.start - 1, -1), content.length);

	let fence: Fence | null = null;
	const inCode = content.map((line) => {
		if (fence) {
			if (closesFence(line, fence)) fence = null;
			return true;
		}
		fence = openFence(line);
		return fence !== null;
	});
	if (inCode[cursor]) return { kind: 'in-code' };

	const parsed = parseTimeline(content.join('\n'));
	const segmentStart = Math.max(-1, ...parsed.structureLines.filter((line) => line <= cursor));
	const segmentEnd = Math.min(content.length, ...parsed.structureLines.filter((line) => line > cursor));
	let after = segmentEnd - 1;
	while (after > segmentStart && (content[after] ?? '').trim() === '') after--;

	const firstEvent = parsed.entries.find((entry) => entry.kind === 'event');
	const indent = firstEvent ? (/^[ \t]*/.exec(content[firstEvent.line] ?? '')?.[0] ?? '') : '';
	const at = block.start + 1 + after;
	const edit = eventEdit({ line: at, ch: 0 }, false, lines[at] ?? '', `${block.prefix}${indent}${event}`);
	return { kind: 'insert', edit };
}
