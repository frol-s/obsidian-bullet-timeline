/**
 * Turns the text of a `bullet-timeline` code block into options, an intro, events and sections.
 * Each part follows one plain rule, and nothing is guessed from the content.
 * Kept free of Obsidian imports so it can be unit tested.
 */
import { splitLabel } from './label';
import { closesFence, type Fence, indentWidth, openFence } from './markdown';
import { PERIOD_COLORS, type PeriodColor, parsePeriodLine } from './period';

export type TimelineLayout = 'split' | 'stacked' | 'alternating' | 'horizontal' | 'horizontal-alternating';
export type TimelineDirection = 'ltr' | 'rtl';
export type TimelineLine = 'solid' | 'dashed' | 'dotted' | 'none';
export type TimelineSpacing = 'compact' | 'normal' | 'relaxed';
export type TimelineOrder = 'normal' | 'reverse';

export interface TimelineOptions {
	layout?: TimelineLayout;
	collapsed?: boolean;
	direction?: TimelineDirection;
	line?: TimelineLine;
	spacing?: TimelineSpacing;
	order?: TimelineOrder;
}

export interface TimelineEvent {
	kind: 'event';
	/** 0-based line of the bullet inside the code block. */
	line: number;
	/** Number of a numbered bullet (`1.`), otherwise null. */
	ordinal: string | null;
	/** Checkbox character of a task bullet (`- [x]`), otherwise null. */
	task: string | null;
	label: string | null;
	title: string;
	/** Dedented Markdown of the lines that belong to the event, '' when there are none. */
	details: string;
	/** 0-based line inside the code block where `details` starts. */
	detailsLine: number;
}

export interface TimelineSection {
	kind: 'section';
	line: number;
	heading: string;
	level: number;
	body: string;
	bodyLine: number;
}

/** A `---` line between entries: a gap in the line. */
export interface TimelineBreak {
	kind: 'break';
	line: number;
}

export type TimelineEntry = TimelineEvent | TimelineSection | TimelineBreak;

/** A period covers the entries between its `:::` lines. */
export interface TimelinePeriod {
	name: string;
	color: PeriodColor | null;
	/** Index in `entries` of the first entry it covers. */
	first: number;
	/** Index in `entries` of the last entry it covers. */
	last: number;
}

export interface ParsedTimeline {
	options: TimelineOptions;
	/** Markdown before the first event or section. */
	intro: string;
	introLine: number;
	entries: TimelineEntry[];
	/** In order; periods never overlap and each covers at least one entry. */
	periods: TimelinePeriod[];
	/** 0-based lines that start an entry or hold a `:::` or `---` line, in order. */
	structureLines: number[];
	warnings: string[];
}

export interface EventText {
	task: string | null;
	label: string | null;
	title: string;
}

interface SourceLine {
	text: string;
	index: number;
}

const LIST_ITEM_RE = /^([ \t]*)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*))?$/;
const HEADING_RE = /^[ \t]*(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const OPTION_RE = /^([a-z]+):[ \t]*(.*?)[ \t]*$/;
const CHECKBOX_RE = /^\[(.)\](?:[ \t]+|$)/u;

/** Every option and the values it accepts, written exactly like this. */
const OPTION_VALUES = new Map<string, readonly string[]>([
	['layout', ['split', 'stacked', 'alternating', 'horizontal', 'horizontal-alternating']],
	['collapsed', ['true', 'false']],
	['direction', ['ltr', 'rtl']],
	['line', ['solid', 'dashed', 'dotted', 'none']],
	['spacing', ['compact', 'normal', 'relaxed']],
	['order', ['normal', 'reverse']],
]);

/** Splits the text of a top-level bullet into its checkbox, label and title. */
export function parseEventText(text: string): EventText {
	let rest = text.trim();
	let task: string | null = null;
	const checkbox = CHECKBOX_RE.exec(rest);
	if (checkbox) {
		task = checkbox[1] ?? ' ';
		rest = rest.slice(checkbox[0].length);
	}
	return { task, ...splitLabel(rest) };
}

/** `"a" or "b"`, or `"a", "b" or "c"`. */
function listChoices(values: readonly string[]): string {
	const quoted = values.map((value) => `"${value}"`);
	const last = quoted.pop() ?? '';
	return quoted.length ? `${quoted.join(', ')} or ${last}` : last;
}

function setOption(options: TimelineOptions, key: string, value: string): void {
	if (
		key === 'layout' &&
		(value === 'split' ||
			value === 'stacked' ||
			value === 'alternating' ||
			value === 'horizontal' ||
			value === 'horizontal-alternating')
	) {
		options.layout = value;
	}
	if (key === 'collapsed') options.collapsed = value === 'true';
	if (key === 'direction' && (value === 'ltr' || value === 'rtl')) options.direction = value;
	if (key === 'line' && (value === 'solid' || value === 'dashed' || value === 'dotted' || value === 'none')) {
		options.line = value;
	}
	if (key === 'spacing' && (value === 'compact' || value === 'normal' || value === 'relaxed')) {
		options.spacing = value;
	}
	if (key === 'order' && (value === 'normal' || value === 'reverse')) options.order = value;
}

/**
 * Drops blank lines at both ends and shifts indented lines left by their common indentation.
 * The number of lines in between is preserved so rendered lines map back to the source.
 */
function dedentBlock(lines: SourceLine[]): { text: string; firstLine: number } | null {
	let start = 0;
	let end = lines.length;
	while (start < end && lines[start]?.text.trim() === '') start++;
	while (end > start && lines[end - 1]?.text.trim() === '') end--;
	const kept = lines.slice(start, end);
	const first = kept[0];
	if (!first) return null;

	const expanded = kept.map((line) =>
		line.text.trim() === '' ? '' : ' '.repeat(indentWidth(line.text)) + line.text.trimStart(),
	);
	const indents = expanded.map(indentWidth).filter((width) => width > 0);
	const shift = indents.length ? Math.min(...indents) : 0;
	const text = expanded.map((line) => (indentWidth(line) >= shift ? line.slice(shift) : line)).join('\n');
	return { text, firstLine: first.index };
}

interface PendingEvent {
	kind: 'event';
	line: number;
	marker: string;
	text: string;
	body: SourceLine[];
}

interface PendingSection {
	kind: 'section';
	line: number;
	level: number;
	heading: string;
	body: SourceLine[];
}

interface PendingBreak {
	kind: 'break';
	line: number;
}

type Pending = PendingEvent | PendingSection | PendingBreak;

interface OpenPeriod {
	/** The `:::` line as written, for warnings. */
	text: string;
	name: string;
	color: PeriodColor | null;
	first: number;
}

interface PendingPeriod {
	text: string;
	name: string;
	color: PeriodColor | null;
	first: number;
	last: number;
}

const BREAK_RE = /^[ \t]*---+[ \t]*$/;

/**
 * A break needs an event or section on both sides, and another break doesn't count. Returns the entries
 * that stay; dropped breaks get a warning. Their lines were already left blank in the text around them.
 */
function keepValidBreaks(pending: Pending[], warnings: string[]): Pending[] {
	const kept: Pending[] = [];
	pending.forEach((entry, index) => {
		if (entry.kind !== 'break') {
			kept.push(entry);
			return;
		}
		const previous = kept[kept.length - 1];
		const hasNext = pending.slice(index + 1).some((next) => next.kind !== 'break');
		if (previous && previous.kind !== 'break' && hasNext) kept.push(entry);
		else warnings.push('A "---" break must be between timeline entries.');
	});
	return kept;
}

export function parseTimeline(source: string): ParsedTimeline {
	const lines = source.replace(/\r\n?/g, '\n').split('\n');
	const options: TimelineOptions = {};
	const warnings: string[] = [];

	// Top-level bullets are the outermost ones, normally not indented at all.
	let baseIndent = Number.POSITIVE_INFINITY;
	let fence: Fence | null = null;
	for (const line of lines) {
		if (fence) {
			if (closesFence(line, fence)) fence = null;
			continue;
		}
		fence = openFence(line);
		if (!fence && LIST_ITEM_RE.test(line)) baseIndent = Math.min(baseIndent, indentWidth(line));
	}
	if (!Number.isFinite(baseIndent)) baseIndent = 0;

	const pending: Pending[] = [];
	const intro: SourceLine[] = [];
	const pendingPeriods: PendingPeriod[] = [];
	const structureLines: number[] = [];
	// Text belongs to the last event or section; `:::` and `---` lines don't change that.
	let current: PendingEvent | PendingSection | null = null;
	let period: OpenPeriod | null = null;
	let readingOptions = true;
	fence = null;

	const endPeriod = (open: OpenPeriod) => {
		const last = pending.length - 1;
		const covered = pending.slice(open.first, last + 1);
		if (!covered.some((entry) => entry.kind !== 'break')) warnings.push(`The period "${open.text}" has no bullets.`);
		else pendingPeriods.push({ ...open, last });
	};

	lines.forEach((line, index) => {
		const body = current ? current.body : intro;
		if (fence) {
			body.push({ text: line, index });
			if (closesFence(line, fence)) fence = null;
			return;
		}
		if (readingOptions) {
			if (line.trim() === '') return;
			const option = OPTION_RE.exec(line);
			const key = option?.[1] ?? '';
			const allowed = OPTION_VALUES.get(key);
			if (option && allowed) {
				const value = option[2] ?? '';
				if (allowed.includes(value)) setOption(options, key, value);
				else warnings.push(`Unknown value "${value}" for ${key}. Use ${listChoices(allowed)}.`);
				return;
			}
			readingOptions = false;
		}

		const topLevel = indentWidth(line) < baseIndent + 2;
		const periodLine = topLevel ? parsePeriodLine(line) : null;
		if (periodLine) {
			structureLines.push(index);
			if (period) endPeriod(period);
			else if (!periodLine.starts) warnings.push('A ":::" line has no period to end. Start a period with "::: Name".');
			period = null;
			if (periodLine.unknownColor !== null) {
				warnings.push(
					`Unknown color "${periodLine.unknownColor}" in "${line.trim()}". Use ${listChoices(PERIOD_COLORS)}.`,
				);
			}
			if (periodLine.starts) {
				period = { text: line.trim(), name: periodLine.name, color: periodLine.color, first: pending.length };
			}
			// A blank line in its place keeps the text around it mapped to the right lines of the note.
			body.push({ text: '', index });
			return;
		}

		if (topLevel && BREAK_RE.test(line)) {
			structureLines.push(index);
			pending.push({ kind: 'break', line: index });
			body.push({ text: '', index });
			return;
		}

		const item = topLevel ? LIST_ITEM_RE.exec(line) : null;
		if (item) {
			structureLines.push(index);
			current = { kind: 'event', line: index, marker: item[2] ?? '-', text: item[3] ?? '', body: [] };
			pending.push(current);
			return;
		}
		const heading = topLevel ? HEADING_RE.exec(line) : null;
		if (heading) {
			structureLines.push(index);
			current = {
				kind: 'section',
				line: index,
				level: heading[1]?.length ?? 1,
				heading: (heading[2] ?? '').trim(),
				body: [],
			};
			pending.push(current);
			return;
		}
		body.push({ text: line, index });
		fence = openFence(line);
	});
	// A period without a closing `:::` runs to the end, like an unclosed code fence.
	if (period) endPeriod(period);

	const kept = keepValidBreaks(pending, warnings);
	const newIndex = new Map(kept.map((entry, index) => [pending.indexOf(entry), index]));
	const periods: TimelinePeriod[] = [];
	for (const open of pendingPeriods) {
		// Map the period onto the entries that stayed, dropping any break it started or ended on.
		let first = open.first;
		while (first <= open.last && !newIndex.has(first)) first++;
		let last = open.last;
		while (last >= first && !newIndex.has(last)) last--;
		const from = newIndex.get(first);
		const to = newIndex.get(last);
		if (from === undefined || to === undefined) continue;
		periods.push({ name: open.name, color: open.color, first: from, last: to });
	}

	const entries = kept.map((entry): TimelineEntry => {
		if (entry.kind === 'break') return { kind: 'break', line: entry.line };
		const body = dedentBlock(entry.body);
		if (entry.kind === 'section') {
			return {
				kind: 'section',
				line: entry.line,
				heading: entry.heading,
				level: entry.level,
				body: body?.text ?? '',
				bodyLine: body?.firstLine ?? entry.line + 1,
			};
		}
		return {
			kind: 'event',
			line: entry.line,
			ordinal: /^\d/.test(entry.marker) ? entry.marker.slice(0, -1) : null,
			...parseEventText(entry.text),
			details: body?.text ?? '',
			detailsLine: body?.firstLine ?? entry.line + 1,
		};
	});

	const introBlock = dedentBlock(intro);
	return {
		options,
		intro: introBlock?.text ?? '',
		introLine: introBlock?.firstLine ?? 0,
		entries,
		periods,
		structureLines,
		warnings,
	};
}
