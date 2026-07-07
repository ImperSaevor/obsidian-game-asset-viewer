import { AssetRef } from '../types';
import { fileToBlobUrlAsync, getMimeType } from '../fsUtils';
import type { RenderContext } from '../renderContext';

export function renderAudio(container: HTMLElement, asset: AssetRef, ctx?: RenderContext): () => void {
	const wrapper = container.createDiv({ cls: 'av-audio-viewer' });
	if (ctx?.embed) wrapper.addClass('av-embed-inline');

	const toolbar = wrapper.createDiv({ cls: 'av-viewer-toolbar' });
	toolbar.createSpan({ text: asset.fileName, cls: 'av-viewer-filename' });

	const viewport = wrapper.createDiv({ cls: 'av-audio-viewport' });
	const loading = viewport.createDiv({ cls: 'av-loading', text: 'Chargement audio…' });
	const audio = viewport.createEl('audio', {
		cls: 'av-audio',
		attr: { controls: 'true', preload: 'metadata', 'aria-label': asset.fileName },
	});

	let url: string | null = null;
	let cancelled = false;

	void fileToBlobUrlAsync(asset.absolutePath, getMimeType(asset.fileName)).then((blobUrl) => {
		if (cancelled) {
			URL.revokeObjectURL(blobUrl);
			return;
		}
		url = blobUrl;
		loading.remove();
		audio.src = blobUrl;
	}).catch(() => {
		loading.setText('Erreur de chargement audio.');
	});

	return () => {
		cancelled = true;
		audio.pause();
		if (url) URL.revokeObjectURL(url);
	};
}
