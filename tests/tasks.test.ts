import { describe, expect, it } from 'vitest';
import { applyTaskEdit, locateTimelineBlock, planTaskToggle, taskLinesIn } from '../src/tasks';

const SOURCE = ['- [ ] 2024 | Plan', '\t- [x] Detail'];
const NOTE = ['# Note', '```bullet-timeline', ...SOURCE, '```', ''].join('\n');

describe('taskLinesIn', () => {
	it('lists task items outside code fences, offset by the first line', () => {
		expect(taskLinesIn('- [ ] a\n  - [x] b\n```\n- [ ] c\n```\n- plain\n- [link](x)', 5)).toEqual([5, 6]);
	});
});

describe('planTaskToggle', () => {
	it('toggles top-level and nested tasks in place', () => {
		const top = planTaskToggle(NOTE, SOURCE, 0);
		expect(top).toEqual({ line: 2, ch: 3, from: ' ', to: 'x' });
		expect(applyTaskEdit(NOTE, top!).split('\n')[2]).toBe('- [x] 2024 | Plan');

		const nested = planTaskToggle(NOTE, SOURCE, 1);
		expect(nested).toEqual({ line: 3, ch: 4, from: 'x', to: ' ' });
		expect(applyTaskEdit(NOTE, nested!).split('\n')[3]).toBe('\t- [ ] Detail');
	});

	it('unchecks any character other than a space, like Obsidian', () => {
		expect(planTaskToggle(NOTE.replace('[ ]', '[/]'), ['- [/] 2024 | Plan', '\t- [x] Detail'], 0)).toMatchObject({
			from: '/',
			to: ' ',
		});
	});

	it('handles timelines nested in callouts and CRLF notes', () => {
		const callout = ['> [!note]', '> ```bullet-timeline', '> - [ ] Plan', '> ```'].join('\r\n');
		const edit = planTaskToggle(callout, ['- [ ] Plan'], 0);
		expect(edit).toEqual({ line: 2, ch: 5, from: ' ', to: 'x' });
		expect(applyTaskEdit(callout, edit!)).toBe(['> [!note]', '> ```bullet-timeline', '> - [x] Plan', '> ```'].join('\r\n'));
	});

	it('refuses to edit when the block changed, is ambiguous, or the line is not a task', () => {
		expect(planTaskToggle(NOTE.replace('Plan', 'Planning'), SOURCE, 0)).toBeNull();
		expect(planTaskToggle(NOTE, ['- 2024 | Plan', '\t- [x] Detail'], 0)).toBeNull();

		const twice = `${NOTE}\n${NOTE}`;
		expect(planTaskToggle(twice, SOURCE, 0)).toBeNull();
		expect(planTaskToggle(twice, SOURCE, 0, 7)).toEqual({ line: 8, ch: 3, from: ' ', to: 'x' });
	});
});

describe('locateTimelineBlock', () => {
	it('only matches bullet-timeline fences', () => {
		const lines = ['```js', '- [ ] a', '```', '~~~bullet-timeline', '- [ ] a', '~~~'];
		expect(locateTimelineBlock(lines, ['- [ ] a'])).toBe(3);
	});
});

describe('applyTaskEdit', () => {
	it('throws if the checkbox character moved', () => {
		expect(() => applyTaskEdit('- [x] a', { line: 0, ch: 3, from: ' ', to: 'x' })).toThrow();
	});
});
