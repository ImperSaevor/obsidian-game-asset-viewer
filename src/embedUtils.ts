import { App, MarkdownView, Notice } from 'obsidian';

export interface GameAssetEmbedData {
	project: string;
	path: string;
	width?: number;
	height?: number;
	line?: number;
	column?: number;
}

export function parseGameAssetEmbed(source: string): GameAssetEmbedData | null {
	const lines = source.trim().split('\n');
	const data: Record<string, string> = {};
	for (const line of lines) {
		const match = line.match(/^(\w+)\s*:\s*(.+)$/);
		if (match) data[match[1].toLowerCase()] = match[2].trim();
	}
	if (!data.project || !data.path) return null;

	const width = data.width ? parseInt(data.width, 10) : undefined;
	const height = data.height ? parseInt(data.height, 10) : undefined;
	const line = data.line ? parseInt(data.line, 10) : undefined;
	const column = data.column ? parseInt(data.column, 10) : undefined;

	return {
		project: data.project,
		path: data.path.replace(/\\/g, '/'),
		width: width && !Number.isNaN(width) ? width : undefined,
		height: height && !Number.isNaN(height) ? height : undefined,
		line: line && !Number.isNaN(line) ? line : undefined,
		column: column && !Number.isNaN(column) ? column : undefined,
	};
}

export function formatGameAssetEmbed(
	projectName: string,
	relativePath: string,
	opts?: { width?: number; height?: number; line?: number; column?: number },
): string {
	const path = relativePath.replace(/\\/g, '/');
	const lines = [`project: ${projectName}`, `path: ${path}`];
	if (opts?.line) lines.push(`line: ${opts.line}`);
	if (opts?.column) lines.push(`column: ${opts.column}`);
	if (opts?.width) lines.push(`width: ${Math.round(opts.width)}`);
	if (opts?.height) lines.push(`height: ${Math.round(opts.height)}`);
	return `\`\`\`game-asset\n${lines.join('\n')}\n\`\`\``;
}

export function formatGameScriptEmbed(
	projectName: string,
	relativePath: string,
	opts?: { width?: number; height?: number; line?: number; column?: number },
): string {
	return formatGameAssetEmbed(projectName, relativePath, opts).replace('```game-asset', '```game-script');
}

export function formatProjectFolderReference(projectName: string, relativePath: string): string {
	const path = relativePath.replace(/\\/g, '/').replace(/\/$/, '');
	return `\`${projectName}/${path}/\``;
}

export function insertEmbedAtCursor(app: App, markdown: string): boolean {
	const view = app.workspace.getActiveViewOfType(MarkdownView);
	if (!view?.editor) {
		new Notice('Ouvrez une note pour insérer l\'embed.');
		return false;
	}
	view.editor.replaceSelection(markdown);
	return true;
}

function buildEmbedBlockLines(data: GameAssetEmbedData): string[] {
	const lines = [`project: ${data.project}`, `path: ${data.path}`];
	if (data.line) lines.push(`line: ${data.line}`);
	if (data.column) lines.push(`column: ${data.column}`);
	if (data.width) lines.push(`width: ${data.width}`);
	if (data.height) lines.push(`height: ${data.height}`);
	return lines;
}

function embedBlocksMatch(blockLines: string[], data: GameAssetEmbedData): boolean {
	const parsed = parseGameAssetEmbed(blockLines.join('\n'));
	if (!parsed) return false;
	return parsed.project === data.project && parsed.path === data.path.replace(/\\/g, '/');
}

/** Met à jour width/height du bloc game-asset correspondant dans l'éditeur actif. */
export function updateGameAssetEmbedDimensions(
	app: App,
	data: GameAssetEmbedData,
	width: number,
	height: number,
): boolean {
	const view = app.workspace.getActiveViewOfType(MarkdownView);
	if (!view?.editor) return false;

	const editor = view.editor;
	const content = editor.getValue();
	const fence = /```game-asset\n([\s\S]*?)```/g;
	let match: RegExpExecArray | null;
	let updated = false;

	while ((match = fence.exec(content)) !== null) {
		const blockBody = match[1];
		const blockLines = blockBody.split('\n').filter((l) => l.trim());
		if (!embedBlocksMatch(blockLines, data)) continue;

		const next: GameAssetEmbedData = {
			...data,
			width: Math.round(width),
			height: Math.round(height),
		};
		const replacement = '```game-asset\n' + buildEmbedBlockLines(next).join('\n') + '\n```';
		const start = match.index;
		const end = start + match[0].length;
		editor.replaceRange(replacement, editor.offsetToPos(start), editor.offsetToPos(end));
		updated = true;
		break;
	}

	return updated;
}
