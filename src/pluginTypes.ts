import type { App, Plugin } from 'obsidian';
import { AssetsViewerSettings, AssetRef } from './types';
import { ProjectManager } from './projectManager';

export interface IAssetsViewerPlugin extends Plugin {
	app: App;
	settings: AssetsViewerSettings;
	projectManager: ProjectManager;
	lastViewedAsset: AssetRef | null;
	lastViewOptions: import('./views/AssetViewerView').AssetViewOptions;
	saveSettings(): Promise<void>;
	scheduleSaveSettings(): void;
	setupProjectWatchers(): void;
	refreshBrowser(): void;
}
