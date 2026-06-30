import { readdirSync, statSync, existsSync } from 'fs';
import { join, normalize, resolve } from 'path';
import { FileTreeNode } from './types';
import { getAssetCategory, isViewableAsset } from './assetTypes';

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

export function fileToBlobUrl(absolutePath: string, mimeType: string): string {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const fs = require('fs') as typeof import('fs');
	const buffer = fs.readFileSync(absolutePath);
	const blob = new Blob([buffer], { type: mimeType });
	return URL.createObjectURL(blob);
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
			} else if (isViewableAsset(name)) {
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

export function getModelDirectory(absolutePath: string): string {
	const normalized = absolutePath.replace(/\\/g, '/');
	const lastSlash = normalized.lastIndexOf('/');
	return lastSlash >= 0 ? normalized.slice(0, lastSlash + 1) : '';
}

export function resolveTexturePath(modelDir: string, url: string): string | null {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	const pathMod = require('path') as typeof import('path');
	const cleaned = url.replace(/^\.\//, '').replace(/\\/g, '/');
	const resolved = pathMod.isAbsolute(url)
		? pathMod.normalize(url)
		: pathMod.join(modelDir, cleaned);
	if (existsSync(resolved)) return resolved;
	return null;
}

export function getMimeType(fileName: string): string {
	const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
	const map: Record<string, string> = {
		png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
		webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', tga: 'image/tga',
		mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg',
		mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
		glb: 'model/gltf-binary', gltf: 'model/gltf+json',
	};
	return map[ext] ?? 'application/octet-stream';
}
