export type GameEngine = 'godot' | 'unity' | 'unreal' | 'generic';

export type AssetCategory = 'image' | 'video' | 'audio' | 'model3d' | 'texture2d' | 'unknown';

export interface LinkedProject {
	id: string;
	name: string;
	path: string;
	engine: GameEngine;
	description?: string;
}

export interface AssetRef {
	projectId: string;
	relativePath: string;
	absolutePath: string;
	category: AssetCategory;
	fileName: string;
}

export interface AssetsViewerSettings {
	projects: LinkedProject[];
	defaultViewerHeight: number;
	showSpriteGrid: boolean;
	modelBackground: string;
	autoOpenBrowserOnLoad: boolean;
}

export interface FileTreeNode {
	name: string;
	path: string;
	isDirectory: boolean;
	children?: FileTreeNode[];
	category?: AssetCategory;
}
