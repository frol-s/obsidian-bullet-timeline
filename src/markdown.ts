/** Small helpers for reading Markdown line by line. */

const TAB_SIZE = 4;
const FENCE_RE = /^[ \t]*(?:>[ \t]?)*(`{3,}|~{3,})/;

export interface Fence {
	char: string;
	length: number;
}

/** Width of a line's leading whitespace, with each tab reaching the next multiple of four. */
export function indentWidth(line: string): number {
	let width = 0;
	for (const ch of line) {
		if (ch === ' ') width++;
		else if (ch === '\t') width += TAB_SIZE - (width % TAB_SIZE);
		else break;
	}
	return width;
}

export function openFence(line: string): Fence | null {
	const marker = FENCE_RE.exec(line)?.[1];
	return marker ? { char: marker.charAt(0), length: marker.length } : null;
}

export function closesFence(line: string, fence: Fence): boolean {
	const match = FENCE_RE.exec(line);
	const marker = match?.[1];
	if (!match || !marker || marker.charAt(0) !== fence.char || marker.length < fence.length) return false;
	return line.slice(match[0].length).trim() === '';
}

/** Escapes Markdown that would turn a one-line label or title into a block (heading, list, quote, fence). */
export function escapeBlockSyntax(markdown: string): string {
	return markdown
		.replace(/^([#>+*-])(?=\s|$)/, '\\$1')
		.replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2')
		.replace(/^(`{3,}|~{3,})/, '\\$1');
}
