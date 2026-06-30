import { AssetRef } from '../types';
import { fileToBlobUrl, getMimeType } from '../fsUtils';

export function renderImage(container: HTMLElement, asset: AssetRef, showGrid: boolean): () => void {
	const wrapper = container.createDiv({ cls: 'av-image-viewer' });
	const toolbar = wrapper.createDiv({ cls: 'av-viewer-toolbar' });
	toolbar.createSpan({ text: `${asset.fileName}`, cls: 'av-viewer-filename' });

	const viewport = wrapper.createDiv({ cls: 'av-image-viewport' });
	const img = viewport.createEl('img', { cls: 'av-image' });
	const url = fileToBlobUrl(asset.absolutePath, getMimeType(asset.fileName));
	img.src = url;

	const info = toolbar.createSpan({ cls: 'av-viewer-info' });
	img.onload = () => {
		info.setText(`${img.naturalWidth} × ${img.naturalHeight}px`);
	};

	if (showGrid) {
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

	return () => URL.revokeObjectURL(url);
}

export function renderTexture2D(container: HTMLElement, asset: AssetRef, showGrid: boolean): () => void {
	const cleanup = renderImage(container, asset, true);
	container.querySelector('.av-image-viewer')?.addClass('av-texture-viewer');
	if (showGrid) {
		const note = container.createDiv({ cls: 'av-texture-note' });
		note.setText('Mode texture 2D — grille activée pour inspection des spritesheets');
	}
	return cleanup;
}
