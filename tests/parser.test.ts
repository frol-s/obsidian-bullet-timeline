import { describe, expect, it } from 'vitest';
import { parseEventText, parseTimeline, type TimelineEvent } from '../src/parser';
import { taskLinesIn } from '../src/tasks';

describe('parseTimeline', () => {
	it('turns top-level bullets into events and the lines under them into details', () => {
		const parsed = parseTimeline(
			['- 2024-01-15 | Kickoff', '\t- Met stakeholders', '\t\t- Alice', '\t- Agreed on scope', '', '- Design review'].join(
				'\n',
			),
		);

		expect(parsed.entries).toHaveLength(2);
		expect(parsed.entries[0]).toMatchObject({
			kind: 'event',
			line: 0,
			label: '2024-01-15',
			title: 'Kickoff',
			details: '- Met stakeholders\n    - Alice\n- Agreed on scope',
			detailsLine: 1,
		});
		expect(parsed.entries[1]).toMatchObject({ line: 5, label: null, title: 'Design review', details: '' });
	});

	it('uses the outermost bullets as events', () => {
		const parsed = parseTimeline('  - First\n    - Detail\n  - Second');
		expect(parsed.entries.map((entry) => (entry as TimelineEvent).title)).toEqual(['First', 'Second']);
		expect(parsed.entries[0]).toMatchObject({ details: '- Detail' });
	});

	it('gives every line up to the next event to the event above', () => {
		const parsed = parseTimeline('- Kickoff\nMore context\n    - Detail');
		expect(parsed.entries[0]).toMatchObject({ details: 'More context\n- Detail', detailsLine: 1 });
	});

	it('does not treat bullets or headings inside fenced code as entries', () => {
		const parsed = parseTimeline(['- Deploy', '~~~', '- not an event', '# not a heading', '~~~', '- Done'].join('\n'));
		expect(parsed.entries).toHaveLength(2);
		expect(parsed.entries[0]).toMatchObject({ details: '~~~\n- not an event\n# not a heading\n~~~' });
	});

	it('turns headings into sections and leading text into an intro', () => {
		const parsed = parseTimeline(
			['Our story', '', '## 2023', 'Founding year', '- Jan | Incorporated', '## 2024', '- Mar 3 | Series A'].join('\n'),
		);
		expect(parsed.intro).toBe('Our story');
		expect(parsed.entries.map((entry) => entry.kind)).toEqual(['section', 'event', 'section', 'event']);
		expect(parsed.entries[0]).toMatchObject({ heading: '2023', level: 2, body: 'Founding year', bodyLine: 3 });
		expect(parsed.entries[1]).toMatchObject({ label: 'Jan', title: 'Incorporated' });
	});

	it('records the numbers of numbered bullets as written', () => {
		const parsed = parseTimeline('1. Discover\n2) Build\n1000. Ship');
		expect(parsed.entries.map((entry) => (entry as TimelineEvent).ordinal)).toEqual(['1', '2', '1000']);
	});

	it('reads options written exactly as documented, and warns about other values', () => {
		const parsed = parseTimeline(
			'layout: stacked\ncollapsed: true\ndirection: rtl\nline: dashed\nspacing: compact\n\n- a',
		);
		expect(parsed.options).toEqual({
			layout: 'stacked',
			collapsed: true,
			direction: 'rtl',
			line: 'dashed',
			spacing: 'compact',
		});
		expect(parsed.warnings).toEqual([]);

		const loose = parseTimeline(
			'layout: Stacked\ncollapsed: yes\ndirection: auto\nline: Solid\nspacing: dense\n- a',
		);
		expect(loose.options).toEqual({});
		expect(loose.warnings).toEqual([
			'Unknown value "Stacked" for layout. Use "split", "stacked", "alternating", "horizontal" or "horizontal-alternating".',
			'Unknown value "yes" for collapsed. Use "true" or "false".',
			'Unknown value "auto" for direction. Use "ltr" or "rtl".',
			'Unknown value "Solid" for line. Use "solid", "dashed", "dotted" or "none".',
			'Unknown value "dense" for spacing. Use "compact", "normal" or "relaxed".',
		]);
	});

	it('reads the alternating layout', () => {
		expect(parseTimeline('layout: alternating\n- a').options.layout).toBe('alternating');
	});

	it('reads the horizontal layouts', () => {
		expect(parseTimeline('layout: horizontal\n- a').options.layout).toBe('horizontal');
		expect(parseTimeline('layout: horizontal-alternating\n- a').options.layout).toBe('horizontal-alternating');
	});

	it('reads the order option and warns about other values', () => {
		expect(parseTimeline('order: reverse\n- a').options.order).toBe('reverse');
		expect(parseTimeline('order: normal\n- a').options.order).toBe('normal');
		expect(parseTimeline('order: newest\n- a').warnings).toEqual([
			'Unknown value "newest" for order. Use "normal" or "reverse".',
		]);
	});

	it('accepts every line and spacing value exactly as written', () => {
		for (const line of ['solid', 'dashed', 'dotted', 'none']) {
			expect(parseTimeline(`line: ${line}\n- a`).options.line).toBe(line);
		}
		for (const spacing of ['compact', 'normal', 'relaxed']) {
			expect(parseTimeline(`spacing: ${spacing}\n- a`).options.spacing).toBe(spacing);
		}
	});

	it('treats any other line at the top as intro text', () => {
		expect(parseTimeline('Status: in progress\n- a')).toMatchObject({ options: {}, intro: 'Status: in progress' });
		expect(parseTimeline('Layout: stacked\n- a')).toMatchObject({ options: {}, intro: 'Layout: stacked' });
		expect(parseTimeline('labels: off\n- a')).toMatchObject({ options: {}, intro: 'labels: off' });
	});

	it('lets every ::: line end the current period, and one with a name start the next', () => {
		const parsed = parseTimeline(
			[
				'::: Renaissance',
				'- 1450 | Printing press',
				'- 1503 | Mona Lisa',
				'::: Industrial Revolution {orange}',
				'- 1769 | Steam engine',
				':::',
				'- 1914 | World War I',
			].join('\n'),
		);
		expect(parsed.periods).toEqual([
			{ name: 'Renaissance', color: null, first: 0, last: 1 },
			{ name: 'Industrial Revolution', color: 'orange', first: 2, last: 2 },
		]);
		expect(parsed.entries).toHaveLength(4);
		expect(parsed.warnings).toEqual([]);
	});

	it('runs a period without a closing ::: to the end, covering sections too', () => {
		const parsed = parseTimeline(['- Before', '::: Era', '## Part one', '- a', '- b'].join('\n'));
		expect(parsed.periods).toEqual([{ name: 'Era', color: null, first: 1, last: 3 }]);
	});

	it('warns about ::: lines with nothing to end, periods without bullets and unknown colors', () => {
		const parsed = parseTimeline([':::', '::: Empty', '::: Baroque {Orange}', '- a'].join('\n'));
		expect(parsed.warnings).toEqual([
			'A ":::" line has no period to end. Start a period with "::: Name".',
			'The period "::: Empty" has no bullets.',
			'Unknown color "Orange" in "::: Baroque {Orange}". Use "red", "orange", "yellow", "green", "cyan", "blue", "purple" or "pink".',
		]);
		expect(parsed.periods).toEqual([{ name: 'Baroque', color: null, first: 0, last: 0 }]);
	});

	it('reads ::: lines only at the top level and outside code', () => {
		const parsed = parseTimeline(['- a', '\t::: Indented', '```', '::: In code', '```', '- b'].join('\n'));
		expect(parsed.periods).toEqual([]);
		expect(parsed.entries[0]).toMatchObject({ details: '::: Indented\n```\n::: In code\n```' });
	});

	it('leaves the text around a ::: line where it was, mapped to the same lines', () => {
		const parsed = parseTimeline(['::: Era', '- a', '\t- [ ] one', ':::', '\t- [ ] two'].join('\n'));
		const event = parsed.entries[0] as TimelineEvent;
		expect(parsed.periods).toEqual([{ name: 'Era', color: null, first: 0, last: 0 }]);
		expect(event).toMatchObject({ details: '- [ ] one\n\n- [ ] two', detailsLine: 2 });
		expect(taskLinesIn(event.details, event.detailsLine)).toEqual([2, 4]);
	});

	it('turns a top-level --- line between entries into a break', () => {
		const parsed = parseTimeline(['- a', '---', '- b', '\t---', '```', '---', '```', '-----', '## Later'].join('\n'));
		expect(parsed.entries.map((entry) => entry.kind)).toEqual(['event', 'break', 'event', 'break', 'section']);
		expect(parsed.entries[1]).toEqual({ kind: 'break', line: 1 });
		expect(parsed.entries[2]).toMatchObject({ details: '---\n```\n---\n```' });
		expect(parsed.warnings).toEqual([]);
	});

	it('keeps *** and text after --- as ordinary Markdown', () => {
		const parsed = parseTimeline(['- a', '***', '--- not a break', '- b'].join('\n'));
		expect(parsed.entries.map((entry) => entry.kind)).toEqual(['event', 'event']);
		expect(parsed.entries[0]).toMatchObject({ details: '***\n--- not a break' });
	});

	it('drops breaks without an entry on both sides, with a warning each', () => {
		const parsed = parseTimeline(['Intro', '---', '- a', '---', '---', '- b', '---'].join('\n'));
		expect(parsed.entries.map((entry) => entry.kind)).toEqual(['event', 'break', 'event']);
		expect(parsed.entries[1]).toEqual({ kind: 'break', line: 3 });
		expect(parsed.intro).toBe('Intro');
		expect(parsed.warnings).toEqual([
			'A "---" break must be between timeline entries.',
			'A "---" break must be between timeline entries.',
			'A "---" break must be between timeline entries.',
		]);
	});

	it('keeps the text after a break with the entry above, mapped to the same lines', () => {
		const parsed = parseTimeline(['- a', '\t- [ ] one', '---', '\t- [ ] two', '- b'].join('\n'));
		const event = parsed.entries[0] as TimelineEvent;
		expect(event).toMatchObject({ details: '- [ ] one\n\n- [ ] two', detailsLine: 1 });
		expect(taskLinesIn(event.details, event.detailsLine)).toEqual([1, 3]);
	});

	it('lets periods cover breaks, and maps them onto the entries that stay', () => {
		const parsed = parseTimeline(['::: Era', '---', '- a', '---', '- b', ':::', '- c', '::: Gap', '---', '- d'].join('\n'));
		expect(parsed.entries.map((entry) => entry.kind)).toEqual(['event', 'break', 'event', 'event', 'break', 'event']);
		expect(parsed.periods).toEqual([
			{ name: 'Era', color: null, first: 0, last: 2 },
			{ name: 'Gap', color: null, first: 4, last: 5 },
		]);
		expect(parsed.structureLines).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
	});

	it('warns about a period that covers only a break', () => {
		const parsed = parseTimeline(['- a', '::: Pause', '---', ':::', '- b'].join('\n'));
		expect(parsed.periods).toEqual([]);
		expect(parsed.warnings).toEqual(['The period "::: Pause" has no bullets.']);
	});
});

describe('parseEventText', () => {
	it('reads the checkbox, then the label and title', () => {
		expect(parseEventText('[x] 2024-03-01 | Launch')).toEqual({ task: 'x', label: '2024-03-01', title: 'Launch' });
		expect(parseEventText('[/] Beta')).toEqual({ task: '/', label: null, title: 'Beta' });
		expect(parseEventText('[ ]')).toEqual({ task: ' ', label: null, title: '' });
	});

	it('leaves emoji and dates in the title', () => {
		expect(parseEventText('🚀 2024-03-01 Launch')).toEqual({ task: null, label: null, title: '🚀 2024-03-01 Launch' });
	});
});
