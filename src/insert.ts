/** Pure text helpers for the "Insert timeline or wrap selection" command. */
import { CODE_BLOCK_LANGUAGE } from './constants';

/** Wraps Markdown (typically an existing bullet list) in a timeline code block. */
export function wrapInTimeline(markdown: string): string {
	const innerFences = Array.from(markdown.matchAll(/^[\s>]*(`{3,})/gm), (match) => match[1]?.length ?? 0);
	const fence = '`'.repeat(Math.max(3, ...innerFences.map((length) => length + 1)));
	return `${fence}${CODE_BLOCK_LANGUAGE}\n${markdown}\n${fence}`;
}

/** A date as YYYY-MM-DD in local time. */
export function isoDate(date: Date): string {
	const pad = (value: number) => String(value).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A starter timeline whose first event is labeled with `date`. */
export function timelineTemplate(date: string, indent = '\t'): string {
	return wrapInTimeline([`- ${date} | Kickoff`, `${indent}- Details go in sub-bullets`, '- Next milestone'].join('\n'));
}
