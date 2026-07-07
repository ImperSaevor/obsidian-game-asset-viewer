import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { AssetRef, Model3DMaterialMode, Model3DViewSettings } from '../types';
import { getExtension } from '../assetTypes';
import { readFileBuffer, getModelDirectory, fileToBlobUrl, getMimeType, resolveTexturePath } from '../fsUtils';
import type { RenderContext } from '../renderContext';

const SUPPORTED_3D = 'GLB, GLTF, OBJ, STL, FBX';

const TRANSPARENT_PIXEL =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const MATERIAL_TEXTURE_KEYS = [
	'map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap',
	'aoMap', 'bumpMap', 'displacementMap', 'alphaMap', 'lightMap',
] as const;

interface LightingRig {
	ambient: THREE.AmbientLight;
	hemisphere: THREE.HemisphereLight;
	key: THREE.DirectionalLight;
	fill: THREE.DirectionalLight;
	rim: THREE.DirectionalLight;
}

function createLocalAssetLoadingManager(modelDir: string): {
	manager: THREE.LoadingManager;
	revokeAll: () => void;
} {
	const blobUrls: string[] = [];
	const manager = new THREE.LoadingManager();

	manager.setURLModifier((url: string) => {
		if (url.startsWith('blob:') || url.startsWith('data:') || /^https?:/i.test(url)) {
			return url;
		}
		const resolved = resolveTexturePath(modelDir, url);
		if (resolved) {
			const blobUrl = fileToBlobUrl(resolved, getMimeType(resolved));
			blobUrls.push(blobUrl);
			return blobUrl;
		}
		// Évite les erreurs « Not allowed to load local resource: file:// »
		return TRANSPARENT_PIXEL;
	});

	return {
		manager,
		revokeAll: () => {
			for (const url of blobUrls) URL.revokeObjectURL(url);
			blobUrls.length = 0;
		},
	};
}

function getTexturePathHint(texture: THREE.Texture): string | null {
	if (texture.name) return texture.name;
	const img = texture.image as HTMLImageElement | undefined;
	if (img?.src) return img.src;
	return null;
}

function relinkMaterialTextures(
	material: THREE.Material,
	modelDir: string,
	blobUrls: string[],
) {
	const record = material as unknown as Record<string, THREE.Texture | undefined>;
	for (const key of MATERIAL_TEXTURE_KEYS) {
		const tex = record[key];
		if (!tex) continue;

		const hint = getTexturePathHint(tex);
		if (!hint || hint.startsWith('blob:') || hint.startsWith('data:')) continue;

		const resolved = resolveTexturePath(modelDir, hint);
		if (!resolved) continue;

		const blobUrl = fileToBlobUrl(resolved, getMimeType(resolved));
		blobUrls.push(blobUrl);
		const loaded = new THREE.TextureLoader().load(blobUrl);
		loaded.colorSpace = THREE.SRGBColorSpace;
		loaded.wrapS = tex.wrapS;
		loaded.wrapT = tex.wrapT;
		loaded.flipY = tex.flipY;
		loaded.repeat.copy(tex.repeat);
		loaded.offset.copy(tex.offset);
		record[key] = loaded;
		tex.dispose();
	}
	material.needsUpdate = true;
}

function relinkObjectTextures(root: THREE.Object3D, modelDir: string, blobUrls: string[]) {
	root.traverse((child) => {
		if (!(child instanceof THREE.Mesh)) return;
		const mats = Array.isArray(child.material) ? child.material : [child.material];
		for (const mat of mats) {
			if (mat) relinkMaterialTextures(mat, modelDir, blobUrls);
		}
	});
}

function computeVertexCentroid(object: THREE.Object3D): THREE.Vector3 {
	object.updateMatrixWorld(true);
	const sum = new THREE.Vector3();
	const vertex = new THREE.Vector3();
	let count = 0;

	object.traverse((child) => {
		if (!(child instanceof THREE.Mesh)) return;
		const pos = child.geometry?.attributes?.position;
		if (!pos) return;
		for (let i = 0; i < pos.count; i++) {
			vertex.fromBufferAttribute(pos, i);
			vertex.applyMatrix4(child.matrixWorld);
			sum.add(vertex);
			count++;
		}
	});

	if (count === 0) {
		return new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3());
	}
	return sum.divideScalar(count);
}

function centerModelOnVertexCentroid(object: THREE.Object3D): THREE.Vector3 {
	object.updateMatrixWorld(true);
	const centroid = computeVertexCentroid(object);
	object.position.sub(centroid);
	object.updateMatrixWorld(true);
	return centroid;
}

function toLoaderResourcePath(modelDir: string): string {
	return modelDir.replace(/\\/g, '/') + '/';
}

function createDefaultAlbedoTexture(): THREE.CanvasTexture {
	const size = 256;
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext('2d');
	if (!ctx) {
		const fallback = new THREE.CanvasTexture(canvas);
		fallback.colorSpace = THREE.SRGBColorSpace;
		return fallback;
	}

	const tile = 32;
	for (let y = 0; y < size; y += tile) {
		for (let x = 0; x < size; x += tile) {
			const even = ((x / tile) + (y / tile)) % 2 === 0;
			ctx.fillStyle = even ? '#c9c9c9' : '#b3b3b3';
			ctx.fillRect(x, y, tile, tile);
		}
	}

	const imageData = ctx.getImageData(0, 0, size, size);
	const data = imageData.data;
	for (let i = 0; i < data.length; i += 4) {
		const noise = (Math.random() - 0.5) * 14;
		data[i] = Math.min(255, Math.max(0, data[i] + noise));
		data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
		data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
	}
	ctx.putImageData(imageData, 0, 0);

	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.wrapS = THREE.RepeatWrapping;
	texture.wrapT = THREE.RepeatWrapping;
	texture.repeat.set(2, 2);
	texture.needsUpdate = true;
	return texture;
}

function createBaseMaterial(texture: THREE.CanvasTexture): THREE.MeshStandardMaterial {
	return new THREE.MeshStandardMaterial({
		color: 0xffffff,
		map: texture,
		metalness: 0.12,
		roughness: 0.68,
	});
}

interface MeshMaterialSnapshot {
	mesh: THREE.Mesh;
	materials: THREE.Material | THREE.Material[];
}

function snapshotMeshMaterials(root: THREE.Object3D): MeshMaterialSnapshot[] {
	const snapshots: MeshMaterialSnapshot[] = [];
	root.traverse((child) => {
		if (!(child instanceof THREE.Mesh)) return;
		const raw = Array.isArray(child.material) ? child.material : [child.material];
		const cloned = raw.filter((m): m is THREE.Material => !!m).map((m) => m.clone());
		if (cloned.length === 0) return;
		snapshots.push({
			mesh: child,
			materials: cloned.length === 1 ? cloned[0] : cloned,
		});
	});
	return snapshots;
}

function applyMaterialMode(
	snapshots: MeshMaterialSnapshot[],
	mode: Model3DMaterialMode,
	baseMaterial: THREE.MeshStandardMaterial,
) {
	for (const { mesh, materials } of snapshots) {
		if (mode === 'base') {
			mesh.material = baseMaterial;
		} else {
			mesh.material = Array.isArray(materials) ? materials : materials;
		}
	}
}

function enhanceMaterials(object: THREE.Object3D) {
	object.traverse((child) => {
		if (!(child instanceof THREE.Mesh)) return;

		const materials = Array.isArray(child.material) ? child.material : [child.material];
		const upgraded: THREE.Material[] = [];

		for (const mat of materials) {
			if (!mat) continue;

			if (mat instanceof THREE.MeshBasicMaterial) {
				const standard = new THREE.MeshStandardMaterial({
					color: mat.color,
					map: mat.map,
					transparent: mat.transparent,
					opacity: mat.opacity,
					side: mat.side,
					metalness: 0.15,
					roughness: 0.65,
				});
				if (standard.map) standard.map.colorSpace = THREE.SRGBColorSpace;
				upgraded.push(standard);
				mat.dispose();
				continue;
			}

			if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhongMaterial) {
				if ('metalness' in mat && mat.metalness === undefined) mat.metalness = 0.15;
				if ('roughness' in mat && mat.roughness === undefined) mat.roughness = 0.65;
				if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
				mat.needsUpdate = true;
			}

			upgraded.push(mat);
		}

		child.material = upgraded.length === 1 ? upgraded[0] : upgraded;
	});
}

function createLightingRig(scene: THREE.Scene): LightingRig {
	const ambient = new THREE.AmbientLight(0xffffff, 0.65);
	const hemisphere = new THREE.HemisphereLight(0xffffff, 0x444444, 0.45);

	const key = new THREE.DirectionalLight(0xfff4e8, 1.6);
	key.position.set(5, 9, 6);

	const fill = new THREE.DirectionalLight(0xc8d4ff, 0.75);
	fill.position.set(-6, 3, 5);

	const rim = new THREE.DirectionalLight(0xffffff, 1.0);
	rim.position.set(0, 4, -8);

	scene.add(ambient, hemisphere, key, fill, rim);
	return { ambient, hemisphere, key, fill, rim };
}

function applyLighting(rig: LightingRig, options: Model3DViewSettings) {
	rig.ambient.intensity = options.ambientIntensity;
	rig.hemisphere.intensity = options.ambientIntensity * 0.55;
	rig.key.intensity = options.keyLightIntensity;
	rig.fill.intensity = options.fillLightIntensity;
	rig.rim.intensity = options.rimLightIntensity;
}

function cloneViewSettings(settings: Model3DViewSettings): Model3DViewSettings {
	return { ...settings };
}

export function initModel3DViewer(
	container: HTMLElement,
	asset: AssetRef,
	viewSettings: Model3DViewSettings,
	ctx?: RenderContext,
): () => void {
	const options = cloneViewSettings(viewSettings);
	const isEmbed = ctx?.embed === true;
	if (isEmbed) {
		options.transparentBackground = true;
	}

	const wrapper = container.createDiv({ cls: 'av-model-viewer' });
	if (isEmbed) wrapper.addClass('av-embed-inline');

	if (!isEmbed) {
		const toolbar = wrapper.createDiv({ cls: 'av-viewer-toolbar' });
		toolbar.createSpan({ text: asset.fileName, cls: 'av-viewer-filename' });
	}

	const controlsHost = isEmbed && ctx?.chromeControlsHost ? ctx.chromeControlsHost : wrapper;
	const controlsRow = controlsHost.createDiv({
		cls: 'av-model-controls' + (isEmbed && !ctx?.chromeControlsHost ? ' av-embed-chrome-panel' : ''),
	});

	const canvasHost = wrapper.createDiv({ cls: 'av-model-canvas-host' });
	if (options.transparentBackground && !isEmbed) {
		canvasHost.addClass('av-model-canvas-transparent');
	}
	if (isEmbed) {
		canvasHost.addClass('av-model-canvas-embed');
	}
	const canvas = canvasHost.createEl('canvas', { cls: 'av-model-canvas' });

	const scene = new THREE.Scene();

	const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 1000);
	camera.position.set(2, 2, 2);

	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		alpha: true,
		premultipliedAlpha: false,
	});
	renderer.setPixelRatio(window.devicePixelRatio);
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;

	const controls = new OrbitControls(camera, canvas);
	controls.enableDamping = true;
	controls.dampingFactor = 0.08;

	const lighting = createLightingRig(scene);
	const grid = new THREE.GridHelper(10, 20, 0x666666, 0x333333);
	grid.visible = options.showGrid;
	scene.add(grid);

	const defaultAlbedoTexture = createDefaultAlbedoTexture();
	const baseMaterial = createBaseMaterial(defaultAlbedoTexture);
	let materialSnapshots: MeshMaterialSnapshot[] = [];
	let materialMode: Model3DMaterialMode = options.materialMode;

	let animationId = 0;
	let disposed = false;
	let mesh: THREE.Object3D | null = null;
	const textureBlobUrls: string[] = [];
	let revokeTextureBlobs: (() => void) | null = null;
	let initialCameraPosition = new THREE.Vector3();
	let initialTarget = new THREE.Vector3();

	const applyBackground = () => {
		if (options.transparentBackground) {
			scene.background = null;
			renderer.setClearColor(0x000000, 0);
			if (!isEmbed) {
				canvasHost.addClass('av-model-canvas-transparent');
			}
			canvasHost.removeClass('av-model-canvas-opaque');
		} else {
			scene.background = new THREE.Color(options.backgroundColor);
			renderer.setClearColor(options.backgroundColor, 1);
			canvasHost.removeClass('av-model-canvas-transparent');
			canvasHost.addClass('av-model-canvas-opaque');
		}
	};

	const applyViewOptions = () => {
		applyBackground();
		applyLighting(lighting, options);
		renderer.toneMappingExposure = options.exposure;
		grid.visible = options.showGrid;
		controls.autoRotate = options.autoRotate;
		controls.autoRotateSpeed = 1.2;
	};

	const resize = () => {
		const w = canvasHost.clientWidth || 400;
		const h = canvasHost.clientHeight || 300;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
	};

	const fitCamera = (object: THREE.Object3D) => {
		const box = new THREE.Box3().setFromObject(object);
		const size = box.getSize(new THREE.Vector3());
		const center = box.getCenter(new THREE.Vector3());
		const maxDim = Math.max(size.x, size.y, size.z, 0.001);
		const dist = maxDim * 2.4;

		camera.near = Math.max(maxDim / 100, 0.01);
		camera.far = Math.max(maxDim * 100, 1000);
		camera.updateProjectionMatrix();

		camera.position.set(center.x + dist * 0.75, center.y + dist * 0.55, center.z + dist * 0.85);
		controls.target.copy(center);
		controls.update();

		grid.position.set(center.x, box.min.y, center.z);

		initialCameraPosition = camera.position.clone();
		initialTarget = controls.target.clone();

		lighting.key.position.copy(center).add(new THREE.Vector3(dist, dist * 1.2, dist * 0.8));
		lighting.fill.position.copy(center).add(new THREE.Vector3(-dist * 0.9, dist * 0.4, dist * 0.6));
		lighting.rim.position.copy(center).add(new THREE.Vector3(0, dist * 0.5, -dist * 1.1));
	};

	const resetCamera = () => {
		camera.position.copy(initialCameraPosition);
		controls.target.copy(initialTarget);
		controls.update();
	};

	const addToggle = (label: string, tooltip: string, isActive: () => boolean, toggle: () => void) => {
		const btn = controlsRow.createEl('button', {
			cls: 'av-btn av-btn-small av-model-ctrl-btn',
			text: label,
			attr: { type: 'button', title: tooltip },
		});
		const refresh = () => btn.toggleClass('is-active', isActive());
		btn.onclick = () => {
			toggle();
			refresh();
			applyViewOptions();
		};
		refresh();
	};

	addToggle('Grille', 'Afficher la grille au sol', () => options.showGrid, () => {
		options.showGrid = !options.showGrid;
	});
	addToggle('Fond', 'Fond transparent / couleur', () => options.transparentBackground, () => {
		options.transparentBackground = !options.transparentBackground;
	});
	addToggle('Rotation', 'Rotation automatique', () => options.autoRotate, () => {
		options.autoRotate = !options.autoRotate;
	});
	addToggle('Base', 'Matériau de base / matériaux du modèle', () => materialMode === 'base', () => {
		materialMode = materialMode === 'base' ? 'model' : 'base';
		if (materialSnapshots.length > 0) {
			applyMaterialMode(materialSnapshots, materialMode, baseMaterial);
		}
	});

	const resetBtn = controlsRow.createEl('button', {
		cls: 'av-btn av-btn-small av-model-ctrl-btn',
		text: 'Recentrer',
		attr: { type: 'button', title: 'Réinitialiser la caméra' },
	});
	resetBtn.onclick = () => resetCamera();

	const exposureWrap = controlsRow.createDiv({ cls: 'av-model-slider-wrap' });
	exposureWrap.createSpan({ text: 'Expo', cls: 'av-model-slider-label' });
	const exposureInput = exposureWrap.createEl('input', {
		cls: 'av-model-slider',
		attr: { type: 'range', min: '0.5', max: '2.5', step: '0.05', title: 'Exposition' },
	});
	exposureInput.value = String(options.exposure);
	exposureInput.oninput = () => {
		options.exposure = parseFloat(exposureInput.value);
		applyViewOptions();
	};

	const lightWrap = controlsRow.createDiv({ cls: 'av-model-slider-wrap' });
	lightWrap.createSpan({ text: 'Lumière', cls: 'av-model-slider-label' });
	const lightInput = lightWrap.createEl('input', {
		cls: 'av-model-slider',
		attr: { type: 'range', min: '0.3', max: '2', step: '0.05', title: 'Intensité globale des lumières' },
	});
	lightInput.value = '1';
	const baseLight = {
		ambient: options.ambientIntensity,
		key: options.keyLightIntensity,
		fill: options.fillLightIntensity,
		rim: options.rimLightIntensity,
	};
	lightInput.oninput = () => {
		const factor = parseFloat(lightInput.value);
		options.ambientIntensity = baseLight.ambient * factor;
		options.keyLightIntensity = baseLight.key * factor;
		options.fillLightIntensity = baseLight.fill * factor;
		options.rimLightIntensity = baseLight.rim * factor;
		applyViewOptions();
	};

	const loadModel = async () => {
		const ext = getExtension(asset.fileName);
		const buffer = readFileBuffer(asset.absolutePath);
		const modelDir = getModelDirectory(asset.absolutePath);

		try {
			const resourcePath = toLoaderResourcePath(modelDir);

			if (ext === 'glb' || ext === 'gltf') {
				const { manager, revokeAll } = createLocalAssetLoadingManager(modelDir);
				revokeTextureBlobs = () => {
					revokeAll();
					for (const url of textureBlobUrls) URL.revokeObjectURL(url);
				};
				const loader = new GLTFLoader(manager);
				loader.setResourcePath(resourcePath);
				const gltf = await loader.parseAsync(buffer, resourcePath);
				mesh = gltf.scene;
			} else if (ext === 'obj') {
				const loader = new OBJLoader();
				const text = new TextDecoder().decode(buffer);
				mesh = loader.parse(text);
			} else if (ext === 'stl') {
				const loader = new STLLoader();
				const geometry = loader.parse(buffer);
				const material = new THREE.MeshStandardMaterial({
					color: 0xffffff,
					metalness: 0.12,
					roughness: 0.68,
				});
				mesh = new THREE.Mesh(geometry, material);
			} else if (ext === 'fbx') {
				const { manager, revokeAll } = createLocalAssetLoadingManager(modelDir);
				revokeTextureBlobs = () => {
					revokeAll();
					for (const url of textureBlobUrls) URL.revokeObjectURL(url);
				};
				const loader = new FBXLoader(manager);
				loader.setResourcePath(resourcePath);
				mesh = loader.parse(buffer, resourcePath);
			} else {
				canvasHost.empty();
				canvasHost.createDiv({
					cls: 'av-unsupported',
					text: `Format 3D « ${ext} » non supporté en prévisualisation. Formats : ${SUPPORTED_3D}.`,
				});
				return;
			}

			if (mesh) {
				relinkObjectTextures(mesh, modelDir, textureBlobUrls);
				enhanceMaterials(mesh);
				materialSnapshots = snapshotMeshMaterials(mesh);
				applyMaterialMode(materialSnapshots, materialMode, baseMaterial);
				scene.add(mesh);
				centerModelOnVertexCentroid(mesh);
				fitCamera(mesh);
			}
		} catch (e) {
			canvasHost.empty();
			canvasHost.createDiv({
				cls: 'av-unsupported',
				text: `Erreur de chargement : ${e instanceof Error ? e.message : String(e)}`,
			});
		}
	};

	const animate = () => {
		if (disposed) return;
		animationId = requestAnimationFrame(animate);
		controls.update();
		renderer.render(scene, camera);
	};

	applyViewOptions();

	const resizeObserver = new ResizeObserver(resize);
	resizeObserver.observe(canvasHost);
	resize();
	void loadModel();
	animate();

	return () => {
		disposed = true;
		cancelAnimationFrame(animationId);
		resizeObserver.disconnect();
		controls.dispose();
		renderer.dispose();
		revokeTextureBlobs?.();
		defaultAlbedoTexture.dispose();
		baseMaterial.dispose();
		for (const snap of materialSnapshots) {
			const mats = Array.isArray(snap.materials) ? snap.materials : [snap.materials];
			for (const mat of mats) mat.dispose();
		}
		if (mesh) {
			mesh.traverse((child: THREE.Object3D) => {
				if (child instanceof THREE.Mesh) {
					child.geometry?.dispose();
					if (Array.isArray(child.material)) {
						child.material.forEach((m: THREE.Material) => m.dispose());
					} else {
						child.material?.dispose();
					}
				}
			});
		}
	};
}
