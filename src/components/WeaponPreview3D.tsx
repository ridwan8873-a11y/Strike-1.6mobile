import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWeaponModel, type BuiltWeaponModel } from '../engine/weaponModels';
import type { WeaponId, WeaponSkin } from '../types/game';

interface WeaponPreview3DProps {
  weaponId: WeaponId;
  skin: WeaponSkin;
}

let cachedSoftwareGl: boolean | null = null;
function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) {
    cachedSoftwareGl = true;
    return true;
  }
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  return cachedSoftwareGl;
}

function resolvePreviewScale(weaponId: WeaponId): number {
  if (
    weaponId === 'hegrenade' ||
    weaponId === 'flashbang' ||
    weaponId === 'smoke' ||
    weaponId === 'molotov' ||
    weaponId === 'incendiary' ||
    weaponId === 'decoy'
  ) {
    return 3.0;
  }
  if (weaponId === 'deagle' || weaponId === 'knife') {
    return 2.15;
  }
  if (weaponId === 'awp') {
    return 0.96;
  }
  if (weaponId === 'm4a1' || weaponId === 'ak47') {
    return 1.06;
  }
  return 1.22;
}

export const WeaponPreview3D: React.FC<WeaponPreview3DProps> = ({ weaponId, skin }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const modelHolderRef = useRef<THREE.Group | null>(null);
  const builtModelRef = useRef<BuiltWeaponModel | null>(null);
  const frameModelRef = useRef<(() => void) | null>(null);
  const maxAnisoRef = useRef(4);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const initialW = Math.max(container.clientWidth, 320);
    const initialH = Math.max(container.clientHeight, 200);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161a1e);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, initialW / initialH, 0.02, 40);
    camera.position.set(0.44, 0.2, 0.92);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(initialW, initialH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xddeaff, 0x38302a, 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffedcf, 2.2);
    keyLight.position.set(2.8, 3.8, 2.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xa9cfff, 1.0);
    fillLight.position.set(-2.6, 1.2, -2.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 1.25);
    rimLight.position.set(0, 2.2, -3.5);
    scene.add(rimLight);

    const holder = new THREE.Group();
    scene.add(holder);
    modelHolderRef.current = holder;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.zoomSpeed = 1.25;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 1.6;
    controls.target.set(0, 0, 0);
    controls.update();
    controlsRef.current = controls;

    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    const sphere = new THREE.Sphere();
    const viewDir = new THREE.Vector3(0.32, 0.18, 0.93).normalize();

    const frameWeapon = () => {
      const built = builtModelRef.current;
      if (!built) return;
      built.group.position.set(0, 0, 0);
      built.group.updateMatrixWorld(true);
      box.setFromObject(built.group);
      if (box.isEmpty()) return;

      box.getCenter(center);
      built.group.position.sub(center);
      built.group.updateMatrixWorld(true);

      box.setFromObject(built.group);
      box.getBoundingSphere(sphere);
      const radius = Math.max(sphere.radius, 0.12);
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(camera.aspect, 0.5));
      const limitingFov = Math.min(vFov, hFov);
      const fitDist = (radius / Math.sin(limitingFov / 2)) * 1.18;

      controls.target.set(0, 0, 0);
      camera.position.copy(viewDir).multiplyScalar(fitDist);
      camera.near = Math.max(radius * 0.02, 0.01);
      camera.far = Math.max(fitDist * 10, 20);
      camera.updateProjectionMatrix();
      controls.minDistance = radius * 0.55;
      controls.maxDistance = fitDist * 3.5;
      controls.update();
    };
    frameModelRef.current = frameWeapon;

    let frameId = 0;
    let disposed = false;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as Partial<WebGL2RenderingContext> | null;
      if (!gl || typeof gl.fenceSync !== 'function' || typeof gl.getSyncParameter !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE!, 0);
      gl.flush?.();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter!(sync, gl.SYNC_STATUS!) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync?.(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const startTime = performance.now();
    const tick = () => {
      if (disposed) return;
      const elapsed = (performance.now() - startTime) * 0.001;
      builtModelRef.current?.updateEffect?.(elapsed);
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      frameWeapon();
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    window.addEventListener('resize', handleResize);
    tick();

    return () => {
      disposed = true;
      frameModelRef.current = null;
      ro.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      if (builtModelRef.current) {
        builtModelRef.current.dispose();
        builtModelRef.current = null;
      }
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const holder = modelHolderRef.current;
    if (!holder) return;

    if (builtModelRef.current) {
      holder.remove(builtModelRef.current.group);
      builtModelRef.current.dispose();
      builtModelRef.current = null;
    }

    let cancelled = false;
    const built = buildWeaponModel(weaponId, skin, maxAnisoRef.current);
    built.group.rotation.y = Math.PI / 2;
    built.group.scale.setScalar(resolvePreviewScale(weaponId));
    holder.add(built.group);
    builtModelRef.current = built;

    built.onReady?.(() => {
      if (!cancelled) {
        frameModelRef.current?.();
      }
    });
    frameModelRef.current?.();

    return () => {
      cancelled = true;
    };
  }, [weaponId, skin]);

  return (
    <div className="relative h-full min-h-[200px] w-full overflow-hidden rounded-lg border border-white/10 bg-[#12171f]">
      <div
        ref={mountRef}
        className="h-full min-h-[200px] w-full cursor-grab touch-none select-none active:cursor-grabbing"
      />
      <div className="pointer-events-none absolute right-3 bottom-2 text-[11px] font-medium text-stone-400">
        Geser untuk putar · Cubit/gulir untuk zoom
      </div>
    </div>
  );
};
