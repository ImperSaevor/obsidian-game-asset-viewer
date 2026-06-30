import { AssetCategory } from './types';

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico', 'tga', 'psd']);
const VIDEO_EXT = new Set(['mp4', 'webm', 'mov', 'avi', 'mkv', 'ogv', 'm4v']);
const AUDIO_EXT = new Set(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'opus']);
const MODEL3D_EXT = new Set(['glb', 'gltf', 'obj', 'stl', 'fbx', 'dae', 'blend']);
const TEXTURE2D_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'tga', 'dds', 'ktx', 'ktx2']);

export function getExtension(fileName: string): string {
	const dot = fileName.lastIndexOf('.');
	if (dot === -1) return '';
	return fileName.slice(dot + 1).toLowerCase();
}

export function getAssetCategory(fileName: string): AssetCategory {
	const ext = getExtension(fileName);
	if (MODEL3D_EXT.has(ext)) return 'model3d';
	if (VIDEO_EXT.has(ext)) return 'video';
	if (AUDIO_EXT.has(ext)) return 'audio';
	if (TEXTURE2D_EXT.has(ext) || IMAGE_EXT.has(ext)) {
		return ext === 'dds' || ext === 'ktx' || ext === 'ktx2' ? 'texture2d' : 'image';
	}
	return 'unknown';
}

export function isViewableAsset(fileName: string): boolean {
	return getAssetCategory(fileName) !== 'unknown';
}

export function formatCategoryLabel(category: AssetCategory): string {
	switch (category) {
		case 'image': return 'Image';
		case 'video': return 'Vidéo';
		case 'audio': return 'Audio';
		case 'model3d': return 'Modèle 3D';
		case 'texture2d': return 'Texture 2D';
		default: return 'Fichier';
	}
}

export function getCategoryIcon(category: AssetCategory): string {
	switch (category) {
		case 'image': return 'image';
		case 'video': return 'video';
		case 'audio': return 'audio-lines';
		case 'model3d': return 'box';
		case 'texture2d': return 'grid-2x2';
		default: return 'file';
	}
}
