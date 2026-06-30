import type { App, Plugin } from 'obsidian';
import { AssetsViewerSettings } from './types';
import { ProjectManager } from './projectManager';

export interface IAssetsViewerPlugin extends Plugin {
	app: App;
	settings: AssetsViewerSettings;
	projectManager: ProjectManager;
	saveSettings(): Promise<void>;
	refreshBrowser(): void;
}
