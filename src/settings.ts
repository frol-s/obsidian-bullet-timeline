import { App, PluginSettingTab, Setting, type SettingDefinitionItem } from 'obsidian';
import type BulletTimelinePlugin from './main';
import type { TimelineLayout } from './parser';

export interface BulletTimelineSettings {
	layout: TimelineLayout;
	collapsed: boolean;
}

export const DEFAULT_SETTINGS: BulletTimelineSettings = {
	layout: 'split',
	collapsed: false,
};

const LAYOUT_OPTIONS: Record<TimelineLayout, string> = {
	split: 'Labels beside the line',
	stacked: 'Labels above the title',
	alternating: 'Events on alternating sides',
	horizontal: 'Events along a horizontal line',
	'horizontal-alternating': 'Events on alternating sides of a horizontal line',
};

const LAYOUT_DESC =
	'Where labels and events go. A timeline can override this with "layout: split", "layout: stacked", ' +
	'"layout: alternating", "layout: horizontal" or "layout: horizontal-alternating".';
const COLLAPSED_DESC =
	'Start with details hidden. A timeline can override this with "collapsed: true" or "collapsed: false".';

function isLayout(value: unknown): value is TimelineLayout {
	return (
		value === 'split' ||
		value === 'stacked' ||
		value === 'alternating' ||
		value === 'horizontal' ||
		value === 'horizontal-alternating'
	);
}

export function sanitizeSettings(data: unknown): BulletTimelineSettings {
	const raw: Record<string, unknown> = typeof data === 'object' && data !== null ? { ...data } : {};
	return {
		layout: isLayout(raw.layout) ? raw.layout : DEFAULT_SETTINGS.layout,
		collapsed: typeof raw.collapsed === 'boolean' ? raw.collapsed : DEFAULT_SETTINGS.collapsed,
	};
}

export class BulletTimelineSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: BulletTimelinePlugin,
	) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: 'Layout',
				desc: LAYOUT_DESC,
				control: { type: 'dropdown', key: 'layout', options: LAYOUT_OPTIONS, defaultValue: DEFAULT_SETTINGS.layout },
			},
			{
				name: 'Collapse details',
				desc: COLLAPSED_DESC,
				control: { type: 'toggle', key: 'collapsed', defaultValue: DEFAULT_SETTINGS.collapsed },
			},
		];
	}

	getControlValue(key: string): unknown {
		if (key === 'layout') return this.plugin.settings.layout;
		if (key === 'collapsed') return this.plugin.settings.collapsed;
		return undefined;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key === 'layout' && isLayout(value)) await this.plugin.updateSettings({ layout: value });
		if (key === 'collapsed' && typeof value === 'boolean') await this.plugin.updateSettings({ collapsed: value });
	}

	/** Used by Obsidian versions before 1.13, which don't support getSettingDefinitions(). */
	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName('Layout')
			.setDesc(LAYOUT_DESC)
			.addDropdown((dropdown) =>
				dropdown
					.addOptions(LAYOUT_OPTIONS)
					.setValue(this.plugin.settings.layout)
					.onChange(async (value) => {
						if (isLayout(value)) await this.plugin.updateSettings({ layout: value });
					}),
			);

		new Setting(containerEl)
			.setName('Collapse details')
			.setDesc(COLLAPSED_DESC)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.collapsed)
					.onChange(async (value) => this.plugin.updateSettings({ collapsed: value })),
			);
	}
}
