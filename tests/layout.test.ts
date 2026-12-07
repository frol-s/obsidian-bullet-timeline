import { describe, expect, it } from 'vitest';
import { displayOrder, owners, periodRuns, visibleLayout } from '../src/layout';
import { parseTimeline } from '../src/parser';

const NESTED = ['- a', '## 2024', '- b', '### Q1', '- c', '### Q2', '- d', '## 2025', '- e'].join('\n');

describe('owners', () => {
	it('gives each entry the section above it, up to the next section at its level or above', () => {
		const { entries } = parseTimeline(NESTED);
		expect(owners(entries)).toEqual([-1, -1, 1, 1, 3, 1, 5, -1, 7]);
		expect(owners(parseTimeline('### A\n- x\n## B\n- y').entries)).toEqual([-1, 0, -1, 2]);
	});
});

describe('displayOrder', () => {
	it('keeps the order as written by default', () => {
		expect(displayOrder(parseTimeline('- a\n- b\n- c').entries)).toEqual([0, 1, 2]);
	});

	it('reverses each group and keeps every section at the top of its own group', () => {
		const { entries } = parseTimeline(NESTED);
		expect(displayOrder(entries, 'reverse')).toEqual([7, 8, 1, 5, 6, 3, 4, 2, 0]);
	});

	it('reverses breaks with the entries around them', () => {
		const { entries } = parseTimeline('- a\n---\n- b\n- c');
		expect(displayOrder(entries, 'reverse')).toEqual([3, 2, 1, 0]);
	});
});

describe('periodRuns', () => {
	it('keeps a period in one run when it stays together', () => {
		const { entries, periods } = parseTimeline('::: Era\n- a\n- b\n:::\n- c');
		expect(periodRuns(periods, displayOrder(entries, 'reverse'))).toEqual([{ period: 0, fragment: 0, entries: [1, 0] }]);
	});

	it('splits a period that reversing spreads over sections into one run per part', () => {
		const { entries, periods } = parseTimeline(
			['## 2024', '- b', '### Q1', '- c', '::: Span', '- c2', '### Q2', '- d', ':::'].join('\n'),
		);
		const runs = periodRuns(periods, displayOrder(entries, 'reverse'));
		expect(runs).toEqual([
			{ period: 0, fragment: 0, entries: [5, 6] },
			{ period: 0, fragment: 1, entries: [4] },
		]);
	});
});

describe('visibleLayout', () => {
	it('puts each visible entry in its own row and its period beside it', () => {
		const { entries, periods } = parseTimeline('- a\n::: Era\n- b\n- c');
		const display = displayOrder(entries);
		const layout = visibleLayout(entries, display, periodRuns(periods, display));
		expect(layout.visible).toEqual([0, 1, 2]);
		expect(layout.bands).toEqual([{ period: 0, fragment: 0, before: 1, rowStart: 2, rowEnd: 4 }]);
	});

	it('hides everything a collapsed section owns, including its subsections, but not the heading', () => {
		const { entries, periods } = parseTimeline(['## 2024', '::: Era', '- b', '### Q1', '- c', ':::', '## 2025', '- e'].join('\n'));
		const display = displayOrder(entries);
		const layout = visibleLayout(entries, display, periodRuns(periods, display), new Set([0]));
		expect(layout.visible).toEqual([0, 4, 5]);
		expect(layout.bands).toEqual([]);

		const inner = visibleLayout(entries, display, periodRuns(periods, display), new Set([2]));
		expect(inner.visible).toEqual([0, 1, 2, 4, 5]);
		expect(inner.bands).toEqual([{ period: 0, fragment: 0, before: 1, rowStart: 2, rowEnd: 4 }]);
	});

	it('never shows a break at either end or next to another break', () => {
		const { entries } = parseTimeline(['- a', '---', '## S', '- b', '---', '- c', '## T', '- d'].join('\n'));
		const display = displayOrder(entries);
		expect(visibleLayout(entries, display, [], new Set([2])).visible).toEqual([0, 1, 2, 6, 7]);

		const reversed = parseTimeline(['## S', '---', '- a'].join('\n'));
		const shown = visibleLayout(reversed.entries, displayOrder(reversed.entries, 'reverse'), []);
		expect(shown.visible).toEqual([0, 2]);
	});

	it('alternates visible events, starting each section on the same side', () => {
		const { entries } = parseTimeline(['- a', '- b', '---', '- c', '## S', '- d', '- e'].join('\n'));
		const sides = visibleLayout(entries, displayOrder(entries), []).sides;
		expect([...sides]).toEqual([
			[0, 'end'],
			[1, 'start'],
			[3, 'end'],
			[5, 'end'],
			[6, 'start'],
		]);
	});
});
