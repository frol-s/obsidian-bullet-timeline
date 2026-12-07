/**
 * Where each entry goes on screen: the display order, which entries are visible, the period bands and the
 * alternating sides. Pure, so it can be unit tested; the renderer applies the result to the DOM.
 */
import type { TimelineEntry, TimelineOrder, TimelinePeriod } from './parser';

export type Side = 'start' | 'end';

/** One contiguous run of a period's entries in display order. A period is split only by `order: reverse`. */
export interface PeriodRun {
	/** Index in `periods`. */
	period: number;
	/** 0 for the first run of a period, 1 for the next… */
	fragment: number;
	/** Indices in `entries`, in display order. */
	entries: number[];
}

/** A band to draw: where it starts and ends in the grid, and the entry it's placed before. */
export interface Band {
	period: number;
	fragment: number;
	before: number;
	rowStart: number;
	rowEnd: number;
}

export interface VisibleLayout {
	/** Indices in `entries` of the visible entries, in display order. */
	visible: number[];
	/** Side of each visible event in the alternating layout. */
	sides: Map<number, Side>;
	bands: Band[];
}

/**
 * The section each entry belongs to, or -1. A section owns the entries after it until the next section at
 * its own level or above, so `## 2025` owns `### Q1` and everything under it.
 */
export function owners(entries: readonly TimelineEntry[]): number[] {
	const open: number[] = [];
	return entries.map((entry, index) => {
		if (entry.kind === 'section') {
			while (open.length) {
				const top = entries[open[open.length - 1] ?? -1];
				if (top?.kind === 'section' && top.level >= entry.level) open.pop();
				else break;
			}
		}
		const owner = open[open.length - 1] ?? -1;
		if (entry.kind === 'section') open.push(index);
		return owner;
	});
}

/**
 * Indices of `entries` in display order. In reverse, the entries of each group are reversed and every
 * section stays at the top of its own group, so `## Q2` comes before `## Q1`, each followed by its events.
 */
export function displayOrder(entries: readonly TimelineEntry[], order: TimelineOrder = 'normal'): number[] {
	if (order !== 'reverse') return entries.map((_, index) => index);
	const children = new Map<number, number[]>();
	owners(entries).forEach((owner, index) => {
		const group = children.get(owner) ?? [];
		group.push(index);
		children.set(owner, group);
	});
	const result: number[] = [];
	const emit = (owner: number) => {
		for (const child of [...(children.get(owner) ?? [])].reverse()) {
			result.push(child);
			if (entries[child]?.kind === 'section') emit(child);
		}
	};
	emit(-1);
	return result;
}

export function periodRuns(periods: readonly TimelinePeriod[], display: readonly number[]): PeriodRun[] {
	const position = new Map(display.map((entry, index) => [entry, index]));
	const runs: PeriodRun[] = [];
	periods.forEach((period, index) => {
		const members: number[] = [];
		for (let entry = period.first; entry <= period.last; entry++) members.push(entry);
		members.sort((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0));
		let fragment = -1;
		let previous = Number.NaN;
		for (const entry of members) {
			const at = position.get(entry) ?? 0;
			if (at !== previous + 1) runs.push({ period: index, fragment: ++fragment, entries: [] });
			runs[runs.length - 1]?.entries.push(entry);
			previous = at;
		}
	});
	return runs;
}

/**
 * What's on screen once `collapsed` sections hide their entries. A break shows only between two visible
 * events or sections, so hiding or reordering entries never leaves one at an end or next to another.
 */
export function visibleLayout(
	entries: readonly TimelineEntry[],
	display: readonly number[],
	runs: readonly PeriodRun[],
	collapsed: ReadonlySet<number> = new Set(),
): VisibleLayout {
	const owner = owners(entries);
	const hidden = (index: number) => {
		for (let section = owner[index] ?? -1; section !== -1; section = owner[section] ?? -1) {
			if (collapsed.has(section)) return true;
		}
		return false;
	};

	const visible: number[] = [];
	for (const index of display) {
		if (hidden(index)) continue;
		const previous = visible[visible.length - 1];
		if (entries[index]?.kind === 'break' && (previous === undefined || entries[previous]?.kind === 'break')) continue;
		visible.push(index);
	}
	while (visible.length && entries[visible[visible.length - 1] ?? -1]?.kind === 'break') visible.pop();

	const row = new Map(visible.map((entry, index) => [entry, index]));
	const sides = new Map<number, Side>();
	let count = 0;
	for (const index of visible) {
		const entry = entries[index];
		// Each section starts its events on the same side, so a section never shifts the ones after it.
		if (entry?.kind === 'section') count = 0;
		if (entry?.kind !== 'event') continue;
		sides.set(index, count % 2 === 0 ? 'end' : 'start');
		count++;
	}

	const bands: Band[] = [];
	for (const run of runs) {
		const shown = run.entries.filter((entry) => row.has(entry));
		const first = shown[0];
		const last = shown[shown.length - 1];
		if (first === undefined || last === undefined) continue;
		bands.push({
			period: run.period,
			fragment: run.fragment,
			before: first,
			rowStart: (row.get(first) ?? 0) + 1,
			rowEnd: (row.get(last) ?? 0) + 2,
		});
	}
	return { visible, sides, bands };
}
