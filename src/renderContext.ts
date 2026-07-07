export interface RenderContext {
	embed?: boolean;
	/** Barre d'outils (image, vidéo…) injectée dans le chrome embed */
	chromeToolbarHost?: HTMLElement;
	/** Contrôles 3D injectés dans le chrome embed */
	chromeControlsHost?: HTMLElement;
}