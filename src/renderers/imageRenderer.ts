import { AssetRef } from '../types';
import { fileToBlobUrlAsync, getMimeType } from '../fsUtils';
import type { RenderContext } from '../renderContext';

export function renderImage(
	container: HTMLElement,
	asset: AssetRef,
	showGrid: boolean,
	ctx?: RenderContext,
): () => void {
	const wrapper = container.createDiv({ cls: 'av-image-viewer' });
	if (ctx?.embed) wrapper.addClass('av-embed-inline');

	const toolbarHost = ctx?.embed && ctx.chromeToolbarHost ? ctx.chromeToolbarHost : wrapper;
	const toolbar = toolbarHost.createDiv({
		cls: 'av-viewer-toolbar' + (ctx?.embed && !ctx.chromeToolbarHost ? ' av-embed-chrome-panel' : ''),
	});
	if (!ctx?.embed) {
		toolbar.createSpan({ text: `${asset.fileName}`, cls: 'av-viewer-filename' });
	}

	const viewport = wrapper.createDiv({ cls: 'av-image-viewport' });
	const loading = viewport.createDiv({ cls: 'av-loading', text: 'Chargement…' });
	const img = viewport.createEl('img', { cls: 'av-image' });

	let url: string | null = null;
	let cancelled = false;

	void fileToBlobUrlAsync(asset.absolutePath, getMimeType(asset.fileName)).then((blobUrl) => {
		if (cancelled) {
			URL.revokeObjectURL(blobUrl);
			return;
		}
		url = blobUrl;
		loading.remove();
		img.src = blobUrl;
	}).catch(() => {
		loading.setText('Erreur de chargement de l\'image.');
	});

	const info = toolbar.createSpan({ cls: 'av-viewer-info' });
	img.onload = () => {
		info.setText(`${img.naturalWidth} × ${img.naturalHeight}px`);
	};

	if (showGrid && !ctx?.embed) {
		viewport.addClass('av-image-grid');
	}

	let scale = 1;
	const zoomIn = toolbar.createEl('button', { text: '+', cls: 'av-btn' });
	const zoomOut = toolbar.createEl('button', { text: '−', cls: 'av-btn' });
	const resetBtn = toolbar.createEl('button', { text: '100%', cls: 'av-btn' });

	const applyScale = () => { img.style.transform = `scale(${scale})`; };
	zoomIn.onclick = () => { scale = Math.min(scale * 1.25, 8); applyScale(); };
	zoomOut.onclick = () => { scale = Math.max(scale / 1.25, 0.1); applyScale(); };
	resetBtn.onclick = () => { scale = 1; applyScale(); };

	return () => {
		cancelled = true;
		if (url) URL.revokeObjectURL(url);
	};
}

export function renderTexture2D(
	container: HTMLElement,
	asset: AssetRef,
	showGrid: boolean,
	ctx?: RenderContext,
): () => void {
	const cleanup = renderImage(container, asset, true, ctx);
	container.querySelector('.av-image-viewer')?.addClass('av-texture-viewer');
	if (showGrid && !ctx?.embed) {
		const note = container.createDiv({ cls: 'av-texture-note' });
		note.setText('Mode texture 2D — grille activée pour inspection des spritesheets');
	}
	return cleanup;
}
