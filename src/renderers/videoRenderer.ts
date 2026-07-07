import { AssetRef } from '../types';
import { fileToBlobUrlAsync, getVideoMimeType } from '../fsUtils';
import type { RenderContext } from '../renderContext';

export function renderVideo(container: HTMLElement, asset: AssetRef, ctx?: RenderContext): () => void {
	const isEmbed = ctx?.embed === true;
	const wrapper = container.createDiv({ cls: 'av-video-viewer' });
	if (isEmbed) wrapper.addClass('av-embed-inline');

	if (!isEmbed) {
		const toolbar = wrapper.createDiv({ cls: 'av-viewer-toolbar' });
		toolbar.createSpan({ text: asset.fileName, cls: 'av-viewer-filename' });
	}

	const viewport = wrapper.createDiv({ cls: 'av-video-viewport' });
	const loading = viewport.createDiv({ cls: 'av-loading', text: 'Chargement vidéo…' });
	const video = viewport.createEl('video', {
		cls: 'av-video',
		attr: {
			controls: 'true',
			preload: 'metadata',
			playsinline: 'true',
			'aria-label': asset.fileName,
		},
	});

	let url: string | null = null;
	let cancelled = false;

	void fileToBlobUrlAsync(asset.absolutePath, getVideoMimeType(asset.fileName)).then((blobUrl) => {
		if (cancelled) {
			URL.revokeObjectURL(blobUrl);
			return;
		}
		url = blobUrl;
		loading.remove();
		video.src = blobUrl;
	}).catch(() => {
		loading.setText('Erreur de chargement de la vidéo.');
	});

	video.addEventListener('dblclick', (e) => {
		e.preventDefault();
		if (!document.fullscreenEnabled) return;
		if (document.fullscreenElement) void document.exitFullscreen();
		else void viewport.requestFullscreen();
	});

	return () => {
		cancelled = true;
		video.pause();
		if (url) URL.revokeObjectURL(url);
	};
}
