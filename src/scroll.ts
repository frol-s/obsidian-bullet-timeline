const MAX_ENTRIES = 100;

/** Identifies a timeline block by its note and first line; without a block line it can't be told apart safely. */
export function buildScrollKey(sourcePath: string, blockLine: number | null | undefined): string | null {
	if (blockLine === null || blockLine === undefined || !Number.isInteger(blockLine) || blockLine < 0) return null;
	return `${sourcePath}\0${blockLine}`;
}

/** Remembers how far each horizontal timeline was scrolled while Obsidian is open, so a redraw keeps its place. */
export class ScrollMemory {
	private readonly positions = new Map<string, number>();

	get(key: string): number | undefined {
		return this.positions.get(key);
	}

	set(key: string, position: number): void {
		this.positions.delete(key);
		this.positions.set(key, position);
		if (this.positions.size > MAX_ENTRIES) {
			const oldest = this.positions.keys().next();
			if (!oldest.done) this.positions.delete(oldest.value);
		}
	}
}
