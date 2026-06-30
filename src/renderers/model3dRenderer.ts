import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { AssetRef } from '../types';
import { getExtension } from '../assetTypes';
import { readFileBuffer, getModelDirectory, fileToBlobUrl, getMimeType, resolveTexturePath } from '../fsUtils';

const SUPPORTED_3D = 'GLB, GLTF, OBJ, STL, FBX';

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
		const resolved = resolveTexturePath(modelDir, decodeURIComponent(url));
		if (resolved) {
			const blobUrl = fileToBlobUrl(resolved, getMimeType(resolved));
			blobUrls.push(blobUrl);
			return blobUrl;
		}
		return url;
	});

	return {
		manager,
		revokeAll: () => {
			for (const url of blobUrls) URL.revokeObjectURL(url);
			blobUrls.length = 0;
		},
	};
}

export function renderModel3D(
	container: HTMLElement,
	asset: AssetRef,
	backgroundColor: string,
): () => void {
	const wrapper = container.createDiv({ cls: 'av-model-viewer' });
	const toolbar = wrapper.createDiv({ cls: 'av-viewer-toolbar' });
	toolbar.createSpan({ text: asset.fileName, cls: 'av-viewer-filename' });

	const canvasHost = wrapper.createDiv({ cls: 'av-model-canvas-host' });
	const canvas = canvasHost.createEl('canvas', { cls: 'av-model-canvas' });

	const scene = new THREE.Scene();
	scene.background = new THREE.Color(backgroundColor);

	const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 1000);
	camera.position.set(2, 2, 2);

	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
	renderer.setPixelRatio(window.devicePixelRatio);

	const controls = new OrbitControls(camera, canvas);
	controls.enableDamping = true;

	const ambient = new THREE.AmbientLight(0xffffff, 0.6);
	const directional = new THREE.DirectionalLight(0xffffff, 1.2);
	directional.position.set(5, 10, 7);
	scene.add(ambient, directional);

	const grid = new THREE.GridHelper(10, 10, 0x444444, 0x222222);
	scene.add(grid);

	let animationId = 0;
	let disposed = false;
	let mesh: THREE.Object3D | null = null;
	let revokeTextureBlobs: (() => void) | null = null;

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
		const dist = maxDim * 2.2;
		camera.position.set(center.x + dist, center.y + dist * 0.6, center.z + dist);
		controls.target.copy(center);
		controls.update();
	};

	const loadModel = async () => {
		const ext = getExtension(asset.fileName);
		const buffer = readFileBuffer(asset.absolutePath);
		const modelDir = getModelDirectory(asset.absolutePath);

		try {
			if (ext === 'glb' || ext === 'gltf') {
				const { manager, revokeAll } = createLocalAssetLoadingManager(modelDir);
				revokeTextureBlobs = revokeAll;
				const loader = new GLTFLoader(manager);
				loader.setResourcePath(modelDir);
				const gltf = await loader.parseAsync(buffer, modelDir);
				mesh = gltf.scene;
			} else if (ext === 'obj') {
				const loader = new OBJLoader();
				const text = new TextDecoder().decode(buffer);
				mesh = loader.parse(text);
			} else if (ext === 'stl') {
				const loader = new STLLoader();
				const geometry = loader.parse(buffer);
				const material = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.3, roughness: 0.6 });
				mesh = new THREE.Mesh(geometry, material);
			} else if (ext === 'fbx') {
				const { manager, revokeAll } = createLocalAssetLoadingManager(modelDir);
				revokeTextureBlobs = revokeAll;
				const loader = new FBXLoader(manager);
				loader.setResourcePath(modelDir);
				mesh = loader.parse(buffer, modelDir);
			} else {
				canvasHost.empty();
				canvasHost.createDiv({
					cls: 'av-unsupported',
					text: `Format 3D « ${ext} » non supporté en prévisualisation. Formats : ${SUPPORTED_3D}.`,
				});
				return;
			}

			if (mesh) {
				scene.add(mesh);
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
