/**
 * A bullet's label is the text before its first `|`; the rest is the title. Nothing else makes a label.
 * A `|` inside a link, inside inline code, or written as `\|` doesn't count.
 */
export function splitLabel(text: string): { label: string | null; title: string } {
	const pipe = findLabelPipe(text);
	if (pipe < 0) return { label: null, title: text.trim() };
	const label = text.slice(0, pipe).trim();
	return { label: label === '' ? null : label, title: text.slice(pipe + 1).trim() };
}

function findLabelPipe(text: string): number {
	let brackets = 0;
	for (let i = 0; i < text.length; i++) {
		const ch = text.charAt(i);
		if (ch === '\\') {
			i++;
		} else if (ch === '`') {
			// Skip a code span: from a run of backticks to the next run of the same length.
			let run = 1;
			while (text.charAt(i + run) === '`') run++;
			const close = text.indexOf('`'.repeat(run), i + run);
			i = close < 0 ? i + run - 1 : close + run - 1;
		} else if (ch === '[') {
			brackets++;
		} else if (ch === ']' && brackets > 0) {
			brackets--;
			// Skip the address of a [text](address) link.
			if (brackets === 0 && text.charAt(i + 1) === '(') {
				const close = text.indexOf(')', i + 2);
				if (close > 0) i = close;
			}
		} else if (ch === '|' && brackets === 0) {
			return i;
		}
	}
	return -1;
}
