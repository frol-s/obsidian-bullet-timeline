import { describe, expect, it } from 'vitest';
import { buildScrollKey, ScrollMemory } from '../src/scroll';

describe('buildScrollKey', () => {
	it('needs a block line', () => {
		expect(buildScrollKey('a.md', null)).toBeNull();
		expect(buildScrollKey('a.md', undefined)).toBeNull();
		expect(buildScrollKey('a.md', -1)).toBeNull();
	});

	it('tells blocks and notes apart', () => {
		expect(buildScrollKey('a.md', 3)).not.toBe(buildScrollKey('a.md', 9));
		expect(buildScrollKey('a.md', 3)).not.toBe(buildScrollKey('b.md', 3));
	});
});

describe('ScrollMemory', () => {
	it('remembers positions, including negative ones from right-to-left', () => {
		const memory = new ScrollMemory();
		memory.set('a', -120);
		expect(memory.get('a')).toBe(-120);
		expect(memory.get('b')).toBeUndefined();
	});

	it('forgets the oldest position past its limit', () => {
		const memory = new ScrollMemory();
		for (let i = 0; i < 101; i++) memory.set(`k${i}`, i);
		expect(memory.get('k0')).toBeUndefined();
		expect(memory.get('k100')).toBe(100);
	});
});
