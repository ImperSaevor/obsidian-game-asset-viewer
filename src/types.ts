export type GameEngine = 'godot' | 'unity' | 'unreal' | 'generic';

export type AssetCategory = 'image' | 'video' | 'audio' | 'model3d' | 'texture2d' | 'script' | 'unknown';

export interface LinkedProject {
	id: string;
	name: string;
	/** Chemins racine du projet (un par machine / lecteur). Le premier existant est utilisé. */
	paths: string[];
	/** @deprecated migré vers paths */
	path?: string;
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

export type Model3DMaterialMode = 'model' | 'base';

export interface Model3DViewSettings {
	transparentBackground: boolean;
	backgroundColor: string;
	showGrid: boolean;
	ambientIntensity: number;
	keyLightIntensity: number;
	fillLightIntensity: number;
	rimLightIntensity: number;
	autoRotate: boolean;
	exposure: number;
	materialMode: Model3DMaterialMode;
}

export interface EngineLauncherConfig {
	executablePath: string;
	/** Arguments optionnels ; {file} et {project} */
	arguments?: string;
}

export type EngineLaunchers = Partial<Record<GameEngine, EngineLauncherConfig>>;

export interface CodeEditorConfig {
	/** Libellé du bouton (ex: VS Code, Rider) */
	name: string;
	executablePath: string;
	/** {file}, {line}, {column}, {project} — défaut : --goto "{file}:{line}:{column}" */
	arguments?: string;
}

export interface ExternalAppBinding {
	id: string;
	name: string;
	executablePath: string;
	/** Extensions sans point, ex: fbx, blend */
	extensions: string[];
	/** Arguments optionnels ; {file} = chemin absolu du fichier */
	arguments?: string;
}

export interface AssetsViewerSettings {
	projects: LinkedProject[];
	defaultViewerHeight: number;
	showSpriteGrid: boolean;
	model3d: Model3DViewSettings;
	autoOpenBrowserOnLoad: boolean;
	engineLaunchers: EngineLaunchers;
	toolApps: ExternalAppBinding[];
	codeEditor: CodeEditorConfig;
	/** @deprecated migré vers toolApps et engineLaunchers */
	externalApps?: ExternalAppBinding[];
	/** @deprecated migré vers model3d.backgroundColor */
	modelBackground?: string;
}

export interface FileTreeNode {
	name: string;
	path: string;
	isDirectory: boolean;
	children?: FileTreeNode[];
	childrenLoaded?: boolean;
	category?: AssetCategory;
}
