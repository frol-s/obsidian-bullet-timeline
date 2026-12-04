const MAX_ENTRIES = 500;

/**
 * Remembers which events the user collapsed or expanded while Obsidian is open, so a timeline that renders
 * again (for example after a task is checked) keeps them that way.
 */
export class CollapseMemory {
	private readonly states = new Map<string, boolean>();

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
	}
}
