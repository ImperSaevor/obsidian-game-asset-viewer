import { Plugin, Notice } from 'obsidian';
import { AssetsViewerSettings, AssetRef } from './src/types';
import { ProjectManager } from './src/projectManager';
import { DEFAULT_SETTINGS, DEFAULT_MODEL3D_SETTINGS, AssetsViewerSettingTab } from './src/settings';
import { migrateExternalAppsSettings, getEngineLauncher, launchEngineForAsset } from './src/externalApps';
import { isCodeEditorConfigured, launchCodeEditor } from './src/codeEditor';
import { debounce } from './src/utils/debounce';
import { normalizeLinkedProjects, getActiveProjectPath } from './src/projectPaths';
import { AssetViewerView, ASSET_VIEWER_TYPE, openAssetViewer, AssetViewOptions } from './src/views/AssetViewerView';
import { ProjectBrowserView, PROJECT_BROWSER_TYPE, openProjectBrowser } from './src/views/ProjectBrowserView';
import { registerEmbedProcessor } from './src/embedProcessor';
import { openEmbedPicker } from './src/embedPickerModal';
import { insertEmbedAtCursor } from './src/embedUtils';
import type { IAssetsViewerPlugin } from './src/pluginTypes';

export default class AssetsViewerPlugin extends Plugin implements IAssetsViewerPlugin {
	settings: AssetsViewerSettings = DEFAULT_SETTINGS;
	projectManager = new ProjectManager([]);
	lastViewedAsset: AssetRef | null = null;
	lastViewOptions: AssetViewOptions = {};
	private projectWatchers: import('fs').FSWatcher[] = [];
	private watchDebounce: ReturnType<typeof setTimeout> | null = null;
	scheduleSaveSettings = debounce(() => void this.saveSettings(), 500);

	async onload() {
		await this.loadSettings();
		this.projectManager.setProjects(this.settings.projects);

		this.registerView(ASSET_VIEWER_TYPE, (leaf) => new AssetViewerView(leaf, this));
		this.registerView(PROJECT_BROWSER_TYPE, (leaf) => new ProjectBrowserView(leaf, this));

		registerEmbedProcessor(this);
		this.setupProjectWatchers();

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
			callback: () => {
				openEmbedPicker(this.app, this, (markdown) => {
					insertEmbedAtCursor(this.app, markdown);
				});
			},
		});

		this.addCommand({
			id: 'open-asset-in-engine',
			name: 'Ouvrir l\'asset dans le moteur du projet',
			callback: () => this.openLastAssetInEngine(),
		});

		this.addCommand({
			id: 'open-asset-in-code-editor',
			name: 'Ouvrir l\'asset dans l\'éditeur de code',
			callback: () => this.openLastAssetInCodeEditor(),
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
		this.teardownProjectWatchers();
		this.app.workspace.detachLeavesOfType(ASSET_VIEWER_TYPE);
		this.app.workspace.detachLeavesOfType(PROJECT_BROWSER_TYPE);
	}

	openLastAssetInEngine() {
		const asset = this.lastViewedAsset;
		if (!asset) {
			new Notice('Aucun asset ouvert récemment.');
			return;
		}
		const project = this.projectManager.getProject(asset.projectId);
		if (!project) {
			new Notice('Projet introuvable pour cet asset.');
			return;
		}
		const config = getEngineLauncher(this.settings.engineLaunchers, project.engine);
		if (!config) {
			new Notice(`Configurez l'exécutable ${project.engine} dans les paramètres du plugin.`);
			return;
		}
		void launchEngineForAsset(project.engine, config, project, asset);
	}

	openLastAssetInCodeEditor() {
		const asset = this.lastViewedAsset;
		if (!asset) {
			new Notice('Aucun asset ouvert récemment.');
			return;
		}
		const config = this.settings.codeEditor;
		if (!isCodeEditorConfigured(config)) {
			new Notice('Configurez l\'éditeur de code dans les paramètres du plugin.');
			return;
		}
		const project = this.projectManager.getProject(asset.projectId);
		void launchCodeEditor(config, asset.absolutePath, {
			line: this.lastViewOptions.line,
			column: this.lastViewOptions.column,
			projectPath: project ? getActiveProjectPath(project) ?? undefined : undefined,
		});
	}

	setupProjectWatchers() {
		this.teardownProjectWatchers();
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		const fs = require('fs') as typeof import('fs');

		for (const project of this.settings.projects) {
			const root = getActiveProjectPath(project);
			if (!root) continue;
			try {
				const watcher = fs.watch(root, { recursive: true }, () => {
					if (this.watchDebounce) clearTimeout(this.watchDebounce);
					this.watchDebounce = setTimeout(() => this.refreshBrowser(), 1000);
				});
				this.projectWatchers.push(watcher);
			} catch {
				// dossier inaccessible ou watch non supporté
			}
		}
	}

	private teardownProjectWatchers() {
		for (const watcher of this.projectWatchers) {
			try {
				watcher.close();
			} catch {
				// ignore
			}
		}
		this.projectWatchers = [];
		if (this.watchDebounce) {
			clearTimeout(this.watchDebounce);
			this.watchDebounce = null;
		}
	}

	async loadSettings() {
		const data = await this.loadData() as Partial<AssetsViewerSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, data);

		if (!data?.model3d) {
			this.settings.model3d = {
				...DEFAULT_MODEL3D_SETTINGS,
				...(data?.modelBackground
					? { backgroundColor: data.modelBackground, transparentBackground: false }
					: {}),
			};
		} else {
			this.settings.model3d = { ...DEFAULT_MODEL3D_SETTINGS, ...data.model3d };
		}

		if (!Array.isArray(data?.toolApps)) {
			this.settings.toolApps = [];
		}
		if (!data?.engineLaunchers || typeof data.engineLaunchers !== 'object') {
			this.settings.engineLaunchers = {};
		}

		const legacyExternalApps = data?.externalApps;
		if (Array.isArray(legacyExternalApps) && legacyExternalApps.length > 0) {
			const migrated = migrateExternalAppsSettings(legacyExternalApps);
			if (!data?.toolApps?.length) {
				this.settings.toolApps = migrated.toolApps;
			}
			if (!data?.engineLaunchers || Object.keys(data.engineLaunchers).length === 0) {
				this.settings.engineLaunchers = {
					...this.settings.engineLaunchers,
					...migrated.engineLaunchers,
				};
			}
		}

		this.settings.codeEditor = {
			...DEFAULT_SETTINGS.codeEditor,
			...(data?.codeEditor ?? {}),
		};

		this.settings.projects = normalizeLinkedProjects(this.settings.projects);
	}

	async saveSettings() {
		delete this.settings.externalApps;
		delete this.settings.modelBackground;
		this.settings.projects = normalizeLinkedProjects(this.settings.projects).map((project) => {
			const { path: _legacy, ...rest } = project;
			return rest;
		});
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
