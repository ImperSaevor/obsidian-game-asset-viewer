import { Notice } from 'obsidian';
import type { CodeEditorConfig } from './types';

export const DEFAULT_CODE_EDITOR_ARGUMENTS = '-g "{file}:{line}:{column}"';

export const CODE_EDITOR_PRESETS: Array<Pick<CodeEditorConfig, 'name' | 'arguments'>> = [
	{ name: 'VS Code', arguments: '-g "{file}:{line}:{column}"' },
	{ name: 'Cursor', arguments: '-g "{file}:{line}:{column}"' },
	{ name: 'Rider', arguments: '"{file}":{line}' },
	{ name: 'Visual Studio', arguments: '"{file}" /command "edit.goto {line}"' },
	{ name: 'Sublime Text', arguments: '"{file}:{line}"' },
];

export function isCodeEditorConfigured(config: CodeEditorConfig): boolean {
	return !!config.executablePath.trim();
}

function normalizeFilePath(filePath: string): string {
	try {
		const runtimeRequire = (window as Window & { require?: NodeRequire }).require;
		if (!runtimeRequire) return filePath;
		const path = runtimeRequire('path') as typeof import('path');
		return path.normalize(path.resolve(filePath));
	} catch {
		return filePath;
	}
}

/** Découpe une ligne d'arguments en respectant les guillemets. */
function parseArgv(input: string): string[] {
	const args: string[] = [];
	let current = '';
	let inQuotes = false;
	let quoteChar = '';

	for (let i = 0; i < input.length; i++) {
		const ch = input[i];
		if ((ch === '"' || ch === "'") && (!inQuotes || ch === quoteChar)) {
			if (inQuotes) {
				inQuotes = false;
				if (current) {
					args.push(current);
					current = '';
				}
			} else {
				inQuotes = true;
				quoteChar = ch;
			}
			continue;
		}
		if (!inQuotes && /\s/.test(ch)) {
			if (current) {
				args.push(current);
				current = '';
			}
			continue;
		}
		current += ch;
	}
	if (current) args.push(current);
	return args;
}

function expandTemplate(
	template: string,
	vars: { file: string; project: string; line: number; column: number },
): string {
	return template
		.replace(/\{file\}/g, vars.file)
		.replace(/\{project\}/g, vars.project)
		.replace(/\{line\}/g, String(vars.line))
		.replace(/\{column\}/g, String(vars.column));
}

function buildCodeEditorArgs(
	template: string,
	vars: { file: string; project: string; line: number; column: number },
): string[] {
	const expanded = expandTemplate(template, vars);
	return parseArgv(expanded);
}

/** Ouvre directement le fichier (sans dossier projet) pour VS Code / Cursor. */
function buildSmartArgs(
	config: CodeEditorConfig,
	vars: { file: string; project: string; line: number; column: number },
): string[] {
	const name = config.name.toLowerCase();
	const template = config.arguments?.trim() || DEFAULT_CODE_EDITOR_ARGUMENTS;

	if (
		(name.includes('vs code') || name.includes('visual studio code') || name === 'cursor')
		&& (!config.arguments || template.includes('{file}'))
	) {
		return ['-g', `${vars.file}:${vars.line}:${vars.column}`];
	}

	return buildCodeEditorArgs(template, vars);
}

export async function openInCodeEditor(
	config: CodeEditorConfig,
	filePath: string,
	opts?: { line?: number; column?: number; projectPath?: string },
): Promise<{ ok: boolean; message?: string }> {
	const exe = config.executablePath.trim();
	if (!exe) return { ok: false, message: 'Éditeur de code non configuré.' };

	const normalizedFile = normalizeFilePath(filePath);
	const vars = {
		file: normalizedFile,
		project: opts?.projectPath ? normalizeFilePath(opts.projectPath) : '',
		line: opts?.line ?? 1,
		column: opts?.column ?? 1,
	};
	const args = buildSmartArgs(config, vars);

	try {
		const runtimeRequire = (window as Window & { require?: NodeRequire }).require;
		if (!runtimeRequire) {
			return { ok: false, message: 'Ouverture externe indisponible.' };
		}
		const { spawn } = runtimeRequire('child_process') as typeof import('child_process');
		const child = spawn(exe, args, {
			detached: true,
			stdio: 'ignore',
			windowsHide: false,
			shell: false,
		});
		child.unref();
		return { ok: true };
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Échec du lancement.';
		return { ok: false, message };
	}
}

export async function launchCodeEditor(
	config: CodeEditorConfig,
	filePath: string,
	opts?: { line?: number; column?: number; projectPath?: string },
): Promise<void> {
	const label = config.name.trim() || 'Éditeur';
	const result = await openInCodeEditor(config, filePath, opts);
	if (!result.ok) {
		new Notice(result.message ?? `Impossible d'ouvrir dans ${label}.`);
	}
}

export function appendCodeEditorButton(
	host: HTMLElement,
	config: CodeEditorConfig,
	filePath: string,
	opts?: { line?: number; column?: number; projectPath?: string },
): void {
	if (!isCodeEditorConfigured(config)) return;

	const label = config.name.trim() || 'Éditeur';
	const line = opts?.line ?? 1;
	const title = opts?.line
		? `Ouvrir ${label} sur ce fichier (ligne ${line})`
		: `Ouvrir ce fichier dans ${label}`;

	const btn = host.createEl('button', {
		cls: 'av-btn av-btn-small av-btn-code',
		text: label,
		attr: { title },
	});
	btn.onclick = () => void launchCodeEditor(config, filePath, opts);
}
