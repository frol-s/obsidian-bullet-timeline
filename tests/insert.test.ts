import { describe, expect, it } from 'vitest';
import { type EventInsert, isoDate, planEventInsert, timelineTemplate, wrapInTimeline } from '../src/insert';

describe('wrapInTimeline', () => {
	it('uses a fence longer than any fence inside the selection', () => {
		expect(wrapInTimeline('- a')).toBe('```bullet-timeline\n- a\n```');
		expect(wrapInTimeline('- a\n  ```js\n  x\n  ```')).toBe('````bullet-timeline\n- a\n  ```js\n  x\n  ```\n````');
	});
});

describe('isoDate', () => {
	it('writes the local date with zero-padded month and day', () => {
		expect(isoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
	});
});

describe('timelineTemplate', () => {
	it('labels the first event with the given date using a pipe', () => {
		expect(timelineTemplate('2026-12-03').split('\n')[1]).toBe('- 2026-12-03 | Kickoff');
	});
});

/** Applies a planned edit and returns the note's lines and the selected text. */
function apply(lines: string[], cursor: number): { lines: string[]; selected: string } {
	const plan = planEventInsert(lines, cursor, '2026-12-07');
	if (plan.kind !== 'insert') throw new Error('expected an insert');
	const { from, to, text, select }: EventInsert = plan.edit;
	const note = lines.join('\n');
	const offset = (point: { line: number; ch: number }) =>
		lines.slice(0, point.line).reduce((sum, line) => sum + line.length + 1, 0) + point.ch;
	const result = (note.slice(0, offset(from)) + text + note.slice(offset(to))).split('\n');
	return { lines: result, selected: (result[select.line] ?? '').slice(select.from, select.to) };
}

describe('planEventInsert', () => {
	it('outside a timeline, uses an empty line or adds one after the cursor', () => {
		expect(apply(['Notes', '', 'More'], 1)).toEqual({
			lines: ['Notes', '- 2026-12-07 | New event', 'More'],
			selected: 'New event',
		});
		expect(apply(['Notes'], 0).lines).toEqual(['Notes', '- 2026-12-07 | New event']);
	});

	it('inside a timeline, adds the event after the entry the cursor is in, not inside its details', () => {
		const note = ['```bullet-timeline', '- a', '\t- one', '\t- two', '', '- b', '```'];
		expect(apply(note, 2)).toEqual({
			lines: ['```bullet-timeline', '- a', '\t- one', '\t- two', '- 2026-12-07 | New event', '', '- b', '```'],
			selected: 'New event',
		});
		expect(apply(note, 6).lines.slice(5)).toEqual(['- b', '- 2026-12-07 | New event', '```']);
	});

	it('puts the event after the options and intro when the cursor is on them or on the opening fence', () => {
		const note = ['```bullet-timeline', 'layout: stacked', 'Intro', '- a', '```'];
		const expected = ['```bullet-timeline', 'layout: stacked', 'Intro', '- 2026-12-07 | New event', '- a', '```'];
		expect(apply(note, 0).lines).toEqual(expected);
		expect(apply(note, 1).lines).toEqual(expected);
		expect(apply(['```bullet-timeline', '```'], 0).lines).toEqual(['```bullet-timeline', '- 2026-12-07 | New event', '```']);
	});

	it('keeps a callout prefix and the indentation of the top-level bullets', () => {
		const note = ['> [!note]', '> ```bullet-timeline', '>   - a', '>     - detail', '> ```'];
		expect(apply(note, 3).lines).toEqual([
			'> [!note]',
			'> ```bullet-timeline',
			'>   - a',
			'>     - detail',
			'>   - 2026-12-07 | New event',
			'> ```',
		]);
	});

	it('does nothing inside a code block in the details', () => {
		const note = ['```bullet-timeline', '- a', '\t~~~', '\tcode', '\t~~~', '```'];
		expect(planEventInsert(note, 2, '2026-12-07')).toEqual({ kind: 'in-code' });
		expect(planEventInsert(note, 3, '2026-12-07')).toEqual({ kind: 'in-code' });
		expect(planEventInsert(note, 1, '2026-12-07').kind).toBe('insert');
	});

	it('finds the right timeline and ignores one shown inside another code block', () => {
		const note = ['````markdown', '```bullet-timeline', '- doc', '```', '````', '```bullet-timeline', '- a', '```'];
		expect(apply(note, 2).lines).toEqual([...note.slice(0, 3), '- 2026-12-07 | New event', ...note.slice(3)]);
		expect(apply(note, 6).lines.slice(5)).toEqual(['```bullet-timeline', '- a', '- 2026-12-07 | New event', '```']);
	});
});
