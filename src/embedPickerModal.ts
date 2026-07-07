import { App, DropdownComponent, Modal, Notice, Setting } from 'obsidian';
import type { IAssetsViewerPlugin } from './pluginTypes';
import { getViewableAssetFilters, isViewableAsset } from './assetTypes';
import { browseFile } from './nativeDialog';
import { formatGameAssetEmbed } from './embedUtils';
import { getActiveProjectPath } from './projectPaths';

export class EmbedPickerModal extends Modal {
	private projectId = '';
	private relativePath = '';
	private pathInput!: HTMLInputElement;
	private projectDropdown!: DropdownComponent;

	constructor(
		app: App,
		private plugin: IAssetsViewerPlugin,
		private onInsert: (markdown: string) => void,
	) {
		super(app);
		const projects = plugin.projectManager.getProjects();
		this.projectId = projects[0]?.id ?? '';
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h2', { text: 'Insérer un embed d\'asset' });

		const projects = this.plugin.projectManager.getProjects();
		if (projects.length === 0) {
			contentEl.createEl('p', {
				text: 'Aucun projet lié. Ajoutez d\'abord un projet dans les paramètres du plugin.',
			});
			new Setting(contentEl).addButton(btn => btn
				.setButtonText('Fermer')
				.onClick(() => this.close()));
			return;
		}

		contentEl.createEl('p', {
			cls: 'av-settings-desc',
			text: 'Choisissez un projet puis parcourez vos fichiers avec l\'explorateur Windows.',
		});

		new Setting(contentEl)
			.setName('Projet')
			.setDesc('Projet de jeu contenant l\'asset')
			.addDropdown(drop => {
				this.projectDropdown = drop;
				for (const project of projects) {
					drop.addOption(project.id, project.name);
				}
				drop.setValue(this.projectId).onChange(v => {
					this.projectId = v;
					this.relativePath = '';
					this.pathInput.value = '';
					this.updatePreview();
				});
			});

		new Setting(contentEl)
			.setName('Fichier')
			.setDesc('Chemin relatif à la racine du projet')
			.addText(text => {
				this.pathInput = text.inputEl;
				text.setPlaceholder('assets/textures/hero.png')
					.setValue(this.relativePath)
					.onChange(v => {
						this.relativePath = v.trim();
						this.updatePreview();
					});
			})
			.addButton(btn => btn
				.setIcon('folder-open')
				.setTooltip('Parcourir un fichier…')
				.onClick(() => void this.pickFile()));

		this.previewEl = contentEl.createEl('pre', { cls: 'av-embed-help' });
		this.updatePreview();

		new Setting(contentEl)
			.addButton(btn => btn
				.setButtonText('Annuler')
				.onClick(() => this.close()))
			.addButton(btn => btn
				.setButtonText('Insérer')
				.setCta()
				.onClick(() => this.submit()));
	}

	private previewEl!: HTMLPreElement;

	private updatePreview() {
		const project = this.plugin.projectManager.getProject(this.projectId);
		if (!project || !this.relativePath) {
			this.previewEl.setText('```game-asset\nproject: …\npath: …\n```');
			return;
		}
		this.previewEl.setText(formatGameAssetEmbed(project.name, this.relativePath));
	}

	private async pickFile() {
		const project = this.plugin.projectManager.getProject(this.projectId);
		if (!project) return;

		const selected = await browseFile(
			'Sélectionner un asset à embarquer',
			getActiveProjectPath(project) ?? undefined,
			getViewableAssetFilters(),
		);
		if (!selected) return;

		const resolved = this.plugin.projectManager.resolveAssetFromAbsolute(selected);
		if (!resolved) {
			new Notice('Ce fichier n\'appartient à aucun projet lié. Choisissez un fichier dans le dossier du projet.');
			return;
		}

		if (!isViewableAsset(resolved.asset.fileName)) {
			new Notice('Type de fichier non supporté pour la prévisualisation.');
			return;
		}

		this.projectId = resolved.project.id;
		this.relativePath = resolved.asset.relativePath;
		this.projectDropdown.setValue(this.projectId);
		this.pathInput.value = this.relativePath;
		this.updatePreview();
	}

	private submit() {
		const project = this.plugin.projectManager.getProject(this.projectId);
		if (!project) {
			new Notice('Sélectionnez un projet.');
			return;
		}
		if (!this.relativePath.trim()) {
			new Notice('Sélectionnez un fichier via l\'explorateur ou saisissez un chemin.');
			return;
		}

		const asset = this.plugin.projectManager.resolveAsset(project.id, this.relativePath);
		if (!asset) {
			new Notice('Asset introuvable. Vérifiez le chemin relatif.');
			return;
		}

		this.onInsert(formatGameAssetEmbed(project.name, asset.relativePath));
		this.close();
	}

	onClose() {
		this.contentEl.empty();
	}
}

export function openEmbedPicker(app: App, plugin: IAssetsViewerPlugin, onInsert: (markdown: string) => void) {
	new EmbedPickerModal(app, plugin, onInsert).open();
}
