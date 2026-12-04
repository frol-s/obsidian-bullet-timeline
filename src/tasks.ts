/**
 * Pure helpers for checking off tasks: which lines of a timeline are tasks, and the edit that toggles one
 * in the note. An edit is only planned after the whole block has been found unchanged in the note,
 * so a stale render can never change the wrong line.
 */
import { CODE_BLOCK_LANGUAGE } from './constants';
import { closesFence, type Fence, openFence } from './markdown';

export interface TaskEdit {
	/** 0-based line in the note. */
	line: number;
	/** Offset of the checkbox character in that line. */
	ch: number;
	from: string;
	to: string;
}

/** Group 1 is everything up to the `[`, group 2 is the checkbox character. */
const TASK_LINE_RE = /^([ \t]*(?:>[ \t]?)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)(.)\](?=\s|$)/u;
const OPENING_FENCE_RE = /^[\s>]*(?:`{3,}|~{3,})\s*([^\s`]+)/;
const LINE_PREFIX_RE = /^[\s>]*$/;

/** Block-relative lines of the task items in `markdown`, which starts at block line `firstLine`, in order. */
export function taskLinesIn(markdown: string, firstLine: number): number[] {
	const result: number[] = [];
	let fence: Fence | null = null;
	markdown.split('\n').forEach((line, offset) => {
		if (fence) {
			if (closesFence(line, fence)) fence = null;
			return;
		}
		fence = openFence(line);
		if (!fence && TASK_LINE_RE.test(line)) result.push(firstLine + offset);
	});
	return result;
}

function stripCarriageReturn(line: string): string {
	return line.endsWith('\r') ? line.slice(0, -1) : line;
}

function isTimelineFence(line: string): boolean {
	return OPENING_FENCE_RE.exec(line)?.[1]?.toLowerCase() === CODE_BLOCK_LANGUAGE;
}

/**
 * Length of the prefix when `noteLine` is `prefix + sourceLine` and the prefix is only indentation
 * or blockquote markers (code blocks nested in callouts or lists), otherwise -1.
 */
function prefixLength(noteLine: string, sourceLine: string): number {
	const note = noteLine.trimEnd();
	const source = sourceLine.trimEnd();
	if (!note.endsWith(source)) return -1;
	const prefix = note.slice(0, note.length - source.length);
	return LINE_PREFIX_RE.test(prefix) ? prefix.length : -1;
}

/** Line of the opening fence of the timeline whose content is `sourceLines`, or null if not found or ambiguous. */
export function locateTimelineBlock(noteLines: string[], sourceLines: string[], hint?: number): number | null {
	const matches: number[] = [];
	for (let fence = 0; fence + sourceLines.length < noteLines.length; fence++) {
		if (!isTimelineFence(noteLines[fence] ?? '')) continue;
		const same = sourceLines.every((line, i) => prefixLength(noteLines[fence + 1 + i] ?? '', line) >= 0);
		if (same) matches.push(fence);
	}
	if (hint !== undefined && matches.includes(hint)) return hint;
	return matches.length === 1 ? (matches[0] ?? null) : null;
}

/** Plans toggling the checkbox on `blockLine` (0-based line inside the code block). */
export function planTaskToggle(
	noteText: string,
	sourceLines: string[],
	blockLine: number,
	hint?: number,
): TaskEdit | null {
	const sourceLine = sourceLines[blockLine];
	const task = sourceLine === undefined ? null : TASK_LINE_RE.exec(sourceLine);
	if (!sourceLine || !task) return null;

	const noteLines = noteText.split('\n').map(stripCarriageReturn);
	const fence = locateTimelineBlock(noteLines, sourceLines, hint);
	if (fence === null) return null;

	const line = fence + 1 + blockLine;
	const prefix = prefixLength(noteLines[line] ?? '', sourceLine);
	if (prefix < 0) return null;

	// As in Obsidian, a space means open and any other character means done.
	const from = task[2] ?? ' ';
	return { line, ch: prefix + (task[1]?.length ?? 0), from, to: from === ' ' ? 'x' : ' ' };
}

export function applyTaskEdit(noteText: string, edit: TaskEdit): string {
	const lines = noteText.split('\n');
	const line = lines[edit.line];
	if (line === undefined || line.slice(edit.ch, edit.ch + edit.from.length) !== edit.from) {
		throw new Error('The note changed before the checkbox could be updated.');
	}
	lines[edit.line] = line.slice(0, edit.ch) + edit.to + line.slice(edit.ch + edit.from.length);
	return lines.join('\n');
}
