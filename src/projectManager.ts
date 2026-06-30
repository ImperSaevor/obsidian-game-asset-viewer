import { join, normalize, relative, resolve } from 'path';
import { existsSync } from 'fs';
import { AssetRef, FileTreeNode, LinkedProject } from './types';
import { getAssetCategory } from './assetTypes';
import { buildFileTree, isPathInsideRoot } from './fsUtils';

export class ProjectManager {
	constructor(private projects: LinkedProject[]) {}

	setProjects(projects: LinkedProject[]) {
		this.projects = projects;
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
		if (!project || !existsSync(project.path)) return null;

		const absolutePath = resolve(normalize(join(project.path, relativePath)));
		if (!isPathInsideRoot(project.path, absolutePath)) return null;
		if (!existsSync(absolutePath)) return null;

		const fileName = absolutePath.split(/[/\\]/).pop() ?? relativePath;
		return {
			projectId,
			relativePath: relative(project.path, absolutePath).replace(/\\/g, '/'),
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

	getProjectTree(projectId: string): FileTreeNode[] {
		const project = this.getProject(projectId);
		if (!project || !existsSync(project.path)) return [];
		return buildFileTree(project.path);
	}

	validateProjectPath(path: string): { valid: boolean; message?: string } {
		if (!path.trim()) {
			return { valid: false, message: 'Le chemin ne peut pas être vide.' };
		}
		if (!existsSync(path)) {
			return { valid: false, message: 'Ce dossier n\'existe pas sur ce système.' };
		}
		return { valid: true };
	}
}

export function generateProjectId(): string {
	return `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
