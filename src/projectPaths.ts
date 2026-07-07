import { existsSync } from 'fs';
import { LinkedProject } from './types';
import { isPathInsideRoot } from './fsUtils';

/** Normalise paths[] et migre l'ancien champ path. */
export function normalizeLinkedProject(project: LinkedProject): LinkedProject {
	const paths = [...(project.paths ?? [])];
	if (project.path?.trim() && !paths.includes(project.path.trim())) {
		paths.unshift(project.path.trim());
	}
	return {
		...project,
		paths: paths.map((p) => p.trim()).filter(Boolean),
	};
}

export function normalizeLinkedProjects(projects: LinkedProject[]): LinkedProject[] {
	return projects.map(normalizeLinkedProject);
}

export function getAllProjectPaths(project: LinkedProject): string[] {
	return normalizeLinkedProject(project).paths;
}

/** Premier chemin existant sur cette machine, sinon le premier configuré. */
export function getActiveProjectPath(project: LinkedProject): string | null {
	const paths = getAllProjectPaths(project);
	for (const p of paths) {
		if (existsSync(p)) return p;
	}
	return paths[0] ?? null;
}

export function isProjectAvailableOnMachine(project: LinkedProject): boolean {
	return getAllProjectPaths(project).some((p) => existsSync(p));
}

export function findProjectRootForAbsolute(project: LinkedProject, absolutePath: string): string | null {
	const normalized = absolutePath.replace(/\\/g, '/');
	for (const root of getAllProjectPaths(project)) {
		const rootNorm = root.replace(/\\/g, '/');
		if (isPathInsideRoot(root, absolutePath) || normalized.startsWith(rootNorm.replace(/\/$/, '') + '/')) {
			if (existsSync(root)) return root;
		}
	}
	return getActiveProjectPath(project);
}

export function relativeToProject(project: LinkedProject, absolutePath: string): string | null {
	const root = findProjectRootForAbsolute(project, absolutePath);
	if (!root) return null;
	return absolutePath.replace(/\\/g, '/').slice(root.replace(/\\/g, '/').length).replace(/^\//, '');
}

export function isInsideProject(project: LinkedProject, targetPath: string): boolean {
	return getAllProjectPaths(project).some((root) => isPathInsideRoot(root, targetPath));
}

export function validateProjectPaths(paths: string[]): { valid: boolean; message?: string; warning?: string } {
	const trimmed = paths.map((p) => p.trim()).filter(Boolean);
	if (trimmed.length === 0) {
		return { valid: false, message: 'Au moins un chemin de dossier est requis.' };
	}
	if (!trimmed.some((p) => existsSync(p))) {
		return {
			valid: true,
			warning: 'Aucun chemin accessible sur ce PC — normal si vous configurez un autre ordinateur.',
		};
	}
	return { valid: true };
}

export function formatProjectPathSummary(project: LinkedProject): string {
	const paths = getAllProjectPaths(project);
	const active = getActiveProjectPath(project);
	if (paths.length <= 1) return active ?? paths[0] ?? '(aucun chemin)';
	if (active) {
		const others = paths.length - 1;
		return `${active} (+${others} autre${others > 1 ? 's' : ''})`;
	}
	return `${paths.length} chemins (aucun accessible sur ce PC)`;
}
