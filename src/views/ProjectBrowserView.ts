import { ItemView, Menu, WorkspaceLeaf, setIcon } from 'obsidian';
import type { IAssetsViewerPlugin } from '../pluginTypes';
import { FileTreeNode, LinkedProject } from '../types';
import { getCategoryIcon } from '../assetTypes';
import { formatGameAssetEmbed, formatGameScriptEmbed, formatProjectFolderReference, insertEmbedAtCursor } from '../embedUtils';
import { appendExternalAppMenuItems, hasExternalOpenOptions } from '../externalApps';
import { isCodeEditorConfigured, launchCodeEditor } from '../codeEditor';
import { formatProjectPathSummary, getActiveProjectPath } from '../projectPaths';
import { setupTreeNodeDrag } from '../treeDrag';
import { openAssetViewer } from './AssetViewerView';

export const PROJECT_BROWSER_TYPE = 'project-browser-panel';

export class ProjectBrowserView extends ItemView {
	private activeProjectId: string | null = null;
	private searchQuery = '';

	constructor(leaf: WorkspaceLeaf, private plugin: IAssetsViewerPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return PROJECT_BROWSER_TYPE;
	}

	getDisplayText(): string {
		return 'Projets de jeu';
	}

	getIcon(): string {
		return 'folder-tree';
	}

	async onOpen() {
		this.render();
	}

	async onClose() {}

	refresh() {
		this.render();
	}

	private render() {
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		container.addClass('av-browser');

		const header = container.createDiv({ cls: 'av-browser-header' });
		header.createEl('h4', { text: 'Projets liés' });

		const refreshBtn = header.createEl('button', { cls: 'av-btn', text: 'Actualiser' });
		refreshBtn.onclick = () => this.render();

		const projects = this.plugin.projectManager.getProjects();
		if (projects.length === 0) {
			const empty = container.createDiv({ cls: 'av-empty-state' });
			empty.createEl('p', { text: 'Aucun projet lié.' });
			empty.createEl('p', {
				text: 'Allez dans Paramètres → Assets Viewer pour ajouter un dossier de projet (Godot, Unity, Unreal…).',
			});
			return;
		}

		const layout = container.createDiv({ cls: 'av-browser-layout' });
		const sidebar = layout.createDiv({ cls: 'av-browser-sidebar' });

		for (const project of projects) {
			const item = sidebar.createDiv({
				cls: 'av-project-item' + (this.activeProjectId === project.id ? ' is-active' : ''),
			});
			const engineBadge = item.createSpan({ cls: `av-engine-badge av-engine-${project.engine}` });
			engineBadge.setText(project.engine.toUpperCase());
			item.createSpan({ text: project.name, cls: 'av-project-name' });
			item.onclick = () => {
				this.activeProjectId = project.id;
				this.searchQuery = '';
				this.render();
			};
		}

		const treeHost = layout.createDiv({ cls: 'av-browser-tree' });
		const active = projects.find((p: LinkedProject) => p.id === this.activeProjectId) ?? projects[0];
		this.activeProjectId = active.id;
		this.renderProjectTree(treeHost, active);
	}

	private renderProjectTree(host: HTMLElement, project: LinkedProject) {
		host.empty();
		const title = host.createDiv({ cls: 'av-tree-title' });
		title.createSpan({ text: project.name, cls: 'av-tree-project-name' });
		const pathLabel = formatProjectPathSummary(project);
		title.createSpan({ text: pathLabel, cls: 'av-tree-project-path' });
		if (!getActiveProjectPath(project)) {
			title.createSpan({
				cls: 'av-tree-path-warning',
				text: ' — chemin inaccessible sur ce PC',
			});
		}

		const searchRow = host.createDiv({ cls: 'av-tree-search' });
		const searchInput = searchRow.createEl('input', {
			cls: 'av-tree-search-input',
			attr: { type: 'search', placeholder: 'Rechercher un fichier…' },
		});
		searchInput.value = this.searchQuery;
		searchInput.oninput = () => {
			this.searchQuery = searchInput.value;
			this.renderProjectTree(host, project);
		};

		const tree = host.createDiv({ cls: 'av-file-tree' });
		const query = this.searchQuery.trim();

		if (query) {
			const results = this.plugin.projectManager.searchProjectAssets(project.id, query);
			if (results.length === 0) {
				tree.createDiv({ cls: 'av-empty-state', text: 'Aucun fichier correspondant.' });
				return;
			}
			for (const node of results) {
				this.renderFileNode(tree, node, project, 0);
			}
			return;
		}

		const nodes = this.plugin.projectManager.getProjectTree(project.id);
		if (nodes.length === 0) {
			tree.createDiv({ cls: 'av-empty-state', text: 'Aucun asset trouvé dans ce projet.' });
			return;
		}

		for (const node of nodes) {
			this.renderNode(tree, node, project, 0);
		}
	}

	private renderNode(parent: HTMLElement, node: FileTreeNode, project: LinkedProject, depth: number) {
		const row = parent.createDiv({ cls: 'av-tree-node', attr: { style: `padding-left: ${depth * 16}px` } });

		if (node.isDirectory) {
			row.addClass('av-tree-folder');
			const toggle = row.createSpan({ cls: 'av-tree-toggle', text: '▸' });
			const folderIcon = row.createSpan({ cls: 'av-tree-icon' });
			setIcon(folderIcon, 'folder');
			row.createSpan({ text: node.name, cls: 'av-tree-label' });

			const folderRel = this.relativePath(project, node.path);
			if (folderRel) {
				setupTreeNodeDrag(row, formatProjectFolderReference(project.name, folderRel));
			}

			const childrenHost = parent.createDiv({ cls: 'av-tree-children is-collapsed' });
			let expanded = false;
			let childrenRendered = false;

			row.onclick = () => {
				expanded = !expanded;
				toggle.setText(expanded ? '▾' : '▸');
				childrenHost.toggleClass('is-collapsed', !expanded);

				if (expanded && !childrenRendered) {
					childrenRendered = true;
					const children = this.plugin.projectManager.listDirectory(project.id, node.path);
					node.children = children;
					node.childrenLoaded = true;
					for (const child of children) {
						this.renderNode(childrenHost, child, project, depth + 1);
					}
					if (children.length === 0) {
						childrenHost.createDiv({ cls: 'av-tree-empty', text: '(vide)' });
					}
				}
			};
		} else {
			this.renderFileNode(parent, node, project, depth);
		}
	}

	private renderFileNode(parent: HTMLElement, node: FileTreeNode, project: LinkedProject, depth: number) {
		const row = parent.createDiv({ cls: 'av-tree-node av-tree-file', attr: { style: `padding-left: ${depth * 16}px` } });
		const iconEl = row.createSpan({ cls: 'av-tree-icon' });
		setIcon(iconEl, getCategoryIcon(node.category ?? 'unknown'));
		row.createSpan({ text: node.name, cls: 'av-tree-label' });

		const rel = this.relativePath(project, node.path);
		if (!rel) return;

		const asset = this.plugin.projectManager.resolveAsset(project.id, rel);
		const embed = asset?.category === 'script'
			? formatGameScriptEmbed(project.name, rel)
			: formatGameAssetEmbed(project.name, rel);
		setupTreeNodeDrag(row, embed);

		row.onclick = async () => {
			if (asset) await openAssetViewer(this.plugin, asset);
		};

		row.oncontextmenu = (e) => {
			e.preventDefault();
			const assetCtx = this.plugin.projectManager.resolveAsset(project.id, rel);
			const embed = formatGameAssetEmbed(project.name, rel);

			const menu = new Menu();
				if (assetCtx) {
					const hasExternalApps = hasExternalOpenOptions(
						project,
						this.plugin.settings.engineLaunchers,
						this.plugin.settings.toolApps,
						assetCtx,
					);
					appendExternalAppMenuItems(
						menu,
						project,
						this.plugin.settings.engineLaunchers,
						this.plugin.settings.toolApps,
						assetCtx,
					);
					if (hasExternalApps) menu.addSeparator();

					if (assetCtx.category === 'script' && isCodeEditorConfigured(this.plugin.settings.codeEditor)) {
						menu.addItem(item => item
							.setTitle(`Ouvrir dans ${this.plugin.settings.codeEditor.name}`)
							.setIcon('code')
							.onClick(() => void launchCodeEditor(
								this.plugin.settings.codeEditor,
								assetCtx.absolutePath,
								{ projectPath: getActiveProjectPath(project) ?? undefined },
							)));
					}
				}
				menu.addItem(item => item
					.setTitle('Insérer l\'embed dans la note')
					.setIcon('document')
					.onClick(() => insertEmbedAtCursor(this.plugin.app, embed)));
				if (assetCtx?.category === 'script') {
					menu.addItem(item => item
						.setTitle('Insérer embed script')
						.setIcon('code')
						.onClick(() => insertEmbedAtCursor(
							this.plugin.app,
							formatGameScriptEmbed(project.name, rel),
						)));
				}
				menu.addItem(item => item
				.setTitle('Copier l\'embed')
				.setIcon('copy')
				.onClick(() => void navigator.clipboard.writeText(embed)));
			menu.showAtMouseEvent(e);
		};
		row.setAttr('title', 'Clic : ouvrir | Glisser : insérer dans une note | Clic droit : menu');
	}

	private relativePath(project: LinkedProject, absolutePath: string): string | null {
		return this.plugin.projectManager.relativePathForProject(project, absolutePath);
	}
}

export async function openProjectBrowser(plugin: IAssetsViewerPlugin) {
	const existing = plugin.app.workspace.getLeavesOfType(PROJECT_BROWSER_TYPE);
	if (existing.length > 0) {
		plugin.app.workspace.revealLeaf(existing[0]);
		return;
	}
	const leaf = plugin.app.workspace.getRightLeaf(false);
	if (!leaf) return;
	await leaf.setViewState({ type: PROJECT_BROWSER_TYPE, active: true });
	plugin.app.workspace.revealLeaf(leaf);
}
