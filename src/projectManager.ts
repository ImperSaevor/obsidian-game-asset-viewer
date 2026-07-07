import { join, normalize, relative, resolve } from 'path';
import { existsSync } from 'fs';
import { AssetRef, FileTreeNode, LinkedProject } from './types';
import { getAssetCategory } from './assetTypes';
import { buildFileTree, isPathInsideRoot, listDirectory, searchAssets } from './fsUtils';
import {
	getActiveProjectPath,
	getAllProjectPaths,
	isInsideProject,
	normalizeLinkedProject,
	normalizeLinkedProjects,
	relativeToProject,
	validateProjectPaths,
} from './projectPaths';

export class ProjectManager {
	constructor(private projects: LinkedProject[]) {}

	setProjects(projects: LinkedProject[]) {
		this.projects = normalizeLinkedProjects(projects);
	}

	getProjects(): LinkedProject[] {
		return [...this.projects];
	}

	getProject(id: string): LinkedProject | undefined {
		return this.projects.find(p => p.id === id);
	}

	getProjectByName(name: string): LinkedProject | undefined {
		return this.projects.find(p => p.name.toLowerCase() === name.toLowerCase());
	}

	resolveAsset(projectId: string, relativePath: string): AssetRef | null {
		const project = this.getProject(projectId);
		const root = project ? getActiveProjectPath(project) : null;
		if (!project || !root || !existsSync(root)) return null;

		const absolutePath = resolve(normalize(join(root, relativePath)));
		if (!isPathInsideRoot(root, absolutePath)) return null;
		if (!existsSync(absolutePath)) return null;

		const fileName = absolutePath.split(/[/\\]/).pop() ?? relativePath;
		return {
			projectId,
			relativePath: relative(root, absolutePath).replace(/\\/g, '/'),
			absolutePath,
			category: getAssetCategory(fileName),
			fileName,
		};
	}

	resolveAssetByName(projectName: string, relativePath: string): AssetRef | null {
		const project = this.getProjectByName(projectName);
		if (!project) return null;
		return this.resolveAsset(project.id, relativePath);
	}

	resolveAssetFromAbsolute(absolutePath: string): { project: LinkedProject; asset: AssetRef } | null {
		const normalized = resolve(normalize(absolutePath));
		for (const project of this.projects) {
			for (const root of getAllProjectPaths(project)) {
				if (!existsSync(root) || !isPathInsideRoot(root, normalized)) continue;
				const rel = relative(root, normalized).replace(/\\/g, '/');
				const asset = this.resolveAsset(project.id, rel);
				if (asset) return { project, asset };
			}
		}
		return null;
	}

	getProjectTree(projectId: string): FileTreeNode[] {
		const project = this.getProject(projectId);
		const root = project ? getActiveProjectPath(project) : null;
		if (!project || !root || !existsSync(root)) return [];
		return listDirectory(root);
	}

	listDirectory(projectId: string, dirPath: string): FileTreeNode[] {
		const project = this.getProject(projectId);
		if (!project || !isInsideProject(project, dirPath)) return [];
		return listDirectory(dirPath);
	}

	searchProjectAssets(projectId: string, query: string): FileTreeNode[] {
		const project = this.getProject(projectId);
		const root = project ? getActiveProjectPath(project) : null;
		if (!project || !root || !existsSync(root)) return [];
		return searchAssets(root, query);
	}

	/** Arbre complet (legacy / tests). */
	getFullProjectTree(projectId: string): FileTreeNode[] {
		const project = this.getProject(projectId);
		const root = project ? getActiveProjectPath(project) : null;
		if (!project || !root || !existsSync(root)) return [];
		return buildFileTree(root);
	}

	validateProjectPath(path: string): { valid: boolean; message?: string } {
		return validateProjectPaths([path]);
	}

	validateProjectPaths(paths: string[]): { valid: boolean; message?: string; warning?: string } {
		return validateProjectPaths(paths);
	}

	relativePathForProject(project: LinkedProject, absolutePath: string): string | null {
		return relativeToProject(project, absolutePath);
	}
}

export function generateProjectId(): string {
	return `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export { normalizeLinkedProject, normalizeLinkedProjects };
