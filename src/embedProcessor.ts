import type { IAssetsViewerPlugin } from './pluginTypes';
import { openAssetViewer } from './views/AssetViewerView';
import { renderImage, renderTexture2D } from './renderers/imageRenderer';
import { renderVideo } from './renderers/videoRenderer';
import { renderAudio } from './renderers/audioRenderer';
import { renderModel3D } from './renderers/model3dRenderer';

function parseEmbedSource(source: string): { project: string; path: string } | null {
	const lines = source.trim().split('\n');
	const data: Record<string, string> = {};
	for (const line of lines) {
		const match = line.match(/^(\w+)\s*:\s*(.+)$/);
		if (match) data[match[1].toLowerCase()] = match[2].trim();
	}
	if (!data.project || !data.path) return null;
	return { project: data.project, path: data.path };
}

export function registerEmbedProcessor(plugin: IAssetsViewerPlugin) {
	plugin.registerMarkdownCodeBlockProcessor('game-asset', (source: string, el: HTMLElement) => {
		const parsed = parseEmbedSource(source);
		el.addClass('av-embed-block');

		if (!parsed) {
			el.createDiv({
				cls: 'av-embed-error',
				text: 'Embed invalide. Utilisez : project: NomDuProjet / path: chemin/vers/fichier',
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

		const host = el.createDiv({ cls: 'av-embed-host' });
		host.style.minHeight = `${plugin.settings.defaultViewerHeight}px`;

		const header = host.createDiv({ cls: 'av-embed-header' });
		header.createSpan({ text: asset.fileName, cls: 'av-embed-title' });
		const openBtn = header.createEl('button', { text: 'Ouvrir', cls: 'av-btn av-btn-small' });
		openBtn.onclick = () => void openAssetViewer(plugin, asset);

		const viewer = host.createDiv({ cls: 'av-embed-viewer' });
		let cleanup: (() => void) | null = null;

		switch (asset.category) {
			case 'image':
				cleanup = renderImage(viewer, asset, false);
				break;
			case 'texture2d':
				cleanup = renderTexture2D(viewer, asset, plugin.settings.showSpriteGrid);
				break;
			case 'video':
				cleanup = renderVideo(viewer, asset);
				break;
			case 'audio':
				cleanup = renderAudio(viewer, asset);
				break;
			case 'model3d':
				cleanup = renderModel3D(viewer, asset, plugin.settings.modelBackground);
				break;
			default:
				viewer.createDiv({ text: 'Type non supporté pour l\'embed.' });
		}

		plugin.register(() => cleanup?.());
	});
}
