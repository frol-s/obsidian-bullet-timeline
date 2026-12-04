import { describe, expect, it } from 'vitest';
import { isoDate, timelineTemplate, wrapInTimeline } from '../src/insert';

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
