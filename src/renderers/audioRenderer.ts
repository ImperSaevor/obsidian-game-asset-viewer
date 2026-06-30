import { AssetRef } from '../types';
import { fileToBlobUrl, getMimeType } from '../fsUtils';

export function renderAudio(container: HTMLElement, asset: AssetRef): () => void {
	const wrapper = container.createDiv({ cls: 'av-audio-viewer' });
	const toolbar = wrapper.createDiv({ cls: 'av-viewer-toolbar' });
	toolbar.createSpan({ text: asset.fileName, cls: 'av-viewer-filename' });

	const visual = wrapper.createDiv({ cls: 'av-audio-visual' });
	visual.createEl('div', { cls: 'av-audio-icon', text: '♪' });

	const audio = wrapper.createEl('audio', {
		cls: 'av-audio',
		attr: { controls: 'true', preload: 'metadata' },
	});

	const url = fileToBlobUrl(asset.absolutePath, getMimeType(asset.fileName));
	audio.src = url;

	return () => {
		audio.pause();
		URL.revokeObjectURL(url);
	};
}
