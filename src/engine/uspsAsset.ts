import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface UspsCyrexData {
  group: THREE.Group;
  gunMesh: THREE.Mesh;
  silencerMesh: THREE.Mesh;
  texture: THREE.Texture | null;
  setSilencerVisible: (visible: boolean) => void;
}

let cachedData: UspsCyrexData | null = null;
let loadingPromise: Promise<UspsCyrexData> | null = null;

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

export function getCachedUspsCyrexParts(): UspsCyrexData | null {
  return cachedData;
}

export function loadUspsCyrexParts(maxAnisotropy = 4): Promise<UspsCyrexData> {
  if (cachedData) {
    return Promise.resolve(cachedData);
  }
  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = new Promise<UspsCyrexData>((resolve, reject) => {
    (async () => {
      try {
        let buffer: ArrayBuffer;
        // First try fetching the extracted glb directly
        const glbRes = await fetch('/assets/models/usps_cyrex.glb').catch(() => null);
        if (glbRes && glbRes.ok) {
          buffer = await glbRes.arrayBuffer();
        } else {
          // Fallback: parse from original HTML attachment
          const htmlRes = await fetch('/assets/aistudio/USP-S_Cyrex_3D_Viewer_dc813650.html');
          if (!htmlRes.ok) {
            throw new Error(`Failed to load USP-S asset: ${htmlRes.status}`);
          }
          const htmlText = await htmlRes.text();
          const match =
            htmlText.match(/var\s+GLB_B64\s*=\s*["']([^"']+)["']/i) ||
            htmlText.match(/["'](Z2xURgIAA[A-Za-z0-9+/=]+)["']/);
          if (!match || !match[1]) {
            throw new Error('Could not find GLB_B64 string in USP-S HTML');
          }
          buffer = decodeBase64ToArrayBuffer(match[1]);
        }

        const loader = new GLTFLoader();
        loader.parse(
          buffer,
          '',
          (gltf) => {
            gltf.scene.updateMatrixWorld(true);

            let originalMesh: THREE.Mesh | null = null;
            let originalMaterial: THREE.MeshStandardMaterial | null = null;
            let foundTexture: THREE.Texture | null = null;

            gltf.scene.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (mesh.isMesh && mesh.geometry && !originalMesh) {
                originalMesh = mesh;
                const mat = Array.isArray(mesh.material)
                  ? (mesh.material[0] as THREE.MeshStandardMaterial)
                  : (mesh.material as THREE.MeshStandardMaterial);
                if (mat) {
                  originalMaterial = mat;
                  // Preserve exact original GLB PBR material parameters without modifying roughness/metalness
                  mat.side = THREE.DoubleSide;
                  if (mat.map) {
                    foundTexture = mat.map;
                    foundTexture.colorSpace = THREE.SRGBColorSpace;
                    foundTexture.anisotropy = Math.max(1, maxAnisotropy);
                    foundTexture.needsUpdate = true;
                  }
                  mat.needsUpdate = true;
                }
              }
            });

            if (!originalMesh || !originalMaterial) {
              throw new Error('USP-S mesh or material not found in GLB');
            }

            const origGeom = (originalMesh as THREE.Mesh).geometry;
            const posAttr = origGeom.attributes.position;
            const indexAttr = origGeom.index;

            if (!posAttr || !indexAttr) {
              throw new Error('USP-S geometry missing position or index attribute');
            }

            // Partition triangles using spatial connected components:
            // Silencer consists of the two detached forward components (collar + tube, Z >= 10.69..19.28)
            // while the threaded barrel (Z 7.78..10.95) stays cleanly attached to the pistol!
            const numTris = indexAttr.count / 3;
            const triangles: [number, number, number][] = new Array(numTris);
            const triPosKeys: [string, string, string][] = new Array(numTris);
            const posToTris = new Map<string, number[]>();

            const ptKey = (idx: number) =>
              `${Math.round(posAttr.getX(idx) * 1000)}_${Math.round(posAttr.getY(idx) * 1000)}_${Math.round(posAttr.getZ(idx) * 1000)}`;

            for (let t = 0; t < numTris; t++) {
              const i0 = indexAttr.getX(t * 3);
              const i1 = indexAttr.getX(t * 3 + 1);
              const i2 = indexAttr.getX(t * 3 + 2);
              triangles[t] = [i0, i1, i2];
              const k0 = ptKey(i0);
              const k1 = ptKey(i1);
              const k2 = ptKey(i2);
              triPosKeys[t] = [k0, k1, k2];
              for (const k of [k0, k1, k2]) {
                let list = posToTris.get(k);
                if (!list) {
                  list = [];
                  posToTris.set(k, list);
                }
                list.push(t);
              }
            }

            const visited = new Uint8Array(numTris);
            const isSilencerTri = new Uint8Array(numTris);

            for (let t = 0; t < numTris; t++) {
              if (visited[t]) continue;
              const comp: number[] = [];
              const queue: number[] = [t];
              visited[t] = 1;
              let compMinZ = Infinity;
              let compMaxZ = -Infinity;

              while (queue.length > 0) {
                const curr = queue.pop()!;
                comp.push(curr);
                const [a, b, c] = triangles[curr];
                for (const vIdx of [a, b, c]) {
                  const vz = posAttr.getZ(vIdx);
                  if (vz < compMinZ) compMinZ = vz;
                  if (vz > compMaxZ) compMaxZ = vz;
                }
                for (const k of triPosKeys[curr]) {
                  const neighbors = posToTris.get(k);
                  if (neighbors) {
                    for (let n = 0; n < neighbors.length; n++) {
                      const nb = neighbors[n];
                      if (!visited[nb]) {
                        visited[nb] = 1;
                        queue.push(nb);
                      }
                    }
                  }
                }
              }

              // Components starting at Z >= 10.65 and extending beyond Z = 11.2 are the silencer collar & body
              if (compMinZ >= 10.65 && compMaxZ > 11.2) {
                for (let c = 0; c < comp.length; c++) {
                  isSilencerTri[comp[c]] = 1;
                }
              }
            }

            const silencerIndices: number[] = [];
            const gunIndices: number[] = [];
            for (let t = 0; t < numTris; t++) {
              const [i0, i1, i2] = triangles[t];
              if (isSilencerTri[t]) {
                silencerIndices.push(i0, i1, i2);
              } else {
                gunIndices.push(i0, i1, i2);
              }
            }

            // Create two meshes with identical vertex attributes & texture, but separated index buffers
            const gunGeom = origGeom.clone();
            gunGeom.setIndex(new THREE.BufferAttribute(new Uint32Array(gunIndices), 1));

            const silencerGeom = origGeom.clone();
            silencerGeom.setIndex(new THREE.BufferAttribute(new Uint32Array(silencerIndices), 1));

            const gunMesh = new THREE.Mesh(gunGeom, originalMaterial);
            gunMesh.name = 'usps_cyrex_gun';
            gunMesh.castShadow = false;

            const silencerMesh = new THREE.Mesh(silencerGeom, originalMaterial);
            silencerMesh.name = 'usps_cyrex_silencer';
            silencerMesh.castShadow = false;
            silencerMesh.visible = true;

            // Replace original mesh in the gltf scene with the separated meshes
            const parent = (originalMesh as THREE.Mesh).parent;
            if (parent) {
              parent.remove(originalMesh as THREE.Mesh);
              parent.add(gunMesh);
              parent.add(silencerMesh);
            }

            // Normalized viewmodel container
            const normalizedGroup = new THREE.Group();
            normalizedGroup.name = 'usps_cyrex_normalized';

            // Original model orientation:
            // Barrel points along -X in root space.
            // Rotating by -90 deg (-Math.PI / 2) around Y points barrel straight forward (-Z).
            // Scale calibrated to 1:1 real-world size (~0.195m pistol, ~0.37m with silencer).
            normalizedGroup.rotation.set(0, -Math.PI / 2, 0);
            normalizedGroup.scale.setScalar(0.000205);
            // Offset to center X=0, align bore axis with Y=0.026, and place grip inside viewmodel hands
            normalizedGroup.position.set(-0.0117, -0.058, -0.110);
            normalizedGroup.add(gltf.scene);

            const setSilencerVisible = (visible: boolean) => {
              silencerMesh.visible = visible;
            };

            cachedData = {
              group: normalizedGroup,
              gunMesh,
              silencerMesh,
              texture: foundTexture,
              setSilencerVisible,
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
  void loadUspsCyrexParts();
}
