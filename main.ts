import { Notice, Plugin } from 'obsidian';
import { AssetsViewerSettings } from './src/types';
import { ProjectManager } from './src/projectManager';
import { DEFAULT_SETTINGS, AssetsViewerSettingTab } from './src/settings';
import { AssetViewerView, ASSET_VIEWER_TYPE, openAssetViewer } from './src/views/AssetViewerView';
import { ProjectBrowserView, PROJECT_BROWSER_TYPE, openProjectBrowser } from './src/views/ProjectBrowserView';
import { registerEmbedProcessor } from './src/embedProcessor';
import type { IAssetsViewerPlugin } from './src/pluginTypes';

export default class AssetsViewerPlugin extends Plugin implements IAssetsViewerPlugin {
	settings: AssetsViewerSettings = DEFAULT_SETTINGS;
	projectManager = new ProjectManager([]);

	async onload() {
		await this.loadSettings();
		this.projectManager.setProjects(this.settings.projects);

		this.registerView(ASSET_VIEWER_TYPE, (leaf) => new AssetViewerView(leaf, this));
		this.registerView(PROJECT_BROWSER_TYPE, (leaf) => new ProjectBrowserView(leaf, this));

		registerEmbedProcessor(this);

		this.addRibbonIcon('folder-tree', 'Navigateur de projets de jeu', () => {
			void openProjectBrowser(this);
		});

		this.addCommand({
			id: 'open-project-browser',
			name: 'Ouvrir le navigateur de projets',
			callback: () => void openProjectBrowser(this),
		});

		this.addCommand({
			id: 'insert-game-asset-embed',
			name: 'Insérer un embed d\'asset de jeu',
			editorCallback: (editor) => {
				const template = '```game-asset\nproject: MonProjet\npath: assets/example.png\n```';
				editor.replaceSelection(template);
			},
		});

		this.addCommand({
			id: 'refresh-linked-projects',
			name: 'Actualiser les projets liés',
			callback: () => {
				this.refreshBrowser();
				new Notice('Projets actualisés.');
			},
		});

		this.addSettingTab(new AssetsViewerSettingTab(this.app, this));

		if (this.settings.autoOpenBrowserOnLoad) {
			this.app.workspace.onLayoutReady(() => void openProjectBrowser(this));
		}
	}

	onunload() {
		this.app.workspace.detachLeavesOfType(ASSET_VIEWER_TYPE);
		this.app.workspace.detachLeavesOfType(PROJECT_BROWSER_TYPE);
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	refreshBrowser() {
		const leaves = this.app.workspace.getLeavesOfType(PROJECT_BROWSER_TYPE);
		for (const leaf of leaves) {
			(leaf.view as ProjectBrowserView).refresh();
		}
	}
}

export { openAssetViewer };
