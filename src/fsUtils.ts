import { readdirSync, statSync, existsSync } from 'fs';
import { join, normalize, resolve } from 'path';
import { FileTreeNode } from './types';
import { getAssetCategory, isBrowsableAsset } from './assetTypes';

const IGNORED_DIRS = new Set([
	'.git', '.svn', 'node_modules', '.godot', '.import',
	'Library', 'Temp', 'obj', 'bin', 'Build', 'DerivedDataCache',
	'.obsidian', '__pycache__', '.vs', '.idea',
]);

export function isPathInsideRoot(root: string, target: string): boolean {
	const resolvedRoot = resolve(normalize(root));
	const resolvedTarget = resolve(normalize(target));
	return resolvedTarget === resolvedRoot || resolvedTarget.startsWith(resolvedRoot + '\\') || resolvedTarget.startsWith(resolvedRoot + '/');
}

export function readFileBuffer(absolutePath: string): ArrayBuffer {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require('fs') as typeof import('fs');
	const buffer = fs.readFileSync(absolutePath);
	return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

export function readFileUint8Array(absolutePath: string): Uint8Array {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require('fs') as typeof import('fs');
	const buffer = fs.readFileSync(absolutePath) as Buffer;
	return new Uint8Array(buffer);
}

export async function readFileTextAsync(absolutePath: string, maxBytes = 512_000): Promise<string> {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require('fs').promises as typeof import('fs').promises;
	const stat = await fs.stat(absolutePath);
	if (stat.size > maxBytes) {
		throw new Error(`Fichier trop volumineux (${Math.round(stat.size / 1024)} Ko, max ${Math.round(maxBytes / 1024)} Ko).`);
	}
	const buffer = await fs.readFile(absolutePath);
	return buffer.toString('utf8');
}

/** Blob URL locale — lecture asynchrone (évite de bloquer l'UI sur gros fichiers). */
export async function fileToBlobUrlAsync(absolutePath: string, mimeType: string): Promise<string> {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require('fs').promises as typeof import('fs').promises;
	const buffer = await fs.readFile(absolutePath);
	const blob = new Blob([buffer], { type: mimeType });
	return URL.createObjectURL(blob);
}

/** Blob URL locale — Buffer Node direct (compatible audio/vidéo dans Electron/Obsidian). */
export function fileToBlobUrl(absolutePath: string, mimeType: string): string {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require('fs') as typeof import('fs');
	const buffer = fs.readFileSync(absolutePath);
	const blob = new Blob([buffer], { type: mimeType });
	return URL.createObjectURL(blob);
}

/** Alias conservé pour les appels existants. */
export function fileToMediaUrl(absolutePath: string, mimeType: string): string {
	return fileToBlobUrl(absolutePath, mimeType);
}

export function buildFileTree(rootPath: string, maxDepth = 6): FileTreeNode[] {
	if (!existsSync(rootPath)) return [];

	const walk = (dirPath: string, depth: number): FileTreeNode[] => {
		if (depth > maxDepth) return [];
		let entries: string[];
		try {
			entries = readdirSync(dirPath);
		} catch {
			return [];
		}

		const nodes: FileTreeNode[] = [];
		for (const name of entries.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))) {
			if (name.startsWith('.')) continue;
			const fullPath = join(dirPath, name);
			let stat;
			try {
				stat = statSync(fullPath);
			} catch {
				continue;
			}

			if (stat.isDirectory()) {
				if (IGNORED_DIRS.has(name)) continue;
				nodes.push({
					name,
					path: fullPath,
					isDirectory: true,
					children: walk(fullPath, depth + 1),
				});
			} else if (isBrowsableAsset(name)) {
				nodes.push({
					name,
					path: fullPath,
					isDirectory: false,
					category: getAssetCategory(name),
				});
			}
		}

		return nodes.sort((a, b) => {
			if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
			return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
		});
	};

	return walk(rootPath, 0);
}

/** Liste un seul niveau de répertoire (chargement paresseux de l'arbre). */
export function listDirectory(dirPath: string): FileTreeNode[] {
	if (!existsSync(dirPath)) return [];

	let entries: string[];
	try {
		entries = readdirSync(dirPath);
	} catch {
		return [];
	}

	const nodes: FileTreeNode[] = [];
	for (const name of entries.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))) {
		if (name.startsWith('.')) continue;
		const fullPath = join(dirPath, name);
		let stat;
		try {
			stat = statSync(fullPath);
		} catch {
			continue;
		}

		if (stat.isDirectory()) {
			if (IGNORED_DIRS.has(name)) continue;
			nodes.push({
				name,
				path: fullPath,
				isDirectory: true,
				children: [],
				childrenLoaded: false,
			});
		} else if (isBrowsableAsset(name)) {
			nodes.push({
				name,
				path: fullPath,
				isDirectory: false,
				category: getAssetCategory(name),
			});
		}
	}

	return nodes.sort((a, b) => {
		if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
		return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
	});
}

/** Recherche récursive d'assets par nom (profondeur limitée). */
export function searchAssets(rootPath: string, query: string, maxDepth = 8): FileTreeNode[] {
	const q = query.trim().toLowerCase();
	if (!q || !existsSync(rootPath)) return [];

	const results: FileTreeNode[] = [];

	const walk = (dirPath: string, depth: number) => {
		if (depth > maxDepth) return;
		let entries: string[];
		try {
			entries = readdirSync(dirPath);
		} catch {
			return;
		}

		for (const name of entries) {
			if (name.startsWith('.')) continue;
			const fullPath = join(dirPath, name);
			let stat;
			try {
				stat = statSync(fullPath);
			} catch {
				continue;
			}

			if (stat.isDirectory()) {
				if (IGNORED_DIRS.has(name)) continue;
				walk(fullPath, depth + 1);
			} else if (isBrowsableAsset(name) && name.toLowerCase().includes(q)) {
				results.push({
					name,
					path: fullPath,
					isDirectory: false,
					category: getAssetCategory(name),
				});
			}
		}
	};

	walk(rootPath, 0);
	return results.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export function getModelDirectory(absolutePath: string): string {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const pathMod = require('path') as typeof import('path');
	return pathMod.dirname(absolutePath);
}

/** Retire file:// et normalise un chemin issu d'un loader 3D. */
export function normalizeAssetUrl(url: string): string {
	let cleaned = decodeURIComponent(url.trim());
	if (/^file:\/\//i.test(cleaned)) {
		cleaned = cleaned.replace(/^file:\/\//i, '');
		if (/^\/[a-zA-Z]:/.test(cleaned)) cleaned = cleaned.slice(1);
	}
	return cleaned.replace(/\\/g, '/');
}

export function resolveTexturePath(modelDir: string, url: string): string | null {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const pathMod = require('path') as typeof import('path');
	const modelDirNative = pathMod.normalize(modelDir);
	const normalized = normalizeAssetUrl(url);

	if (!normalized || normalized.startsWith('blob:') || normalized.startsWith('data:')) {
		return null;
	}

	const candidates: string[] = [];

	if (pathMod.isAbsolute(normalized) || /^[a-zA-Z]:[/\\]/.test(normalized)) {
		candidates.push(pathMod.normalize(normalized));
	}

	const relative = normalized.replace(/^\.\//, '');
	candidates.push(pathMod.join(modelDirNative, relative));
	candidates.push(pathMod.join(modelDirNative, pathMod.basename(relative)));

	for (const candidate of candidates) {
		if (existsSync(candidate)) return candidate;
	}

	return null;
}

export function getMimeType(fileName: string): string {
	const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
	const map: Record<string, string> = {
		png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
		webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', tga: 'image/tga',
		mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg',
		avi: 'video/x-msvideo', mkv: 'video/x-matroska', m4v: 'video/mp4',
		mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
		glb: 'model/gltf-binary', gltf: 'model/gltf+json',
	};
	return map[ext] ?? 'application/octet-stream';
}

export function getVideoMimeType(fileName: string): string {
	const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
	switch (ext) {
		case 'mp4':
		case 'm4v':
			return 'video/mp4';
		case 'webm':
			return 'video/webm';
		case 'ogv':
			return 'video/ogg';
		case 'mov':
			return 'video/quicktime';
		case 'avi':
			return 'video/x-msvideo';
		case 'mkv':
			return 'video/x-matroska';
		default:
			return getMimeType(fileName);
	}
}
