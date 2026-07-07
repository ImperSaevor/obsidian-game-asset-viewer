import { Notice } from 'obsidian';
import type { Menu } from 'obsidian';
import { getExtension } from './assetTypes';
import { getActiveProjectPath } from './projectPaths';
import type {
	AssetRef,
	EngineLauncherConfig,
	EngineLaunchers,
	ExternalAppBinding,
	GameEngine,
	LinkedProject,
} from './types';

export const ENGINE_LABELS: Record<GameEngine, string> = {
	godot: 'Godot',
	unity: 'Unity',
	unreal: 'Unreal Engine',
	generic: 'Projet',
};

export const DEFAULT_ENGINE_ARGUMENTS: Record<GameEngine, string> = {
	godot: '--path "{project}" --editor "{file}"',
	unity: '-projectPath "{project}"',
	unreal: '"{project}"',
	generic: '"{file}"',
};

export function generateBindingId(): string {
	return `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const TOOL_APP_PRESETS: Array<Pick<ExternalAppBinding, 'name' | 'extensions' | 'arguments'>> = [
	{
		name: 'Blender',
		extensions: ['blend', 'fbx', 'obj', 'glb', 'gltf', 'dae', 'stl'],
	},
	{
		name: 'Audacity',
		extensions: ['wav', 'mp3', 'ogg', 'flac', 'aiff'],
	},
	{
		name: 'GIMP',
		extensions: ['xcf', 'psd', 'png', 'jpg', 'jpeg', 'webp', 'tga'],
	},
];

/** @deprecated utilisez TOOL_APP_PRESETS */
export const EXTERNAL_APP_PRESETS = TOOL_APP_PRESETS;

export function parseExtensionsInput(input: string): string[] {
	return [...new Set(
		input
			.split(/[,;\s]+/)
			.map((e) => e.trim().replace(/^\./, '').toLowerCase())
			.filter(Boolean),
	)];
}

export function formatExtensionsList(extensions: string[]): string {
	return extensions.join(', ');
}

export function getEngineLauncher(
	launchers: EngineLaunchers,
	engine: GameEngine,
): EngineLauncherConfig | null {
	const config = launchers[engine];
	if (!config?.executablePath.trim()) return null;
	return config;
}

export function findToolAppsForFile(
	bindings: ExternalAppBinding[],
	fileName: string,
): ExternalAppBinding[] {
	const ext = getExtension(fileName);
	if (!ext) return [];
	return bindings.filter(
		(b) => b.executablePath.trim() && b.extensions.some((e) => e.toLowerCase() === ext),
	);
}

/** @deprecated utilisez findToolAppsForFile */
export const findExternalAppsForFile = findToolAppsForFile;

function buildLaunchArgs(
	template: string,
	vars: { file: string; project: string },
): string[] {
	const parts: string[] = [];
	let current = '';
	let inQuotes = false;

	for (let i = 0; i < template.length; i++) {
		const ch = template[i];
		if (ch === '"') {
			inQuotes = !inQuotes;
			continue;
		}
		if (!inQuotes && /\s/.test(ch)) {
			if (current) {
				parts.push(applyLaunchVars(current, vars));
				current = '';
			}
			continue;
		}
		current += ch;
	}
	if (current) parts.push(applyLaunchVars(current, vars));
	return parts;
}

function applyLaunchVars(part: string, vars: { file: string; project: string }): string {
	return part
		.replace(/\{file\}/g, vars.file)
		.replace(/\{project\}/g, vars.project);
}

async function spawnExternal(
	exe: string,
	args: string[],
): Promise<{ ok: boolean; message?: string }> {
	try {
		const runtimeRequire = (window as Window & { require?: NodeRequire }).require;
		if (!runtimeRequire) {
			return { ok: false, message: 'Ouverture externe indisponible dans cet environnement.' };
		}

		const { spawn } = runtimeRequire('child_process') as typeof import('child_process');
		const child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false });
		child.unref();
		return { ok: true };
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Échec du lancement.';
		return { ok: false, message };
	}
}

export function resolveEngineProjectPath(engine: GameEngine, projectPath: string): string {
	if (engine !== 'unreal') return projectPath;

	try {
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		const fs = require('fs') as typeof import('fs');
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		const pathMod = require('path') as typeof import('path');
		const entries = fs.readdirSync(projectPath);
		const uproject = entries.find((e) => e.toLowerCase().endsWith('.uproject'));
		if (uproject) return pathMod.join(projectPath, uproject);
	} catch {
		// ignore
	}
	return projectPath;
}

export async function openWithEngineLauncher(
	config: EngineLauncherConfig,
	engine: GameEngine,
	project: LinkedProject,
	filePath: string,
): Promise<{ ok: boolean; message?: string }> {
	const exe = config.executablePath.trim();
	if (!exe) return { ok: false, message: 'Chemin de l\'exécutable non configuré.' };

	const projectPath = resolveEngineProjectPath(engine, getActiveProjectPath(project) ?? '');
	const template = config.arguments?.trim() || DEFAULT_ENGINE_ARGUMENTS[engine];
	const args = buildLaunchArgs(template, { file: filePath, project: projectPath });
	return spawnExternal(exe, args);
}

export async function launchEngineForAsset(
	engine: GameEngine,
	config: EngineLauncherConfig,
	project: LinkedProject,
	asset: AssetRef,
): Promise<void> {
	const label = ENGINE_LABELS[engine];
	const result = await openWithEngineLauncher(config, engine, project, asset.absolutePath);
	if (!result.ok) {
		new Notice(result.message ?? `Impossible d'ouvrir dans ${label}.`);
	}
}

export async function openWithExternalApp(
	binding: ExternalAppBinding,
	filePath: string,
	projectPath?: string,
): Promise<{ ok: boolean; message?: string }> {
	const exe = binding.executablePath.trim();
	if (!exe) return { ok: false, message: 'Chemin de l\'exécutable non configuré.' };

	const template = binding.arguments?.trim() || '"{file}"';
	const args = buildLaunchArgs(template, { file: filePath, project: projectPath ?? '' });
	return spawnExternal(exe, args);
}

export async function launchExternalAppForAsset(
	binding: ExternalAppBinding,
	asset: AssetRef,
	project?: LinkedProject,
): Promise<void> {
	const result = await openWithExternalApp(
		binding,
		asset.absolutePath,
		project ? getActiveProjectPath(project) ?? undefined : undefined,
	);
	if (!result.ok) {
		new Notice(result.message ?? `Impossible d'ouvrir avec ${binding.name}.`);
	}
}

export function appendExternalAppMenuItems(
	menu: Menu,
	project: LinkedProject | undefined,
	engineLaunchers: EngineLaunchers,
	toolApps: ExternalAppBinding[],
	asset: AssetRef,
): void {
	if (project) {
		const engineConfig = asset.category !== 'script'
			? getEngineLauncher(engineLaunchers, project.engine)
			: null;
		if (engineConfig) {
			const label = ENGINE_LABELS[project.engine];
			menu.addItem((item) => item
				.setTitle(`Ouvrir dans ${label}`)
				.setIcon('external-link')
				.onClick(() => void launchEngineForAsset(project.engine, engineConfig, project, asset)));
		}
	}

	const tools = findToolAppsForFile(toolApps, asset.fileName);
	for (const app of tools) {
		menu.addItem((item) => item
			.setTitle(`Ouvrir avec ${app.name}`)
			.setIcon('external-link')
			.onClick(() => void launchExternalAppForAsset(app, asset, project)));
	}
}

export function appendExternalAppButtons(
	host: HTMLElement,
	project: LinkedProject | undefined,
	engineLaunchers: EngineLaunchers,
	toolApps: ExternalAppBinding[],
	asset: AssetRef,
): void {
	const engineConfig = project && asset.category !== 'script'
		? getEngineLauncher(engineLaunchers, project.engine)
		: null;
	const tools = findToolAppsForFile(toolApps, asset.fileName);
	if (!engineConfig && tools.length === 0) return;

	const actions = host.createDiv({ cls: 'av-external-apps' });

	if (project && engineConfig) {
		const label = ENGINE_LABELS[project.engine];
		const btn = actions.createEl('button', {
			cls: 'av-btn av-btn-small av-btn-engine',
			text: label,
			attr: { title: `Ouvrir dans ${label} (${project.name})` },
		});
		btn.onclick = () => void launchEngineForAsset(project.engine, engineConfig, project, asset);
	}

	for (const app of tools) {
		const btn = actions.createEl('button', {
			cls: 'av-btn av-btn-small av-btn-external',
			text: app.name,
			attr: { title: `Ouvrir avec ${app.name}` },
		});
		btn.onclick = () => void launchExternalAppForAsset(app, asset, project);
	}
}

export function hasExternalOpenOptions(
	project: LinkedProject | undefined,
	engineLaunchers: EngineLaunchers,
	toolApps: ExternalAppBinding[],
	asset: AssetRef,
): boolean {
	if (project && getEngineLauncher(engineLaunchers, project.engine)) return true;
	return findToolAppsForFile(toolApps, asset.fileName).length > 0;
}

export function migrateExternalAppsSettings(
	legacy: ExternalAppBinding[] | undefined,
): { engineLaunchers: EngineLaunchers; toolApps: ExternalAppBinding[] } {
	const engineLaunchers: EngineLaunchers = {};
	const toolApps: ExternalAppBinding[] = [];

	if (!legacy?.length) {
		return { engineLaunchers, toolApps };
	}

	for (const binding of legacy) {
		const name = binding.name.trim().toLowerCase();
		if (name === 'godot') {
			engineLaunchers.godot = {
				executablePath: binding.executablePath,
				arguments: binding.arguments,
			};
			continue;
		}
		if (name.includes('unity')) {
			engineLaunchers.unity = {
				executablePath: binding.executablePath,
				arguments: binding.arguments,
			};
			continue;
		}
		if (name.includes('unreal')) {
			engineLaunchers.unreal = {
				executablePath: binding.executablePath,
				arguments: binding.arguments,
			};
			continue;
		}
		toolApps.push(binding);
	}

	return { engineLaunchers, toolApps };
}
