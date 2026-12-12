import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface DeagleCs16Data {
  group: THREE.Group;
  texture: THREE.Texture;
}

let cachedData: DeagleCs16Data | null = null;
let loadingPromise: Promise<DeagleCs16Data> | null = null;

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

export function getCachedDeagleCs16Parts(): DeagleCs16Data | null {
  return cachedData;
}

export function loadDeagleCs16Parts(maxAnisotropy = 4): Promise<DeagleCs16Data> {
  if (cachedData) {
    return Promise.resolve(cachedData);
  }
  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = new Promise<DeagleCs16Data>((resolve, reject) => {
    (async () => {
      try {
        const res = await fetch('/assets/aistudio/Desert_Eagle___CSS_3D_Viewer_ceb695ce.html');
        if (!res.ok) {
          throw new Error(`Failed to fetch Desert Eagle viewer HTML: ${res.status}`);
        }
        const htmlText = await res.text();
        const match = htmlText.match(/const B64="([^"]+)"/);
        if (!match || !match[1]) {
          throw new Error('Could not find base64 B64 string in Desert Eagle HTML');
        }
        const buffer = decodeBase64ToArrayBuffer(match[1]);
        const loader = new GLTFLoader();

        loader.parse(
          buffer,
          '',
          (gltf) => {
            gltf.scene.updateMatrixWorld(true);
            let foundTexture: THREE.Texture | null = null;

            gltf.scene.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (!mesh.isMesh || !mesh.geometry) return;
              const mat = Array.isArray(mesh.material)
                ? (mesh.material[0] as THREE.MeshStandardMaterial | undefined)
                : (mesh.material as THREE.MeshStandardMaterial | undefined);
              if (mat) {
                if (mat.map) {
                  foundTexture = mat.map;
                  foundTexture.colorSpace = THREE.SRGBColorSpace;
                  foundTexture.magFilter = THREE.LinearFilter;
                  foundTexture.minFilter = THREE.LinearMipmapLinearFilter;
                  foundTexture.anisotropy = Math.max(4, maxAnisotropy);
                  foundTexture.needsUpdate = true;
                }
                const pbrMat = new THREE.MeshStandardMaterial({
                  map: mat.map || null,
                  color: 0xffffff,
                  roughness: 0.34,
                  metalness: 0.72,
                  envMapIntensity: 1.35,
                  side: THREE.DoubleSide,
                });
                mesh.material = pbrMat;
                mat.dispose();
              }
            });

            gltf.scene.position.set(0, 0, 0);
            gltf.scene.rotation.set(0, 0, 0);
            gltf.scene.scale.setScalar(1);

            const normalizedGroup = new THREE.Group();
            normalizedGroup.name = 'deagle_css_normalized';
            // Original Sketchfab_model puts barrel along +Z and top of slide along +Y.
            // Rotating 180 deg around Y aligns barrel straight forward (-Z) and top (+Y) up.
            normalizedGroup.rotation.set(0, Math.PI, 0);
            normalizedGroup.scale.setScalar(0.032);
            normalizedGroup.position.set(0, 0.008, -0.006);
            normalizedGroup.add(gltf.scene);

            cachedData = {
              group: normalizedGroup,
              texture: foundTexture || new THREE.Texture(),
            };
            resolve(cachedData);
          },
          (err) => {
            loadingPromise = null;
            reject(err);
          }
        );
      } catch (err) {
        loadingPromise = null;
        reject(err);
      }
    })();
  });

  return loadingPromise;
}

if (typeof window !== 'undefined') {
  void loadDeagleCs16Parts();
}
