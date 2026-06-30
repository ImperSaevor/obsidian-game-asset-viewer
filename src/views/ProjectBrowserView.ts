import { ItemView, WorkspaceLeaf, setIcon } from 'obsidian';
import type { IAssetsViewerPlugin } from '../pluginTypes';
import { FileTreeNode, LinkedProject } from '../types';
import { getCategoryIcon } from '../assetTypes';
import { openAssetViewer } from './AssetViewerView';

export const PROJECT_BROWSER_TYPE = 'project-browser-panel';

export class ProjectBrowserView extends ItemView {
	private activeProjectId: string | null = null;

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
		title.createSpan({ text: project.path, cls: 'av-tree-project-path' });

		const tree = host.createDiv({ cls: 'av-file-tree' });
		const nodes = this.plugin.projectManager.getProjectTree(project.id);

		if (nodes.length === 0) {
			tree.createDiv({ cls: 'av-empty-state', text: 'Aucun asset visualisable trouvé dans ce projet.' });
			return;
		}

		for (const node of nodes) {
			this.renderNode(tree, node, project.id, 0);
		}
	}

	private renderNode(parent: HTMLElement, node: FileTreeNode, projectId: string, depth: number) {
		const row = parent.createDiv({ cls: 'av-tree-node', attr: { style: `padding-left: ${depth * 16}px` } });

		if (node.isDirectory) {
			row.addClass('av-tree-folder');
			const toggle = row.createSpan({ cls: 'av-tree-toggle', text: '▸' });
			const folderIcon = row.createSpan({ cls: 'av-tree-icon' });
			setIcon(folderIcon, 'folder');
			row.createSpan({ text: node.name, cls: 'av-tree-label' });

			const childrenHost = parent.createDiv({ cls: 'av-tree-children is-collapsed' });
			let expanded = false;

			row.onclick = () => {
				expanded = !expanded;
				toggle.setText(expanded ? '▾' : '▸');
				childrenHost.toggleClass('is-collapsed', !expanded);
			};

			for (const child of node.children ?? []) {
				this.renderNode(childrenHost, child, projectId, depth + 1);
			}
		} else {
			row.addClass('av-tree-file');
			const iconEl = row.createSpan({ cls: 'av-tree-icon' });
			setIcon(iconEl, getCategoryIcon(node.category ?? 'unknown'));
			row.createSpan({ text: node.name, cls: 'av-tree-label' });

			row.onclick = async () => {
				const relativePath = node.path.replace(/\\/g, '/');
				const project = this.plugin.projectManager.getProject(projectId);
				if (!project) return;
				const rel = relativePath.slice(project.path.replace(/\\/g, '/').length).replace(/^\//, '');
				const asset = this.plugin.projectManager.resolveAsset(projectId, rel);
				if (asset) await openAssetViewer(this.plugin, asset);
			};

			row.oncontextmenu = (e) => {
				e.preventDefault();
				const project = this.plugin.projectManager.getProject(projectId);
				if (!project) return;
				const rel = node.path.replace(/\\/g, '/').slice(project.path.replace(/\\/g, '/').length).replace(/^\//, '');
				const embed = '```game-asset\nproject: ' + project.name + '\npath: ' + rel + '\n```';
				navigator.clipboard.writeText(embed);
			};
			row.setAttr('title', 'Clic : ouvrir | Clic droit : copier l\'embed markdown');
		}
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
