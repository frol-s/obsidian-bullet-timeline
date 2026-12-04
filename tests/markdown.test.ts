import { describe, expect, it } from 'vitest';
import { escapeBlockSyntax } from '../src/markdown';

describe('escapeBlockSyntax', () => {
	it('escapes block markers but leaves inline syntax alone', () => {
		expect(escapeBlockSyntax('# Not a heading')).toBe('\\# Not a heading');
		expect(escapeBlockSyntax('1. First')).toBe('1\\. First');
		expect(escapeBlockSyntax('#tag stays')).toBe('#tag stays');
		expect(escapeBlockSyntax('**bold**')).toBe('**bold**');
	});
});
