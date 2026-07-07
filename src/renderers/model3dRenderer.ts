import { AssetRef, Model3DViewSettings } from '../types';
import type { RenderContext } from '../renderContext';
import { initModel3DViewer } from './model3dChunk';

export function renderModel3D(
	container: HTMLElement,
	asset: AssetRef,
	viewSettings: Model3DViewSettings,
	ctx?: RenderContext,
): () => void {
	return initModel3DViewer(container, asset, viewSettings, ctx);
}
