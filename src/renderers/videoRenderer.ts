import { AssetRef } from '../types';
import { fileToBlobUrl, getMimeType } from '../fsUtils';

export function renderVideo(container: HTMLElement, asset: AssetRef): () => void {
	const wrapper = container.createDiv({ cls: 'av-video-viewer' });
	const toolbar = wrapper.createDiv({ cls: 'av-viewer-toolbar' });
	toolbar.createSpan({ text: asset.fileName, cls: 'av-viewer-filename' });

	const video = wrapper.createEl('video', {
		cls: 'av-video',
		attr: { controls: 'true', preload: 'metadata' },
	});

	const url = fileToBlobUrl(asset.absolutePath, getMimeType(asset.fileName));
	video.src = url;

	return () => {
		video.pause();
		URL.revokeObjectURL(url);
	};
}
