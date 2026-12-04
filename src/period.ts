/**
 * A period line marks where a period starts or ends: `::: Name` starts one, `::: Name {color}` also picks
 * its color, and `:::` on its own ends the current one. No other line is a period line.
 */

/** The colors a period can use: Obsidian's theme colors, written exactly like this. */
export const PERIOD_COLORS = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'] as const;
export type PeriodColor = (typeof PERIOD_COLORS)[number];

export interface PeriodLine {
	/** False for a bare `:::`, which only ends the current period. */
	starts: boolean;
	name: string;
	color: PeriodColor | null;
	/** What was written in `{…}` when it isn't one of PERIOD_COLORS, otherwise null. */
	unknownColor: string | null;
}

// Exactly three colons, so a line such as `::::` stays ordinary text.
const PERIOD_LINE_RE = /^[ \t]*:::(?!:)(.*)$/;
// `{color}` at the very end of the line; an escaped `\{` is ordinary text.
const COLOR_RE = /(^|[^\\])\{([^{}\\]*)\}$/;

export function parsePeriodLine(line: string): PeriodLine | null {
	const match = PERIOD_LINE_RE.exec(line);
	if (!match) return null;
	const text = (match[1] ?? '').trim();
	const braces = COLOR_RE.exec(text);
	if (!braces) return { starts: text !== '', name: text, color: null, unknownColor: null };

	const value = (braces[2] ?? '').trim();
	const known = isPeriodColor(value);
	return {
		starts: true,
		name: text.slice(0, braces.index + (braces[1] ?? '').length).trim(),
		color: known ? value : null,
		unknownColor: known ? null : value,
	};
}

function isPeriodColor(value: string): value is PeriodColor {
	return (PERIOD_COLORS as readonly string[]).includes(value);
}
