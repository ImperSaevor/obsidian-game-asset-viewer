import { Notice } from 'obsidian';
import { AssetRef } from '../types';
import type { CodeEditorConfig } from '../types';
import { readFileTextAsync } from '../fsUtils';
import { appendCodeEditorButton } from '../codeEditor';
import { highlightSourceLine } from '../codeHighlight';
import { formatGameAssetEmbed } from '../embedUtils';
import type { RenderContext } from '../renderContext';

export interface CodeViewOptions {
	line?: number;
	column?: number;
	projectName?: string;
	codeEditor?: CodeEditorConfig;
	projectPath?: string;
	onCopyLineEmbed?: (line: number) => void;
}

const MAX_LINES_RENDER = 2000;

export function renderCode(
	container: HTMLElement,
	asset: AssetRef,
	opts: CodeViewOptions = {},
	ctx?: RenderContext,
): () => void {
	const isEmbed = ctx?.embed === true;
	const wrapper = container.createDiv({ cls: 'av-code-viewer' });
	if (isEmbed) wrapper.addClass('av-embed-inline');

	const toolbarHost = ctx?.embed && ctx.chromeToolbarHost ? ctx.chromeToolbarHost : wrapper;
	const toolbar = toolbarHost.createDiv({
		cls: 'av-viewer-toolbar' + (ctx?.embed && !ctx.chromeToolbarHost ? ' av-embed-chrome-panel' : ''),
	});

	if (!isEmbed) {
		toolbar.createSpan({ text: asset.fileName, cls: 'av-viewer-filename' });
	}

	const lineLabel = opts.line ? `ligne ${opts.line}` : '';
	toolbar.createSpan({
		cls: 'av-viewer-info',
		text: lineLabel,
	});

	if (opts.codeEditor) {
		appendCodeEditorButton(toolbar, opts.codeEditor, asset.absolutePath, {
			line: opts.line,
			column: opts.column,
			projectPath: opts.projectPath,
		});
	}

	const viewport = wrapper.createDiv({ cls: 'av-code-viewport av-hljs' });
	const loading = viewport.createDiv({ cls: 'av-loading', text: 'Chargement du script…' });
	const pre = viewport.createEl('pre', { cls: 'av-code-pre' });
	const codeEl = pre.createEl('code', { cls: 'av-code-block' });

	let cancelled = false;

	void readFileTextAsync(asset.absolutePath).then((text) => {
		if (cancelled) return;
		loading.remove();

		const rawLines = text.replace(/\r\n/g, '\n').split('\n');
		const truncated = rawLines.length > MAX_LINES_RENDER;
		const lines = truncated ? rawLines.slice(0, MAX_LINES_RENDER) : rawLines;
		const highlightLine = opts.line && opts.line >= 1 && opts.line <= lines.length ? opts.line : undefined;

		const table = codeEl.createEl('table', { cls: 'av-code-table' });
		const tbody = table.createEl('tbody');

		for (let i = 0; i < lines.length; i++) {
			const lineNo = i + 1;
			const row = tbody.createEl('tr', {
				cls: 'av-code-line' + (lineNo === highlightLine ? ' is-highlighted' : ''),
			});

			const gutter = row.createEl('td', { cls: 'av-code-gutter' });
			const gutterBtn = gutter.createEl('button', {
				cls: 'av-code-line-btn',
				text: String(lineNo),
				attr: { type: 'button', title: 'Copier un embed vers cette ligne' },
			});

			gutterBtn.onclick = (e) => {
				e.stopPropagation();
				if (opts.projectName) {
					const embed = formatGameAssetEmbed(opts.projectName, asset.relativePath, {
						line: lineNo,
						column: 1,
					});
					void navigator.clipboard.writeText(embed);
					new Notice(`Embed copié (ligne ${lineNo}).`);
				}
				opts.onCopyLineEmbed?.(lineNo);
			};

			const content = row.createEl('td', { cls: 'av-code-text' });
			content.innerHTML = highlightSourceLine(lines[i], asset.fileName);
		}

		if (truncated) {
			codeEl.createDiv({
				cls: 'av-code-truncated',
				text: `… ${rawLines.length - MAX_LINES_RENDER} lignes supplémentaires non affichées`,
			});
		}

		if (highlightLine) {
			const highlighted = tbody.querySelector('.is-highlighted');
			if (highlighted) {
				highlighted.scrollIntoView({ block: 'center' });
			}
		}
	}).catch((err) => {
		loading.setText(err instanceof Error ? err.message : 'Erreur de lecture du fichier.');
	});

	return () => {
		cancelled = true;
	};
}
