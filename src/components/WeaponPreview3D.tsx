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

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export const WeaponPreview3D: React.FC<WeaponPreview3DProps> = ({ weaponId, skin }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const modelHolderRef = useRef<THREE.Group | null>(null);
  const builtModelRef = useRef<BuiltWeaponModel | null>(null);
  const maxAnisoRef = useRef(4);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 420;
    const height = container.clientHeight || 220;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161a17);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 30);
    camera.position.set(0.56, 0.21, 0.64);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x2a2720, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.8);
    keyLight.position.set(2.5, 3.2, 2.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.9);
    rimLight.position.set(-2.2, 1.2, -2.5);
    scene.add(rimLight);

    const holder = new THREE.Group();
    scene.add(holder);
    modelHolderRef.current = holder;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 1.6;
    controls.target.set(0, 0, -0.05);
    controls.update();

    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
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
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 220;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);
    tick();

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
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

    const built = buildWeaponModel(weaponId, skin, maxAnisoRef.current);
    built.group.rotation.y = Math.PI / 2;
    if (
      weaponId === 'hegrenade' ||
      weaponId === 'flashbang' ||
      weaponId === 'smoke' ||
      weaponId === 'molotov'
    ) {
      built.group.scale.setScalar(3.1);
    } else if (weaponId === 'deagle' || weaponId === 'knife') {
      built.group.scale.setScalar(2.15);
    } else if (weaponId === 'awp') {
      built.group.scale.setScalar(0.96);
    } else {
      built.group.scale.setScalar(1.25);
    }
    holder.add(built.group);
    builtModelRef.current = built;
  }, [weaponId, skin]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg border border-white/10 bg-[#12171f]">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute bottom-2 right-3 text-[11px] font-medium text-stone-400">
        Geser untuk putar 3D
      </div>
    </div>
  );
};
