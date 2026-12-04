import { describe, expect, it } from 'vitest';
import { timelineTemplate, wrapInTimeline } from '../src/insert';

describe('wrapInTimeline', () => {
	it('uses a fence longer than any fence inside the selection', () => {
		expect(wrapInTimeline('- a')).toBe('```bullet-timeline\n- a\n```');
		expect(wrapInTimeline('- a\n  ```js\n  x\n  ```')).toBe('````bullet-timeline\n- a\n  ```js\n  x\n  ```\n````');
	});
});

describe('timelineTemplate', () => {
	it('labels the first event with the given date using a pipe', () => {
		expect(timelineTemplate('2026-12-03').split('\n')[1]).toBe('- 2026-12-03 | Kickoff');
	});
});
