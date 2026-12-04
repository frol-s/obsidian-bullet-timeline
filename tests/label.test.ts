import { describe, expect, it } from 'vitest';
import { splitLabel } from '../src/label';

describe('splitLabel', () => {
	it('puts the text before the first pipe in the label', () => {
		expect(splitLabel('2024-01-15 | Kickoff')).toEqual({ label: '2024-01-15', title: 'Kickoff' });
		expect(splitLabel('Q3|Launch | beta')).toEqual({ label: 'Q3', title: 'Launch | beta' });
		expect(splitLabel('١٥ يناير ٢٠٢٤ | انطلاق المشروع')).toEqual({ label: '١٥ يناير ٢٠٢٤', title: 'انطلاق المشروع' });
	});

	it('never makes a label without a pipe', () => {
		for (const text of ['2024-01-15 Kickoff', '2024-01-15: Kickoff', 'Day 3 – Hiking', '09:30 Standup']) {
			expect(splitLabel(text)).toEqual({ label: null, title: text });
		}
	});

	it('ignores pipes in links, code and escapes', () => {
		const texts = ['See [[Plan|the plan]]', 'Read [a|b](https://x.y/a|b)', 'Run `ls | wc -l`', 'Use ``a`|`b``', 'A \\| B'];
		for (const text of texts) expect(splitLabel(text)).toEqual({ label: null, title: text });
		expect(splitLabel('[[2024-05-06]] | Migration')).toEqual({ label: '[[2024-05-06]]', title: 'Migration' });
	});

	it('treats an empty label as no label and allows an empty title', () => {
		expect(splitLabel('| Kickoff')).toEqual({ label: null, title: 'Kickoff' });
		expect(splitLabel('2024 |')).toEqual({ label: '2024', title: '' });
	});
});
