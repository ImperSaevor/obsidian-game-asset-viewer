import { App, Modal, Notice, PluginSettingTab, Setting, TextComponent } from 'obsidian';
import type { IAssetsViewerPlugin } from './pluginTypes';
import { AssetsViewerSettings, EngineLauncherConfig, ExternalAppBinding, GameEngine, LinkedProject, Model3DViewSettings } from './types';
import { generateProjectId } from './projectManager';
import { formatProjectPathSummary } from './projectPaths';
import { browseFolder, browseFile } from './nativeDialog';
import {
	DEFAULT_ENGINE_ARGUMENTS,
	TOOL_APP_PRESETS,
	formatExtensionsList,
	generateBindingId,
	parseExtensionsInput,
} from './externalApps';
import {
	CODE_EDITOR_PRESETS,
	DEFAULT_CODE_EDITOR_ARGUMENTS,
} from './codeEditor';

export const DEFAULT_MODEL3D_SETTINGS: Model3DViewSettings = {
	transparentBackground: true,
	backgroundColor: '#2a2a2a',
	showGrid: false,
	ambientIntensity: 0.65,
	keyLightIntensity: 1.6,
	fillLightIntensity: 0.75,
	rimLightIntensity: 1.0,
	autoRotate: false,
	exposure: 1.2,
	materialMode: 'model',
};

export const DEFAULT_SETTINGS: AssetsViewerSettings = {
	projects: [],
	defaultViewerHeight: 280,
	showSpriteGrid: true,
	model3d: { ...DEFAULT_MODEL3D_SETTINGS },
	autoOpenBrowserOnLoad: false,
	engineLaunchers: {},
	toolApps: [],
	codeEditor: {
		name: 'VS Code',
		executablePath: '',
		arguments: DEFAULT_CODE_EDITOR_ARGUMENTS,
	},
};

const ENGINE_OPTIONS: { value: GameEngine; label: string }[] = [
	{ value: 'godot', label: 'Godot' },
	{ value: 'unity', label: 'Unity' },
	{ value: 'unreal', label: 'Unreal Engine' },
	{ value: 'generic', label: 'Autre / Générique' },
];

class ProjectModal extends Modal {
	name = '';
	paths: string[] = [''];
	engine: GameEngine = 'generic';
	description = '';

	constructor(
		app: App,
		private existing: LinkedProject | null,
		private onSubmit: (project: LinkedProject) => void,
	) {
		super(app);
		if (existing) {
			this.name = existing.name;
			const configured = existing.paths?.length
				? [...existing.paths]
				: existing.path
					? [existing.path]
					: [''];
			this.paths = configured.length > 0 ? configured : [''];
			this.engine = existing.engine;
			this.description = existing.description ?? '';
		}
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', {
			text: this.existing ? 'Modifier le projet' : 'Lier un projet de jeu',
		});

		new Setting(contentEl)
			.setName('Nom du projet')
			.setDesc('Nom affiché dans Obsidian (ex: Mon RPG Godot)')
			.addText(t => t.setValue(this.name).onChange(v => { this.name = v; }));

		const pathsHost = contentEl.createDiv({ cls: 'av-project-paths' });
		contentEl.createEl('p', {
			cls: 'av-settings-desc',
			text: 'Ajoutez un chemin par ordinateur (ex: D:\\… sur le PC fixe, H:\\… sur le portable). Le premier dossier existant sur la machine courante est utilisé.',
		});

		const renderPaths = () => {
			pathsHost.empty();
			this.paths.forEach((pathValue, index) => {
				let pathInput: TextComponent;
				const row = new Setting(pathsHost)
					.setName(index === 0 ? 'Chemins du dossier' : `Chemin ${index + 1}`)
					.setDesc(index === 0 ? 'Racine du projet sur chaque machine' : '');

				row.addText(t => {
					pathInput = t;
					t.setValue(pathValue).onChange(v => { this.paths[index] = v; });
				});

				row.addButton(btn => btn
					.setIcon('folder-open')
					.setTooltip('Parcourir…')
					.onClick(async () => {
						const selected = await browseFolder(
							'Sélectionner le dossier du projet',
							this.paths[index] || undefined,
						);
						if (selected) {
							this.paths[index] = selected;
							pathInput.setValue(selected);
						}
					}));

				if (this.paths.length > 1) {
					row.addButton(btn => btn
						.setIcon('trash')
						.setTooltip('Supprimer ce chemin')
						.onClick(() => {
							this.paths.splice(index, 1);
							renderPaths();
						}));
				}
			});

			new Setting(pathsHost).addButton(btn => btn
				.setButtonText('Ajouter un chemin')
				.onClick(() => {
					this.paths.push('');
					renderPaths();
				}));
		};
		renderPaths();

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
				.setButtonText(this.existing ? 'Enregistrer' : 'Ajouter le projet')
				.setCta()
				.onClick(() => {
					if (!this.name.trim()) {
						new Notice('Le nom du projet est requis.');
						return;
					}
					const plugin = (this as unknown as { pluginRef?: IAssetsViewerPlugin }).pluginRef;
					if (!plugin) return;

					const result = plugin.projectManager.validateProjectPaths(this.paths);
					if (!result.valid) {
						new Notice(result.message ?? 'Chemins invalides');
						return;
					}
					if (result.warning) new Notice(result.warning);

					this.onSubmit({
						id: this.existing?.id ?? generateProjectId(),
						name: this.name.trim(),
						paths: this.paths.map(p => p.trim()).filter(Boolean),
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

class ExternalAppModal extends Modal {
	name = '';
	executablePath = '';
	extensionsText = '';
	arguments = '';

	constructor(
		app: App,
		private existing: ExternalAppBinding | null,
		private onSubmit: (binding: ExternalAppBinding) => void,
	) {
		super(app);
		if (existing) {
			this.name = existing.name;
			this.executablePath = existing.executablePath;
			this.extensionsText = formatExtensionsList(existing.extensions);
			this.arguments = existing.arguments ?? '';
		}
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', {
			text: this.existing ? 'Modifier l\'outil externe' : 'Ajouter un outil externe',
		});
		contentEl.createEl('p', {
			cls: 'av-settings-desc',
			text: 'Associez un exécutable à des extensions de fichiers pour une ouverture rapide depuis le viewer.',
		});

		let exeInput: TextComponent;
		let nameInput: TextComponent;
		let extensionsInput: TextComponent;
		let argsInput: TextComponent;

		new Setting(contentEl)
			.setName('Nom')
			.setDesc('Libellé affiché sur le bouton (ex: Blender, Godot)')
			.addText(t => {
				nameInput = t;
				t.setValue(this.name).onChange(v => { this.name = v; });
			});

		new Setting(contentEl)
			.setName('Exécutable')
			.setDesc('Chemin vers le .exe ou script de lancement')
			.addText(t => {
				exeInput = t;
				t.setValue(this.executablePath).onChange(v => { this.executablePath = v; });
			})
			.addButton(btn => btn
				.setIcon('folder-open')
				.setTooltip('Parcourir…')
				.onClick(async () => {
					const selected = await browseFile(
						'Sélectionner l\'exécutable',
						this.executablePath || undefined,
						[{ name: 'Exécutables', extensions: ['exe', 'bat', 'cmd', 'com'] }, { name: 'Tous les fichiers', extensions: ['*'] }],
					);
					if (selected) {
						this.executablePath = selected;
						exeInput.setValue(selected);
					}
				}));

		new Setting(contentEl)
			.setName('Extensions')
			.setDesc('Extensions associées, séparées par des virgules (ex: fbx, blend, glb)')
			.addText(t => {
				extensionsInput = t;
				t.setValue(this.extensionsText).onChange(v => { this.extensionsText = v; });
			});

		new Setting(contentEl)
			.setName('Arguments')
			.setDesc('Optionnel — utilisez {file} pour le chemin du fichier. Par défaut : "{file}"')
			.addText(t => {
				argsInput = t;
				t.setValue(this.arguments).onChange(v => { this.arguments = v; });
			});

		if (!this.existing) {
			const presetsHost = contentEl.createDiv({ cls: 'av-external-presets' });
			presetsHost.createEl('p', { text: 'Préréglages rapides :', cls: 'av-settings-desc' });
			const presetRow = presetsHost.createDiv({ cls: 'av-external-presets-row' });
			for (const preset of TOOL_APP_PRESETS) {
				const btn = presetRow.createEl('button', {
					cls: 'av-btn av-btn-small',
					text: preset.name,
				});
				btn.onclick = () => {
					this.name = preset.name;
					this.extensionsText = formatExtensionsList(preset.extensions);
					this.arguments = preset.arguments ?? '';
					nameInput.setValue(this.name);
					extensionsInput.setValue(this.extensionsText);
					argsInput.setValue(this.arguments);
				};
			}
		}

		new Setting(contentEl)
			.addButton(btn => btn
				.setButtonText(this.existing ? 'Enregistrer' : 'Ajouter')
				.setCta()
				.onClick(() => {
					if (!this.name.trim()) {
						new Notice('Le nom est requis.');
						return;
					}
					if (!this.executablePath.trim()) {
						new Notice('Le chemin de l\'exécutable est requis.');
						return;
					}
					const extensions = parseExtensionsInput(this.extensionsText);
					if (extensions.length === 0) {
						new Notice('Indiquez au moins une extension.');
						return;
					}

					this.onSubmit({
						id: this.existing?.id ?? generateBindingId(),
						name: this.name.trim(),
						executablePath: this.executablePath.trim(),
						extensions,
						arguments: this.arguments.trim() || undefined,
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
					const modal = new ProjectModal(this.app, null, async (project) => {
						this.plugin.settings.projects.push(project);
						this.plugin.projectManager.setProjects(this.plugin.settings.projects);
						await this.plugin.saveSettings();
						this.plugin.setupProjectWatchers();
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
				.setDesc(`${project.engine.toUpperCase()} — ${formatProjectPathSummary(project)}`);

			setting.addButton(btn => btn
				.setButtonText('Modifier')
				.onClick(() => {
					const modal = new ProjectModal(this.app, project, async (updated) => {
						const idx = this.plugin.settings.projects.findIndex((p) => p.id === project.id);
						if (idx >= 0) this.plugin.settings.projects[idx] = updated;
						this.plugin.projectManager.setProjects(this.plugin.settings.projects);
						await this.plugin.saveSettings();
						this.plugin.setupProjectWatchers();
						this.display();
						this.plugin.refreshBrowser();
						new Notice(`Projet « ${updated.name} » mis à jour.`);
					});
					(modal as unknown as { pluginRef: IAssetsViewerPlugin }).pluginRef = this.plugin;
					modal.open();
				}));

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

		containerEl.createEl('h3', { text: 'Moteurs de jeu' });
		containerEl.createEl('p', {
			cls: 'av-settings-desc',
			text: 'Configurez l\'exécutable de chaque moteur. L\'ouverture rapide utilise le moteur du projet lié à l\'asset ({project} = dossier du projet, {file} = fichier).',
		});

		for (const engine of ENGINE_OPTIONS) {
			const launcher = this.plugin.settings.engineLaunchers[engine.value];
			const exePath = launcher?.executablePath ?? '';
			const args = launcher?.arguments ?? '';

			let exeInput: TextComponent;

			new Setting(containerEl)
				.setName(engine.label)
				.setDesc('Exécutable pour les projets de ce type')
				.addText(t => {
					exeInput = t;
					t.setPlaceholder('Chemin vers l\'exécutable…')
						.setValue(exePath)
						.onChange(async (v) => {
							const next: EngineLauncherConfig = {
								executablePath: v,
								arguments: this.plugin.settings.engineLaunchers[engine.value]?.arguments,
							};
							if (!v.trim() && !next.arguments) {
								delete this.plugin.settings.engineLaunchers[engine.value];
							} else {
								this.plugin.settings.engineLaunchers[engine.value] = next;
							}
							this.plugin.scheduleSaveSettings();
						});
				})
				.addButton(btn => btn
					.setIcon('folder-open')
					.setTooltip('Parcourir…')
					.onClick(async () => {
						const selected = await browseFile(
							`Sélectionner ${engine.label}`,
							exePath || undefined,
							[{ name: 'Exécutables', extensions: ['exe', 'bat', 'cmd', 'com'] }, { name: 'Tous les fichiers', extensions: ['*'] }],
						);
						if (selected) {
							const next: EngineLauncherConfig = {
								executablePath: selected,
								arguments: this.plugin.settings.engineLaunchers[engine.value]?.arguments,
							};
							this.plugin.settings.engineLaunchers[engine.value] = next;
							exeInput.setValue(selected);
							await this.plugin.saveSettings();
						}
					}));

			new Setting(containerEl)
				.setName(`Arguments — ${engine.label}`)
				.setDesc(`Par défaut : ${DEFAULT_ENGINE_ARGUMENTS[engine.value]}`)
				.addText(t => {
					t.setPlaceholder(DEFAULT_ENGINE_ARGUMENTS[engine.value])
						.setValue(args)
						.onChange(async (v) => {
							const current = this.plugin.settings.engineLaunchers[engine.value];
							const trimmed = v.trim();
							if (!current?.executablePath.trim() && !trimmed) {
								delete this.plugin.settings.engineLaunchers[engine.value];
							} else {
								this.plugin.settings.engineLaunchers[engine.value] = {
									executablePath: current?.executablePath ?? '',
									arguments: trimmed || undefined,
								};
							}
							this.plugin.scheduleSaveSettings();
						});
				});
		}

		containerEl.createEl('h3', { text: 'Éditeur de code' });
		containerEl.createEl('p', {
			cls: 'av-settings-desc',
			text: 'Ouvre les scripts dans VS Code, Rider, etc. Placeholders : {file}, {line}, {column}, {project}',
		});

		const codeEd = this.plugin.settings.codeEditor;
		let codeExeInput: TextComponent;
		let codeNameInput: TextComponent;
		let codeArgsInput: TextComponent;

		const presetsRow = containerEl.createDiv({ cls: 'av-external-presets-row' });
		for (const preset of CODE_EDITOR_PRESETS) {
			const btn = presetsRow.createEl('button', { cls: 'av-btn av-btn-small', text: preset.name });
			btn.onclick = () => {
				codeEd.name = preset.name;
				codeEd.arguments = preset.arguments ?? DEFAULT_CODE_EDITOR_ARGUMENTS;
				codeNameInput.setValue(codeEd.name);
				codeArgsInput.setValue(codeEd.arguments);
				void this.plugin.saveSettings();
			};
		}

		new Setting(containerEl)
			.setName('Nom de l\'éditeur')
			.addText(t => {
				codeNameInput = t;
				t.setValue(codeEd.name).onChange(async (v) => {
					codeEd.name = v;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName('Exécutable')
			.setDesc('Chemin vers Code.exe, cursor.exe, rider64.exe…')
			.addText(t => {
				codeExeInput = t;
				t.setValue(codeEd.executablePath).onChange(async (v) => {
					codeEd.executablePath = v;
					await this.plugin.saveSettings();
				});
			})
			.addButton(btn => btn
				.setIcon('folder-open')
				.setTooltip('Parcourir…')
				.onClick(async () => {
					const selected = await browseFile(
						'Sélectionner l\'éditeur de code',
						codeEd.executablePath || undefined,
						[{ name: 'Exécutables', extensions: ['exe', 'bat', 'cmd', 'com'] }, { name: 'Tous les fichiers', extensions: ['*'] }],
					);
					if (selected) {
						codeEd.executablePath = selected;
						codeExeInput.setValue(selected);
						await this.plugin.saveSettings();
					}
				}));

		new Setting(containerEl)
			.setName('Arguments')
			.setDesc(`Ouvre le fichier directement. Par défaut : ${DEFAULT_CODE_EDITOR_ARGUMENTS}`)
			.addText(t => {
				codeArgsInput = t;
				t.setPlaceholder(DEFAULT_CODE_EDITOR_ARGUMENTS)
					.setValue(codeEd.arguments ?? '')
					.onChange(async (v) => {
						codeEd.arguments = v.trim() || undefined;
						await this.plugin.saveSettings();
					});
			});

		containerEl.createEl('h3', { text: 'Outils externes' });
		containerEl.createEl('p', {
			cls: 'av-settings-desc',
			text: 'Logiciels tiers (Blender, GIMP…) associés à des extensions de fichiers, indépendamment du projet.',
		});

		new Setting(containerEl)
			.setName('Associations fichier → outil')
			.setDesc('Configurez les exécutables et les extensions prises en charge')
			.addButton(btn => btn
				.setButtonText('Ajouter un outil')
				.setCta()
				.onClick(() => {
					const modal = new ExternalAppModal(this.app, null, async (binding) => {
						this.plugin.settings.toolApps.push(binding);
						await this.plugin.saveSettings();
						this.display();
						new Notice(`Outil « ${binding.name} » ajouté.`);
					});
					modal.open();
				}));

		for (const binding of [...this.plugin.settings.toolApps]) {
			const setting = new Setting(containerEl)
				.setName(binding.name)
				.setDesc(`${binding.executablePath}\nExtensions : ${formatExtensionsList(binding.extensions)}`);

			setting.addButton(btn => btn
				.setButtonText('Modifier')
				.onClick(() => {
					const modal = new ExternalAppModal(this.app, binding, async (updated) => {
						const idx = this.plugin.settings.toolApps.findIndex((b) => b.id === binding.id);
						if (idx >= 0) this.plugin.settings.toolApps[idx] = updated;
						await this.plugin.saveSettings();
						this.display();
					});
					modal.open();
				}));

			setting.addExtraButton(btn => btn
				.setIcon('trash')
				.setTooltip('Supprimer')
				.onClick(async () => {
					this.plugin.settings.toolApps = this.plugin.settings.toolApps.filter((b) => b.id !== binding.id);
					await this.plugin.saveSettings();
					this.display();
				}));
		}

		containerEl.createEl('h3', { text: 'Viewer 3D' });

		const m3d = this.plugin.settings.model3d;

		new Setting(containerEl)
			.setName('Fond transparent')
			.setDesc('Fond transparent par défaut (damier de transparence visible)')
			.addToggle(t => t
				.setValue(m3d.transparentBackground)
				.onChange(async (v) => {
					m3d.transparentBackground = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Couleur de fond')
			.setDesc('Utilisée lorsque le fond transparent est désactivé')
			.addText(t => t
				.setValue(m3d.backgroundColor)
				.onChange(async (v) => {
					m3d.backgroundColor = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Grille au sol')
			.addToggle(t => t
				.setValue(m3d.showGrid)
				.onChange(async (v) => {
					m3d.showGrid = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Rotation automatique')
			.addToggle(t => t
				.setValue(m3d.autoRotate)
				.onChange(async (v) => {
					m3d.autoRotate = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Matériau 3D par défaut')
			.setDesc('Affichage initial dans le viewer : textures du fichier ou matériau de base gris')
			.addDropdown(d => d
				.addOption('model', 'Matériaux du modèle')
				.addOption('base', 'Matériau de base')
				.setValue(m3d.materialMode)
				.onChange(async (v) => {
					m3d.materialMode = v as typeof m3d.materialMode;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Exposition')
			.setDesc('Luminosité globale de la scène 3D')
			.addSlider(s => s
				.setLimits(0.5, 2.5, 0.05)
				.setValue(m3d.exposure)
				.setDynamicTooltip()
				.onChange(async (v) => {
					m3d.exposure = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Lumière ambiante')
			.addSlider(s => s
				.setLimits(0, 1.5, 0.05)
				.setValue(m3d.ambientIntensity)
				.setDynamicTooltip()
				.onChange(async (v) => {
					m3d.ambientIntensity = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Lumière principale')
			.addSlider(s => s
				.setLimits(0, 3, 0.1)
				.setValue(m3d.keyLightIntensity)
				.setDynamicTooltip()
				.onChange(async (v) => {
					m3d.keyLightIntensity = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Lumière de remplissage')
			.addSlider(s => s
				.setLimits(0, 2, 0.1)
				.setValue(m3d.fillLightIntensity)
				.setDynamicTooltip()
				.onChange(async (v) => {
					m3d.fillLightIntensity = v;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Contre-jour')
			.setDesc('Lumière arrière pour détacher le modèle du fond')
			.addSlider(s => s
				.setLimits(0, 2, 0.1)
				.setValue(m3d.rimLightIntensity)
				.setDynamicTooltip()
				.onChange(async (v) => {
					m3d.rimLightIntensity = v;
					await this.plugin.saveSettings();
				}));

		containerEl.createEl('h3', { text: 'Autres prévisualisations' });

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
		containerEl.createEl('p', {
			cls: 'av-settings-desc',
			text: 'Utilisez la commande « Insérer un embed d\'asset de jeu » ou le clic droit dans le navigateur pour parcourir vos fichiers via l\'explorateur Windows.',
		});
		containerEl.createEl('pre', { cls: 'av-embed-help' }).setText(
			'```game-asset\nproject: MonJeu\npath: assets/models/hero.glb\n```\n\n' +
			'```game-script\nproject: MonJeu\npath: scripts/player.gd\nline: 42\n```'
		);
	}
}
