import { ItemView, WorkspaceLeaf } from 'obsidian';
import type { IAssetsViewerPlugin } from '../pluginTypes';
import { AssetRef } from '../types';
import { appendCodeEditorButton } from '../codeEditor';
import { getExternalOnlyHint, formatCategoryLabel, isPreviewableAsset } from '../assetTypes';
import { appendExternalAppButtons } from '../externalApps';
import { getActiveProjectPath } from '../projectPaths';
import { renderImage, renderTexture2D } from '../renderers/imageRenderer';
import { renderVideo } from '../renderers/videoRenderer';
import { renderAudio } from '../renderers/audioRenderer';
import { renderModel3D } from '../renderers/model3dRenderer';
import { renderCode } from '../renderers/codeRenderer';

export const ASSET_VIEWER_TYPE = 'assets-viewer-panel';

export interface AssetViewOptions {
	line?: number;
	column?: number;
}

export class AssetViewerView extends ItemView {
	asset: AssetRef | null = null;
	private viewOptions: AssetViewOptions = {};
	private cleanup: (() => void) | null = null;

	constructor(leaf: WorkspaceLeaf, private plugin: IAssetsViewerPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return ASSET_VIEWER_TYPE;
	}

	getDisplayText(): string {
		return this.asset ? `Asset: ${this.asset.fileName}` : 'Asset Viewer';
	}

	getIcon(): string {
		return 'eye';
	}

	async setAsset(asset: AssetRef, options?: AssetViewOptions) {
		this.asset = asset;
		this.viewOptions = options ?? {};
		this.render();
	}

	async onOpen() {
		this.render();
	}

	async onClose() {
		this.disposeRenderer();
	}

	private disposeRenderer() {
		if (this.cleanup) {
			this.cleanup();
			this.cleanup = null;
		}
	}

	private render() {
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		container.addClass('av-asset-view');

		if (!this.asset) {
			container.createDiv({
				cls: 'av-empty-state',
				text: 'Sélectionnez un asset dans le navigateur de projet.',
			});
			return;
		}

		this.disposeRenderer();

		const project = this.plugin.projectManager.getProject(this.asset.projectId);
		const header = container.createDiv({ cls: 'av-asset-header' });
		header.createEl('h3', { text: this.asset.fileName });
		header.createSpan({
			cls: 'av-asset-badge',
			text: formatCategoryLabel(this.asset.category),
		});
		const pathText = this.viewOptions.line
			? `${this.asset.relativePath}:${this.viewOptions.line}`
			: this.asset.relativePath;
		header.createSpan({
			cls: 'av-asset-path',
			text: pathText,
		});

		appendExternalAppButtons(
			header,
			project,
			this.plugin.settings.engineLaunchers,
			this.plugin.settings.toolApps,
			this.asset,
		);
		const actionHost = header.querySelector('.av-external-apps') ?? header;
		appendCodeEditorButton(actionHost as HTMLElement, this.plugin.settings.codeEditor, this.asset.absolutePath, {
			line: this.viewOptions.line,
			column: this.viewOptions.column,
			projectPath: project ? getActiveProjectPath(project) ?? undefined : undefined,
		});

		const viewerHost = container.createDiv({ cls: 'av-viewer-host' });

		if (!isPreviewableAsset(this.asset.fileName)) {
			const hint = getExternalOnlyHint(this.asset.fileName)
				?? 'Prévisualisation non disponible pour ce format.';
			viewerHost.createDiv({ cls: 'av-unsupported', text: hint });
			return;
		}

		switch (this.asset.category) {
			case 'image':
				this.cleanup = renderImage(viewerHost, this.asset, false);
				break;
			case 'texture2d':
				this.cleanup = renderTexture2D(viewerHost, this.asset, this.plugin.settings.showSpriteGrid);
				break;
			case 'video':
				this.cleanup = renderVideo(viewerHost, this.asset);
				break;
			case 'audio':
				this.cleanup = renderAudio(viewerHost, this.asset);
				break;
			case 'model3d':
				this.cleanup = renderModel3D(viewerHost, this.asset, this.plugin.settings.model3d);
				break;
			case 'script':
				this.cleanup = renderCode(viewerHost, this.asset, {
					line: this.viewOptions.line,
					column: this.viewOptions.column,
					projectName: project?.name,
					codeEditor: this.plugin.settings.codeEditor,
					projectPath: project ? getActiveProjectPath(project) ?? undefined : undefined,
				});
				break;
			default:
				viewerHost.createDiv({
					cls: 'av-unsupported',
					text: 'Type de fichier non pris en charge pour la prévisualisation.',
				});
		}
	}
}

export async function openAssetViewer(
	plugin: IAssetsViewerPlugin,
	asset: AssetRef,
	options?: AssetViewOptions,
) {
	plugin.lastViewedAsset = asset;
	plugin.lastViewOptions = options ?? {};
	const leaf = plugin.app.workspace.getLeaf('tab');
	await leaf.setViewState({ type: ASSET_VIEWER_TYPE, active: true });
	const view = leaf.view as AssetViewerView;
	await view.setAsset(asset, options);
	plugin.app.workspace.revealLeaf(leaf);
}
