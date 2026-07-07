import { AssetCategory } from './types';

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico', 'tga']);
const VIDEO_EXT = new Set(['mp4', 'webm', 'mov', 'avi', 'mkv', 'ogv', 'm4v']);
const AUDIO_EXT = new Set(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'opus']);
const MODEL3D_EXT = new Set(['glb', 'gltf', 'obj', 'stl', 'fbx', 'dae', 'blend']);
const PREVIEWABLE_MODEL3D_EXT = new Set(['glb', 'gltf', 'obj', 'stl', 'fbx']);
const TEXTURE2D_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'tga', 'dds', 'ktx', 'ktx2']);
const SCRIPT_EXT = new Set([
	'gd', 'gdshader', 'cs', 'cpp', 'cxx', 'cc', 'c', 'h', 'hpp', 'hxx', 'inl',
	'hlsl', 'glsl', 'cginc', 'shader', 'usf', 'ush', 'compute',
	'py', 'lua', 'js', 'ts', 'jsx', 'tsx', 'mjs', 'cjs',
	'tscn', 'tres', 'res', 'escn', 'import',
	'ini', 'cfg', 'conf', 'yaml', 'yml', 'toml', 'json', 'xml',
	'bat', 'cmd', 'sh', 'ps1', 'bat', 'vue', 'rs', 'md', 'txt',
]);

/** Formats listés dans l'arbre mais ouverts uniquement via un outil externe. */
const EXTERNAL_ONLY_EXT = new Set(['blend', 'dae', 'psd', 'dds', 'ktx', 'ktx2', 'xcf']);

export function getExtension(fileName: string): string {
	const dot = fileName.lastIndexOf('.');
	if (dot === -1) return '';
	return fileName.slice(dot + 1).toLowerCase();
}

export function isScriptAsset(fileName: string): boolean {
	return SCRIPT_EXT.has(getExtension(fileName));
}

export function isExternalOnlyAsset(fileName: string): boolean {
	return EXTERNAL_ONLY_EXT.has(getExtension(fileName));
}

export function getAssetCategory(fileName: string): AssetCategory {
	const ext = getExtension(fileName);
	if (SCRIPT_EXT.has(ext)) return 'script';
	if (MODEL3D_EXT.has(ext)) return 'model3d';
	if (VIDEO_EXT.has(ext)) return 'video';
	if (AUDIO_EXT.has(ext)) return 'audio';
	if (TEXTURE2D_EXT.has(ext) || IMAGE_EXT.has(ext)) {
		return ext === 'dds' || ext === 'ktx' || ext === 'ktx2' ? 'texture2d' : 'image';
	}
	if (EXTERNAL_ONLY_EXT.has(ext)) {
		if (['blend', 'dae'].includes(ext)) return 'model3d';
		if (['dds', 'ktx', 'ktx2'].includes(ext)) return 'texture2d';
		return 'image';
	}
	return 'unknown';
}

export function isPreviewableAsset(fileName: string): boolean {
	const ext = getExtension(fileName);
	if (EXTERNAL_ONLY_EXT.has(ext)) return false;
	const category = getAssetCategory(fileName);
	if (category === 'unknown') return false;
	if (category === 'model3d') return PREVIEWABLE_MODEL3D_EXT.has(ext);
	return true;
}

/** Visible dans le navigateur de projet (inclut les formats externe-seulement). */
export function isBrowsableAsset(fileName: string): boolean {
	return getAssetCategory(fileName) !== 'unknown';
}

/** @deprecated utilisez isBrowsableAsset */
export function isViewableAsset(fileName: string): boolean {
	return isBrowsableAsset(fileName);
}

export function getPreviewableModel3DExtensions(): string {
	return [...PREVIEWABLE_MODEL3D_EXT].join(', ');
}

export function getExternalOnlyHint(fileName: string): string | null {
	const ext = getExtension(fileName);
	switch (ext) {
		case 'blend':
		case 'dae':
			return `Format « ${ext} » non prévisualisable ici. Ouvrez-le avec Blender ou un autre outil configuré dans les paramètres.`;
		case 'psd':
		case 'xcf':
			return `Format « ${ext} » non prévisualisable dans Obsidian. Utilisez GIMP ou Photoshop.`;
		case 'dds':
		case 'ktx':
		case 'ktx2':
			return `Texture compressée « ${ext} » — prévisualisation non supportée. Configurez un outil externe si besoin.`;
		default:
			return null;
	}
}

export function getViewableExtensions(): string[] {
	const all = new Set<string>([
		...IMAGE_EXT,
		...VIDEO_EXT,
		...AUDIO_EXT,
		...MODEL3D_EXT,
		...TEXTURE2D_EXT,
		...SCRIPT_EXT,
		...EXTERNAL_ONLY_EXT,
	]);
	return [...all].sort();
}

export function getViewableAssetFilters(): Array<{ name: string; extensions: string[] }> {
	return [
		{ name: 'Assets de jeu', extensions: getViewableExtensions() },
		{ name: 'Scripts', extensions: [...SCRIPT_EXT].sort() },
		{ name: 'Tous les fichiers', extensions: ['*'] },
	];
}

export function formatCategoryLabel(category: AssetCategory): string {
	switch (category) {
		case 'image': return 'Image';
		case 'video': return 'Vidéo';
		case 'audio': return 'Audio';
		case 'model3d': return 'Modèle 3D';
		case 'texture2d': return 'Texture 2D';
		case 'script': return 'Script';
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
		case 'script': return 'code';
		default: return 'file';
	}
}
