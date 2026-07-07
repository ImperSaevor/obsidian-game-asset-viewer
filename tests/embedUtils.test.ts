import { describe, expect, it } from 'vitest';
import { parseGameAssetEmbed, formatGameAssetEmbed } from '../src/embedUtils';

describe('embedUtils', () => {
	it('parse un embed minimal', () => {
		const data = parseGameAssetEmbed('project: MonJeu\npath: assets/hero.glb');
		expect(data).toEqual({ project: 'MonJeu', path: 'assets/hero.glb' });
	});

	it('parse width et height', () => {
		const data = parseGameAssetEmbed('project: X\npath: a.png\nwidth: 400\nheight: 280');
		expect(data?.width).toBe(400);
		expect(data?.height).toBe(280);
	});

	it('formate un embed avec dimensions', () => {
		const md = formatGameAssetEmbed('Jeu', 'tex/albedo.png', { width: 320, height: 200 });
		expect(md).toContain('width: 320');
		expect(md).toContain('height: 200');
		expect(md).toContain('project: Jeu');
	});
});
