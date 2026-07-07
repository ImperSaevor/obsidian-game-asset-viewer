import { describe, expect, it } from 'vitest';
import { migrateExternalAppsSettings, resolveEngineProjectPath } from '../src/externalApps';
import { normalizeAssetUrl } from '../src/fsUtils';
import { isPreviewableAsset, isBrowsableAsset } from '../src/assetTypes';
import {
	getActiveProjectPath,
	normalizeLinkedProject,
	validateProjectPaths,
} from '../src/projectPaths';
import type { LinkedProject } from '../src/types';

describe('externalApps', () => {
	it('migre Godot vers engineLaunchers', () => {
		const { engineLaunchers, toolApps } = migrateExternalAppsSettings([
			{ id: '1', name: 'Godot', executablePath: 'C:\\godot.exe', extensions: ['tscn'] },
			{ id: '2', name: 'Blender', executablePath: 'C:\\blender.exe', extensions: ['blend'] },
		]);
		expect(engineLaunchers.godot?.executablePath).toBe('C:\\godot.exe');
		expect(toolApps).toHaveLength(1);
		expect(toolApps[0].name).toBe('Blender');
	});
});

describe('resolveEngineProjectPath', () => {
	it('retourne le dossier pour non-unreal', () => {
		expect(resolveEngineProjectPath('godot', 'C:\\Game')).toBe('C:\\Game');
	});
});

describe('fsUtils.normalizeAssetUrl', () => {
	it('retire le préfixe file://', () => {
		expect(normalizeAssetUrl('file:///C:/tex/albedo.png')).toBe('C:/tex/albedo.png');
	});
});

describe('assetTypes', () => {
	it('blend est parcourable mais non prévisualisable', () => {
		expect(isBrowsableAsset('hero.blend')).toBe(true);
		expect(isPreviewableAsset('hero.blend')).toBe(false);
	});

	it('glb est prévisualisable', () => {
		expect(isPreviewableAsset('hero.glb')).toBe(true);
	});
});

describe('projectPaths', () => {
	it('migre path vers paths', () => {
		const project = normalizeLinkedProject({
			id: '1',
			name: 'Test',
			path: 'C:\\Game',
			engine: 'godot',
		} as LinkedProject);
		expect(project.paths).toEqual(['C:\\Game']);
	});

	it('getActiveProjectPath retourne le premier existant', () => {
		const project: LinkedProject = {
			id: '1',
			name: 'Test',
			paths: ['Z:\\missing', process.cwd()],
			engine: 'generic',
		};
		expect(getActiveProjectPath(project)).toBe(process.cwd());
	});

	it('validateProjectPaths accepte des chemins hors machine', () => {
		const result = validateProjectPaths(['Z:\\missing-only']);
		expect(result.valid).toBe(true);
		expect(result.warning).toBeTruthy();
	});
});
