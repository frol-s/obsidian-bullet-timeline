/** Pure text helpers for the "Insert timeline or wrap selection" command. */
import { CODE_BLOCK_LANGUAGE } from './constants';

/** Wraps Markdown (typically an existing bullet list) in a timeline code block. */
export function wrapInTimeline(markdown: string): string {
	const innerFences = Array.from(markdown.matchAll(/^[\s>]*(`{3,})/gm), (match) => match[1]?.length ?? 0);
	const fence = '`'.repeat(Math.max(3, ...innerFences.map((length) => length + 1)));
	return `${fence}${CODE_BLOCK_LANGUAGE}\n${markdown}\n${fence}`;
}

/** A starter timeline whose first event is labeled with `date`. */
export function timelineTemplate(date: string, indent = '\t'): string {
	return wrapInTimeline([`- ${date} | Kickoff`, `${indent}- Details go in sub-bullets`, '- Next milestone'].join('\n'));
}
