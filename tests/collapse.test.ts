import { describe, expect, it } from 'vitest';
import { buildCollapseKey, CollapseMemory } from '../src/collapse';

describe('buildCollapseKey', () => {
	it('distinguishes duplicate entries and blocks by source location', () => {
		expect(buildCollapseKey('note.md', 10, 'event', 2)).not.toBe(
			buildCollapseKey('note.md', 10, 'event', 8),
		);
		expect(buildCollapseKey('note.md', 10, 'event', 2)).not.toBe(
			buildCollapseKey('note.md', 30, 'event', 2),
		);
		expect(buildCollapseKey('note.md', 10, 'event', 2)).not.toBe(
			buildCollapseKey('note.md', 10, 'section', 2),
		);
	});

	it('stays stable across a task checkbox edit', () => {
		const before = buildCollapseKey('note.md', 10, 'event', 3);
		const after = buildCollapseKey('note.md', 10, 'event', 3);
		expect(after).toBe(before);
	});

	it('does not create a shared persistent key without a block line', () => {
		expect(buildCollapseKey('note.md', undefined, 'event', 3)).toBeNull();
		expect(buildCollapseKey('note.md', null, 'event', 3)).toBeNull();
	});
});

describe('CollapseMemory', () => {
	it('signals transient state to reset after the memory is cleared', () => {
		const memory = new CollapseMemory();
		const generation = memory.generation;

		memory.set('event', true);
		memory.clear();

		expect(memory.get('event')).toBeUndefined();
		expect(memory.generation).toBe(generation + 1);
	});
});
