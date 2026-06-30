import { App, Modal, Notice, PluginSettingTab, Setting } from 'obsidian';
import type { IAssetsViewerPlugin } from './pluginTypes';
import { AssetsViewerSettings, GameEngine, LinkedProject } from './types';
import { generateProjectId } from './projectManager';

export const DEFAULT_SETTINGS: AssetsViewerSettings = {
	projects: [],
	defaultViewerHeight: 400,
	showSpriteGrid: true,
	modelBackground: '#1e1e1e',
	autoOpenBrowserOnLoad: false,
};

const ENGINE_OPTIONS: { value: GameEngine; label: string }[] = [
	{ value: 'godot', label: 'Godot' },
	{ value: 'unity', label: 'Unity' },
	{ value: 'unreal', label: 'Unreal Engine' },
	{ value: 'generic', label: 'Autre / Générique' },
];

class AddProjectModal extends Modal {
	name = '';
	path = '';
	engine: GameEngine = 'generic';
	description = '';

	constructor(app: App, private onSubmit: (project: LinkedProject) => void) {
		super(app);
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', { text: 'Lier un projet de jeu' });

		new Setting(contentEl)
			.setName('Nom du projet')
			.setDesc('Nom affiché dans Obsidian (ex: Mon RPG Godot)')
			.addText(t => t.setValue(this.name).onChange(v => { this.name = v; }));

		new Setting(contentEl)
			.setName('Chemin du dossier')
			.setDesc('Chemin absolu vers la racine du projet sur ce PC')
			.addText(t => t.setValue(this.path).onChange(v => { this.path = v; }));

		new Setting(contentEl)
			.setName('Moteur de jeu')
			.addDropdown(d => {
				for (const opt of ENGINE_OPTIONS) {
					d.addOption(opt.value, opt.label);
				}
				d.setValue(this.engine).onChange(v => { this.engine = v as GameEngine; });
			});

		new Setting(contentEl)
			.setName('Description')
			.setDesc('Optionnel — notes sur le projet')
			.addTextArea(t => t.setValue(this.description).onChange(v => { this.description = v; }));

		new Setting(contentEl)
			.addButton(btn => btn
				.setButtonText('Ajouter le projet')
				.setCta()
				.onClick(() => {
					if (!this.name.trim()) {
						new Notice('Le nom du projet est requis.');
						return;
					}
					const plugin = (this as unknown as { pluginRef?: IAssetsViewerPlugin }).pluginRef;
					if (!plugin) return;

					const result = plugin.projectManager.validateProjectPath(this.path);
					if (!result.valid) {
						new Notice(result.message ?? 'Chemin invalide');
						return;
					}

					this.onSubmit({
						id: generateProjectId(),
						name: this.name.trim(),
						path: this.path.trim(),
						engine: this.engine,
						description: this.description.trim() || undefined,
					});
					this.close();
				}));
	}

	onClose() {
		this.contentEl.empty();
	}
}

export class AssetsViewerSettingTab extends PluginSettingTab {
	plugin: IAssetsViewerPlugin;

	constructor(app: App, plugin: IAssetsViewerPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('h2', { text: 'Assets Viewer — Projets de jeu' });
		containerEl.createEl('p', {
			cls: 'av-settings-desc',
			text: 'Liez vos dossiers de projet Godot, Unity ou Unreal pour prévisualiser images, textures, modèles 3D, sons et vidéos directement dans Obsidian.',
		});

		new Setting(containerEl)
			.setName('Projets liés')
			.setDesc('Dossiers externes montés pour la navigation et la prévisualisation')
			.addButton(btn => btn
				.setButtonText('Ajouter un projet')
				.setCta()
				.onClick(() => {
					const modal = new AddProjectModal(this.app, async (project) => {
						this.plugin.settings.projects.push(project);
						this.plugin.projectManager.setProjects(this.plugin.settings.projects);
						await this.plugin.saveSettings();
						this.display();
						this.plugin.refreshBrowser();
						new Notice(`Projet « ${project.name} » ajouté.`);
					});
					(modal as unknown as { pluginRef: IAssetsViewerPlugin }).pluginRef = this.plugin;
					modal.open();
				}));

		for (const project of [...this.plugin.settings.projects]) {
			const setting = new Setting(containerEl)
				.setName(project.name)
				.setDesc(`${project.engine.toUpperCase()} — ${project.path}`);

			setting.addExtraButton(btn => btn
				.setIcon('trash')
				.setTooltip('Supprimer')
				.onClick(async () => {
					this.plugin.settings.projects = this.plugin.settings.projects.filter((p: LinkedProject) => p.id !== project.id);
					this.plugin.projectManager.setProjects(this.plugin.settings.projects);
					await this.plugin.saveSettings();
					this.display();
					this.plugin.refreshBrowser();
				}));
		}

		containerEl.createEl('h3', { text: 'Prévisualisation' });

		new Setting(containerEl)
			.setName('Grille spritesheet (textures 2D)')
			.setDesc('Affiche une grille sur les textures pour inspecter les spritesheets')
			.addToggle(t => t
				.setValue(this.plugin.settings.showSpriteGrid)
				.onChange(async (v) => {
					this.plugin.settings.showSpriteGrid = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Fond du viewer 3D')
			.addText(t => t
				.setValue(this.plugin.settings.modelBackground)
				.onChange(async (v) => {
					this.plugin.settings.modelBackground = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Hauteur des embeds (px)')
			.addSlider(s => s
				.setLimits(200, 800, 50)
				.setValue(this.plugin.settings.defaultViewerHeight)
				.setDynamicTooltip()
				.onChange(async (v) => {
					this.plugin.settings.defaultViewerHeight = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Ouvrir le navigateur au démarrage')
			.addToggle(t => t
				.setValue(this.plugin.settings.autoOpenBrowserOnLoad)
				.onChange(async (v) => {
					this.plugin.settings.autoOpenBrowserOnLoad = v;
					await this.plugin.saveSettings();
				}));

		containerEl.createEl('h3', { text: 'Syntaxe d\'embed' });
		containerEl.createEl('pre', { cls: 'av-embed-help' }).setText(
			'```game-asset\nproject: MonJeu\npath: assets/models/hero.glb\n```'
		);
	}
}
