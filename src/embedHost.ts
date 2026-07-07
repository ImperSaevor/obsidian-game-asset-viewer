const MIN_EMBED_HEIGHT = 80;
const MAX_EMBED_HEIGHT = 900;
const MIN_EMBED_WIDTH = 120;

export interface EmbedHostOptions {
	defaultHeight: number;
	initialWidth?: number;
	onResizeEnd?: (width: number, height: number) => void;
}

export function createEmbedHost(
	parent: HTMLElement,
	options: EmbedHostOptions | number,
): { host: HTMLElement; viewer: HTMLElement; chrome: HTMLElement } {
	const opts: EmbedHostOptions = typeof options === 'number'
		? { defaultHeight: options }
		: options;

	const host = parent.createDiv({ cls: 'av-embed-host' });
	host.style.setProperty('--av-embed-height', `${opts.defaultHeight}px`);
	if (opts.initialWidth) {
		host.style.setProperty('--av-embed-width', `${opts.initialWidth}px`);
	} else {
		host.style.setProperty('--av-embed-width', '100%');
	}

	const viewer = host.createDiv({ cls: 'av-embed-viewer' });
	const chrome = host.createDiv({ cls: 'av-embed-chrome' });

	const notifyResize = () => {
		opts.onResizeEnd?.(host.offsetWidth, viewer.offsetHeight);
	};

	attachResizeHandle(host, viewer, 'av-embed-resize-s', (dx, dy, startW, startH) => ({
		width: startW,
		height: Math.max(MIN_EMBED_HEIGHT, Math.min(MAX_EMBED_HEIGHT, startH + dy)),
	}), notifyResize);

	attachResizeHandle(host, viewer, 'av-embed-resize-e', (dx, dy, startW, startH) => {
		const parentW = host.parentElement?.clientWidth ?? startW;
		return {
			width: Math.max(MIN_EMBED_WIDTH, Math.min(parentW, startW + dx)),
			height: startH,
		};
	}, notifyResize);

	attachResizeHandle(host, viewer, 'av-embed-resize-se', (dx, dy, startW, startH) => {
		const parentW = host.parentElement?.clientWidth ?? startW;
		return {
			width: Math.max(MIN_EMBED_WIDTH, Math.min(parentW, startW + dx)),
			height: Math.max(MIN_EMBED_HEIGHT, Math.min(MAX_EMBED_HEIGHT, startH + dy)),
		};
	}, notifyResize);

	return { host, viewer, chrome };
}

function attachResizeHandle(
	host: HTMLElement,
	viewer: HTMLElement,
	className: string,
	compute: (dx: number, dy: number, startW: number, startH: number) => { width: number; height: number },
	onResizeEnd?: () => void,
) {
	const handle = host.createDiv({
		cls: `av-embed-resize-handle ${className}`,
		attr: { title: 'Glisser pour redimensionner' },
	});

	let startX = 0;
	let startY = 0;
	let startW = 0;
	let startH = 0;

	handle.addEventListener('mousedown', (e) => {
		e.preventDefault();
		e.stopPropagation();
		startX = e.clientX;
		startY = e.clientY;
		startW = host.offsetWidth;
		startH = viewer.offsetHeight;
		host.addClass('av-embed-resizing');

		const onMove = (ev: MouseEvent) => {
			const dx = ev.clientX - startX;
			const dy = ev.clientY - startY;
			const { width, height } = compute(dx, dy, startW, startH);
			host.style.setProperty('--av-embed-width', `${width}px`);
			host.style.setProperty('--av-embed-height', `${height}px`);
		};

		const onUp = () => {
			host.removeClass('av-embed-resizing');
			document.removeEventListener('mousemove', onMove);
			document.removeEventListener('mouseup', onUp);
			onResizeEnd?.();
		};

		document.addEventListener('mousemove', onMove);
		document.addEventListener('mouseup', onUp);
	});
}
