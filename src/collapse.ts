const MAX_ENTRIES = 500;

export type CollapseKind = 'event' | 'section';

/**
 * Builds a key from source locations so duplicate titles and separate blocks cannot share collapse state.
 * A missing block line cannot identify a persistent block safely.
 */
export function buildCollapseKey(
	sourcePath: string,
	blockLine: number | null | undefined,
	kind: CollapseKind,
	entryLine: number,
): string | null {
	if (blockLine === null || blockLine === undefined || !Number.isInteger(blockLine) || blockLine < 0) return null;
	return `${sourcePath}\0${blockLine}\0${kind}\0${entryLine}`;
}

/**
 * Remembers which events and sections the user collapsed or expanded while Obsidian is open, so a timeline that renders
 * again (for example after a task is checked) keeps them that way.
 */
export class CollapseMemory {
	private readonly states = new Map<string, boolean>();
	private revision = 0;

	get generation(): number {
		return this.revision;
	}

	get(key: string): boolean | undefined {
		return this.states.get(key);
	}

	set(key: string, collapsed: boolean): void {
		this.states.delete(key);
		this.states.set(key, collapsed);
		if (this.states.size > MAX_ENTRIES) {
			const oldest = this.states.keys().next();
			if (!oldest.done) this.states.delete(oldest.value);
		}
	}

	clear(): void {
		this.states.clear();
		this.revision++;
	}
}
