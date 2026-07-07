import hljs from 'highlight.js/lib/core';
import csharp from 'highlight.js/lib/languages/csharp';
import cpp from 'highlight.js/lib/languages/cpp';
import glsl from 'highlight.js/lib/languages/glsl';
import python from 'highlight.js/lib/languages/python';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import lua from 'highlight.js/lib/languages/lua';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import json from 'highlight.js/lib/languages/json';
import ini from 'highlight.js/lib/languages/ini';
import bash from 'highlight.js/lib/languages/bash';
import { getExtension } from './assetTypes';

hljs.registerLanguage('csharp', csharp);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('glsl', glsl);
hljs.registerLanguage('python', python);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('lua', lua);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('json', json);
hljs.registerLanguage('ini', ini);
hljs.registerLanguage('bash', bash);

hljs.registerLanguage('gdscript', (hljsLib) => ({
	name: 'GDScript',
	aliases: ['gd'],
	keywords: {
		keyword: [
			'if', 'elif', 'else', 'for', 'while', 'match', 'when', 'break', 'continue',
			'return', 'pass', 'class', 'extends', 'func', 'static', 'const', 'var',
			'enum', 'signal', 'export', 'tool', 'onready', 'remote', 'master', 'puppet',
			'remotesync', 'mastersync', 'puppetsync', 'await', 'yield', 'assert', 'breakpoint',
			'preload', 'self', 'in', 'and', 'or', 'not', 'as', 'true', 'false', 'null',
		],
		built_in: [
			'print', 'push_error', 'push_warning', 'range', 'len', 'typeof', 'is_instance_of',
		],
		literal: ['true', 'false', 'null'],
	},
	contains: [
		hljsLib.C_LINE_COMMENT_MODE,
		hljsLib.C_NUMBER_MODE,
		hljsLib.QUOTE_STRING_MODE,
		{ begin: /@\w+/ },
	],
}));

const EXT_TO_LANG: Record<string, string> = {
	gd: 'gdscript',
	gdshader: 'glsl',
	cs: 'csharp',
	cpp: 'cpp',
	cxx: 'cpp',
	cc: 'cpp',
	c: 'cpp',
	h: 'cpp',
	hpp: 'cpp',
	hxx: 'cpp',
	inl: 'cpp',
	hlsl: 'glsl',
	glsl: 'glsl',
	cginc: 'glsl',
	shader: 'glsl',
	usf: 'cpp',
	ush: 'cpp',
	compute: 'cpp',
	py: 'python',
	lua: 'lua',
	js: 'javascript',
	mjs: 'javascript',
	cjs: 'javascript',
	ts: 'typescript',
	jsx: 'javascript',
	tsx: 'typescript',
	json: 'json',
	xml: 'xml',
	tscn: 'ini',
	tres: 'ini',
	res: 'ini',
	escn: 'ini',
	import: 'ini',
	ini: 'ini',
	cfg: 'ini',
	conf: 'ini',
	yml: 'yaml',
	yaml: 'yaml',
	toml: 'ini',
	bat: 'bash',
	cmd: 'bash',
	sh: 'bash',
	ps1: 'bash',
};

export function getHighlightLanguage(fileName: string): string {
	const ext = getExtension(fileName);
	return EXT_TO_LANG[ext] ?? 'plaintext';
}

export function highlightSourceLine(line: string, fileName: string): string {
	if (!line) return ' ';

	const language = getHighlightLanguage(fileName);
	if (language === 'plaintext') {
		return escapeHtml(line);
	}

	try {
		return hljs.highlight(line, { language, ignoreIllegals: true }).value;
	} catch {
		return escapeHtml(line);
	}
}

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}
