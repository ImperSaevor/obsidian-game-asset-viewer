import type { IAssetsViewerPlugin } from './pluginTypes';
import { openAssetViewer } from './views/AssetViewerView';
import { renderImage, renderTexture2D } from './renderers/imageRenderer';
import { renderVideo } from './renderers/videoRenderer';
import { renderAudio } from './renderers/audioRenderer';
import { renderModel3D } from './renderers/model3dRenderer';
import { renderCode } from './renderers/codeRenderer';
import { createEmbedHost } from './embedHost';
import { appendExternalAppButtons } from './externalApps';
import { appendCodeEditorButton } from './codeEditor';
import { getExternalOnlyHint, isPreviewableAsset } from './assetTypes';
import { parseGameAssetEmbed, updateGameAssetEmbedDimensions } from './embedUtils';
import { getActiveProjectPath } from './projectPaths';

function renderAssetEmbed(
	plugin: IAssetsViewerPlugin,
	viewer: HTMLElement,
	asset: ReturnType<IAssetsViewerPlugin['projectManager']['resolveAssetByName']>,
	parsed: ReturnType<typeof parseGameAssetEmbed>,
	chromeToolbar: HTMLElement,
	chromeControls: HTMLElement,
): (() => void) | null {
	if (!asset || !parsed) return null;

	const project = plugin.projectManager.getProject(asset.projectId);
	const embedCtx = {
		embed: true,
		chromeToolbarHost: chromeToolbar,
		chromeControlsHost: chromeControls,
	};

	if (!isPreviewableAsset(asset.fileName)) {
		viewer.createDiv({
			cls: 'av-unsupported av-embed-unsupported',
			text: getExternalOnlyHint(asset.fileName) ?? 'Prévisualisation non disponible.',
		});
		return null;
	}

	switch (asset.category) {
		case 'image':
			return renderImage(viewer, asset, false, embedCtx);
		case 'texture2d':
			return renderTexture2D(viewer, asset, plugin.settings.showSpriteGrid, embedCtx);
		case 'video':
			return renderVideo(viewer, asset, embedCtx);
		case 'audio':
			return renderAudio(viewer, asset, embedCtx);
		case 'model3d':
			return renderModel3D(viewer, asset, {
				...plugin.settings.model3d,
				transparentBackground: true,
			}, embedCtx);
		case 'script':
			return renderCode(viewer, asset, {
				line: parsed.line,
				column: parsed.column,
				projectName: parsed.project,
				codeEditor: plugin.settings.codeEditor,
				projectPath: project ? getActiveProjectPath(project) ?? undefined : undefined,
			}, embedCtx);
		default:
			viewer.createDiv({ text: 'Type non supporté pour l\'embed.' });
			return null;
	}
}

function mountEmbedBlock(
	plugin: IAssetsViewerPlugin,
	el: HTMLElement,
	source: string,
	blockType: 'game-asset' | 'game-script',
) {
	const parsed = parseGameAssetEmbed(source);
	el.addClass('av-embed-block');

	if (!parsed) {
		el.createDiv({
			cls: 'av-embed-error',
			text: `Embed invalide. Utilisez : project: Nom / path: chemin/script.gd${blockType === 'game-script' ? ' / line: 42' : ''}`,
		});
		return;
	}

	const asset = plugin.projectManager.resolveAssetByName(parsed.project, parsed.path);
	if (!asset) {
		el.createDiv({
			cls: 'av-embed-error',
			text: `Asset introuvable : ${parsed.project} / ${parsed.path}`,
		});
		return;
	}

	const defaultHeight = asset.category === 'script'
		? (parsed.height ?? 360)
		: (parsed.height ?? plugin.settings.defaultViewerHeight);

	const { host, viewer, chrome } = createEmbedHost(el, {
		defaultHeight,
		initialWidth: parsed.width,
		onResizeEnd: (width, height) => {
			updateGameAssetEmbedDimensions(plugin.app, parsed, width, height);
		},
	});

	if (asset.category === 'video' || asset.category === 'model3d' || asset.category === 'script') {
		host.addClass(`av-embed-host--${asset.category}`);
	} else {
		host.addClass('av-embed-fit');
	}

	const project = plugin.projectManager.getProject(asset.projectId);
	const header = chrome.createDiv({ cls: 'av-embed-header' });
	const title = asset.category === 'script' && parsed.line
		? `${asset.fileName}:${parsed.line}`
		: asset.fileName;
	header.createSpan({ text: title, cls: 'av-embed-title' });
	const headerActions = header.createDiv({ cls: 'av-embed-header-actions' });
	appendExternalAppButtons(
		headerActions,
		project,
		plugin.settings.engineLaunchers,
		plugin.settings.toolApps,
		asset,
	);
	appendCodeEditorButton(headerActions, plugin.settings.codeEditor, asset.absolutePath, {
		line: parsed.line,
		column: parsed.column,
		projectPath: project ? getActiveProjectPath(project) ?? undefined : undefined,
	});
	const openBtn = headerActions.createEl('button', { text: 'Ouvrir', cls: 'av-btn av-btn-small' });
	openBtn.onclick = () => void openAssetViewer(plugin, asset, {
		line: parsed.line,
		column: parsed.column,
	});

	const chromeToolbar = chrome.createDiv({ cls: 'av-embed-chrome-toolbar' });
	const chromeControls = chrome.createDiv({ cls: 'av-embed-chrome-controls' });

	const cleanup = renderAssetEmbed(plugin, viewer, asset, parsed, chromeToolbar, chromeControls);
	plugin.register(() => cleanup?.());
}

export function registerEmbedProcessor(plugin: IAssetsViewerPlugin) {
	plugin.registerMarkdownCodeBlockProcessor('game-asset', (source, el) => {
		mountEmbedBlock(plugin, el, source, 'game-asset');
	});

	plugin.registerMarkdownCodeBlockProcessor('game-script', (source, el) => {
		mountEmbedBlock(plugin, el, source, 'game-script');
	});
}
