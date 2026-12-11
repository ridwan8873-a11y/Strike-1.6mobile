import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MapId } from '../types/game';
import { applyChristmasDecorations } from './christmasDecor';
import { MeshCollisionIndex } from './meshCollision';
import {
  createMapPBRTextures,
  createProceduralSkyDome,
  type MapTextureKind,
} from './proceduralTextures';

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface MinimapRect {
  x: number;
  z: number;
  w: number;
  d: number;
  color: string;
}

export interface BombSiteZone {
  id: 'A' | 'B';
  center: THREE.Vector3;
  radius: number;
}

export interface RampZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  startHeight: number;
  endHeight: number;
}

export interface NavNode {
  id: number;
  name: string;
  pos: THREE.Vector3;
  neighbors: number[];
  zone: 'T' | 'CT' | 'MID' | 'A' | 'B';
  isHoldSpot?: boolean;
}

export interface BuiltMap {
  group: THREE.Group;
  colliders: AABB[];
  occluders: THREE.Mesh[];
  ctSpawns: THREE.Vector3[];
  tSpawns: THREE.Vector3[];
  waypoints: THREE.Vector3[];
  navNodes: NavNode[];
  bombsiteA: BombSiteZone;
  bombsiteB: BombSiteZone;
  minimapWalls: MinimapRect[];
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  ctSpawnYaw?: number;
  tSpawnYaw?: number;
  envMap?: THREE.Texture;
  meshCollision?: MeshCollisionIndex;
  update?: (elapsed: number, dt: number) => void;
  getFloorHeightAt: (x: number, z: number, currentY?: number) => number;
  getCeilingHeightAt?: (x: number, z: number, feetY: number) => number;
  raycastWall?: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => number;
  dispose: () => void;
}

function createSiteDecalTexture(letter: 'A' | 'B', color = 'rgba(217, 119, 6, 0.88)'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Subtle weathered dark tarmac/concrete stencil backing
  ctx.fillStyle = 'rgba(15, 18, 22, 0.34)';
  ctx.fillRect(24, 24, 208, 208);

  // Stenciled corner bracket framing (AAA tactical bombsite floor marking)
  ctx.strokeStyle = color;
  ctx.lineWidth = 8;
  const cLen = 46;
  const pad = 26;
  const max = size - pad;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(pad, pad + cLen);
  ctx.lineTo(pad, pad);
  ctx.lineTo(pad + cLen, pad);
  // Top-right
  ctx.moveTo(max - cLen, pad);
  ctx.lineTo(max, pad);
  ctx.lineTo(max, pad + cLen);
  // Bottom-right
  ctx.moveTo(max, max - cLen);
  ctx.lineTo(max, max);
  ctx.lineTo(max - cLen, max);
  // Bottom-left
  ctx.moveTo(pad + cLen, max);
  ctx.lineTo(pad, max);
  ctx.lineTo(pad, max - cLen);
  ctx.stroke();

  // Inner dashed tactical boundary
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 3.5;
  ctx.strokeRect(44, 44, 168, 168);
  ctx.setLineDash([]);

  // Crisp stenciled label + site letter
  ctx.fillStyle = color;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TARGET ZONE', 128, 66);

  ctx.font = '900 108px sans-serif';
  ctx.fillText(letter, 128, 146);

  // Paint distress speckles so it feels sprayed onto rough stone/concrete
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 160; i++) {
    const sx = ((i * 73) % 210) + 23;
    const sy = ((i * 137) % 210) + 23;
    ctx.fillStyle = `rgba(0,0,0,${0.18 + (i % 4) * 0.12})`;
    ctx.fillRect(sx, sy, 3 + (i % 4), 2 + (i % 3));
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMap(mapId: MapId, maxAnisotropy = 4): BuiltMap {
  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const occluders: THREE.Mesh[] = [];
  const minimapWalls: MinimapRect[] = [];
  const ramps: RampZone[] = [];
  const platforms: { minX: number; maxX: number; minZ: number; maxZ: number; y: number }[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const registerTexture = (t: THREE.Texture) => {
    textures.push(t);
    return t;
  };

  const makePBRMat = (
    kind: MapTextureKind,
    repX: number,
    repY: number,
    opts: {
      roughness?: number;
      metalness?: number;
      bumpScale?: number;
      envMapIntensity?: number;
      side?: THREE.Side;
      transparent?: boolean;
      opacity?: number;
      color?: number;
      emissive?: number;
      emissiveIntensity?: number;
    } = {}
  ) => {
    const pbr = createMapPBRTextures(kind, repX, repY, maxAnisotropy);
    textures.push(pbr.map, pbr.bumpMap, pbr.roughnessMap);
    const mat = new THREE.MeshStandardMaterial({
      map: pbr.map,
      bumpMap: pbr.bumpMap,
      bumpScale: opts.bumpScale ?? 0.045,
      roughnessMap: pbr.roughnessMap,
      roughness: opts.roughness ?? 0.9,
      metalness: opts.metalness ?? 0.04,
      envMapIntensity: opts.envMapIntensity ?? 1.0,
      ...(opts.side !== undefined ? { side: opts.side } : {}),
      ...(opts.transparent !== undefined ? { transparent: opts.transparent } : {}),
      ...(opts.opacity !== undefined ? { opacity: opts.opacity } : {}),
      ...(opts.color !== undefined ? { color: opts.color } : {}),
      ...(opts.emissive !== undefined ? { emissive: opts.emissive } : {}),
      ...(opts.emissiveIntensity !== undefined ? { emissiveIntensity: opts.emissiveIntensity } : {}),
    });
    materials.push(mat);
    return { mat, pbr };
  };

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    solid = true,
    mapColor = '#78716c',
    rotY = 0
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    if (solid) {
      const cos = Math.abs(Math.cos(rotY));
      const sin = Math.abs(Math.sin(rotY));
      const bw = w * cos + d * sin;
      const bd = w * sin + d * cos;
      colliders.push({
        minX: x - bw / 2,
        maxX: x + bw / 2,
        minY: y,
        maxY: y + h,
        minZ: z - bd / 2,
        maxZ: z + bd / 2,
      });
      occluders.push(mesh);
      if (h > 0.7) {
        minimapWalls.push({ x, z, w: bw, d: bd, color: mapColor });
      }
    }
    return mesh;
  };

  const addWalkablePlatform = (
    w: number,
    h: number,
    d: number,
    x: number,
    yTop: number,
    z: number,
    mat: THREE.Material
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yTop - h / 2, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
    occluders.push(mesh);
    platforms.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      y: yTop,
    });
  };

  const addRamp = (
    w: number,
    d: number,
    x: number,
    z: number,
    axis: 'x' | 'z',
    startHeight: number,
    endHeight: number,
    mat: THREE.Material
  ) => {
    const steps = 24;
    const minX = x - w / 2;
    const maxX = x + w / 2;
    const minZ = z - d / 2;
    const maxZ = z + d / 2;
    ramps.push({ minX, maxX, minZ, maxZ, axis, startHeight, endHeight });

    const minH = Math.min(startHeight, endHeight);
    const baseBottom = minH < 0 ? minH - 0.7 : -0.4;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const h = THREE.MathUtils.lerp(startHeight, endHeight, t);
      const thickness = Math.max(0.45, h - baseBottom);
      if (axis === 'z') {
        const stepD = d / steps;
        const sz = minZ + (i + 0.5) * stepD;
        const geo = new THREE.BoxGeometry(w, thickness, stepD + 0.05);
        geometries.push(geo);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, h - thickness / 2, sz);
        m.receiveShadow = true;
        group.add(m);
      } else {
        const stepW = w / steps;
        const sx = minX + (i + 0.5) * stepW;
        const geo = new THREE.BoxGeometry(stepW + 0.05, thickness, d);
        geometries.push(geo);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(sx, h - thickness / 2, z);
        m.receiveShadow = true;
        group.add(m);
      }
    }
  };

  const addSiteMarker = (letter: 'A' | 'B', x: number, y: number, z: number, color?: string) => {
    const tex = registerTexture(createSiteDecalTexture(letter, color));
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    materials.push(mat);
    const geo = new THREE.PlaneGeometry(5.6, 5.6);
    geometries.push(geo);
    const decal = new THREE.Mesh(geo, mat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(x, y + 0.03, z);
    group.add(decal);
  };

  // Multi-part tactical military crate (recessed faces + iron corner rails + pallet base, preserving exact AABB)
  const sharedCrateFrameMat = new THREE.MeshStandardMaterial({
    color: 0x24282d,
    roughness: 0.46,
    metalness: 0.72,
  });
  const sharedStencilBandMat = new THREE.MeshStandardMaterial({
    color: 0x52524a,
    roughness: 0.78,
    metalness: 0.18,
  });
  materials.push(sharedCrateFrameMat, sharedStencilBandMat);

  const addTacticalCrate = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    coreMat: THREE.Material,
    solid = true,
    mapColor = '#8f6338',
    frameMat: THREE.Material = sharedCrateFrameMat
  ) => {
    // Exact AABB collider + minimap footprint
    addBox(w * 0.94, h * 0.94, d * 0.94, x, y + h * 0.03, z, coreMat, false, mapColor);
    if (solid) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y,
        maxY: y + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
      if (h > 0.7) {
        minimapWalls.push({ x, z, w, d, color: mapColor });
      }
    }
    // Top & bottom iron/timber perimeter rims + 4 corner braces
    addBox(w, Math.min(0.14, h * 0.12), d, x, y, z, frameMat, false);
    addBox(w, Math.min(0.14, h * 0.12), d, x, y + h - Math.min(0.14, h * 0.12), z, frameMat, false);
    const postT = Math.min(0.16, Math.min(w, d) * 0.1);
    const offX = w / 2 - postT / 2;
    const offZ = d / 2 - postT / 2;
    addBox(postT, h, postT, x - offX, y, z - offZ, frameMat, false);
    addBox(postT, h, postT, x + offX, y, z - offZ, frameMat, false);
    addBox(postT, h, postT, x - offX, y, z + offZ, frameMat, false);
    addBox(postT, h, postT, x + offX, y, z + offZ, frameMat, false);
    // Mid reinforcement strapping belt
    addBox(w + 0.02, 0.1, d + 0.02, x, y + h * 0.48, z, sharedStencilBandMat, false);
  };

  // Sculpted armored/desert cover vehicle replacing plain box cars (exact collider dimensions)
  const addCoverVehicle = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    bodyHex: number,
    mapColor = '#4b5563'
  ) => {
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.62, metalness: 0.35 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.14,
      metalness: 0.65,
      clearcoat: 0.8,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9, metalness: 0.08 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x71717a, roughness: 0.38, metalness: 0.8 });
    materials.push(bodyMat, glassMat, tireMat, rimMat);

    if (h > 0.7) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y,
        maxY: y + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
      minimapWalls.push({ x, z, w, d, color: mapColor });
    }

    // Lower armored chassis + wheel wells
    addBox(w * 0.92, h * 0.44, d * 0.98, x, y + h * 0.18, z, bodyMat, false);
    // Front & rear steel bumpers
    addBox(w * 0.96, h * 0.16, 0.22, x, y + h * 0.18, z - d * 0.49, sharedCrateFrameMat, false);
    addBox(w * 0.96, h * 0.16, 0.22, x, y + h * 0.18, z + d * 0.49, sharedCrateFrameMat, false);
    // Upper cabin + tinted armored glass wrap
    addBox(w * 0.82, h * 0.42, d * 0.56, x, y + h * 0.58, z + d * 0.05, bodyMat, false);
    addBox(w * 0.84, h * 0.24, d * 0.5, x, y + h * 0.66, z + d * 0.05, glassMat, false);
    // 4 tires with rims
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
    const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10);
    geometries.push(wheelGeo, hubGeo);
    [
      [-w * 0.42, -d * 0.3],
      [w * 0.42, -d * 0.3],
      [-w * 0.42, d * 0.3],
      [w * 0.42, d * 0.3],
    ].forEach(([wx, wz]) => {
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(x + wx, y + 0.42, z + wz);
      tire.castShadow = true;
      group.add(tire);
      const hub = new THREE.Mesh(hubGeo, rimMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(x + wx, y + 0.42, z + wz);
      group.add(hub);
    });
  };

  // Stenciled concrete tactical staging floor plate (replaces flat colored spawn/site slabs)
  const addStenciledZonePad = (
    w: number,
    d: number,
    x: number,
    y: number,
    z: number,
    title: string,
    accentHex: string
  ) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#25292e';
    ctx.fillRect(0, 0, 512, 512);
    // Concrete expansion joint grid
    ctx.strokeStyle = 'rgba(10, 12, 15, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 480, 480);
    ctx.beginPath();
    ctx.moveTo(256, 16);
    ctx.lineTo(256, 496);
    ctx.moveTo(16, 256);
    ctx.lineTo(496, 256);
    ctx.stroke();
    // Subtle corner stencil brackets
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(30, 30, 452, 452);
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 256);

    const tex = registerTexture(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.86,
      metalness: 0.08,
    });
    materials.push(mat);
    const geo = new THREE.PlaneGeometry(w, d);
    geometries.push(geo);
    const pad = new THREE.Mesh(geo, mat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, y + 0.025, z);
    pad.receiveShadow = true;
    group.add(pad);
  };

  let skyColor = 0x72b6ea;
  let fogColor = 0xdbeafe;
  let fogDensity = 0.0055;
  let ctSpawnYaw: number | undefined;
  let tSpawnYaw: number | undefined;
  let envMap: THREE.Texture | undefined;
  let mapUpdateFn: ((elapsed: number, dt: number) => void) | undefined;
  let ctSpawns: THREE.Vector3[] = [];
  let tSpawns: THREE.Vector3[] = [];
  let waypoints: THREE.Vector3[] = [];
  let navNodes: NavNode[] = [];
  let bombsiteA: BombSiteZone = { id: 'A', center: new THREE.Vector3(), radius: 4.5 };
  let bombsiteB: BombSiteZone = { id: 'B', center: new THREE.Vector3(), radius: 4.5 };

  if (mapId === 'sandstorm') {
    skyColor = 0x7cb9e8; // Classic CS 1.6 Dust2 dry desert daylight sky
    fogColor = 0xdac8a6; // Warm sandstone haze
    fogDensity = 0.0034;

    const sky = createProceduralSkyDome('sandstorm', 260);
    geometries.push(sky.geometry);
    materials.push(sky.material);
    textures.push(...sky.textures);
    envMap = sky.envMap;
    group.add(sky.mesh);

    const floorMat = makePBRMat('dust16_floor', 36, 36, { roughness: 0.92, metalness: 0.02, bumpScale: 0.05 }).mat;
    const wallMat = makePBRMat('dust16_sandstone', 3.5, 1.5, { roughness: 0.9, metalness: 0.03, bumpScale: 0.065 }).mat;
    const tallWallMat = makePBRMat('dust16_sandstone', 12, 2.2, { roughness: 0.91, metalness: 0.03, bumpScale: 0.065 }).mat;
    const trimMat = makePBRMat('dust16_trim', 5, 1, { roughness: 0.86, metalness: 0.04, bumpScale: 0.05 }).mat;
    const tunnelWallMat = makePBRMat('dust16_tunnel_wall', 3.5, 1.5, { roughness: 0.92, metalness: 0.03, bumpScale: 0.07 }).mat;
    const tunnelFloorMat = makePBRMat('dust16_tunnel_floor', 6, 6, { roughness: 0.9, metalness: 0.04, bumpScale: 0.055 }).mat;
    const crateMat = makePBRMat('dust16_crate', 1, 1, { roughness: 0.84, metalness: 0.06, bumpScale: 0.045 }).mat;
    const woodDoorMat = makePBRMat('dust16_wood_door', 1, 1.2, { roughness: 0.8, metalness: 0.08, bumpScale: 0.04 }).mat;
    const sandDuneMat = new THREE.MeshStandardMaterial({ color: 0xcab086, roughness: 0.96, metalness: 0.0 });
    const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });

    materials.push(
      floorMat,
      wallMat,
      tallWallMat,
      trimMat,
      tunnelWallMat,
      tunnelFloorMat,
      crateMat,
      woodDoorMat,
      sandDuneMat,
      lanternGlowMat
    );

    // Helper: Middle-Eastern stepped GoldSrc stone archway over a passage
    const addArchway = (
      axis: 'x' | 'z',
      cx: number,
      floorY: number,
      cz: number,
      span: number,
      depth: number,
      clearHeight: number,
      archWallMat: THREE.Material = wallMat
    ) => {
      const lintelY = floorY + clearHeight;
      if (axis === 'z') {
        // Passage runs North-South (arch spans along X)
        addBox(span, 1.8, depth, cx, lintelY, cz, archWallMat, true, '#cbb086');
        addBox(span + 0.4, 0.45, depth + 0.3, cx, lintelY + 1.8, cz, trimMat, false);
        // Stepped stone arch spandrel corners (high above jumping players)
        addBox(1.5, 0.95, depth, cx - span / 2 + 0.75, lintelY - 0.95, cz, archWallMat, false);
        addBox(1.5, 0.95, depth, cx + span / 2 - 0.75, lintelY - 0.95, cz, archWallMat, false);
        addBox(0.75, 0.55, depth, cx - span / 2 + 1.6, lintelY - 0.55, cz, archWallMat, false);
        addBox(0.75, 0.55, depth, cx + span / 2 - 1.6, lintelY - 0.55, cz, archWallMat, false);
      } else {
        // Passage runs East-West (arch spans along Z)
        addBox(depth, 1.8, span, cx, lintelY, cz, archWallMat, true, '#cbb086');
        addBox(depth + 0.3, 0.45, span + 0.4, cx, lintelY + 1.8, cz, trimMat, false);
        addBox(depth, 0.95, 1.5, cx, lintelY - 0.95, cz - span / 2 + 0.75, archWallMat, false);
        addBox(depth, 0.95, 1.5, cx, lintelY - 0.95, cz + span / 2 - 0.75, archWallMat, false);
        addBox(depth, 0.55, 0.75, cx, lintelY - 0.55, cz - span / 2 + 1.6, archWallMat, false);
        addBox(depth, 0.55, 0.75, cx, lintelY - 0.55, cz + span / 2 - 1.6, archWallMat, false);
      }
    };

    // Helper: Classic CS 1.6 heavy wooden double doors with unobstructed center gap
    const addDoubleWoodDoors = (
      axis: 'x' | 'z',
      cx: number,
      floorY: number,
      cz: number,
      openingWidth: number,
      doorH = 4.1
    ) => {
      const centerGap = 3.5; // Wide, clean walk-through & AWP peek gap
      const leafW = Math.max(1.2, (openingWidth - centerGap) / 2);
      const leafThick = 0.36;
      const offsetFromCenter = centerGap / 2 + leafW / 2;

      if (axis === 'z') {
        // Wall runs along X (Mid Doors, Long Doors)
        // Visual slightly ajar wooden door leaves
        addBox(leafW, doorH, leafThick, cx - offsetFromCenter, floorY, cz - 0.16, woodDoorMat, false, '#734b2b', 0.24);
        addBox(leafW, doorH, leafThick, cx + offsetFromCenter, floorY, cz + 0.16, woodDoorMat, false, '#734b2b', -0.24);
        // Tight axis-aligned colliders leaving centerGap completely clear
        const colMat = woodDoorMat;
        const cLeft = {
          minX: cx - openingWidth / 2,
          maxX: cx - centerGap / 2 - 0.08,
          minY: floorY,
          maxY: floorY + doorH,
          minZ: cz - 0.45,
          maxZ: cz + 0.45,
        };
        const cRight = {
          minX: cx + centerGap / 2 + 0.08,
          maxX: cx + openingWidth / 2,
          minY: floorY,
          maxY: floorY + doorH,
          minZ: cz - 0.45,
          maxZ: cz + 0.45,
        };
        colliders.push(cLeft, cRight);
        void colMat;
        minimapWalls.push({ x: cx - offsetFromCenter, z: cz, w: leafW, d: 0.7, color: '#734b2b' });
        minimapWalls.push({ x: cx + offsetFromCenter, z: cz, w: leafW, d: 0.7, color: '#734b2b' });
      } else {
        // Wall runs along Z (B Doors)
        addBox(leafThick, doorH, leafW, cx - 0.16, floorY, cz - offsetFromCenter, woodDoorMat, false, '#734b2b', -0.24);
        addBox(leafThick, doorH, leafW, cx + 0.16, floorY, cz + offsetFromCenter, woodDoorMat, false, '#734b2b', 0.24);
        const cSouth = {
          minX: cx - 0.45,
          maxX: cx + 0.45,
          minY: floorY,
          maxY: floorY + doorH,
          minZ: cz + centerGap / 2 + 0.08,
          maxZ: cz + openingWidth / 2,
        };
        const cNorth = {
          minX: cx - 0.45,
          maxX: cx + 0.45,
          minY: floorY,
          maxY: floorY + doorH,
          minZ: cz - openingWidth / 2,
          maxZ: cz - centerGap / 2 - 0.08,
        };
        colliders.push(cSouth, cNorth);
        minimapWalls.push({ x: cx, z: cz - offsetFromCenter, w: 0.7, d: leafW, color: '#734b2b' });
        minimapWalls.push({ x: cx, z: cz + offsetFromCenter, w: 0.7, d: leafW, color: '#734b2b' });
      }
    };

    // Sub-floor sand desert base at y = -1.85 (cleanly below Pit at y = -1.2)
    const subGroundGeo = new THREE.PlaneGeometry(260, 260);
    geometries.push(subGroundGeo);
    const subGround = new THREE.Mesh(subGroundGeo, floorMat);
    subGround.rotation.x = -Math.PI / 2;
    subGround.position.y = -1.85;
    subGround.receiveShadow = true;
    group.add(subGround);

    // Main y = 0 courtyard ground slabs (leaving East Pit & Pit Ramp opening at x: 38..53, z: 2..23)
    addWalkablePlatform(91, 1.85, 106, -7.5, 0, 0, floorMat); // x: -53..38, z: -53..53
    addWalkablePlatform(15, 1.85, 55, 45.5, 0, -25.5, floorMat); // x: 38..53, z: -53..2
    addWalkablePlatform(15, 1.85, 30, 45.5, 0, 38, floorMat); // x: 38..53, z: 23..53

    // --- OUTER COMPOUND WALLS (108m x 108m, anchored down to y = -1.85 so Pit has no void gap) ---
    addBox(110, 12.35, 2.4, 0, -1.85, -54, tallWallMat, true, '#cbb086');
    addBox(110, 0.75, 2.7, 0, 10.5, -54, trimMat, false);
    addBox(110, 12.35, 2.4, 0, -1.85, 54, tallWallMat, true, '#cbb086');
    addBox(110, 0.75, 2.7, 0, 10.5, 54, trimMat, false);
    addBox(2.4, 12.35, 110, -54, -1.85, 0, tallWallMat, true, '#cbb086');
    addBox(2.7, 0.75, 110, -54, 10.5, 0, trimMat, false);
    addBox(2.4, 12.35, 110, 54, -1.85, 0, tallWallMat, true, '#cbb086');
    addBox(2.7, 0.75, 110, 54, 10.5, 0, trimMat, false);

    // Distant low-poly GoldSrc Middle-Eastern sandstone towers & domes beyond perimeter
    addBox(24, 17, 18, -70, -1.85, -62, sandDuneMat, false);
    addBox(12, 4, 12, -70, 15.15, -62, trimMat, false);
    addBox(28, 21, 18, 72, -1.85, -58, sandDuneMat, false);
    addBox(10, 5, 10, 72, 19.15, -58, trimMat, false);
    addBox(22, 15, 18, 74, -1.85, 58, sandDuneMat, false);
    addBox(20, 14, 18, -72, -1.85, 56, sandDuneMat, false);

    // =========================================================================
    // 1. TERRORIST SPAWN (South, Elevated Sandstone Terrace y = 1.8m)
    // =========================================================================
    addWalkablePlatform(72, 1.8, 15, 0, 1.8, 45.5, floorMat); // x: -36..36, z: 38..53
    // Front & side retaining walls (leaving 3 clean 10m-wide ramps open!)
    addBox(8, 1.8, 1.4, -32, 0, 37.8, wallMat, true, '#cbb086');
    addBox(11, 1.8, 1.4, -12.5, 0, 37.8, wallMat, true, '#cbb086');
    addBox(17, 1.8, 1.4, 11.5, 0, 37.8, wallMat, true, '#cbb086');
    addBox(6, 1.8, 1.4, 33, 0, 37.8, wallMat, true, '#cbb086');
    addBox(1.4, 1.8, 15, -36, 0, 45.5, wallMat, true, '#cbb086');
    addBox(1.4, 1.8, 15, 36, 0, 45.5, wallMat, true, '#cbb086');
    // Three iconic T-Spawn Ramps: West (Tunnels), Center (Suicide/Mid), East (Long)
    addRamp(10, 8, -23, 34, 'z', 0, 1.8, floorMat);
    addRamp(10, 8, -2, 34, 'z', 0, 1.8, floorMat);
    addRamp(10, 8, 25, 34, 'z', 0, 1.8, floorMat);
    // T-Spawn rear colonnade pillars, arches & wooden crates
    [-26, -12, 2, 16, 30].forEach((px) => {
      addBox(2.2, 5.2, 2.2, px, 1.8, 50.8, wallMat, true, '#cbb086');
    });
    addBox(60, 1.4, 2.4, 2, 7.0, 50.8, wallMat, false);
    addTacticalCrate(2.2, 2.0, 2.2, -14, 1.8, 43, crateMat, true, '#8f6338');
    addTacticalCrate(2.2, 2.0, 2.2, 14, 1.8, 43, crateMat, true, '#8f6338');
    addTacticalCrate(2.0, 2.0, 2.0, 16.5, 1.8, 43, crateMat, true, '#8f6338');
    // Low T-Spawn sniper parapet framing Suicide Mid peek
    addBox(1.2, 0.85, 2.0, -7.6, 1.8, 38.2, trimMat, true, '#bfa278');
    addBox(1.2, 0.85, 2.0, 3.6, 1.8, 38.2, trimMat, true, '#bfa278');

    // =========================================================================
    // 2. OUTSIDE TUNNELS, UPPER TUNNELS & LOWER TUNNELS (West Side)
    // =========================================================================
    // Outside Tunnels T-side courtyard crates
    addBox(2.4, 2.2, 2.4, -30, 0, 29, crateMat, true, '#8f6338');
    addBox(2.4, 2.2, 2.4, -45, 0, 31, crateMat, true, '#8f6338');

    // Upper Tunnels raised stone floor (y = 0.8m, x: -53..-26, z: -4..22)
    addWalkablePlatform(27, 0.8, 26, -39.5, 0.8, 9, tunnelFloorMat);
    // Ramp from Upper Tunnels (y=0.8 at z=22) down to Outside Tunnels (y=0 at z=28)
    addRamp(10, 6, -37, 25, 'z', 0.8, 0, tunnelFloorMat);
    // Retaining wall & arched stone entrance at z = 22
    addBox(11, 6.8, 2.2, -47.5, 0, 22, wallMat, true, '#cbb086');
    addBox(8, 6.8, 2.2, -28, 0, 22, wallMat, true, '#cbb086');
    addArchway('z', -37, 0.8, 22, 10, 2.2, 4.0, wallMat);

    // Upper Tunnels interior stone roof (y = 4.8m..5.8m) & central pillar & crates
    addBox(27, 1.0, 26, -39.5, 4.8, 9, tunnelWallMat, true, '#8b7e6d');
    addBox(3.4, 4.8, 3.4, -42, 0.8, 10, tunnelWallMat, true, '#8b7e6d');
    addBox(2.2, 2.1, 2.2, -32, 0.8, 16, crateMat, true, '#8f6338');
    addBox(2.4, 2.1, 2.4, -48, 0.8, 2, crateMat, true, '#8f6338');

    // Warm GoldSrc tunnel wall lanterns (lightweight, atmospheric)
    const tunnelLight = new THREE.PointLight(0xffb86b, 3.2, 22, 1.4);
    tunnelLight.position.set(-36, 4.2, 9);
    group.add(tunnelLight);
    addBox(0.35, 0.55, 0.55, -27.2, 3.6, 14, lanternGlowMat, false);
    addBox(0.35, 0.55, 0.55, -52.5, 3.6, 8, lanternGlowMat, false);

    // East wall of Upper Tunnels (x = -26), leaving z: 2..10 open into Lower Tunnels
    addBox(2.2, 5.8, 6, -26, 0, -1, tunnelWallMat, true, '#8b7e6d');
    addBox(2.2, 5.8, 12, -26, 0, 16, tunnelWallMat, true, '#8b7e6d');
    addArchway('x', -26, 0.8, 6, 8, 2.2, 3.8, tunnelWallMat);

    // Lower Tunnels (x: -26..-12, z: 2..10) sloping down from Upper (0.8) to Mid (0)
    addRamp(8, 8, -22, 6, 'x', 0.8, 0, tunnelFloorMat);
    addBox(14, 5.8, 1.8, -19, 0, 1.1, tunnelWallMat, true, '#8b7e6d');
    addBox(14, 5.8, 1.8, -19, 0, 10.9, tunnelWallMat, true, '#8b7e6d');
    addBox(14, 1.0, 11.6, -19, 4.4, 6, tunnelWallMat, true, '#8b7e6d');
    addArchway('x', -12, 0, 6, 8, 2.2, 4.0, wallMat);

    // =========================================================================
    // 3. BOMBSITE B, B DOORS & B WINDOW (North-West, y = 0.8m)
    // =========================================================================
    addWalkablePlatform(31, 0.8, 49, -37.5, 0.8, -28.5, floorMat); // x: -53..-22, z: -53..-4
    // Wall & archway separating Upper Tunnels from Bombsite B (z = -4)
    addBox(11, 7.2, 2.2, -47.5, 0, -4, wallMat, true, '#cbb086');
    addBox(11, 7.2, 2.2, -27.5, 0, -4, wallMat, true, '#cbb086');
    addArchway('z', -37.5, 0.8, -4, 9, 2.2, 4.2, tunnelWallMat);

    // B Back Plat (elevated platform y = 1.6m at NW corner)
    addWalkablePlatform(14, 0.8, 17, -46, 1.6, -44.5, floorMat); // x: -53..-39, z: -53..-36
    addRamp(6, 10, -36, -41, 'x', 1.6, 0.8, floorMat);
    addBox(14, 0.8, 1.2, -46, 0.8, -36, wallMat, true, '#cbb086');
    addBox(1.2, 0.8, 7, -39, 0.8, -49.5, wallMat, true, '#cbb086');
    addTacticalCrate(2.2, 2.0, 2.2, -47, 1.6, -46, crateMat, true, '#8f6338');

    // Bombsite B tactical crate stacks, armored SUV cover & Closet cover
    addTacticalCrate(2.6, 2.2, 2.6, -33, 0.8, -27, crateMat, true, '#8f6338');
    addTacticalCrate(2.0, 2.0, 2.0, -33, 3.0, -27, crateMat, true, '#8f6338');
    addTacticalCrate(2.4, 2.0, 2.4, -41, 0.8, -25, crateMat, true, '#8f6338');
    addCoverVehicle(3.2, 1.7, 5.2, -49, 0.8, -16, 0x5c5346, '#4b321c'); // B Car armored desert SUV
    addTacticalCrate(2.4, 2.2, 2.4, -27, 0.8, -44, crateMat, true, '#8f6338'); // B Closet crates

    bombsiteB = { id: 'B', center: new THREE.Vector3(-36, 0.8, -18), radius: 5.8 };
    addSiteMarker('B', -36, 0.8, -18, 'rgba(217, 119, 6, 0.9)');

    // East wall of Bombsite B (x = -22): B Doors (z: -23..-16) & B Window (z: -35..-29)
    addBox(2.2, 7.2, 12, -22, 0, -10, wallMat, true, '#cbb086'); // South of B Doors
    addBox(2.2, 7.2, 6, -22, 0, -26, wallMat, true, '#cbb086'); // Pillar between Doors & Window
    addBox(2.2, 7.2, 18, -22, 0, -44, wallMat, true, '#cbb086'); // North of B Window
    // B Doors archway + Classic wooden double doors + ramp down to CT Mid
    addArchway('x', -22, 0.8, -19.5, 7, 2.2, 4.2, wallMat);
    addDoubleWoodDoors('x', -22, 0.8, -19.5, 7, 4.0);
    addRamp(7, 7, -18.5, -19.5, 'x', 0.8, 0, floorMat);
    // B Window opening (chest/jump height peek) + boost crates
    addBox(2.2, 1.65, 6, -22, 0, -32, wallMat, true, '#cbb086'); // Window sill
    addArchway('x', -22, 0.8, -32, 6, 2.2, 4.0, wallMat);
    addBox(1.8, 0.85, 2.4, -20.0, 0, -32, crateMat, true, '#8f6338'); // CT Mid window boost box
    addBox(1.6, 0.45, 2.4, -23.9, 0.8, -32, crateMat, true, '#8f6338'); // B side step box

    // =========================================================================
    // 4. MID, XBOX, MID DOUBLE DOORS, CT MID & SHORT A / CATWALK
    // =========================================================================
    // West wall separating Mid from Outside Tunnels (x = -12, leaving Lower Tunnels open z: 2..10)
    addBox(2.2, 6.8, 28, -12, 0, 24, wallMat, true, '#cbb086'); // z: 10..38
    addBox(2.2, 6.8, 10, -12, 0, -3, wallMat, true, '#cbb086'); // z: -8..2
    // Top Mid / Suicide divider & cover crate
    addBox(1.6, 3.6, 12, 4.5, 0, 28, wallMat, true, '#cbb086');
    addBox(2.4, 2.0, 2.4, -8.5, 0, 20, crateMat, true, '#8f6338');
    // Iconic Mid XBOX next to Short A stairs
    addBox(2.4, 2.1, 2.4, 3.2, 0, 4.5, crateMat, true, '#8f6338');

    // Classic Mid Double Doors & Archway at z = -8 (center x = -2.7, opening -6.2..0.8)
    addBox(5.3, 7.5, 2.4, -8.85, 0, -8, wallMat, true, '#cbb086');
    addBox(5.4, 7.5, 2.4, 3.5, 0, -8, wallMat, true, '#cbb086');
    addArchway('z', -2.7, 0, -8, 7.0, 2.4, 4.5, wallMat);
    addDoubleWoodDoors('z', -2.7, 0, -8, 7.0, 4.3);

    // Short A / Catwalk (x: 6.2..15.2, z: -26..0, y = 1.5m) + Stairs Ramp (z: 0..8)
    addRamp(8.4, 8, 10.4, 4, 'z', 1.5, 0, floorMat);
    addWalkablePlatform(9, 1.5, 26, 10.7, 1.5, -13, floorMat);
    // Retaining wall under Catwalk West edge + Waist Parapet overlooking Mid/CT Mid
    addBox(1.2, 1.5, 26, 6.2, 0, -13, wallMat, true, '#cbb086');
    addBox(1.0, 1.0, 26, 6.2, 1.5, -13, trimMat, true, '#bfa278');

    // Short A Elbow turning East onto Bombsite A (x: 6.2..22, z: -34..-26, y = 1.5m)
    addWalkablePlatform(15.8, 1.5, 8, 14.1, 1.5, -30, floorMat);
    addBox(1.2, 1.5, 8, 6.2, 0, -30, wallMat, true, '#cbb086'); // West retaining edge
    addBox(1.0, 1.0, 8, 6.2, 1.5, -30, trimMat, true, '#bfa278');
    addBox(15.8, 1.5, 1.2, 14.1, 0, -34, wallMat, true, '#cbb086'); // North retaining edge facing CT Mid
    addBox(15.8, 1.0, 1.0, 14.1, 1.5, -34, trimMat, true, '#bfa278');
    // Cover crates on Short A corner
    addBox(2.0, 1.9, 2.0, 13.5, 1.5, -28.2, crateMat, true, '#8f6338');

    // CT Mid Crates (Double stack & Ninja box)
    addTacticalCrate(2.2, 2.0, 2.2, -5.5, 0, -23, crateMat, true, '#8f6338');
    addTacticalCrate(1.8, 1.8, 1.8, -5.5, 2.0, -23, crateMat, true, '#8f6338');
    addTacticalCrate(2.0, 1.9, 2.0, 3.8, 0, -20, crateMat, true, '#8f6338');

    // =========================================================================
    // 5. A LONG DOORS HOUSE, LONG A, PIT, BOMBSITE A & CT SPAWN
    // =========================================================================
    // Spine Wall separating Mid/Catwalk from Long A (x = 16, z: -26..24)
    addBox(2.2, 7.6, 50, 16, 0, -1, tallWallMat, true, '#cbb086');

    // Outside Long courtyard crate
    addBox(2.2, 2.0, 2.2, 20.5, 0, 29, crateMat, true, '#8f6338');

    // A Long Doors House ("Long House / Bedroom", x: 22..36, z: 14..24)
    addBox(2.0, 6.4, 10, 22, 0, 19, wallMat, true, '#cbb086'); // West wall
    addBox(2.0, 6.4, 10, 36, 0, 19, wallMat, true, '#cbb086'); // East wall
    addBox(6.0, 6.4, 2.0, 19, 0, 24, wallMat, true, '#cbb086'); // Connects spine to Long House
    addBox(17.0, 6.4, 2.0, 44.5, 0, 24, wallMat, true, '#cbb086'); // Wall South of Pit
    // Long House roof slab (y = 4.6..5.6m)
    addBox(16, 1.0, 11.6, 29, 4.6, 19, wallMat, true, '#cbb086');
    const longHouseLight = new THREE.PointLight(0xffc98a, 2.4, 16, 1.4);
    longHouseLight.position.set(29, 4.0, 19);
    group.add(longHouseLight);

    // Long House South Entry Doors (z = 24, opening x: 25.5..32.5)
    addBox(3.5, 6.4, 2.0, 23.75, 0, 24, wallMat, true, '#cbb086');
    addBox(3.5, 6.4, 2.0, 34.25, 0, 24, wallMat, true, '#cbb086');
    addArchway('z', 29, 0, 24, 7.0, 2.0, 4.3, wallMat);
    addDoubleWoodDoors('z', 29, 0, 24, 7.0, 4.1);

    // Long House North Exit Doors facing Long A (z = 14, opening x: 25.5..32.5)
    addBox(3.5, 6.4, 2.0, 23.75, 0, 14, wallMat, true, '#cbb086');
    addBox(3.5, 6.4, 2.0, 34.25, 0, 14, wallMat, true, '#cbb086');
    addArchway('z', 29, 0, 14, 7.0, 2.0, 4.3, wallMat);
    addDoubleWoodDoors('z', 29, 0, 14, 7.0, 4.1);

    // Long A Pit (East side x: 38..53, z: 8..23, y = -1.2m) + Ramp + Cover Crate
    addWalkablePlatform(15, 0.65, 15, 45.5, -1.2, 15.5, floorMat);
    addRamp(15, 6, 45.5, 5, 'z', 0, -1.2, floorMat);
    addBox(2.6, 2.0, 2.6, 44, -1.2, 17, crateMat, true, '#8f6338');

    // Long A Cover Crates & "A Car"
    addTacticalCrate(2.4, 2.1, 2.4, 22, 0, 3, crateMat, true, '#8f6338');
    addTacticalCrate(2.2, 2.0, 2.2, 31, 0, -5, crateMat, true, '#8f6338');
    addCoverVehicle(3.0, 1.8, 5.4, 48, 0, -10, 0x4b5346, '#4b321c'); // A Car desert vehicle cover

    // --- BOMBSITE A (North-East Plateau x: 22..53, z: -53..-28, y = 1.5m) ---
    addWalkablePlatform(31, 1.5, 25, 37.5, 1.5, -40.5, floorMat);
    // Retaining walls along Short Elbow & Bombsite A South edge
    addBox(6.8, 1.5, 1.2, 18.6, 0, -26, wallMat, true, '#cbb086');
    addBox(14.0, 1.5, 1.4, 29, 0, -28, wallMat, true, '#cbb086');
    addBox(1.2, 1.5, 4.5, 35.8, 0, -25.75, wallMat, true, '#cbb086');
    // A Ramp (x: 36..53, z: -28..-20) sloping from Long A (0) up to Bombsite A (1.5)
    addRamp(17, 8, 44.5, -24, 'z', 1.5, 0, floorMat);

    // Retaining wall between Bombsite A and CT Spawn (x = 22, z: -37..-28)
    addBox(1.4, 1.5, 9, 22, 0, -32.5, wallMat, true, '#cbb086');
    // CT Ramp / Elevator (x: 14..22, z: -52..-37) sloping from CT Spawn (0) up to Site A (1.5)
    addRamp(8, 15, 18, -44.5, 'x', 0, 1.5, floorMat);

    // Classic Bombsite A Crates & Goose Corner
    addTacticalCrate(2.4, 2.2, 2.4, 32, 1.5, -35, crateMat, true, '#8f6338');
    addTacticalCrate(2.0, 2.0, 2.0, 32, 3.7, -35, crateMat, true, '#8f6338');
    addTacticalCrate(2.4, 2.2, 2.4, 40, 1.5, -37, crateMat, true, '#8f6338');
    addTacticalCrate(2.2, 2.0, 2.2, 27, 1.5, -41, crateMat, true, '#8f6338');
    addTacticalCrate(2.2, 2.0, 2.2, 49, 1.5, -45, crateMat, true, '#8f6338'); // Goose corner crate

    bombsiteA = { id: 'A', center: new THREE.Vector3(36, 1.5, -35), radius: 5.8 };
    addSiteMarker('A', 36, 1.5, -35, 'rgba(217, 119, 6, 0.9)');

    // --- CT SPAWN & CLASSIC CT OVERPASS ARCHWAY (North, z: -52..-36) ---
    addBox(4.0, 7.2, 2.4, -19, 0, -36, wallMat, true, '#cbb086');
    addBox(4.0, 7.2, 2.4, 12, 0, -36, wallMat, true, '#cbb086');
    addArchway('z', -3.5, 0, -36, 27, 2.4, 4.4, wallMat);
    // CT Spawn Wooden Crates & North Colonnade
    addTacticalCrate(2.4, 2.2, 2.4, 10, 0, -47, crateMat, true, '#8f6338');
    addTacticalCrate(2.2, 2.0, 2.2, -14, 0, -46, crateMat, true, '#8f6338');
    [-14, -4, 6].forEach((px) => {
      addBox(2.0, 5.2, 2.0, px, 0, -51.8, wallMat, true, '#cbb086');
    });

    ctSpawns = [
      new THREE.Vector3(-4, 0, -45),
      new THREE.Vector3(2, 0, -45),
      new THREE.Vector3(-8, 0, -47),
      new THREE.Vector3(6, 0, -47),
      new THREE.Vector3(-1, 0, -43),
    ];
    tSpawns = [
      new THREE.Vector3(-2, 1.8, 45),
      new THREE.Vector3(-8, 1.8, 45),
      new THREE.Vector3(5, 1.8, 45),
      new THREE.Vector3(-18, 1.8, 44),
      new THREE.Vector3(18, 1.8, 44),
    ];

    navNodes = [
      { id: 0, name: 'T Spawn', pos: new THREE.Vector3(-2, 1.8, 44), neighbors: [1, 18, 19], zone: 'T' },
      { id: 1, name: 'Top Mid', pos: new THREE.Vector3(-2, 0, 26), neighbors: [0, 3, 4], zone: 'MID' },
      { id: 2, name: 'Outside Long', pos: new THREE.Vector3(29, 0, 29), neighbors: [18, 5], zone: 'T' },
      { id: 3, name: 'Mid', pos: new THREE.Vector3(-2.5, 0, 6), neighbors: [1, 4, 7, 12], zone: 'MID', isHoldSpot: true },
      { id: 4, name: 'Short A Stairs', pos: new THREE.Vector3(10.4, 0.75, 4), neighbors: [1, 3, 8], zone: 'A' },
      { id: 5, name: 'A Long Doors', pos: new THREE.Vector3(29, 0, 19), neighbors: [2, 6], zone: 'A' },
      { id: 6, name: 'Long A', pos: new THREE.Vector3(36, 0, 0), neighbors: [5, 16, 20], zone: 'A', isHoldSpot: true },
      { id: 7, name: 'Mid Doors', pos: new THREE.Vector3(-2.7, 0, -8), neighbors: [3, 13], zone: 'MID', isHoldSpot: true },
      { id: 8, name: 'Short A / Catwalk', pos: new THREE.Vector3(10.5, 1.5, -14), neighbors: [4, 21], zone: 'A', isHoldSpot: true },
      { id: 9, name: 'Bombsite A', pos: new THREE.Vector3(36, 1.5, -35), neighbors: [20, 21, 22], zone: 'A', isHoldSpot: true },
      { id: 10, name: 'Outside Tunnels', pos: new THREE.Vector3(-34, 0, 30), neighbors: [19, 11], zone: 'T' },
      { id: 11, name: 'Upper Tunnels', pos: new THREE.Vector3(-36, 0.8, 8), neighbors: [10, 12, 14], zone: 'B', isHoldSpot: true },
      { id: 12, name: 'Lower Tunnels', pos: new THREE.Vector3(-18, 0.2, 6), neighbors: [3, 11], zone: 'MID', isHoldSpot: true },
      { id: 13, name: 'CT Mid', pos: new THREE.Vector3(-6, 0, -21), neighbors: [7, 15, 17], zone: 'CT', isHoldSpot: true },
      { id: 14, name: 'Bombsite B', pos: new THREE.Vector3(-36, 0.8, -18), neighbors: [11, 17], zone: 'B', isHoldSpot: true },
      { id: 15, name: 'CT Spawn', pos: new THREE.Vector3(-1, 0, -44), neighbors: [13, 22], zone: 'CT' },
      { id: 16, name: 'Long A Pit', pos: new THREE.Vector3(45, -1.2, 14), neighbors: [6], zone: 'A', isHoldSpot: true },
      { id: 17, name: 'B Doors', pos: new THREE.Vector3(-18.5, 0.4, -19.5), neighbors: [13, 14], zone: 'B', isHoldSpot: true },
      { id: 18, name: 'T Ramp East', pos: new THREE.Vector3(25, 1.8, 42), neighbors: [0, 2], zone: 'T' },
      { id: 19, name: 'T Ramp West', pos: new THREE.Vector3(-23, 1.8, 42), neighbors: [0, 10], zone: 'T' },
      { id: 20, name: 'A Ramp', pos: new THREE.Vector3(44, 0.75, -24), neighbors: [6, 9], zone: 'A', isHoldSpot: true },
      { id: 21, name: 'Short A Elbow', pos: new THREE.Vector3(14, 1.5, -30), neighbors: [8, 9], zone: 'A' },
      { id: 22, name: 'CT Ramp A', pos: new THREE.Vector3(18, 0.75, -42), neighbors: [9, 15], zone: 'CT' },
    ];
    waypoints = navNodes.map((n) => n.pos);
  } else if (mapId === 'kasbah') {
    // =========================================================================
    // DE_OASIS / OASIS KASBAH — 128x128m BALANCED COMPETITIVE SCHEMATIC
    // CT-Spawn (North: -Z), T-Spawn (South: +Z), Middle (Center),
    // Bombsite A with Fountain & Apartments (West: -X),
    // Bombsite B with CT-Arcade & Lanes 2 (East: +X).
    // =========================================================================
    skyColor = 0x67b8f4;
    fogColor = 0xe5d4b7;
    fogDensity = 0.0032;
    tSpawnYaw = 0; // T Spawn at South facing North (-Z)
    ctSpawnYaw = Math.PI; // CT Spawn at North facing South (+Z)

    const sky = createProceduralSkyDome('kasbah', 280);
    geometries.push(sky.geometry);
    materials.push(sky.material);
    textures.push(...sky.textures);
    envMap = sky.envMap;
    group.add(sky.mesh);

    const floorMat = makePBRMat('mirage_cobble', 36, 36, { roughness: 0.86, metalness: 0.04, bumpScale: 0.055 }).mat;
    const tileMat = makePBRMat('mirage_tile', 18, 18, { roughness: 0.78, metalness: 0.05, bumpScale: 0.045 }).mat;
    const marketMat = makePBRMat('mirage_market_tile', 6, 6, { roughness: 0.68, metalness: 0.06, bumpScale: 0.035 }).mat;
    const wallMat = makePBRMat('mirage_stucco', 3.5, 1.8, { roughness: 0.85, metalness: 0.03, bumpScale: 0.05 }).mat;
    const tallWallMat = makePBRMat('mirage_stucco', 12, 2.4, { roughness: 0.86, metalness: 0.03, bumpScale: 0.05 }).mat;
    const trimMat = makePBRMat('terracotta_trim', 6, 1, { roughness: 0.74, metalness: 0.06, bumpScale: 0.045 }).mat;
    const crateMat = makePBRMat('crate', 1, 1, { roughness: 0.76, metalness: 0.06, bumpScale: 0.045 }).mat;
    const blueCrateMat = makePBRMat('blue_crate', 1, 1, { roughness: 0.44, metalness: 0.42, bumpScale: 0.04, envMapIntensity: 1.3 }).mat;
    const woodDoorMat = makePBRMat('mirage_wood_door', 1, 1.2, { roughness: 0.78, metalness: 0.08, bumpScale: 0.045 }).mat;
    const carpetMat = makePBRMat('mirage_carpet', 3, 6, { roughness: 0.9, metalness: 0.02, bumpScale: 0.03 }).mat;
    const redAwningMat = makePBRMat('awning_red', 3, 1, { roughness: 0.86, side: THREE.DoubleSide, bumpScale: 0.02 }).mat;
    const cobaltAwningMat = makePBRMat('awning_cobalt', 3, 1, { roughness: 0.86, side: THREE.DoubleSide, bumpScale: 0.02 }).mat;
    const { mat: waterMat, pbr: waterPbr } = makePBRMat('aztec_water', 8, 8, {
      roughness: 0.1,
      metalness: 0.25,
      bumpScale: 0.06,
      envMapIntensity: 1.85,
      transparent: true,
      opacity: 0.84,
    });
    mapUpdateFn = (_elapsed, dt) => {
      waterPbr.map.offset.x += dt * 0.03;
      waterPbr.bumpMap.offset.x += dt * 0.03;
      waterPbr.map.offset.y += dt * 0.018;
      waterPbr.bumpMap.offset.y += dt * 0.018;
    };

    const foliageMat = makePBRMat('aztec_foliage', 2, 2, { roughness: 0.8, metalness: 0.02, bumpScale: 0.04 }).mat;
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e4322, roughness: 0.92, metalness: 0.02 });
    const potMat = new THREE.MeshStandardMaterial({ color: 0xb45a3a, roughness: 0.74, metalness: 0.06 });

    materials.push(trunkMat, potMat);

    const addArchway = (
      axis: 'x' | 'z',
      cx: number,
      floorY: number,
      cz: number,
      span: number,
      depth: number,
      clearHeight: number,
      archMat: THREE.Material = wallMat
    ) => {
      const lintelH = 1.6;
      const shoulder = Math.min(1.1, span * 0.16);
      if (axis === 'z') {
        addBox(span + 0.8, lintelH, depth, cx, floorY + clearHeight, cz, archMat, false);
        addBox(span + 1.0, 0.32, depth + 0.2, cx, floorY + clearHeight + lintelH, cz, trimMat, false);
        addBox(shoulder, 0.7, depth, cx - span / 2 + shoulder / 2, floorY + clearHeight - 0.7, cz, trimMat, false);
        addBox(shoulder, 0.7, depth, cx + span / 2 - shoulder / 2, floorY + clearHeight - 0.7, cz, trimMat, false);
      } else {
        addBox(depth, lintelH, span + 0.8, cx, floorY + clearHeight, cz, archMat, false);
        addBox(depth + 0.2, 0.32, span + 1.0, cx, floorY + clearHeight + lintelH, cz, trimMat, false);
        addBox(depth, 0.7, shoulder, cx, floorY + clearHeight - 0.7, cz - span / 2 + shoulder / 2, trimMat, false);
        addBox(depth, 0.7, shoulder, cx, floorY + clearHeight - 0.7, cz + span / 2 - shoulder / 2, trimMat, false);
      }
    };

    const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e1812, roughness: 0.96, metalness: 0.02 });
    const darkFloorMat = new THREE.MeshBasicMaterial({ color: 0x050302, transparent: true, opacity: 0.56, depthWrite: false });
    const darkWallTintMat = new THREE.MeshBasicMaterial({ color: 0x070504, transparent: true, opacity: 0.44, depthWrite: false, side: THREE.DoubleSide });
    const lampMetalMat = new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.5, metalness: 0.7 });
    const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
    materials.push(roofDarkMat, darkFloorMat, darkWallTintMat, lampMetalMat, lampGlowMat);

    const addCoveredRoofWithLamp = (
      rx: number,
      ry: number,
      rz: number,
      rw: number,
      rd: number,
      floorY: number,
      lampSpots: [number, number][]
    ) => {
      // Exterior sunlit stucco roof + dark shaded interior underside ceiling (non-solid so radar stays readable)
      addBox(rw, 0.36, rd, rx, ry + 0.24, rz, wallMat, false);
      addBox(Math.max(1, rw - 0.5), 0.22, Math.max(1, rd - 0.5), rx, ry - 0.02, rz, roofDarkMat, false);

      // Dark interior floor shadow tint inside roofed building/corridor
      const darkFloorGeo = new THREE.PlaneGeometry(Math.max(1, rw - 1.4), Math.max(1, rd - 1.4));
      geometries.push(darkFloorGeo);
      const darkFloor = new THREE.Mesh(darkFloorGeo, darkFloorMat);
      darkFloor.rotation.x = -Math.PI / 2;
      darkFloor.position.set(rx, floorY + 0.03, rz);
      group.add(darkFloor);

      // Hanging Moroccan lantern fixtures + warm PointLights illuminating the dark interior
      lampSpots.forEach(([lx, lz]) => {
        const lanternY = Math.max(floorY + 3.6, ry - 1.35);
        const cordH = Math.max(0.4, ry - lanternY);
        addBox(0.08, cordH, 0.08, lx, lanternY, lz, lampMetalMat, false);
        addBox(0.56, 0.14, 0.56, lx, lanternY - 0.14, lz, lampMetalMat, false);
        addBox(0.36, 0.44, 0.36, lx, lanternY - 0.58, lz, lampGlowMat, false);
        const lampLight = new THREE.PointLight(0xffb454, 2.9, 22, 1.45);
        lampLight.position.set(lx, lanternY - 0.82, lz);
        group.add(lampLight);
      });
    };

    // --- 1. SUB-GROUND & WALKABLE GROUND SLABS ---
    // Safety bedrock floor
    addWalkablePlatform(260, 1.0, 260, 0, -2.1, 0, floorMat);

    // Main ground slabs partitioned around the Underpass trench (x: -9..-3, z: -14..+12)
    addWalkablePlatform(54, 2.0, 126, -36.5, 0, 0, floorMat); // West ground (x: -63.5..-9.5)
    addWalkablePlatform(60, 2.0, 126, 27.5, 0, 0, floorMat); // East ground (x: -2.5..+57.5)
    addWalkablePlatform(7, 2.0, 48, -6, 0, -38, floorMat); // North center strip (x: -9.5..-2.5, z: -62..-14)
    addWalkablePlatform(7, 2.0, 50, -6, 0, 37, floorMat); // South center strip (x: -9.5..-2.5, z: +12..+62)

    // Outer courtyard apron outside perimeter walls
    addBox(320, 0.4, 96, 0, -0.4, -110, floorMat, false);
    addBox(320, 0.4, 96, 0, -0.4, 110, floorMat, false);
    addBox(96, 0.4, 128, -114, -0.4, 0, floorMat, false);
    addBox(96, 0.4, 128, 114, -0.4, 0, floorMat, false);

    // --- 2. OUTER PERIMETER (126m x 126m arena) ---
    addBox(126, 10.6, 2.4, 0, -1.6, -62, tallWallMat, true, '#dfcaa7');
    addBox(126, 0.7, 2.7, 0, 8.9, -62, trimMat, false);
    addBox(126, 10.6, 2.4, 0, -1.6, 62, tallWallMat, true, '#dfcaa7');
    addBox(126, 0.7, 2.7, 0, 8.9, 62, trimMat, false);
    addBox(2.4, 10.6, 126, -62, -1.6, 0, tallWallMat, true, '#dfcaa7');
    addBox(2.7, 0.7, 126, -62, 8.9, 0, trimMat, false);
    addBox(2.4, 10.6, 126, 62, -1.6, 0, tallWallMat, true, '#dfcaa7');
    addBox(2.7, 0.7, 126, 62, 8.9, 0, trimMat, false);

    // Distant Moroccan skyline
    const skylineMat = new THREE.MeshStandardMaterial({ color: 0xd9ba8c, roughness: 0.9 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xa44a34, roughness: 0.7 });
    materials.push(skylineMat, domeMat);
    addBox(26, 22, 18, -74, 0, -68, skylineMat, false);
    addBox(12, 6, 12, -74, 22, -68, domeMat, false);
    addBox(30, 26, 20, 72, 0, -66, skylineMat, false);
    addBox(14, 7, 14, 72, 26, -66, trimMat, false);
    addBox(24, 18, 20, 74, 0, 68, skylineMat, false);
    addBox(22, 20, 18, -72, 0, 68, skylineMat, false);

    // --- 3. CT-SPAWN (TOP / NORTH: x: -8..+16, z: -58..-42) ---
    // Awnings, partial shaded portico roof & decorative cedar doors on North perimeter
    addBox(6.0, 0.25, 14, -2, 5.4, -60.5, cobaltAwningMat, false);
    addBox(6.0, 0.25, 14, 10, 5.4, -60.5, redAwningMat, false);
    addBox(3.4, 3.8, 0.35, -2, 0, -60.6, woodDoorMat, false);
    addBox(3.4, 3.8, 0.35, 10, 0, -60.6, woodDoorMat, false);
    addTacticalCrate(2.6, 2.2, 2.6, -4, 0, -49, crateMat, true, '#9a6b3e');
    addTacticalCrate(2.0, 2.0, 2.0, -4, 2.2, -49, blueCrateMat, true, '#3e5347');
    addTacticalCrate(2.4, 2.2, 2.4, 12, 0, -49, crateMat, true, '#9a6b3e');
    addCoveredRoofWithLamp(3.0, 6.8, -56.5, 24.0, 9.0, 0, [
      [-2.0, -56.5],
      [9.0, -56.5],
    ]);

    // CT Spawn West boundary wall with CT-to-A Arch
    addBox(2.0, 7.2, 16, -10, 0, -50, wallMat, true, '#dfcaa7');
    addArchway('x', -10, 0, -36, 8, 2.0, 4.4, wallMat); // Passage to Site A
    addBox(2.0, 7.2, 12, -10, 0, -26, wallMat, true, '#dfcaa7');

    // CT Spawn East boundary wall with CT-Arcade entrance
    addBox(2.0, 7.2, 16, 16, 0, -50, wallMat, true, '#dfcaa7');
    addArchway('x', 16, 0, -36, 8, 2.0, 4.4, wallMat); // Entrance into CT-Arcade
    addBox(2.0, 7.2, 12, 16, 0, -26, wallMat, true, '#dfcaa7');

    // --- 4. CT-MID & MID DOORS (z: -42..-14) ---
    // North-South passage from CT Spawn down to Middle (covered roof + dark interior + warm lamps)
    addBox(1.8, 6.8, 20, -5.5, 0, -28, wallMat, true, '#dfcaa7'); // West CT-Mid wall
    addBox(1.8, 6.8, 20, 7.5, 0, -28, wallMat, true, '#dfcaa7'); // East CT-Mid wall
    addCoveredRoofWithLamp(1.0, 6.8, -28.0, 14.8, 20.0, 0, [
      [1.0, -33.0],
      [1.0, -23.0],
    ]);

    // Mid Doors Wall (z = -14) separating CT territory from Middle
    addBox(9.0, 7.2, 2.2, -10, 0, -14, tallWallMat, true, '#dfcaa7'); // West of Mid Doors
    addBox(9.0, 7.2, 2.2, 10, 0, -14, tallWallMat, true, '#dfcaa7'); // East of Mid Doors
    addArchway('z', 0, 0, -14, 7.2, 2.2, 4.4, wallMat); // Mid Doors Archway
    // Mid Doors: Double wooden doors slightly ajar
    addBox(2.6, 3.8, 0.35, -1.8, 0, -14.2, woodDoorMat, true, '#5e3c23', 0.28);
    addBox(2.6, 3.8, 0.35, 1.8, 0, -14.2, woodDoorMat, true, '#5e3c23', -0.28);

    // --- 5. MIDDLE, UNDERPASS & CATWALK (x: -14..+14, z: -14..+14) ---
    // Underpass Sunken Trench (x: -9..-3, z: -14..+12, y = -1.6m)
    addWalkablePlatform(6.0, 0.4, 16.0, -6.0, -1.6, -1.0, tileMat);
    addRamp(6.0, 8.0, -6.0, -10.0, 'z', 0, -1.6, tileMat); // North stairs entering Underpass (z: -14 to -6)
    addRamp(6.0, 8.0, -6.0, 8.0, 'z', -1.6, 0, tileMat); // South stairs exiting Underpass (z: +4 to +12)
    // Trench retaining walls + dark trench floor shading
    addBox(1.0, 2.6, 16.0, -9.5, -1.9, -1.0, wallMat, true, '#c4a67d');
    addBox(1.0, 2.6, 16.0, -2.5, -1.9, -1.0, wallMat, true, '#c4a67d');
    const underpassDarkFloorGeo = new THREE.PlaneGeometry(5.6, 15.6);
    geometries.push(underpassDarkFloorGeo);
    const underpassDarkFloor = new THREE.Mesh(underpassDarkFloorGeo, darkFloorMat);
    underpassDarkFloor.rotation.x = -Math.PI / 2;
    underpassDarkFloor.position.set(-6.0, -1.57, -1.0);
    group.add(underpassDarkFloor);
    const underpassLight = new THREE.PointLight(0xffb454, 2.6, 18, 1.5);
    underpassLight.position.set(-6, 0.2, -1.0);
    group.add(underpassLight);

    // Catwalk & Catwalk Stairs (West side of Middle)
    // Stairs rising from ground y=0 at z=+10 up to y=1.6m at z=+2
    addRamp(5.0, 8.0, -12.5, 6.0, 'z', 1.6, 0, tileMat);
    // Catwalk platform overlooking Middle at y = 1.6m (x: -15..-10, z: -14..+2)
    addWalkablePlatform(5.0, 0.35, 16.0, -12.5, 1.6, -6.0, tileMat);
    colliders.push({ minX: -15, maxX: -10, minY: 1.25, maxY: 1.6, minZ: -14, maxZ: 2 });
    minimapWalls.push({ x: -12.5, z: -6.0, w: 5.0, d: 16.0, color: '#a8967d' });
    // Catwalk parapet wall facing Middle
    addBox(0.8, 0.95, 16.0, -9.8, 1.6, -6.0, trimMat, true, '#b45a3a');

    // Catwalk bridge extending West toward Bomb Site A (x: -30..-15, z: -9..-3, y = 1.6m)
    addWalkablePlatform(15.0, 0.35, 6.0, -22.5, 1.6, -6.0, tileMat);
    colliders.push({ minX: -30, maxX: -15, minY: 1.25, maxY: 1.6, minZ: -9, maxZ: -3 });
    addRamp(8.0, 6.0, -34.0, -6.0, 'x', 0, 1.6, tileMat); // Ramp down into Bomb Site A

    // Mid Box: Central tactical crate stack (x: +4, z: -2)
    addTacticalCrate(2.6, 2.2, 2.6, 4.0, 0, -2.0, crateMat, true, '#9a6b3e');
    addTacticalCrate(2.0, 2.0, 2.0, 4.0, 2.2, -2.0, blueCrateMat, true, '#3e5347');
    addTacticalCrate(1.8, 1.1, 1.8, 1.8, 0, -2.0, crateMat, true, '#9a6b3e');
    addBox(1.4, 1.3, 4.5, 6.5, 0, 4.5, trimMat, true, '#b45a3a'); // Mid sandbag cover

    // T-Ramp (North-West elevated overlook platform with shaded roof & lamp)
    addBox(6.0, 1.6, 6.0, -18.0, 0, -22.0, wallMat, true);
    addWalkablePlatform(6.0, 0.3, 6.0, -18.0, 1.6, -22.0, tileMat);
    addBox(6.4, 0.25, 6.4, -18.0, 5.2, -22.0, redAwningMat, false);
    addCoveredRoofWithLamp(-18.0, 5.6, -22.0, 6.8, 6.8, 1.6, [[-18.0, -22.0]]);

    // Connector: Middle to Bomb Site A (West exit of Middle)
    addBox(14.0, 6.8, 2.0, -22.0, 0, 6.0, wallMat, true, '#dfcaa7');
    addArchway('x', -14.0, 0, 0, 8.0, 2.0, 4.4, wallMat);

    // LANES 2: Middle to Bomb Site B (roofed corridor + dark interior + lamp)
    addBox(16.0, 6.8, 1.8, 22.0, 0, -5.0, wallMat, true, '#dfcaa7'); // North wall of Lanes 2
    addBox(16.0, 6.8, 1.8, 22.0, 0, 5.0, wallMat, true, '#dfcaa7'); // South wall of Lanes 2
    addArchway('x', 14.0, 0, 0, 7.2, 2.0, 4.4, wallMat); // Middle exit to Lanes 2
    addCoveredRoofWithLamp(22.0, 6.8, 0.0, 16.0, 11.8, 0, [[22.0, 0.0]]);

    // --- 6. BOMB SITE A (WEST / LEFT: x = -44, z = +2 — OPEN SKY COURTYARD) ---
    // Central Octagonal Stone Fountain
    const fountainR = 3.4;
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      const fx = -44 + Math.cos(ang) * fountainR;
      const fz = 2 + Math.sin(ang) * fountainR;
      addBox(2.6, 0.85, 0.55, fx, 0, fz, trimMat, true, '#b45a3a', ang);
    }
    // Fountain water basin
    const waterGeo = new THREE.CylinderGeometry(fountainR - 0.25, fountainR - 0.25, 0.45, 16);
    geometries.push(waterGeo);
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(-44, 0.25, 2);
    waterMesh.receiveShadow = true;
    group.add(waterMesh);
    // Center fountain nozzle & pedestal
    addBox(1.2, 1.3, 1.2, -44, 0, 2, wallMat, true, '#dfcaa7');
    const nozzleGeo = new THREE.CylinderGeometry(0.85, 0.55, 0.45, 8);
    geometries.push(nozzleGeo);
    const nozzleMesh = new THREE.Mesh(nozzleGeo, trimMat);
    nozzleMesh.position.set(-44, 1.5, 2);
    group.add(nozzleMesh);

    // Apartments (Enclosed 2-story building with dark interior & warm lamps)
    addBox(10.0, 1.7, 24.0, -35.0, 0, 9.0, wallMat, true);
    addWalkablePlatform(10.0, 0.3, 24.0, -35.0, 1.8, 9.0, carpetMat);
    addBox(10.0, 5.2, 1.8, -35.0, 1.8, -3.0, wallMat, true, '#c9a675'); // North interior wall
    addBox(1.8, 5.2, 24.0, -30.0, 1.8, 9.0, wallMat, true, '#c9a675'); // East interior wall
    addCoveredRoofWithLamp(-35.0, 6.8, 9.0, 10.6, 24.4, 1.8, [
      [-35.0, 3.5],
      [-35.0, 14.5],
    ]);

    // Apartments Exit Balcony overlooking Fountain Courtyard (x: -36, z: 0)
    addWalkablePlatform(6.0, 0.35, 10.0, -36.0, 1.8, 0.0, tileMat);
    addBox(0.8, 0.9, 7.0, -39.2, 1.8, 0.0, trimMat, true, '#b45a3a'); // Balcony rail
    addBox(4.5, 0.25, 10.0, -37.0, 5.4, 0.0, cobaltAwningMat, false); // Awning
    addArchway('x', -39.0, 1.8, 0.0, 6.0, 1.8, 3.6, wallMat);
    // Stairs from Apartments down into Site A
    addRamp(5.0, 8.0, -36.0, 17.0, 'z', 1.8, 0, tileMat);

    // CT-Default Cover (Tactical stack at x: -48, z: -8)
    addTacticalCrate(2.8, 2.4, 2.8, -48.0, 0, -8.0, crateMat, true, '#9a6b3e');
    addTacticalCrate(2.2, 2.0, 2.2, -48.0, 2.4, -8.0, blueCrateMat, true, '#3e5347');
    addBox(3.4, 1.2, 1.0, -51.0, 0, -4.0, trimMat, true, '#b45a3a');

    // Market Stalls with weathered striped awnings
    addBox(3.2, 0.9, 1.8, -38.0, 0, 12.0, woodDoorMat, true, '#5e3c23');
    addBox(3.6, 0.2, 2.2, -38.0, 3.6, 12.0, redAwningMat, false);
    addBox(3.2, 0.9, 1.8, -51.0, 0, 8.0, woodDoorMat, true, '#5e3c23');
    addBox(3.6, 0.2, 2.2, -51.0, 3.6, 8.0, cobaltAwningMat, false);
    addBox(3.2, 0.9, 1.8, -51.0, 0, -12.0, woodDoorMat, true, '#5e3c23');
    addBox(3.6, 0.2, 2.2, -51.0, 3.6, -12.0, redAwningMat, false);

    bombsiteA = { id: 'A', center: new THREE.Vector3(-44, 0, 2), radius: 6.5 };
    addSiteMarker('A', -44, 0, 2, 'rgba(217, 119, 6, 0.9)');

    // --- 7. BOMB SITE B (EAST / RIGHT: x = +44, z = +2 — OPEN SKY COURTYARD) ---
    // CT-Arcade: Grand covered colonnade corridor from CT-Spawn into Site B (roofed + dark interior + lamps)
    addBox(1.8, 6.8, 24.0, 24.0, 0, -34.0, wallMat, true, '#dfcaa7'); // West arcade wall
    addBox(1.8, 6.8, 24.0, 40.0, 0, -34.0, wallMat, true, '#dfcaa7'); // East arcade wall
    addArchway('z', 32.0, 0, -38.0, 6.8, 1.8, 4.4, wallMat);
    addArchway('z', 32.0, 0, -26.0, 6.8, 1.8, 4.4, wallMat);
    addCoveredRoofWithLamp(32.0, 6.8, -34.0, 17.8, 24.0, 0, [
      [32.0, -40.0],
      [32.0, -28.0],
    ]);

    // CT-Bee Chokepoint (x: +40..+48, z: -15) entering Bomb Site B
    addBox(6.0, 7.2, 2.0, 34.0, 0, -15.0, wallMat, true, '#dfcaa7');
    addBox(6.0, 7.2, 2.0, 50.0, 0, -15.0, wallMat, true, '#dfcaa7');
    addArchway('z', 42.0, 0, -15.0, 6.5, 2.0, 4.4, wallMat);

    // B-Long / T-Alley Entrance from South (x: +40..+48, z: +18)
    addBox(6.0, 7.2, 2.0, 34.0, 0, 18.0, wallMat, true, '#dfcaa7');
    addBox(6.0, 7.2, 2.0, 50.0, 0, 18.0, wallMat, true, '#dfcaa7');
    addArchway('z', 42.0, 0, 18.0, 6.8, 2.0, 4.4, wallMat);

    // Center Stone Pillar & Tactical Cover at Site B
    addBox(2.8, 5.6, 2.8, 44.0, 0, 2.0, wallMat, true, '#dfcaa7');
    addBox(3.2, 0.5, 3.2, 44.0, 5.6, 2.0, trimMat, false);
    addTacticalCrate(2.4, 2.2, 2.4, 44.0, 0, -1.2, crateMat, true, '#9a6b3e');
    addTacticalCrate(2.0, 1.9, 2.0, 41.5, 0, 2.0, blueCrateMat, true, '#3e5347');
    addTacticalCrate(1.8, 1.8, 1.8, 44.0, 2.2, -1.2, crateMat, true, '#9a6b3e');

    // Back Site B Cover
    addBox(1.0, 1.4, 6.0, 53.0, 0, -4.0, trimMat, true, '#b45a3a');
    addTacticalCrate(2.2, 2.0, 2.2, 51.0, 0, 8.0, crateMat, true, '#9a6b3e');

    bombsiteB = { id: 'B', center: new THREE.Vector3(44, 0, 2), radius: 6.5 };
    addSiteMarker('B', 44, 0, 2, 'rgba(217, 119, 6, 0.9)');

    // --- 8. T-SPAWN (BOTTOM / SOUTH: x: -14..+14, z: +42..+58) ---
    // Awnings, partial shaded portico roof & decorative cedar doors on South perimeter
    addBox(6.0, 0.25, 14, -2, 5.4, 60.5, redAwningMat, false);
    addBox(6.0, 0.25, 14, 10, 5.4, 60.5, cobaltAwningMat, false);
    addBox(3.4, 3.8, 0.35, -2, 0, 60.6, woodDoorMat, false);
    addBox(3.4, 3.8, 0.35, 10, 0, 60.6, woodDoorMat, false);
    addTacticalCrate(2.6, 2.2, 2.6, -4, 0, 49, crateMat, true, '#9a6b3e');
    addTacticalCrate(2.0, 2.0, 2.0, -4, 2.2, 49, blueCrateMat, true, '#3e5347');
    addTacticalCrate(2.4, 2.2, 2.4, 12, 0, 49, crateMat, true, '#9a6b3e');
    addCoveredRoofWithLamp(3.0, 6.8, 56.5, 24.0, 9.0, 0, [
      [-2.0, 56.5],
      [9.0, 56.5],
    ]);

    // T-Spawn to Site A Street (West branch)
    addBox(2.0, 7.2, 16, -10, 0, 50, wallMat, true, '#dfcaa7');
    addArchway('x', -10, 0, 36, 8, 2.0, 4.4, wallMat);
    addBox(2.0, 7.2, 12, -10, 0, 26, wallMat, true, '#dfcaa7');
    addArchway('z', -42, 0, 24, 7.2, 2.0, 4.4, wallMat); // Entrance into Apartments/A courtyard

    // Lower Mid Avenue (covered hallway + dark interior + lamps)
    addBox(1.8, 6.8, 22, -5.5, 0, 28, wallMat, true, '#dfcaa7');
    addBox(1.8, 6.8, 22, 5.5, 0, 28, wallMat, true, '#dfcaa7');
    addArchway('z', 0, 0, 14, 7.4, 2.0, 4.4, wallMat); // Entrance into Middle
    addCoveredRoofWithLamp(0.0, 6.8, 28.0, 12.8, 22.0, 0, [
      [0.0, 23.0],
      [0.0, 33.0],
    ]);

    // T-Alley to Site B (East branch, x: +14..+44, z: +24..+50)
    addBox(2.0, 7.2, 16, 16, 0, 50, wallMat, true, '#dfcaa7');
    addArchway('x', 16, 0, 36, 8, 2.0, 4.4, wallMat);
    addBox(2.0, 7.2, 12, 16, 0, 26, wallMat, true, '#dfcaa7');

    // --- 9. INSTANCED SCULPTED PALMS & LATHE CLAY AMPHORAS ---
    const palmSpots: [number, number][] = [
      [-56, -46],
      [56, -46],
      [56, 46],
      [-56, 46],
      [-44, 24],
      [44, 24],
      [18, -10],
      [-18, 10],
      [28, -2],
      [-28, 2],
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 8.8, 10);
    const frondLowerGeo = new THREE.ConeGeometry(3.2, 1.45, 9);
    const frondUpperGeo = new THREE.ConeGeometry(2.1, 1.35, 9);
    geometries.push(trunkGeo, frondLowerGeo, frondUpperGeo);

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmSpots.length);
    const frondLowerInst = new THREE.InstancedMesh(frondLowerGeo, foliageMat, palmSpots.length);
    const frondUpperInst = new THREE.InstancedMesh(frondUpperGeo, foliageMat, palmSpots.length);
    trunkInst.castShadow = true;
    frondLowerInst.castShadow = true;
    const dummy = new THREE.Object3D();
    palmSpots.forEach(([px, pz], idx) => {
      dummy.position.set(px, 4.4, pz);
      dummy.rotation.set(0.03 * Math.sin(idx), idx * 0.4, 0.03 * Math.cos(idx));
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(px, 8.85, pz);
      dummy.rotation.set(0, idx * 0.65, 0);
      dummy.updateMatrix();
      frondLowerInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(px, 9.75, pz);
      dummy.rotation.set(0, idx * 0.65 + 0.42, 0);
      dummy.updateMatrix();
      frondUpperInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    frondLowerInst.instanceMatrix.needsUpdate = true;
    frondUpperInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    frondLowerInst.computeBoundingSphere();
    frondUpperInst.computeBoundingSphere();
    group.add(trunkInst, frondLowerInst, frondUpperInst);

    const potSpots: [number, number, number][] = [
      [2, 0, -44],
      [-2, 0, 44],
      [-38, 0, -4],
      [-50, 0, 2],
      [42, 0, -6],
      [50, 0, 2],
      [-36, 1.8, 3],
      [-12, 1.6, -1],
    ];
    const potGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.475),
        new THREE.Vector2(0.28, -0.475),
        new THREE.Vector2(0.46, -0.08),
        new THREE.Vector2(0.44, 0.16),
        new THREE.Vector2(0.24, 0.34),
        new THREE.Vector2(0.32, 0.46),
        new THREE.Vector2(0.26, 0.475),
      ],
      14
    );
    geometries.push(potGeo);
    const potInst = new THREE.InstancedMesh(potGeo, potMat, potSpots.length);
    potInst.castShadow = true;
    potInst.receiveShadow = true;
    potSpots.forEach(([px, py, pz], idx) => {
      dummy.position.set(px, py + 0.475, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      potInst.setMatrixAt(idx, dummy.matrix);
    });
    potInst.instanceMatrix.needsUpdate = true;
    potInst.computeBoundingSphere();
    group.add(potInst);

    // --- 10. SPAWNS & AI NAVIGATION NODES ---
    ctSpawns = [
      new THREE.Vector3(2, 0, -48),
      new THREE.Vector3(-3, 0, -50),
      new THREE.Vector3(7, 0, -50),
      new THREE.Vector3(0, 0, -44),
      new THREE.Vector3(6, 0, -44),
    ];
    tSpawns = [
      new THREE.Vector3(0, 0, 48),
      new THREE.Vector3(-5, 0, 50),
      new THREE.Vector3(5, 0, 50),
      new THREE.Vector3(-3, 0, 44),
      new THREE.Vector3(3, 0, 44),
    ];

    navNodes = [
      { id: 0, name: 'T Spawn Center', pos: new THREE.Vector3(0, 0, 48), neighbors: [1, 2, 3], zone: 'T' },
      { id: 1, name: 'T Left / A Street', pos: new THREE.Vector3(-24, 0, 46), neighbors: [0, 19], zone: 'T' },
      { id: 2, name: 'T Right / B Alley', pos: new THREE.Vector3(24, 0, 46), neighbors: [0, 18], zone: 'T' },
      { id: 3, name: 'Lower Mid', pos: new THREE.Vector3(0, 0, 26), neighbors: [0, 4, 6], zone: 'MID' },
      { id: 4, name: 'Middle Center', pos: new THREE.Vector3(0, 0, 0), neighbors: [3, 5, 6, 7, 9, 17], zone: 'MID', isHoldSpot: true },
      { id: 5, name: 'Mid Box', pos: new THREE.Vector3(4, 0, -2), neighbors: [4, 9, 17], zone: 'MID', isHoldSpot: true },
      { id: 6, name: 'Underpass', pos: new THREE.Vector3(-6, -1.6, -1), neighbors: [3, 4, 9], zone: 'MID', isHoldSpot: true },
      { id: 7, name: 'Catwalk Stairs', pos: new THREE.Vector3(-12.5, 0, 7), neighbors: [4, 8], zone: 'MID' },
      { id: 8, name: 'Catwalk Mid', pos: new THREE.Vector3(-12.5, 1.6, -5), neighbors: [7, 24], zone: 'MID', isHoldSpot: true },
      { id: 9, name: 'Mid Doors', pos: new THREE.Vector3(0, 0, -14), neighbors: [4, 5, 6, 10], zone: 'MID', isHoldSpot: true },
      { id: 10, name: 'CT Mid', pos: new THREE.Vector3(0, 0, -28), neighbors: [9, 11, 12, 25], zone: 'CT', isHoldSpot: true },
      { id: 11, name: 'CT Spawn', pos: new THREE.Vector3(2, 0, -48), neighbors: [10, 12, 25], zone: 'CT' },
      { id: 12, name: 'CT Arcade North', pos: new THREE.Vector3(24, 0, -42), neighbors: [10, 11, 13], zone: 'CT' },
      { id: 13, name: 'CT Arcade Mid', pos: new THREE.Vector3(32, 0, -28), neighbors: [12, 14, 17], zone: 'B' },
      { id: 14, name: 'CT Bee', pos: new THREE.Vector3(42, 0, -15), neighbors: [13, 15], zone: 'B', isHoldSpot: true },
      { id: 15, name: 'Bombsite B', pos: new THREE.Vector3(44, 0, 2), neighbors: [14, 16, 17, 18], zone: 'B', isHoldSpot: true },
      { id: 16, name: 'Back Site B', pos: new THREE.Vector3(52, 0, -4), neighbors: [15], zone: 'B', isHoldSpot: true },
      { id: 17, name: 'Lanes 2', pos: new THREE.Vector3(22, 0, 0), neighbors: [4, 13, 15], zone: 'B' },
      { id: 18, name: 'T Alley B', pos: new THREE.Vector3(42, 0, 28), neighbors: [2, 15], zone: 'B' },
      { id: 19, name: 'T Ramp A', pos: new THREE.Vector3(-42, 0, 28), neighbors: [1, 20, 22], zone: 'A' },
      { id: 20, name: 'Apartments', pos: new THREE.Vector3(-35, 1.8, 14), neighbors: [19, 21, 22], zone: 'A', isHoldSpot: true },
      { id: 21, name: 'Apartments Exit', pos: new THREE.Vector3(-36, 1.8, 0), neighbors: [20, 22], zone: 'A', isHoldSpot: true },
      { id: 22, name: 'Bombsite A Fountain', pos: new THREE.Vector3(-44, 0, 2), neighbors: [19, 20, 21, 23, 24, 25], zone: 'A', isHoldSpot: true },
      { id: 23, name: 'CT Default A', pos: new THREE.Vector3(-48, 0, -8), neighbors: [22, 25], zone: 'A', isHoldSpot: true },
      { id: 24, name: 'Catwalk Bridge', pos: new THREE.Vector3(-24, 1.6, -6), neighbors: [8, 22], zone: 'A' },
      { id: 25, name: 'CT to A Connector', pos: new THREE.Vector3(-22, 0, -32), neighbors: [10, 11, 22, 23], zone: 'CT' },
    ];
    waypoints = navNodes.map((n) => n.pos);
  } else if (mapId === 'jade_ruins') {
    skyColor = 0x5c7f77; // Overcast misty CS 1.6 Aztec jungle sky
    fogColor = 0x5f7d74;
    fogDensity = 0.0062;

    const sky = createProceduralSkyDome('jade_ruins', 270);
    geometries.push(sky.geometry);
    materials.push(sky.material);
    textures.push(...sky.textures);
    envMap = sky.envMap;
    group.add(sky.mesh);

    const floorMat = makePBRMat('aztec_floor', 28, 28, { roughness: 0.84, metalness: 0.05, bumpScale: 0.06, envMapIntensity: 1.15 }).mat;
    const stoneMat = makePBRMat('aztec_stone', 3, 1.5, { roughness: 0.88, metalness: 0.04, bumpScale: 0.075 }).mat;
    const tallStoneMat = makePBRMat('aztec_stone', 10, 2, { roughness: 0.9, metalness: 0.04, bumpScale: 0.075 }).mat;
    const vineMat = makePBRMat('aztec_moss_vine', 2, 2, { roughness: 0.92, metalness: 0.0, bumpScale: 0.05 }).mat;
    const reliefMat = makePBRMat('aztec_gold_relief', 3, 1, { roughness: 0.62, metalness: 0.32, bumpScale: 0.06, envMapIntensity: 1.3 }).mat;
    const doorMat = makePBRMat('aztec_wood_door', 1, 1.2, { roughness: 0.82, metalness: 0.1, bumpScale: 0.05 }).mat;
    const bridgeWoodMat = makePBRMat('aztec_bridge_wood', 1, 4, { roughness: 0.86, metalness: 0.04, bumpScale: 0.05 }).mat;
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x7c6447, roughness: 0.94, metalness: 0.0 });
    const crateMat = makePBRMat('aztec_crate', 1, 1, { roughness: 0.84, metalness: 0.05, bumpScale: 0.045 }).mat;
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3928, roughness: 0.94, metalness: 0.0 });
    const foliageMat = makePBRMat('aztec_foliage', 2, 2, { roughness: 0.82, metalness: 0.02, bumpScale: 0.045 }).mat;
    const bushMat = foliageMat;
    const pyramidMat = new THREE.MeshStandardMaterial({ color: 0x424e42, roughness: 0.94, metalness: 0.02 });
    const torchEmberMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const { mat: waterMat, pbr: waterPbr } = makePBRMat('aztec_water', 16, 4, {
      color: 0x20a49b,
      emissive: 0x062d2a,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.28,
      bumpScale: 0.06,
      envMapIntensity: 1.85,
      transparent: true,
      opacity: 0.84,
    });
    mapUpdateFn = (_elapsed, dt) => {
      waterPbr.map.offset.x += dt * 0.045;
      waterPbr.bumpMap.offset.x += dt * 0.045;
    };
    materials.push(ropeMat, trunkMat, pyramidMat, torchEmberMat);

    // Helper: Classic CS 1.6 Aztec stepped stone archway
    const addAztecArch = (
      axis: 'x' | 'z',
      cx: number,
      floorY: number,
      cz: number,
      span: number,
      depth: number,
      clearHeight: number
    ) => {
      const lintelY = floorY + clearHeight;
      if (axis === 'z') {
        addBox(span, 1.8, depth, cx, lintelY, cz, stoneMat, true, '#556054');
        addBox(span + 0.5, 0.55, depth + 0.35, cx, lintelY + 1.8, cz, reliefMat, false);
        addBox(1.4, 0.9, depth, cx - span / 2 + 0.7, lintelY - 0.9, cz, stoneMat, false);
        addBox(1.4, 0.9, depth, cx + span / 2 - 0.7, lintelY - 0.9, cz, stoneMat, false);
      } else {
        addBox(depth, 1.8, span, cx, lintelY, cz, stoneMat, true, '#556054');
        addBox(depth + 0.35, 0.55, span + 0.5, cx, lintelY + 1.8, cz, reliefMat, false);
        addBox(depth, 0.9, 1.4, cx, lintelY - 0.9, cz - span / 2 + 0.7, stoneMat, false);
        addBox(depth, 0.9, 1.4, cx, lintelY - 0.9, cz + span / 2 - 0.7, stoneMat, false);
      }
    };

    // Sub-floor jungle stone base at y = -2.7m (cleanly below riverbed at -2.0m)
    const subGroundGeo = new THREE.PlaneGeometry(280, 280);
    geometries.push(subGroundGeo);
    const subGround = new THREE.Mesh(subGroundGeo, floorMat);
    subGround.rotation.x = -Math.PI / 2;
    subGround.position.y = -2.7;
    subGround.receiveShadow = true;
    group.add(subGround);

    // =========================================================================
    // 1. WATER AREA (Turquoise-Teal River Canyon, z: -10..10, bed y=-2.0m)
    // =========================================================================
    addWalkablePlatform(108, 0.7, 20, 0, -2.0, 0, floorMat);
    const waterGeo = new THREE.PlaneGeometry(110, 20);
    geometries.push(waterGeo);
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -1.45, 0);
    group.add(water);

    // North Plateau (CT Side: z: -54..-10, y = 0, with cutouts at z: -18..-10 for Water Ramps)
    addWalkablePlatform(108, 2.7, 36, 0, 0, -36, floorMat); // x: -54..54, z: -54..-18
    addWalkablePlatform(22, 2.7, 8, -43, 0, -14, floorMat); // x: -54..-32, z: -18..-10
    addWalkablePlatform(48, 2.7, 8, 0, 0, -14, floorMat); // x: -24..24, z: -18..-10
    addWalkablePlatform(22, 2.7, 8, 43, 0, -14, floorMat); // x: 32..54, z: -18..-10

    // South Plateau (T Side: z: 10..54, y = 0, with cutouts at z: 10..18 for Water Ramps)
    addWalkablePlatform(108, 2.7, 36, 0, 0, 36, floorMat); // x: -54..54, z: 18..54
    addWalkablePlatform(22, 2.7, 8, -43, 0, 14, floorMat); // x: -54..-32, z: 10..18
    addWalkablePlatform(48, 2.7, 8, 0, 0, 14, floorMat); // x: -24..24, z: 10..18
    addWalkablePlatform(22, 2.7, 8, 43, 0, 14, floorMat); // x: 32..54, z: 10..18

    // --- OUTER TEMPLE CLIFF WALLS (108m x 108m, grounded to -2.7m) ---
    addBox(112, 11.7, 2.6, 0, -2.7, -54, tallStoneMat, true, '#556054');
    addBox(112, 0.8, 2.9, 0, 9.0, -54, reliefMat, false);
    addBox(112, 11.7, 2.6, 0, -2.7, 54, tallStoneMat, true, '#556054');
    addBox(112, 0.8, 2.9, 0, 9.0, 54, reliefMat, false);
    addBox(2.6, 11.7, 112, -54, -2.7, 0, tallStoneMat, true, '#556054');
    addBox(2.9, 0.8, 112, -54, 9.0, 0, reliefMat, false);
    addBox(2.6, 11.7, 112, 54, -2.7, 0, tallStoneMat, true, '#556054');
    addBox(2.9, 0.8, 112, 54, 9.0, 0, reliefMat, false);

    // Distant Stepped Aztec Temple Pyramids beyond canyon perimeter (low-poly landmarks)
    addBox(28, 14, 28, -72, -2.7, -64, pyramidMat, false);
    addBox(18, 9, 18, -72, 11.3, -64, stoneMat, false);
    addBox(10, 5, 10, -72, 20.3, -64, reliefMat, false);
    addBox(32, 16, 32, 74, -2.7, -60, pyramidMat, false);
    addBox(20, 10, 20, 74, 13.3, -60, stoneMat, false);
    addBox(12, 5, 12, 74, 23.3, -60, reliefMat, false);
    addBox(26, 13, 26, 72, -2.7, 62, pyramidMat, false);
    addBox(16, 7, 16, 72, 10.3, 62, reliefMat, false);

    // =========================================================================
    // 2. BRIDGE (Wooden Suspension Bridge) & LONG BRIDGE (Stone Bridge)
    // =========================================================================
    // Classic CS 1.6 Wooden Suspension Bridge (x: -16..-10, z: -10..10, yTop = 0.22)
    addWalkablePlatform(6.0, 0.28, 20, -13, 0.22, 0, bridgeWoodMat);
    colliders.push({ minX: -16, maxX: -10, minY: -0.06, maxY: 0.22, minZ: -10, maxZ: 10 });
    minimapWalls.push({ x: -13, z: 0, w: 6.0, d: 20, color: '#785028' });
    [-8, -4, 0, 4, 8].forEach((pz) => {
      addBox(0.28, 1.35, 0.28, -15.8, 0.22, pz, bridgeWoodMat, false);
      addBox(0.28, 1.35, 0.28, -10.2, 0.22, pz, bridgeWoodMat, false);
    });
    // Low side guard rails (keeps players from falling accidentally while allowing peeks)
    addBox(0.22, 0.72, 20, -15.85, 0.22, 0, ropeMat, true, '#7c6447');
    addBox(0.22, 0.72, 20, -10.15, 0.22, 0, ropeMat, true, '#7c6447');
    // Suspension rope top cables & tall corner anchor posts
    addBox(0.45, 2.2, 0.45, -15.8, 0.22, -9.6, bridgeWoodMat, false);
    addBox(0.45, 2.2, 0.45, -10.2, 0.22, -9.6, bridgeWoodMat, false);
    addBox(0.45, 2.2, 0.45, -15.8, 0.22, 9.6, bridgeWoodMat, false);
    addBox(0.45, 2.2, 0.45, -10.2, 0.22, 9.6, bridgeWoodMat, false);
    addBox(0.12, 0.12, 19.4, -15.8, 2.1, 0, ropeMat, false);
    addBox(0.12, 0.12, 19.4, -10.2, 2.1, 0, ropeMat, false);

    // Long Bridge (East Ancient Stone Bridge over Water, x: 38..46, z: -10..10, yTop = 0.22)
    addWalkablePlatform(8.0, 0.34, 20, 42, 0.22, 0, stoneMat);
    colliders.push({ minX: 38, maxX: 46, minY: -0.12, maxY: 0.22, minZ: -10, maxZ: 10 });
    minimapWalls.push({ x: 42, z: 0, w: 8.0, d: 20, color: '#6b7566' });
    addBox(0.8, 0.9, 20, 38.4, 0.22, 0, stoneMat, true, '#556054');
    addBox(0.8, 0.9, 20, 45.6, 0.22, 0, stoneMat, true, '#556054');
    addBox(2.2, 2.0, 2.2, 42, 0.22, 0, crateMat, true, '#6d4e31');

    // =========================================================================
    // 3. WATER RAMPS & LOWER PASSAGE (Water Underpass Stone Tunnel)
    // =========================================================================
    // T-Side West Water Ramp (x: -32..-24, z: 10..18, -2.0 -> 0)
    addRamp(8, 8, -28, 14, 'z', -2.0, 0, floorMat);
    // T-Side East Water Ramp (x: 24..32, z: 10..18, -2.0 -> 0)
    addRamp(8, 8, 28, 14, 'z', -2.0, 0, floorMat);
    // CT-Side East Water Ramp (x: 24..32, z: -18..-10, 0 -> -2.0)
    addRamp(8, 8, 28, -14, 'z', 0, -2.0, floorMat);

    // Lower Passage (Covered Mossy Stone Water Tunnel, x: -32..-24, z: -18..-10, 0 -> -2.0)
    addRamp(8, 8, -28, -14, 'z', 0, -2.0, floorMat);
    addBox(1.8, 7.2, 8.6, -32.9, -2.7, -14, stoneMat, true, '#556054');
    addBox(1.8, 7.2, 8.6, -23.1, -2.7, -14, stoneMat, true, '#556054');
    addBox(11.6, 1.4, 8.6, -28, 3.2, -14, stoneMat, true, '#556054');
    addAztecArch('z', -28, 0, -18, 8, 1.8, 3.4);
    addAztecArch('z', -28, -2.0, -10, 8, 1.8, 5.2);
    // Warm torch inside Lower Passage
    addBox(0.45, 0.45, 0.45, -24.3, 0.6, -13.5, torchEmberMat, false);
    const lowerTorch = new THREE.PointLight(0xff9838, 4.0, 18, 1.5);
    lowerTorch.position.set(-26.5, 1.4, -13.5);
    group.add(lowerTorch);

    // Retaining stone walls along Riverbanks (prevent accidental side drops except ramps/bridges)
    addBox(6, 1.1, 1.2, -35, 0, -10, stoneMat, true, '#556054');
    addBox(6, 1.1, 1.2, -20, 0, -10, stoneMat, true, '#556054');
    addBox(32, 1.1, 1.2, 8, 0, -10, stoneMat, true, '#556054');
    addBox(6, 1.1, 1.2, 35, 0, -10, stoneMat, true, '#556054');
    addBox(7, 1.1, 1.2, 49.5, 0, -10, stoneMat, true, '#556054');
    addBox(6, 1.1, 1.2, -35, 0, 10, stoneMat, true, '#556054');
    addBox(6, 1.1, 1.2, -20, 0, 10, stoneMat, true, '#556054');
    addBox(32, 1.1, 1.2, 8, 0, 10, stoneMat, true, '#556054');
    addBox(6, 1.1, 1.2, 35, 0, 10, stoneMat, true, '#556054');
    addBox(7, 1.1, 1.2, 49.5, 0, 10, stoneMat, true, '#556054');

    // =========================================================================
    // 4. UPPER PASSAGE (Elevated West Stone Catwalk, x: -48..-38, z: -18..18, y=1.8)
    // =========================================================================
    addWalkablePlatform(10, 1.8, 36, -43, 1.8, 0, floorMat);
    addRamp(10, 8, -43, 22, 'z', 1.8, 0, floorMat); // South ramp down to Ruins (z: 18..26)
    addRamp(10, 8, -43, -22, 'z', 0, 1.8, floorMat); // North ramp down to Bombsite B (z: -26..-18)
    // East retaining base & crenellated parapet overlooking Water & Bridge
    addBox(1.4, 1.8, 36, -38, 0, 0, stoneMat, true, '#556054');
    [-13, -3, 7, 15].forEach((pz) => {
      addBox(1.2, 0.95, 5.5, -38, 1.8, pz, stoneMat, true, '#556054');
    });
    addBox(2.2, 2.0, 2.2, -45, 1.8, 2, crateMat, true, '#6d4e31');

    // =========================================================================
    // 5. RUINS (South-West Crumbling Pillars & Broken Archways)
    // =========================================================================
    addBox(2.6, 5.2, 2.6, -34, 0, 32, stoneMat, true, '#556054');
    addBox(2.6, 3.4, 2.6, -24, 0, 34, stoneMat, true, '#556054');
    addBox(2.6, 4.6, 2.6, -44, 0, 36, stoneMat, true, '#556054');
    addBox(8.5, 2.6, 1.8, -32, 0, 24, stoneMat, true, '#556054'); // Broken ruin wall
    addBox(2.2, 2.0, 2.2, -26, 0, 27, crateMat, true, '#6d4e31');
    addBox(2.0, 1.9, 2.0, -39, 0, 30, crateMat, true, '#6d4e31');
    // Hanging mossy vines on Ruins wall
    addBox(4.0, 3.8, 0.3, -32, 2.8, 52.5, vineMat, false);

    // =========================================================================
    // 6. TEMPLE AREA (South-Central/East Grand Enclosed Aztec Temple, x: 2..24, z: 14..32)
    // =========================================================================
    // South wall with wide entrance from T Spawn (x: 8..18 open)
    addBox(6, 6.4, 2.0, 5, 0, 32, stoneMat, true, '#556054');
    addBox(6, 6.4, 2.0, 21, 0, 32, stoneMat, true, '#556054');
    addAztecArch('z', 13, 0, 32, 10, 2.0, 4.2);
    // North wall overlooking River with stone parapet windows
    addBox(22, 1.5, 2.0, 13, 0, 14, stoneMat, true, '#556054');
    addBox(22, 2.2, 2.0, 13, 4.2, 14, stoneMat, true, '#556054');
    [4, 13, 22].forEach((px) => {
      addBox(2.2, 2.7, 2.0, px, 1.5, 14, stoneMat, true, '#556054');
    });
    // West wall with archway exit toward Bridge (z: 19..27 open)
    addBox(2.0, 6.4, 5, 2, 0, 16.5, stoneMat, true, '#556054');
    addBox(2.0, 6.4, 5, 2, 0, 29.5, stoneMat, true, '#556054');
    addAztecArch('x', 2, 0, 23, 8, 2.0, 4.2);
    // East wall with archway exit toward East Water Ramp & Long Bridge (z: 19..27 open)
    addBox(2.0, 6.4, 5, 24, 0, 16.5, stoneMat, true, '#556054');
    addBox(2.0, 6.4, 5, 24, 0, 29.5, stoneMat, true, '#556054');
    addAztecArch('x', 24, 0, 23, 8, 2.0, 4.2);
    // Temple roof slab + massive inner columns + warm flame brazier
    addBox(24, 1.1, 20, 13, 5.4, 23, stoneMat, true, '#556054');
    addBox(2.4, 5.4, 2.4, 10, 0, 21, stoneMat, true, '#556054');
    addBox(2.4, 5.4, 2.4, 17, 0, 25, stoneMat, true, '#556054');
    addBox(1.8, 1.8, 1.8, 13, 0, 26, crateMat, true, '#6d4e31');
    addBox(0.55, 0.55, 0.55, 13.5, 1.4, 19, torchEmberMat, false);
    addBox(0.9, 1.4, 0.9, 13.5, 0, 19, stoneMat, true, '#556054');
    const templeTorch = new THREE.PointLight(0xff9436, 5.5, 24, 1.4);
    templeTorch.position.set(13.5, 2.5, 19);
    group.add(templeTorch);

    // =========================================================================
    // 7. DOUBLE DOORS, BOMBSITE A, BOMBSITE B, CT SPAWN & T SPAWN
    // =========================================================================
    // Massive Aztec Double Doors separating CT Mid/Bridge from Bombsite A (x = 16, z = -27)
    addBox(2.4, 7.6, 13, 16, 0, -16.5, tallStoneMat, true, '#556054'); // South of Double Doors (z: -23..-10)
    addBox(2.4, 7.6, 14, 16, 0, -38, tallStoneMat, true, '#556054'); // North of Double Doors (z: -45..-31), leaves z: -53..-45 CT back lane open!
    addAztecArch('x', 16, 0, -27, 8.0, 2.4, 4.8);
    // Heavy slightly ajar wooden/iron Double Doors leaving clean 3.5m center gap
    addBox(0.4, 4.6, 2.1, 15.84, 0, -29.85, doorMat, false, '#4e3927', -0.22);
    addBox(0.4, 4.6, 2.1, 16.16, 0, -24.15, doorMat, false, '#4e3927', 0.22);
    colliders.push(
      { minX: 15.5, maxX: 16.5, minY: 0, maxY: 4.6, minZ: -31.0, maxZ: -28.8 },
      { minX: 15.5, maxX: 16.5, minY: 0, maxY: 4.6, minZ: -25.2, maxZ: -23.0 }
    );
    minimapWalls.push({ x: 16, z: -29.9, w: 0.8, d: 2.1, color: '#4e3927' });
    minimapWalls.push({ x: 16, z: -24.1, w: 0.8, d: 2.1, color: '#4e3927' });

    // BOMBSITE A (North-East Temple Courtyard, x: 18..52, z: -52..-12)
    addBox(3.0, 6.8, 3.0, 27, 0, -24, stoneMat, true, '#556054');
    addBox(3.2, 0.7, 3.2, 27, 6.2, -24, reliefMat, false);
    addBox(3.0, 6.8, 3.0, 41, 0, -34, stoneMat, true, '#556054');
    addBox(3.2, 0.7, 3.2, 41, 6.2, -34, reliefMat, false);
    addTacticalCrate(2.4, 2.2, 2.4, 34, 0, -22, crateMat, true, '#6d4e31');
    addTacticalCrate(2.2, 2.1, 2.2, 35, 0, -38, crateMat, true, '#6d4e31');
    addTacticalCrate(1.9, 1.9, 1.9, 35, 2.1, -38, crateMat, true, '#6d4e31');
    bombsiteA = { id: 'A', center: new THREE.Vector3(34, 0, -30), radius: 5.8 };
    addSiteMarker('A', 34, 0, -30, 'rgba(217, 119, 6, 0.9)');

    // BOMBSITE B (North-West Temple Courtyard + Raised Altar y = 0.8m)
    addWalkablePlatform(16, 0.8, 12, -36, 0.8, -36, floorMat); // x: -44..-28, z: -42..-30
    addRamp(8, 5, -36, -27.5, 'z', 0.8, 0, floorMat); // Front ramp up to B Altar (z: -30..-25)
    addBox(4, 0.8, 1.2, -42, 0, -30, stoneMat, true, '#556054');
    addBox(4, 0.8, 1.2, -30, 0, -30, stoneMat, true, '#556054');
    addBox(2.8, 6.6, 2.8, -48, 0, -29, stoneMat, true, '#556054');
    addBox(2.8, 6.6, 2.8, -24, 0, -28, stoneMat, true, '#556054');
    addTacticalCrate(2.2, 2.0, 2.2, -31, 0.8, -38, crateMat, true, '#6d4e31');
    addTacticalCrate(2.2, 2.0, 2.2, -41, 0.8, -34, crateMat, true, '#6d4e31');
    addTacticalCrate(2.4, 2.2, 2.4, -22, 0, -42, crateMat, true, '#6d4e31');
    bombsiteB = { id: 'B', center: new THREE.Vector3(-36, 0.8, -36), radius: 5.8 };
    addSiteMarker('B', -36, 0.8, -36, 'rgba(217, 119, 6, 0.9)');

    // CT SPAWN Backdrop & Cover (North-Center, z: -50..-34)
    addBox(2.4, 5.4, 2.4, -8, 0, -48, stoneMat, true, '#556054');
    addBox(2.4, 5.4, 2.4, 8, 0, -48, stoneMat, true, '#556054');
    addBox(18.4, 1.2, 2.6, 0, 5.4, -48, reliefMat, false);
    addTacticalCrate(2.2, 2.0, 2.2, -6, 0, -35, crateMat, true, '#6d4e31');
    addTacticalCrate(2.2, 2.0, 2.2, 7, 0, -38, crateMat, true, '#6d4e31');

    // T SPAWN Backdrop & Cover (South-Center, z: 36..50)
    addBox(2.4, 5.4, 2.4, -10, 0, 48, stoneMat, true, '#556054');
    addBox(2.4, 5.4, 2.4, 10, 0, 48, stoneMat, true, '#556054');
    addBox(22.4, 1.2, 2.6, 0, 5.4, 48, reliefMat, false);
    addTacticalCrate(2.2, 2.0, 2.2, -8, 0, 34, crateMat, true, '#6d4e31');
    addBox(4.0, 3.6, 0.35, 0, 3.0, 52.5, vineMat, false);
    addBox(4.0, 3.6, 0.35, -36, 3.0, -52.5, vineMat, false);
    addBox(4.0, 3.6, 0.35, 36, 3.0, -52.5, vineMat, false);

    // =========================================================================
    // 8. ANDROID-OPTIMIZED TROPICAL JUNGLE (InstancedMesh: 3 Draw Calls Total!)
    // =========================================================================
    const treeCoords: [number, number, number, number][] = [
      // Outer jungle perimeter canopy surrounding cliffs (zero path obstruction)
      [-58, 0, -50, 1.2], [-58, 0, -30, 1.0], [-58, 0, -8, 1.3], [-58, 0, 14, 1.1], [-58, 0, 38, 1.2],
      [58, 0, -48, 1.1], [58, 0, -24, 1.3], [58, 0, 6, 1.0], [58, 0, 28, 1.2], [58, 0, 48, 1.1],
      [-42, 0, -58, 1.2], [-18, 0, -58, 1.1], [14, 0, -58, 1.3], [42, 0, -58, 1.1],
      [-44, 0, 58, 1.2], [-18, 0, 58, 1.0], [18, 0, 58, 1.2], [44, 0, 58, 1.1],
      // In-map corner & riverbank palms (with clean trunk colliders)
      [-49, 0, -49, 0.95], [49, 0, -49, 1.0], [-49, 0, 49, 1.0], [49, 0, 49, 0.95],
      [-50, -2.0, -4, 0.9], [-50, -2.0, 4, 0.85], [50, -2.0, -4, 0.95], [50, -2.0, 5, 0.9],
      [-4, -2.0, -5, 0.85], [10, -2.0, 4, 0.8], [21, -2.0, -4, 0.85],
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.46, 1, 10);
    const canopyGeo = new THREE.ConeGeometry(2.6, 1.75, 10);
    geometries.push(trunkGeo, canopyGeo);

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const canopyLowerInst = new THREE.InstancedMesh(canopyGeo, foliageMat, treeCoords.length);
    const canopyUpperInst = new THREE.InstancedMesh(canopyGeo, foliageMat, treeCoords.length);
    const dummy = new THREE.Object3D();

    treeCoords.forEach(([tx, ty, tz, s], idx) => {
      const trunkH = 6.2 * s;
      dummy.position.set(tx, ty + trunkH / 2, tz);
      dummy.rotation.set(0, idx * 0.9, 0);
      dummy.scale.set(s, trunkH, s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, ty + trunkH + 0.3 * s, tz);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.set(1.15 * s, 1.0 * s, 1.15 * s);
      dummy.updateMatrix();
      canopyLowerInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, ty + trunkH + 1.15 * s, tz);
      dummy.rotation.set(0, idx * 0.7 + 0.52, 0);
      dummy.scale.set(0.82 * s, 0.85 * s, 0.82 * s);
      dummy.updateMatrix();
      canopyUpperInst.setMatrixAt(idx, dummy.matrix);

      if (Math.abs(tx) < 52 && Math.abs(tz) < 52) {
        colliders.push({
          minX: tx - 0.45 * s,
          maxX: tx + 0.45 * s,
          minY: ty,
          maxY: ty + trunkH,
          minZ: tz - 0.45 * s,
          maxZ: tz + 0.45 * s,
        });
      }
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyLowerInst.instanceMatrix.needsUpdate = true;
    canopyUpperInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    canopyLowerInst.computeBoundingSphere();
    canopyUpperInst.computeBoundingSphere();
    group.add(trunkInst, canopyLowerInst, canopyUpperInst);

    // Sculpted jungle ferns & bushes along walls & riverbanks (1 draw call)
    const bushCoords: [number, number, number, number][] = [
      [-49, 0, -34, 1.1], [-48, 0, -14, 1.0], [-49, 0, 26, 1.2], [-37, 0, 48, 1.1],
      [-20, 0, 48, 0.9], [20, 0, 48, 1.0], [36, 0, 48, 1.1], [48, 0, 32, 1.2],
      [49, 0, -20, 1.0], [49, 0, -38, 1.1], [20, 0, -49, 1.0], [-20, 0, -49, 1.0],
      [-36, -2.0, -7, 0.9], [-20, -2.0, 6, 0.85], [16, -2.0, -6, 0.9], [34, -2.0, 6, 0.95],
      [48, -2.0, -6, 0.9], [-5, 0, 34, 0.85], [30, 0, 36, 1.0], [-30, 0, -14, 0.85],
    ];
    const bushGeo = new THREE.IcosahedronGeometry(1.05, 1);
    geometries.push(bushGeo);
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCoords.length);
    bushCoords.forEach(([bx, by, bz, s], idx) => {
      dummy.position.set(bx, by + 0.45 * s, bz);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.scale.set(1.2 * s, 0.72 * s, 1.2 * s);
      dummy.updateMatrix();
      bushInst.setMatrixAt(idx, dummy.matrix);
    });
    bushInst.instanceMatrix.needsUpdate = true;
    bushInst.computeBoundingSphere();
    group.add(bushInst);

    ctSpawns = [
      new THREE.Vector3(-4, 0, -43),
      new THREE.Vector3(3, 0, -43),
      new THREE.Vector3(-9, 0, -45),
      new THREE.Vector3(9, 0, -45),
      new THREE.Vector3(0, 0, -41),
    ];
    tSpawns = [
      new THREE.Vector3(-4, 0, 43),
      new THREE.Vector3(4, 0, 43),
      new THREE.Vector3(-10, 0, 45),
      new THREE.Vector3(10, 0, 45),
      new THREE.Vector3(0, 0, 41),
    ];

    navNodes = [
      { id: 0, name: 'T Spawn', pos: new THREE.Vector3(0, 0, 41), neighbors: [1, 2, 3], zone: 'T' },
      { id: 1, name: 'Ruins', pos: new THREE.Vector3(-34, 0, 32), neighbors: [0, 3, 4, 5], zone: 'T', isHoldSpot: true },
      { id: 2, name: 'Temple Area', pos: new THREE.Vector3(13, 0, 23), neighbors: [0, 3, 7], zone: 'T', isHoldSpot: true },
      { id: 3, name: 'Bridge South', pos: new THREE.Vector3(-13, 0, 15), neighbors: [0, 2, 8], zone: 'MID' },
      { id: 4, name: 'Upper Passage', pos: new THREE.Vector3(-43, 1.8, 0), neighbors: [1, 11], zone: 'B', isHoldSpot: true },
      { id: 5, name: 'T Water Ramp', pos: new THREE.Vector3(-28, -1.0, 14), neighbors: [1, 9], zone: 'MID' },
      { id: 6, name: 'Long Bridge', pos: new THREE.Vector3(42, 0.22, 0), neighbors: [7, 14], zone: 'A', isHoldSpot: true },
      { id: 7, name: 'East Courtyard', pos: new THREE.Vector3(32, 0, 20), neighbors: [2, 6, 10], zone: 'T' },
      { id: 8, name: 'Bridge', pos: new THREE.Vector3(-13, 0.22, 0), neighbors: [3, 12], zone: 'MID', isHoldSpot: true },
      { id: 9, name: 'Water Area', pos: new THREE.Vector3(0, -2.0, 0), neighbors: [5, 10, 13, 15], zone: 'MID', isHoldSpot: true },
      { id: 10, name: 'East Water Ramp', pos: new THREE.Vector3(28, -1.0, 14), neighbors: [7, 9], zone: 'MID' },
      { id: 11, name: 'Bombsite B', pos: new THREE.Vector3(-36, 0.8, -36), neighbors: [4, 12, 13, 16], zone: 'B', isHoldSpot: true },
      { id: 12, name: 'Bridge North', pos: new THREE.Vector3(-13, 0, -16), neighbors: [8, 11, 16, 17], zone: 'CT', isHoldSpot: true },
      { id: 13, name: 'Lower Passage', pos: new THREE.Vector3(-28, -1.0, -14), neighbors: [9, 11, 12], zone: 'B' },
      { id: 14, name: 'Bombsite A', pos: new THREE.Vector3(34, 0, -30), neighbors: [6, 15, 17, 18], zone: 'A', isHoldSpot: true },
      { id: 15, name: 'CT Water Ramp', pos: new THREE.Vector3(28, -1.0, -14), neighbors: [9, 14], zone: 'A' },
      { id: 16, name: 'CT Spawn', pos: new THREE.Vector3(0, 0, -40), neighbors: [11, 12, 17, 18], zone: 'CT' },
      { id: 17, name: 'Double Doors', pos: new THREE.Vector3(16, 0, -27), neighbors: [12, 14, 16], zone: 'A', isHoldSpot: true },
      { id: 18, name: 'CT Back A', pos: new THREE.Vector3(16, 0, -49), neighbors: [14, 16], zone: 'CT' },
    ];
    waypoints = navNodes.map((n) => n.pos);
  } else if (mapId === 'frostbite') {
    // fy_iceworld (Cinematic Arctic Glacier Arena!)
    skyColor = 0x8cc9f5;
    fogColor = 0xc5e4fb;
    fogDensity = 0.0046;

    const sky = createProceduralSkyDome('frostbite', 240);
    geometries.push(sky.geometry);
    materials.push(sky.material);
    textures.push(...sky.textures);
    envMap = sky.envMap;
    group.add(sky.mesh);

    const floorPbr = createMapPBRTextures('ice_floor', 22, 22, maxAnisotropy);
    const icePbr = createMapPBRTextures('ice_block', 1.5, 1.5, maxAnisotropy);
    textures.push(
      floorPbr.map,
      floorPbr.bumpMap,
      floorPbr.roughnessMap,
      icePbr.map,
      icePbr.bumpMap,
      icePbr.roughnessMap
    );

    const floorMat = new THREE.MeshPhysicalMaterial({
      map: floorPbr.map,
      bumpMap: floorPbr.bumpMap,
      bumpScale: 0.03,
      roughnessMap: floorPbr.roughnessMap,
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.5,
    });
    const iceMat = new THREE.MeshPhysicalMaterial({
      map: icePbr.map,
      bumpMap: icePbr.bumpMap,
      bumpScale: 0.045,
      roughnessMap: icePbr.roughnessMap,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      emissive: 0x075985,
      emissiveIntensity: 0.24,
      envMapIntensity: 1.75,
    });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.85, metalness: 0.02 });
    const outpostSteelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.68,
    });
    const concreteBunkerMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.88,
      metalness: 0.06,
    });
    const arcticCrateMat = makePBRMat('crate', 1, 1, { roughness: 0.78, metalness: 0.12, bumpScale: 0.04 }).mat;
    const ctLaneMat = new THREE.MeshStandardMaterial({
      color: 0x2b4560,
      roughness: 0.72,
      metalness: 0.25,
    });
    const tLaneMat = new THREE.MeshStandardMaterial({
      color: 0x5c4433,
      roughness: 0.72,
      metalness: 0.25,
    });
    materials.push(floorMat, iceMat, snowCapMat, outpostSteelMat, concreteBunkerMat, ctLaneMat, tLaneMat);

    const groundGeo = new THREE.PlaneGeometry(240, 240);
    geometries.push(groundGeo);
    const ground = new THREE.Mesh(groundGeo, floorMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);

    // Subtle recessed steel tactical staging strips (muted slate/rust instead of neon bars)
    addBox(38, 0.03, 0.9, 0, 0, -17, ctLaneMat, false);
    addBox(38, 0.03, 0.9, 0, 0, 17, tLaneMat, false);

    // Symmetric Arena Walls with crisp snow crowns
    addBox(46, 6.5, 2, 0, 0, -24, iceMat, true, '#38bdf8');
    addBox(46, 0.6, 2.3, 0, 6.4, -24, snowCapMat, false);
    addBox(46, 6.5, 2, 0, 0, 24, iceMat, true, '#38bdf8');
    addBox(46, 0.6, 2.3, 0, 6.4, 24, snowCapMat, false);
    addBox(2, 6.5, 48, -23, 0, 0, iceMat, true, '#38bdf8');
    addBox(2.3, 0.6, 48, -23, 6.4, 0, snowCapMat, false);
    addBox(2, 6.5, 48, 23, 0, 0, iceMat, true, '#38bdf8');
    addBox(2.3, 0.6, 48, 23, 6.4, 0, snowCapMat, false);

    // Distant icy glacier ridges
    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.72 });
    materials.push(ridgeMat);
    addBox(42, 24, 20, -46, 0, -50, ridgeMat, false);
    addBox(48, 28, 22, 44, 0, -52, ridgeMat, false);

    // Classic fy_iceworld 4 large symmetrical H-pillars with white snow caps
    const hPillars: [number, number][] = [
      [-10, -10],
      [10, -10],
      [-10, 10],
      [10, 10],
    ];
    hPillars.forEach(([x, z]) => {
      addBox(7.5, 4.6, 4.2, x, 0, z, iceMat, true, '#38bdf8');
      addBox(4.2, 4.6, 7.5, x, 0, z, iceMat, true, '#38bdf8');
      addBox(7.7, 0.45, 4.4, x, 4.55, z, snowCapMat, false);
      addBox(4.4, 0.45, 7.7, x, 4.55, z, snowCapMat, false);
    });

    // Center raised arctic supply bunker + reinforced spawn jersey barriers (exact colliders)
    addTacticalCrate(3.4, 1.5, 3.4, 0, 0, 0, arcticCrateMat, true, '#475569', outpostSteelMat);
    addBox(3.5, 0.18, 3.5, 0, 1.5, 0, snowCapMat, false);
    addBox(6, 0.95, 1.2, 0, 0, -15, concreteBunkerMat, true, '#64748b');
    addBox(6, 0.45, 0.72, 0, 0.95, -15, outpostSteelMat, false);
    addBox(6.1, 0.14, 0.78, 0, 1.38, -15, snowCapMat, false);
    addBox(6, 0.95, 1.2, 0, 0, 15, concreteBunkerMat, true, '#64748b');
    addBox(6, 0.45, 0.72, 0, 0.95, 15, outpostSteelMat, false);
    addBox(6.1, 0.14, 0.78, 0, 1.38, 15, snowCapMat, false);

    bombsiteA = { id: 'A', center: new THREE.Vector3(-17, 0, 0), radius: 4.5 };
    bombsiteB = { id: 'B', center: new THREE.Vector3(17, 0, 0), radius: 4.5 };
    addSiteMarker('A', -17, 0, 0, 'rgba(217, 119, 6, 0.9)');
    addSiteMarker('B', 17, 0, 0, 'rgba(56, 189, 248, 0.9)');

    ctSpawns = [
      new THREE.Vector3(-5, 0, -19),
      new THREE.Vector3(5, 0, -19),
      new THREE.Vector3(-14, 0, -19),
      new THREE.Vector3(14, 0, -19),
      new THREE.Vector3(0, 0, -20),
    ];
    tSpawns = [
      new THREE.Vector3(-5, 0, 19),
      new THREE.Vector3(5, 0, 19),
      new THREE.Vector3(-14, 0, 19),
      new THREE.Vector3(14, 0, 19),
      new THREE.Vector3(0, 0, 20),
    ];
    navNodes = [
      { id: 0, name: 'CT Kiri', pos: new THREE.Vector3(-17, 0, -18), neighbors: [1, 2], zone: 'CT' },
      { id: 1, name: 'CT Tengah', pos: new THREE.Vector3(0, 0, -18), neighbors: [0, 3, 4], zone: 'CT' },
      { id: 2, name: 'Bombsite A', pos: new THREE.Vector3(-17, 0, 0), neighbors: [0, 6, 7], zone: 'A', isHoldSpot: true },
      { id: 3, name: 'CT Kanan', pos: new THREE.Vector3(17, 0, -18), neighbors: [1, 5], zone: 'CT' },
      { id: 4, name: 'Mid Utara', pos: new THREE.Vector3(0, 0, -6), neighbors: [1, 6, 8], zone: 'MID', isHoldSpot: true },
      { id: 5, name: 'Bombsite B', pos: new THREE.Vector3(17, 0, 0), neighbors: [3, 8, 9], zone: 'B', isHoldSpot: true },
      { id: 6, name: 'Mid Kiri', pos: new THREE.Vector3(-4, 0, 0), neighbors: [2, 4, 10], zone: 'MID' },
      { id: 7, name: 'T Kiri', pos: new THREE.Vector3(-17, 0, 18), neighbors: [2, 11], zone: 'T' },
      { id: 8, name: 'Mid Kanan', pos: new THREE.Vector3(4, 0, 0), neighbors: [4, 5, 10], zone: 'MID' },
      { id: 9, name: 'T Kanan', pos: new THREE.Vector3(17, 0, 18), neighbors: [5, 11], zone: 'T' },
      { id: 10, name: 'Mid Selatan', pos: new THREE.Vector3(0, 0, 6), neighbors: [6, 8, 11], zone: 'MID', isHoldSpot: true },
      { id: 11, name: 'T Tengah', pos: new THREE.Vector3(0, 0, 18), neighbors: [7, 9, 10], zone: 'T' },
    ];
    waypoints = navNodes.map((n) => n.pos);
  } else if (mapId === 'terminal') {
    // =========================================================================
    // DE_TERMINAL — UNDERGROUND ABANDONED TERMINAL FPS MAP (PORTED VERBATIM)
    // =========================================================================
    skyColor = 0x7da4be;
    fogColor = 0x6a8b9e;
    fogDensity = 0.0022;
    tSpawnYaw = -Math.PI * 0.72;
    ctSpawnYaw = Math.PI * 0.28;

    const addTermCollider = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      isSolid = true
    ) => {
      if (!isSolid) return;
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
      });
    };

    // Day Sky Dome
    {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 512;
      const ctx = c.getContext('2d')!;

      const skyGrad = ctx.createLinearGradient(0, 0, 0, 512);
      skyGrad.addColorStop(0.0, '#366f99');
      skyGrad.addColorStop(0.42, '#7ba7c4');
      skyGrad.addColorStop(0.74, '#c7d9e0');
      skyGrad.addColorStop(1.0, '#6e807f');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, 1024, 512);

      for (let i = 0; i < 46; i++) {
        const cx = Math.random() * 1024;
        const cy = 45 + Math.random() * 210;
        const rx = 45 + Math.random() * 115;
        const ry = 14 + Math.random() * 34;
        const cloudGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
        cloudGrad.addColorStop(0, 'rgba(250, 252, 255, 0.58)');
        cloudGrad.addColorStop(1, 'rgba(250, 252, 255, 0)');
        ctx.fillStyle = cloudGrad;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const sun = ctx.createRadialGradient(260, 108, 6, 260, 108, 120);
      sun.addColorStop(0, 'rgba(255, 252, 235, 1.0)');
      sun.addColorStop(0.28, 'rgba(255, 232, 178, 0.48)');
      sun.addColorStop(1, 'rgba(255, 232, 178, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, 1024, 512);

      const tex = registerTexture(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      const domeGeo = new THREE.SphereGeometry(580, 32, 24);
      const domeMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
      geometries.push(domeGeo);
      materials.push(domeMat);
      const dome = new THREE.Mesh(domeGeo, domeMat);
      group.add(dome);
    }

    // Equirectangular environment reflections
    {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0.0, '#4c7ea3');
      grad.addColorStop(0.45, '#8aa6a8');
      grad.addColorStop(0.52, '#e0ab60');
      grad.addColorStop(1.0, '#161a17');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      const sunGlow = ctx.createRadialGradient(135, 86, 4, 135, 86, 72);
      sunGlow.addColorStop(0, 'rgba(255, 244, 210, 1.0)');
      sunGlow.addColorStop(1, 'rgba(255, 244, 210, 0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, 512, 256);

      const tex = registerTexture(new THREE.CanvasTexture(c));
      tex.mapping = THREE.EquirectangularReflectionMapping;
      envMap = tex;
    }

    // Contact shadows / dark room depth overlays
    const shadowOverlayMat = new THREE.MeshBasicMaterial({
      color: 0x05080b,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const roomShadowDarkMat = new THREE.MeshBasicMaterial({
      color: 0x04070a,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    materials.push(shadowOverlayMat, roomShadowDarkMat);

    const contactShadowGeo = new THREE.PlaneGeometry(1, 1);
    geometries.push(contactShadowGeo);
    const addContactShadow = (x: number, z: number, w: number, d: number, darkRoom = false) => {
      const plane = new THREE.Mesh(
        contactShadowGeo,
        darkRoom ? roomShadowDarkMat : shadowOverlayMat
      );
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(x, 0.025, z);
      plane.scale.set(w, d, 1);
      plane.receiveShadow = false;
      group.add(plane);
    };

    const flickeringNeons: {
      light: THREE.PointLight;
      bulbMat: THREE.MeshBasicMaterial;
      poolMat: THREE.MeshBasicMaterial;
      baseIntensity: number;
      phase: number;
      flicker: boolean;
    }[] = [];

    const bulbGeo = new THREE.BoxGeometry(1.5, 0.18, 0.28);
    geometries.push(bulbGeo);
    const addNeonLight = (
      color: number,
      intensity: number,
      distance: number,
      x: number,
      y: number,
      z: number,
      flicker = true
    ) => {
      const pl = new THREE.PointLight(color, intensity, distance, 1.85);
      pl.position.set(x, y, z);
      group.add(pl);

      const bulbMat = new THREE.MeshBasicMaterial({ color });
      materials.push(bulbMat);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(x, y + 0.15, z);
      group.add(bulb);

      const poolCanvas = document.createElement('canvas');
      poolCanvas.width = 128;
      poolCanvas.height = 128;
      const pCtx = poolCanvas.getContext('2d')!;
      const colObj = new THREE.Color(color);
      const r = Math.round(colObj.r * 255);
      const g = Math.round(colObj.g * 255);
      const b = Math.round(colObj.b * 255);
      const grad = pCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, `rgba(${r},${g},${b},0.36)`);
      grad.addColorStop(0.55, `rgba(${r},${g},${b},0.14)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      pCtx.fillStyle = grad;
      pCtx.fillRect(0, 0, 128, 128);
      const poolTex = registerTexture(new THREE.CanvasTexture(poolCanvas));
      poolTex.colorSpace = THREE.SRGBColorSpace;

      const poolMat = new THREE.MeshBasicMaterial({
        map: poolTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(poolMat);
      const poolGeo = new THREE.PlaneGeometry(distance * 0.65, distance * 0.65);
      geometries.push(poolGeo);
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, 0.035, z);
      group.add(pool);

      flickeringNeons.push({
        light: pl,
        bulbMat,
        poolMat,
        baseIntensity: intensity,
        phase: Math.random() * 100,
        flicker,
      });
    };

    // Natural industrial warm tungsten & cool fluorescent shop lights (no neon toy blocks)
    addNeonLight(0xffcf8a, 2.5, 34, 0, 6.4, -27, true); // Site A
    addNeonLight(0xdbeafe, 2.5, 34, 0, 6.4, 28, true); // Site B
    addNeonLight(0xffc97a, 2.2, 30, -58, 6.2, -26, true); // T-Spawn
    addNeonLight(0xdbeafe, 2.2, 30, 56, 6.2, 26, true); // CT-Spawn
    addNeonLight(0xffe1b0, 2.0, 28, -16, 5.6, -6, true);
    addNeonLight(0xe0f2fe, 2.0, 28, 16, 5.6, 6, true);

    const maxAniso = Math.min(8, maxAnisotropy || 4);

    const buildPBRMaterial = ({
      type = 'concrete',
      base = '#6d6b63',
      accent = '#3f423b',
      mossAmount = 0.65,
      repX = 3,
      repY = 2,
      roughness = 0.86,
      metalness = 0.08,
      bumpScale = 0.34,
      doubleSide = true,
    }: {
      type?: 'concrete' | 'brick' | 'corrugated' | 'tile' | 'wood';
      base?: string;
      accent?: string;
      mossAmount?: number;
      repX?: number;
      repY?: number;
      roughness?: number;
      metalness?: number;
      bumpScale?: number;
      doubleSide?: boolean;
    }) => {
      const size = 512;
      const cColor = document.createElement('canvas');
      const cBump = document.createElement('canvas');
      const cRough = document.createElement('canvas');
      cColor.width = cBump.width = cRough.width = size;
      cColor.height = cBump.height = cRough.height = size;

      const ctx = cColor.getContext('2d')!;
      const bCtx = cBump.getContext('2d')!;
      const rCtx = cRough.getContext('2d')!;

      ctx.fillStyle = base;
      ctx.fillRect(0, 0, size, size);

      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, size, size);

      const baseRoughVal = Math.round(roughness * 255);
      rCtx.fillStyle = `rgb(${baseRoughVal},${baseRoughVal},${baseRoughVal})`;
      rCtx.fillRect(0, 0, size, size);

      for (let w = 0; w < 42; w++) {
        const wx = Math.random() * size;
        const wy = Math.random() * size;
        const wr = 24 + Math.random() * 88;
        const grad = ctx.createRadialGradient(wx, wy, 2, wx, wy, wr);
        if (w % 3 === 0) {
          grad.addColorStop(0, 'rgba(245, 238, 220, 0.09)');
          grad.addColorStop(1, 'rgba(245, 238, 220, 0)');
        } else {
          grad.addColorStop(0, 'rgba(18, 22, 16, 0.16)');
          grad.addColorStop(1, 'rgba(18, 22, 16, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(wx, wy, wr, 0, Math.PI * 2);
        ctx.fill();
      }

      if (type === 'brick') {
        const rows = 16;
        const cols = 8;
        const bh = size / rows;
        const bw = size / cols;
        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (bw / 2);
          for (let col = -1; col <= cols; col++) {
            const bx = col * bw + offset;
            const by = r * bh;
            const tone = (Math.random() - 0.5) * 46;
            ctx.fillStyle =
              tone > 0
                ? `rgba(235, 185, 145, ${Math.min(0.24, tone / 110)})`
                : `rgba(22, 12, 8, ${Math.min(0.36, -tone / 95)})`;
            ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);

            ctx.fillStyle = 'rgba(255, 225, 195, 0.12)';
            ctx.fillRect(bx + 2, by + 2, bw - 4, 2);
            ctx.fillStyle = 'rgba(10, 6, 4, 0.25)';
            ctx.fillRect(bx + 2, by + bh - 4, bw - 4, 2);

            const bVal = 168 + Math.round((Math.random() - 0.5) * 40);
            bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
            bCtx.fillRect(bx + 3, by + 3, bw - 6, bh - 6);
          }
        }
        ctx.strokeStyle = 'rgba(42, 38, 32, 0.78)';
        bCtx.strokeStyle = '#181818';
        ctx.lineWidth = bCtx.lineWidth = 4;
        for (let r = 0; r <= rows; r++) {
          ctx.beginPath();
          ctx.moveTo(0, r * bh);
          ctx.lineTo(size, r * bh);
          ctx.stroke();
          bCtx.beginPath();
          bCtx.moveTo(0, r * bh);
          bCtx.lineTo(size, r * bh);
          bCtx.stroke();
        }
        for (let r = 0; r < rows; r++) {
          const offset = (r % 2) * (bw / 2);
          for (let col = 0; col <= cols; col++) {
            const vx = col * bw + offset;
            ctx.beginPath();
            ctx.moveTo(vx, r * bh);
            ctx.lineTo(vx, (r + 1) * bh);
            ctx.stroke();
            bCtx.beginPath();
            bCtx.moveTo(vx, r * bh);
            bCtx.lineTo(vx, (r + 1) * bh);
            bCtx.stroke();
          }
        }
        for (let p = 0; p < 7; p++) {
          const px = Math.random() * size;
          const py = Math.random() * size;
          const pr = 22 + Math.random() * 44;
          ctx.fillStyle = 'rgba(138, 132, 118, 0.42)';
          bCtx.fillStyle = '#c8c8c8';
          ctx.beginPath();
          bCtx.beginPath();
          for (let a = 0; a < Math.PI * 2; a += 0.5) {
            const rr = pr * (0.65 + Math.random() * 0.45);
            const x1 = px + Math.cos(a) * rr;
            const y1 = py + Math.sin(a) * rr;
            if (a === 0) {
              ctx.moveTo(x1, y1);
              bCtx.moveTo(x1, y1);
            } else {
              ctx.lineTo(x1, y1);
              bCtx.lineTo(x1, y1);
            }
          }
          ctx.closePath();
          bCtx.closePath();
          ctx.fill();
          bCtx.fill();
        }
      } else if (type === 'corrugated') {
        for (let x = 0; x < size; x += 16) {
          const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
          grad.addColorStop(0, 'rgba(255,255,255,0.22)');
          grad.addColorStop(0.45, 'rgba(255,255,255,0.03)');
          grad.addColorStop(0.82, 'rgba(0,0,0,0.40)');
          grad.addColorStop(1, 'rgba(0,0,0,0.16)');
          ctx.fillStyle = grad;
          ctx.fillRect(x, 0, 16, size);

          const bGrad = bCtx.createLinearGradient(x, 0, x + 16, 0);
          bGrad.addColorStop(0, '#f2f2f2');
          bGrad.addColorStop(0.5, '#808080');
          bGrad.addColorStop(1, '#181818');
          bCtx.fillStyle = bGrad;
          bCtx.fillRect(x, 0, 16, size);
        }
        for (let i = 0; i < 110; i++) {
          const rx = Math.random() * size;
          const ry = Math.random() * size;
          const rr = 6 + Math.random() * 32;
          const rGrad = ctx.createRadialGradient(rx, ry, 1, rx, ry, rr);
          rGrad.addColorStop(0, `rgba(128, 44, 16, ${0.28 + Math.random() * 0.28})`);
          rGrad.addColorStop(0.6, `rgba(164, 72, 24, ${0.14 + Math.random() * 0.16})`);
          rGrad.addColorStop(1, 'rgba(128, 44, 16, 0)');
          ctx.fillStyle = rGrad;
          ctx.beginPath();
          ctx.arc(rx, ry, rr, 0, Math.PI * 2);
          ctx.fill();

          rCtx.fillStyle = 'rgba(252,252,252,0.82)';
          rCtx.beginPath();
          rCtx.arc(rx, ry, rr * 0.85, 0, Math.PI * 2);
          rCtx.fill();
        }
      } else if (type === 'tile') {
        const step = 64;
        ctx.strokeStyle = accent;
        bCtx.strokeStyle = '#1e1e1e';
        ctx.lineWidth = bCtx.lineWidth = 3;
        for (let g = 0; g <= size; g += step) {
          ctx.beginPath();
          ctx.moveTo(g, 0);
          ctx.lineTo(g, size);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, g);
          ctx.lineTo(size, g);
          ctx.stroke();
          bCtx.beginPath();
          bCtx.moveTo(g, 0);
          bCtx.lineTo(g, size);
          bCtx.stroke();
          bCtx.beginPath();
          bCtx.moveTo(0, g);
          bCtx.lineTo(size, g);
          bCtx.stroke();
        }
        for (let tx = 0; tx < size; tx += step) {
          for (let ty = 0; ty < size; ty += step) {
            const shade = (Math.random() - 0.5) * 26;
            ctx.fillStyle =
              shade > 0 ? `rgba(255,250,235,${shade / 220})` : `rgba(12,16,14,${-shade / 160})`;
            ctx.fillRect(tx + 2, ty + 2, step - 4, step - 4);
          }
        }
        for (let c = 0; c < 38; c++) {
          let cx = Math.random() * size;
          let cy = Math.random() * size;
          ctx.strokeStyle = 'rgba(12, 15, 14, 0.85)';
          bCtx.strokeStyle = '#101010';
          ctx.lineWidth = bCtx.lineWidth = 2.4;
          ctx.beginPath();
          bCtx.beginPath();
          ctx.moveTo(cx, cy);
          bCtx.moveTo(cx, cy);
          for (let seg = 0; seg < 6; seg++) {
            cx += (Math.random() - 0.5) * 36;
            cy += (Math.random() - 0.5) * 36;
            ctx.lineTo(cx, cy);
            bCtx.lineTo(cx, cy);
          }
          ctx.stroke();
          bCtx.stroke();
        }
        for (let w = 0; w < 16; w++) {
          const wx = Math.random() * size;
          const wy = Math.random() * size;
          const wr = 26 + Math.random() * 64;
          rCtx.fillStyle = 'rgba(34, 34, 34, 0.58)';
          rCtx.beginPath();
          rCtx.arc(wx, wy, wr, 0, Math.PI * 2);
          rCtx.fill();
          ctx.fillStyle = 'rgba(12, 22, 18, 0.14)';
          ctx.beginPath();
          ctx.arc(wx, wy, wr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (type === 'wood') {
        for (let y = 0; y < size; y += 32) {
          ctx.fillStyle = y % 64 === 0 ? 'rgba(255,235,200,0.08)' : 'rgba(18,10,4,0.22)';
          ctx.fillRect(0, y, size, 32);
          for (let s = 0; s < 14; s++) {
            const sy = y + 3 + Math.random() * 26;
            ctx.strokeStyle = 'rgba(42, 24, 10, 0.24)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(0, sy);
            ctx.bezierCurveTo(
              size * 0.33,
              sy + (Math.random() - 0.5) * 6,
              size * 0.66,
              sy + (Math.random() - 0.5) * 6,
              size,
              sy
            );
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(22,12,5,0.68)';
          bCtx.strokeStyle = '#181818';
          ctx.lineWidth = bCtx.lineWidth = 3;
          ctx.strokeRect(1, y + 1, size - 2, 30);
          bCtx.strokeRect(1, y + 1, size - 2, 30);
        }
      } else {
        for (let y = 0; y < size; y += 128) {
          ctx.strokeStyle = 'rgba(20, 22, 20, 0.35)';
          bCtx.strokeStyle = '#424242';
          ctx.lineWidth = bCtx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(size, y);
          ctx.stroke();
          bCtx.beginPath();
          bCtx.moveTo(0, y);
          bCtx.lineTo(size, y);
          bCtx.stroke();
        }
        for (let c = 0; c < 28; c++) {
          let cx = Math.random() * size;
          let cy = Math.random() * size;
          ctx.strokeStyle = 'rgba(18, 22, 18, 0.72)';
          bCtx.strokeStyle = '#181818';
          ctx.lineWidth = bCtx.lineWidth = 1.8;
          ctx.beginPath();
          bCtx.beginPath();
          ctx.moveTo(cx, cy);
          bCtx.moveTo(cx, cy);
          for (let s = 0; s < 5; s++) {
            cx += (Math.random() - 0.5) * 42;
            cy += (Math.random() - 0.5) * 42;
            ctx.lineTo(cx, cy);
            bCtx.lineTo(cx, cy);
          }
          ctx.stroke();
          bCtx.stroke();
        }
      }

      for (let i = 0; i < 8200; i++) {
        const gx = Math.random() * size;
        const gy = Math.random() * size;
        const gs = 1 + Math.random() * 2.4;
        const isLight = i % 2 === 0;
        ctx.fillStyle = isLight ? 'rgba(232,224,200,0.065)' : 'rgba(0,0,0,0.11)';
        ctx.fillRect(gx, gy, gs, gs);
        bCtx.fillStyle = isLight ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
        bCtx.fillRect(gx, gy, gs, gs);
      }

      const patches = Math.floor(145 * mossAmount);
      for (let p = 0; p < patches; p++) {
        const px = Math.random() * size;
        const py = Math.random() * size;
        const rad = 10 + Math.random() * 34;
        const palette = ['48, 82, 32', '66, 104, 40', '88, 124, 48', '104, 134, 54'];
        const greenShade = palette[p % palette.length];
        const alpha = (0.22 + Math.random() * 0.34) * Math.min(1.4, mossAmount);
        const mGrad = ctx.createRadialGradient(px, py, 2, px, py, rad);
        mGrad.addColorStop(0, `rgba(${greenShade}, ${alpha})`);
        mGrad.addColorStop(0.7, `rgba(${greenShade}, ${alpha * 0.65})`);
        mGrad.addColorStop(1, `rgba(${greenShade}, 0)`);
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();

        for (let f = 0; f < 6; f++) {
          const ang = Math.random() * Math.PI * 2;
          const len = rad * (0.5 + Math.random() * 0.7);
          ctx.strokeStyle = `rgba(${greenShade}, ${Math.min(0.68, alpha * 1.4)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
          ctx.stroke();
        }

        rCtx.fillStyle = 'rgba(252,252,252,0.78)';
        rCtx.beginPath();
        rCtx.arc(px, py, rad * 0.85, 0, Math.PI * 2);
        rCtx.fill();
        bCtx.fillStyle = 'rgba(225,225,225,0.34)';
        bCtx.beginPath();
        bCtx.arc(px, py, rad * 0.8, 0, Math.PI * 2);
        bCtx.fill();
      }

      if (type === 'brick' || type === 'concrete' || type === 'tile') {
        for (let d = 0; d < 24; d++) {
          const dx = Math.random() * size;
          const dLen = 40 + Math.random() * 190;
          const dGrad = ctx.createLinearGradient(0, 0, 0, dLen);
          dGrad.addColorStop(0, 'rgba(18, 28, 16, 0.38)');
          dGrad.addColorStop(0.6, 'rgba(46, 76, 30, 0.24)');
          dGrad.addColorStop(1, 'rgba(18, 28, 16, 0)');
          ctx.fillStyle = dGrad;
          ctx.fillRect(dx, 0, 2 + Math.random() * 5, dLen);
        }

        const aoGrad = ctx.createLinearGradient(0, 380, 0, size);
        aoGrad.addColorStop(0, 'rgba(18, 25, 16, 0)');
        aoGrad.addColorStop(0.5, 'rgba(48, 82, 32, 0.48)');
        aoGrad.addColorStop(1, 'rgba(12, 16, 12, 0.78)');
        ctx.fillStyle = aoGrad;
        ctx.fillRect(0, 380, size, 132);

        ctx.fillStyle = accent;
        ctx.fillRect(0, 472, size, 40);
      }

      const mapTex = registerTexture(new THREE.CanvasTexture(cColor));
      const bumpTex = registerTexture(new THREE.CanvasTexture(cBump));
      const roughTex = registerTexture(new THREE.CanvasTexture(cRough));
      mapTex.colorSpace = THREE.SRGBColorSpace;

      [mapTex, bumpTex, roughTex].forEach((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(repX, repY);
        t.anisotropy = maxAniso;
      });

      const mat = new THREE.MeshStandardMaterial({
        map: mapTex,
        bumpMap: bumpTex,
        bumpScale,
        roughnessMap: roughTex,
        roughness,
        metalness,
        envMapIntensity: 0.58,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });
      materials.push(mat);
      return mat;
    };

    const buildWetMossyConcreteFloor = () => {
      const size = 1024;
      const cColor = document.createElement('canvas');
      const cBump = document.createElement('canvas');
      const cRough = document.createElement('canvas');
      cColor.width = cBump.width = cRough.width = size;
      cColor.height = cBump.height = cRough.height = size;

      const ctx = cColor.getContext('2d')!;
      const bCtx = cBump.getContext('2d')!;
      const rCtx = cRough.getContext('2d')!;

      ctx.fillStyle = '#4e524b';
      ctx.fillRect(0, 0, size, size);

      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, size, size);

      rCtx.fillStyle = 'rgb(168, 168, 168)';
      rCtx.fillRect(0, 0, size, size);

      for (let i = 0; i < 90; i++) {
        const wx = Math.random() * size;
        const wy = Math.random() * size;
        const wr = 35 + Math.random() * 140;
        const g = ctx.createRadialGradient(wx, wy, 4, wx, wy, wr);
        if (i % 3 === 0) {
          g.addColorStop(0, 'rgba(210, 208, 195, 0.08)');
          g.addColorStop(1, 'rgba(210, 208, 195, 0)');
        } else {
          g.addColorStop(0, 'rgba(18, 22, 19, 0.22)');
          g.addColorStop(1, 'rgba(18, 22, 19, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(wx, wy, wr, 0, Math.PI * 2);
        ctx.fill();
      }

      const step = 128;
      ctx.strokeStyle = 'rgba(22, 26, 22, 0.65)';
      bCtx.strokeStyle = '#181818';
      ctx.lineWidth = bCtx.lineWidth = 3;
      for (let g = 0; g <= size; g += step) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(size, g);
        ctx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(g, 0);
        bCtx.lineTo(g, size);
        bCtx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(0, g);
        bCtx.lineTo(size, g);
        bCtx.stroke();
      }

      for (let c = 0; c < 55; c++) {
        let cx = Math.random() * size;
        let cy = Math.random() * size;
        ctx.strokeStyle = 'rgba(14, 18, 14, 0.82)';
        bCtx.strokeStyle = '#101010';
        ctx.lineWidth = bCtx.lineWidth = 2.2;
        ctx.beginPath();
        bCtx.beginPath();
        ctx.moveTo(cx, cy);
        bCtx.moveTo(cx, cy);
        for (let s = 0; s < 7; s++) {
          cx += (Math.random() - 0.5) * 48;
          cy += (Math.random() - 0.5) * 48;
          ctx.lineTo(cx, cy);
          bCtx.lineTo(cx, cy);
          if (Math.random() > 0.35) {
            const mRad = 6 + Math.random() * 14;
            const mg = ctx.createRadialGradient(cx, cy, 1, cx, cy, mRad);
            mg.addColorStop(0, 'rgba(46, 84, 28, 0.55)');
            mg.addColorStop(1, 'rgba(46, 84, 28, 0)');
            ctx.fillStyle = mg;
            ctx.beginPath();
            ctx.arc(cx, cy, mRad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.stroke();
        bCtx.stroke();
      }

      for (let m = 0; m < 195; m++) {
        const mx = Math.random() * size;
        const my = Math.random() * size;
        const rad = 16 + Math.random() * 54;
        const outerG = ctx.createRadialGradient(mx, my, 2, mx, my, rad);
        outerG.addColorStop(0, 'rgba(34, 64, 22, 0.62)');
        outerG.addColorStop(0.55, 'rgba(58, 96, 34, 0.45)');
        outerG.addColorStop(0.85, 'rgba(84, 122, 44, 0.24)');
        outerG.addColorStop(1, 'rgba(84, 122, 44, 0)');
        ctx.fillStyle = outerG;
        ctx.beginPath();
        ctx.arc(mx, my, rad, 0, Math.PI * 2);
        ctx.fill();

        for (let sp = 0; sp < 14; sp++) {
          const ang = Math.random() * Math.PI * 2;
          const dist = Math.random() * rad * 0.85;
          ctx.fillStyle = sp % 2 === 0 ? 'rgba(98, 138, 48, 0.42)' : 'rgba(24, 48, 16, 0.48)';
          ctx.fillRect(mx + Math.cos(ang) * dist, my + Math.sin(ang) * dist, 2.2, 2.2);
        }

        bCtx.fillStyle = 'rgba(220, 220, 220, 0.35)';
        bCtx.beginPath();
        bCtx.arc(mx, my, rad * 0.75, 0, Math.PI * 2);
        bCtx.fill();
        rCtx.fillStyle = 'rgba(242, 242, 242, 0.75)';
        rCtx.beginPath();
        rCtx.arc(mx, my, rad * 0.75, 0, Math.PI * 2);
        rCtx.fill();
      }

      for (let p = 0; p < 34; p++) {
        const px = Math.random() * size;
        const py = Math.random() * size;
        const rx = 38 + Math.random() * 115;
        const ry = 26 + Math.random() * 82;
        const rot = Math.random() * Math.PI;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.scale(1, ry / rx);
        const wGrad = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
        wGrad.addColorStop(0, 'rgba(14, 22, 24, 0.48)');
        wGrad.addColorStop(0.75, 'rgba(20, 30, 30, 0.34)');
        wGrad.addColorStop(1, 'rgba(20, 30, 30, 0)');
        ctx.fillStyle = wGrad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        rCtx.save();
        rCtx.translate(px, py);
        rCtx.rotate(rot);
        rCtx.scale(1, ry / rx);
        const rGrad = rCtx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
        rGrad.addColorStop(0, 'rgba(14, 14, 14, 0.96)');
        rGrad.addColorStop(0.8, 'rgba(26, 26, 26, 0.85)');
        rGrad.addColorStop(1, 'rgba(168, 168, 168, 0)');
        rCtx.fillStyle = rGrad;
        rCtx.beginPath();
        rCtx.arc(0, 0, rx, 0, Math.PI * 2);
        rCtx.fill();
        rCtx.restore();

        bCtx.save();
        bCtx.translate(px, py);
        bCtx.rotate(rot);
        bCtx.scale(1, ry / rx);
        bCtx.fillStyle = 'rgba(128, 128, 128, 0.9)';
        bCtx.beginPath();
        bCtx.arc(0, 0, rx * 0.85, 0, Math.PI * 2);
        bCtx.fill();
        bCtx.restore();
      }

      for (let g = 0; g < 12000; g++) {
        const gx = Math.random() * size;
        const gy = Math.random() * size;
        ctx.fillStyle = g % 2 === 0 ? 'rgba(235,230,215,0.06)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }

      const mapTex = registerTexture(new THREE.CanvasTexture(cColor));
      const bumpTex = registerTexture(new THREE.CanvasTexture(cBump));
      const roughTex = registerTexture(new THREE.CanvasTexture(cRough));
      mapTex.colorSpace = THREE.SRGBColorSpace;

      [mapTex, bumpTex, roughTex].forEach((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(14, 8);
        t.anisotropy = maxAniso;
      });

      const mat = new THREE.MeshStandardMaterial({
        map: mapTex,
        bumpMap: bumpTex,
        bumpScale: 0.28,
        roughnessMap: roughTex,
        roughness: 0.72,
        metalness: 0.16,
        envMapIntensity: 1.45,
        side: THREE.FrontSide,
      });
      materials.push(mat);
      return mat;
    };

    const floorMat = buildWetMossyConcreteFloor();

    const outerGroundMat = buildPBRMaterial({
      type: 'concrete',
      base: '#56634f',
      accent: '#364231',
      mossAmount: 1.05,
      repX: 30,
      repY: 30,
      roughness: 0.92,
      metalness: 0.04,
      bumpScale: 0.25,
      doubleSide: false,
    });

    const rustBeamMat = buildPBRMaterial({
      type: 'corrugated',
      base: '#6e432b',
      accent: '#3d2417',
      mossAmount: 0.45,
      repX: 4,
      repY: 1,
      roughness: 0.68,
      metalness: 0.65,
      bumpScale: 0.22,
      doubleSide: false,
    });

    const railMat = new THREE.MeshStandardMaterial({
      color: '#5c3c2b',
      roughness: 0.44,
      metalness: 0.82,
      envMapIntensity: 1.15,
    });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: '#382f20', roughness: 0.95 });
    const mossClumpMat = new THREE.MeshStandardMaterial({ color: '#47692f', roughness: 0.95 });
    const rubbleMat = new THREE.MeshStandardMaterial({ color: '#4d4d47', roughness: 0.94, metalness: 0.05 });
    materials.push(railMat, sleeperMat, mossClumpMat, rubbleMat);

    const createFoliageTexture = (kind: 'grass' | 'vine' = 'grass') => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, 256, 256);

      if (kind === 'grass') {
        const bladeCount = 26;
        for (let i = 0; i < bladeCount; i++) {
          const baseX = 24 + (i / (bladeCount - 1)) * 208 + (Math.random() - 0.5) * 10;
          const h = 115 + Math.random() * 128;
          const bend = (Math.random() - 0.5) * 68;
          const w = 4.5 + Math.random() * 4.5;

          const grad = ctx.createLinearGradient(0, 256, 0, 256 - h);
          grad.addColorStop(0.0, '#1e3514');
          grad.addColorStop(0.45, i % 3 === 0 ? '#3f6b24' : '#4f7d2b');
          grad.addColorStop(0.85, i % 4 === 0 ? '#7b993a' : '#659436');
          grad.addColorStop(1.0, i % 5 === 0 ? '#9eb054' : '#7aa844');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(baseX - w * 0.5, 256);
          ctx.quadraticCurveTo(baseX + bend * 0.45 - w * 0.35, 256 - h * 0.55, baseX + bend, 256 - h);
          ctx.quadraticCurveTo(baseX + bend * 0.45 + w * 0.35, 256 - h * 0.55, baseX + w * 0.5, 256);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        for (let s = 0; s < 5; s++) {
          const sx = 34 + s * 46 + (Math.random() - 0.5) * 14;
          ctx.strokeStyle = '#2d4a1c';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(sx, 8);
          let curX = sx;
          for (let y = 24; y <= 248; y += 22) {
            curX += (Math.random() - 0.5) * 18;
            ctx.lineTo(curX, y);
            [-1, 1].forEach((dir) => {
              if (Math.random() > 0.22) {
                const lx = curX + dir * (10 + Math.random() * 14);
                const ly = y + (Math.random() - 0.5) * 8;
                ctx.save();
                ctx.translate(lx, ly);
                ctx.rotate(dir * (0.45 + Math.random() * 0.45));
                ctx.fillStyle = Math.random() > 0.35 ? '#3d6924' : '#588532';
                ctx.beginPath();
                ctx.ellipse(0, 0, 11 + Math.random() * 5, 6 + Math.random() * 3, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
              }
            });
          }
          ctx.stroke();
        }
      }

      const tex = registerTexture(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const grassBladeTex = createFoliageTexture('grass');
    const wallVineTex = createFoliageTexture('vine');

    const grassBladeMat = new THREE.MeshStandardMaterial({
      map: grassBladeTex,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.02,
    });

    const wallVineMat = new THREE.MeshStandardMaterial({
      map: wallVineTex,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.02,
    });
    materials.push(grassBladeMat, wallVineMat);

    const grassTuftData: { x: number; y: number; z: number; s: number; rotY: number }[] = [];
    const wallVineData: { x: number; y: number; z: number; w: number; h: number; rotY: number }[] = [];

    const queueGrassTuft = (x: number, y: number, z: number, scale = 1, count = 4) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.random() * 0.72 * scale;
        grassTuftData.push({
          x: x + Math.cos(ang) * dist,
          y,
          z: z + Math.sin(ang) * dist,
          s: scale * (0.75 + Math.random() * 0.55),
          rotY: Math.random() * Math.PI,
        });
      }
    };

    const addWallVegetation = (
      x: number,
      z: number,
      len: number,
      h: number,
      thick: number,
      isHorizontal: boolean
    ) => {
      const step = 3.6;
      const count = Math.max(1, Math.floor(len / step));
      for (let i = 0; i < count; i++) {
        if (Math.random() > 0.74) continue;
        const offset = -len / 2 + (i + 0.5) * (len / count) + (Math.random() - 0.5) * 1.1;
        const vH = 2.4 + Math.random() * Math.min(4.6, h - 1.2);
        const vW = 2.0 + Math.random() * 1.8;
        const fromTop = Math.random() > 0.48;
        const vy = fromTop ? h - vH / 2 - 0.05 : vH / 2;

        [-1, 1].forEach((sideSign) => {
          if (Math.random() > 0.62) return;
          if (isHorizontal) {
            const wz = z + sideSign * (thick / 2 + 0.04);
            wallVineData.push({
              x: x + offset,
              y: vy,
              z: wz,
              w: vW,
              h: vH,
              rotY: sideSign > 0 ? 0 : Math.PI,
            });
            queueGrassTuft(x + offset, 0, z + sideSign * (thick / 2 + 0.28), 0.78, 2);
          } else {
            const wx = x + sideSign * (thick / 2 + 0.04);
            wallVineData.push({
              x: wx,
              y: vy,
              z: z + offset,
              w: vW,
              h: vH,
              rotY: sideSign > 0 ? Math.PI / 2 : -Math.PI / 2,
            });
            queueGrassTuft(x + sideSign * (thick / 2 + 0.28), 0, z + offset, 0.78, 2);
          }
        });
      }
    };

    const matWallTSpawn = buildPBRMaterial({
      type: 'brick',
      base: '#7f3f31',
      accent: '#38241d',
      mossAmount: 0.56,
      repX: 3,
      repY: 1,
      roughness: 0.86,
      bumpScale: 0.24,
    });
    const matWallSiteA = buildPBRMaterial({
      type: 'concrete',
      base: '#787160',
      accent: '#85581e',
      mossAmount: 0.56,
      repX: 3,
      repY: 1,
      roughness: 0.82,
      bumpScale: 0.18,
    });
    const matWallWare = buildPBRMaterial({
      type: 'concrete',
      base: '#827860',
      accent: '#3d4f3c',
      mossAmount: 0.7,
      repX: 3,
      repY: 1,
      roughness: 0.85,
      bumpScale: 0.2,
    });
    const matWallSiteB = buildPBRMaterial({
      type: 'tile',
      base: '#4e595f',
      accent: '#2b3432',
      mossAmount: 0.62,
      repX: 3,
      repY: 1,
      roughness: 0.74,
      metalness: 0.12,
      bumpScale: 0.18,
    });
    const matWallCT = buildPBRMaterial({
      type: 'concrete',
      base: '#3f5363',
      accent: '#212e36',
      mossAmount: 0.52,
      repX: 3,
      repY: 1,
      roughness: 0.78,
      metalness: 0.12,
      bumpScale: 0.18,
    });
    const matDoorFrame = new THREE.MeshStandardMaterial({
      color: '#2b221c',
      roughness: 0.52,
      metalness: 0.72,
    });

    const matRoofRust = buildPBRMaterial({
      type: 'corrugated',
      base: '#6e4c37',
      accent: '#3e2d1d',
      mossAmount: 0.88,
      repX: 4,
      repY: 4,
      roughness: 0.68,
      metalness: 0.45,
      bumpScale: 0.25,
    });
    const matRoofZinc = buildPBRMaterial({
      type: 'corrugated',
      base: '#5c666b',
      accent: '#36403c',
      mossAmount: 0.78,
      repX: 4,
      repY: 4,
      roughness: 0.62,
      metalness: 0.5,
      bumpScale: 0.25,
    });
    const matRoofConcrete = buildPBRMaterial({
      type: 'concrete',
      base: '#525855',
      accent: '#333834',
      mossAmount: 0.82,
      repX: 3,
      repY: 3,
      roughness: 0.86,
      bumpScale: 0.18,
    });
    const matRoofCT = buildPBRMaterial({
      type: 'tile',
      base: '#3d4e5c',
      accent: '#233038',
      mossAmount: 0.68,
      repX: 3,
      repY: 3,
      roughness: 0.78,
      metalness: 0.16,
      bumpScale: 0.16,
    });
    const matRoofGlass = buildPBRMaterial({
      type: 'tile',
      base: '#5c8c9e',
      accent: '#2c4c54',
      mossAmount: 0.45,
      repX: 2,
      repY: 2,
      roughness: 0.22,
      metalness: 0.35,
      bumpScale: 0.08,
    });

    const crateWoodMat = buildPBRMaterial({
      type: 'wood',
      base: '#946d40',
      accent: '#47361c',
      mossAmount: 0.6,
      repX: 1,
      repY: 1,
      roughness: 0.84,
      bumpScale: 0.22,
      doubleSide: false,
    });
    const crateSteelMat = buildPBRMaterial({
      type: 'corrugated',
      base: '#495c4b',
      accent: '#2b362c',
      mossAmount: 0.55,
      repX: 1,
      repY: 1,
      roughness: 0.58,
      metalness: 0.62,
      bumpScale: 0.18,
      doubleSide: false,
    });

    const trainBodyMat = buildPBRMaterial({
      type: 'corrugated',
      base: '#8c6b58',
      accent: '#4d3224',
      mossAmount: 0.72,
      repX: 4,
      repY: 1,
      roughness: 0.56,
      metalness: 0.65,
      bumpScale: 0.22,
      doubleSide: false,
    });
    const trainTrimMat = new THREE.MeshStandardMaterial({ color: '#1b3c5e', roughness: 0.48, metalness: 0.45 });
    const trainWindowMat = new THREE.MeshStandardMaterial({
      color: '#111c19',
      roughness: 0.12,
      metalness: 0.9,
      envMapIntensity: 1.3,
    });
    const acMetalMat = new THREE.MeshStandardMaterial({ color: '#7d6859', roughness: 0.52, metalness: 0.62 });
    materials.push(
      matDoorFrame,
      trainTrimMat,
      trainWindowMat,
      acMetalMat
    );

    const box = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      castShadow = true,
      receiveShadow = true,
      solid = false,
      mapColor = '#64748b'
    ) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      geometries.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
      group.add(m);
      if (solid) {
        addTermCollider(x, y, z, w, h, d, true);
        occluders.push(m);
        if (h > 0.7) {
          minimapWalls.push({ x, z, w, d, color: mapColor });
        }
      }
      return m;
    };

    const mossPadGeo = new THREE.CircleGeometry(1, 10);
    geometries.push(mossPadGeo);
    const addMossCluster = (x: number, y: number, z: number, scale = 1) => {
      const pad = new THREE.Mesh(mossPadGeo, mossClumpMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(x, y + 0.03, z);
      pad.scale.setScalar(0.95 * scale);
      pad.receiveShadow = true;
      group.add(pad);

      queueGrassTuft(x, y, z, scale, Math.max(3, Math.round(5 * scale)));
    };

    const rubblePieceGeo = new THREE.DodecahedronGeometry(0.65, 0);
    geometries.push(rubblePieceGeo);
    const addRubblePile = (x: number, z: number, count = 5, spread = 2.4) => {
      for (let i = 0; i < count; i++) {
        const rx = x + (Math.random() - 0.5) * spread;
        const rz = z + (Math.random() - 0.5) * spread;
        const rw = 0.5 + Math.random() * 1.1;
        const rh = 0.28 + Math.random() * 0.52;
        const rd = 0.5 + Math.random() * 1.0;
        const piece = new THREE.Mesh(rubblePieceGeo, rubbleMat);
        piece.scale.set(rw, rh, rd);
        piece.position.set(rx, rh * 0.45, rz);
        piece.rotation.set(Math.random() * 0.6, Math.random() * Math.PI * 2, Math.random() * 0.6);
        piece.castShadow = true;
        piece.receiveShadow = true;
        group.add(piece);
      }
    };

    const buildCollapsedOuterRuins = () => {
      const ruinConcreteMat = buildPBRMaterial({
        type: 'concrete',
        base: '#5a6355',
        accent: '#36422f',
        mossAmount: 1.1,
        repX: 4,
        repY: 2,
        roughness: 0.9,
        metalness: 0.08,
        bumpScale: 0.24,
        doubleSide: false,
      });
      const ruinBrickMat = buildPBRMaterial({
        type: 'brick',
        base: '#694337',
        accent: '#36452e',
        mossAmount: 1.0,
        repX: 4,
        repY: 2,
        roughness: 0.88,
        metalness: 0.08,
        bumpScale: 0.24,
        doubleSide: false,
      });

      const ruinSpecs = [
        { x: -125, z: -115, w: 34, h: 22, d: 28, mat: ruinConcreteMat, tiltZ: 0.09, tiltX: -0.04, brokenRoof: true },
        { x: -72, z: -132, w: 40, h: 34, d: 32, mat: ruinBrickMat, tiltZ: -0.05, tiltX: 0.03, brokenRoof: true },
        { x: -14, z: -142, w: 44, h: 26, d: 34, mat: ruinConcreteMat, tiltZ: 0.04, tiltX: -0.06, brokenRoof: true },
        { x: 46, z: -128, w: 38, h: 38, d: 30, mat: ruinBrickMat, tiltZ: -0.08, tiltX: 0.02, brokenRoof: false },
        { x: 108, z: -118, w: 42, h: 24, d: 32, mat: ruinConcreteMat, tiltZ: 0.06, tiltX: -0.05, brokenRoof: true },

        { x: -120, z: 116, w: 36, h: 25, d: 30, mat: ruinBrickMat, tiltZ: -0.07, tiltX: 0.05, brokenRoof: true },
        { x: -58, z: 132, w: 42, h: 36, d: 34, mat: ruinConcreteMat, tiltZ: 0.05, tiltX: -0.04, brokenRoof: true },
        { x: 6, z: 140, w: 46, h: 28, d: 36, mat: ruinBrickMat, tiltZ: -0.04, tiltX: 0.06, brokenRoof: true },
        { x: 70, z: 128, w: 40, h: 32, d: 32, mat: ruinConcreteMat, tiltZ: 0.08, tiltX: -0.03, brokenRoof: false },
        { x: 130, z: 116, w: 38, h: 21, d: 30, mat: ruinBrickMat, tiltZ: -0.09, tiltX: 0.04, brokenRoof: true },

        { x: -152, z: -48, w: 34, h: 27, d: 36, mat: ruinConcreteMat, tiltZ: 0.07, tiltX: 0.03, brokenRoof: true },
        { x: -162, z: 14, w: 38, h: 35, d: 40, mat: ruinBrickMat, tiltZ: 0.04, tiltX: -0.05, brokenRoof: true },
        { x: -148, z: 74, w: 36, h: 22, d: 34, mat: ruinConcreteMat, tiltZ: 0.09, tiltX: 0.02, brokenRoof: true },
        { x: 152, z: -46, w: 36, h: 29, d: 36, mat: ruinBrickMat, tiltZ: -0.07, tiltX: -0.04, brokenRoof: true },
        { x: 162, z: 16, w: 40, h: 37, d: 40, mat: ruinConcreteMat, tiltZ: -0.05, tiltX: 0.05, brokenRoof: true },
        { x: 148, z: 74, w: 34, h: 23, d: 34, mat: ruinBrickMat, tiltZ: -0.08, tiltX: -0.03, brokenRoof: true },
      ];

      const rebarGeo = new THREE.BoxGeometry(0.45, 5.5, 0.45);
      geometries.push(rebarGeo);
      ruinSpecs.forEach((r) => {
        const bGeo = new THREE.BoxGeometry(r.w, r.h, r.d);
        geometries.push(bGeo);
        const b = new THREE.Mesh(bGeo, r.mat);
        b.position.set(r.x, r.h / 2 - 1.2, r.z);
        b.rotation.z = r.tiltZ;
        b.rotation.x = r.tiltX;
        b.receiveShadow = true;
        group.add(b);

        addMossCluster(r.x - r.w * 0.22, r.h - 1.2, r.z, 2.4);
        addMossCluster(r.x + r.w * 0.25, r.h - 1.4, r.z + r.d * 0.15, 2.1);
        addRubblePile(r.x + (Math.random() > 0.5 ? r.w * 0.45 : -r.w * 0.45), r.z + r.d * 0.35, 7, 6.5);

        if (r.brokenRoof) {
          for (let k = -1; k <= 1; k++) {
            const rebar = new THREE.Mesh(rebarGeo, rustBeamMat);
            rebar.position.set(r.x + k * (r.w * 0.25), r.h + 0.6, r.z + (k % 2) * 2.5);
            rebar.rotation.z = k * 0.12 + r.tiltZ;
            group.add(rebar);
          }
        }
      });

      const t1Geo = new THREE.CylinderGeometry(3.8, 6.2, 54, 14);
      geometries.push(t1Geo);
      const tower1 = new THREE.Mesh(t1Geo, ruinConcreteMat);
      tower1.position.set(-92, 26, -162);
      tower1.rotation.z = 0.08;
      group.add(tower1);
      addMossCluster(-92, 52, -162, 2.8);

      const t2Geo = new THREE.CylinderGeometry(4.2, 6.6, 44, 14);
      geometries.push(t2Geo);
      const tower2 = new THREE.Mesh(t2Geo, ruinBrickMat);
      tower2.position.set(96, 21, -156);
      tower2.rotation.z = -0.11;
      group.add(tower2);
      addMossCluster(96, 42, -156, 2.6);
    };
    buildCollapsedOuterRuins();

    const dustCount = 540;
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 145;
      dustPos[i * 3 + 1] = 1 + Math.random() * 18;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({ color: 0xffe3b8, size: 0.25, transparent: true, opacity: 0.5 });
    geometries.push(dustGeo);
    materials.push(dustMat);
    const dustParticles = new THREE.Points(dustGeo, dustMat);
    group.add(dustParticles);

    type DoorSpec = { side: 'N' | 'S' | 'E' | 'W'; offset: number; width: number };

    const buildWallWithDoors = (
      x: number,
      z: number,
      len: number,
      h: number,
      thick: number,
      isHorizontal: boolean,
      mat: THREE.Material,
      doorsOnWall: DoorSpec[]
    ) => {
      const doorH = 4.6;
      const lintelH = h - doorH;
      addWallVegetation(x, z, len, h, thick, isHorizontal);

      if (!doorsOnWall || doorsOnWall.length === 0) {
        if (isHorizontal) box(x, h / 2, z, len, h, thick, mat, true, true, true);
        else box(x, h / 2, z, thick, h, len, mat, true, true, true);
        return;
      }

      const sorted = [...doorsOnWall].sort((a, b) => a.offset - b.offset);
      let cursor = -len / 2;

      sorted.forEach((door) => {
        const dStart = door.offset - door.width / 2;
        const dEnd = door.offset + door.width / 2;

        const segLen = dStart - cursor;
        if (segLen > 0.1) {
          const segCenter = cursor + segLen / 2;
          if (isHorizontal) box(x + segCenter, h / 2, z, segLen, h, thick, mat, true, true, true);
          else box(x, h / 2, z + segCenter, thick, h, segLen, mat, true, true, true);
        }

        if (lintelH > 0.1) {
          if (isHorizontal) {
            const lm = box(x + door.offset, doorH + lintelH / 2, z, door.width, lintelH, thick, mat, true, true, false);
            occluders.push(lm);
            box(x + dStart + 0.12, doorH / 2, z, 0.24, doorH, thick + 0.16, matDoorFrame, true, true, true);
            box(x + dEnd - 0.12, doorH / 2, z, 0.24, doorH, thick + 0.16, matDoorFrame, true, true, true);
            box(x + door.offset, doorH, z, door.width, 0.22, thick + 0.16, matDoorFrame, true, true, false);
          } else {
            const lm = box(x, doorH + lintelH / 2, z + door.offset, thick, lintelH, door.width, mat, true, true, false);
            occluders.push(lm);
            box(x, doorH / 2, z + dStart + 0.12, thick + 0.16, doorH, 0.24, matDoorFrame, true, true, true);
            box(x, doorH / 2, z + dEnd - 0.12, thick + 0.16, doorH, 0.24, matDoorFrame, true, true, true);
            box(x, doorH, z + door.offset, thick + 0.16, 0.22, door.width, matDoorFrame, true, true, false);
          }
        }
        cursor = dEnd;
      });

      const remLen = len / 2 - cursor;
      if (remLen > 0.1) {
        const remCenter = cursor + remLen / 2;
        if (isHorizontal) box(x + remCenter, h / 2, z, remLen, h, thick, mat, true, true, true);
        else box(x, h / 2, z + remCenter, thick, h, remLen, mat, true, true, true);
      }
    };

    const buildStructure = ({
      x,
      z,
      w,
      d,
      h,
      wallMat,
      roofMat,
      roofStyle = 'flat_ac',
      doors = [],
    }: {
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      wallMat: THREE.Material;
      roofMat: THREE.Material;
      roofStyle?: 'flat_ac' | 'pitched_ns' | 'pitched_ew' | 'stepped_skylight' | 'parapet_tank';
      doors?: DoorSpec[];
    }) => {
      const t = 0.9;
      buildWallWithDoors(x, z - d / 2 + t / 2, w, h, t, true, wallMat, doors.filter((dr) => dr.side === 'N'));
      buildWallWithDoors(x, z + d / 2 - t / 2, w, h, t, true, wallMat, doors.filter((dr) => dr.side === 'S'));
      buildWallWithDoors(x - w / 2 + t / 2, z, d - t * 2, h, t, false, wallMat, doors.filter((dr) => dr.side === 'W'));
      buildWallWithDoors(x + w / 2 - t / 2, z, d - t * 2, h, t, false, wallMat, doors.filter((dr) => dr.side === 'E'));

      if (roofStyle === 'pitched_ns') {
        const halfD = d / 2 + 0.4;
        const slopeH = 2.2;
        const angle = Math.atan2(slopeH, halfD);
        const slopeLen = Math.hypot(halfD, slopeH);

        const rGeo = new THREE.BoxGeometry(w + 0.8, 0.38, slopeLen);
        geometries.push(rGeo);
        const r1 = new THREE.Mesh(rGeo, roofMat);
        r1.position.set(x, h + slopeH / 2, z - halfD / 2);
        r1.rotation.x = angle;
        r1.castShadow = true;
        r1.receiveShadow = true;
        group.add(r1);

        const r2 = new THREE.Mesh(rGeo, roofMat);
        r2.position.set(x, h + slopeH / 2, z + halfD / 2);
        r2.rotation.x = -angle;
        r2.castShadow = true;
        r2.receiveShadow = true;
        group.add(r2);

        box(x, h + slopeH + 0.1, z, w + 0.9, 0.3, 0.5, mossClumpMat);
      } else if (roofStyle === 'pitched_ew') {
        const halfW = w / 2 + 0.4;
        const slopeH = 2.1;
        const angle = Math.atan2(slopeH, halfW);
        const slopeLen = Math.hypot(halfW, slopeH);

        const rGeo = new THREE.BoxGeometry(slopeLen, 0.38, d + 0.8);
        geometries.push(rGeo);
        const r1 = new THREE.Mesh(rGeo, roofMat);
        r1.position.set(x - halfW / 2, h + slopeH / 2, z);
        r1.rotation.z = -angle;
        r1.castShadow = true;
        r1.receiveShadow = true;
        group.add(r1);

        const r2 = new THREE.Mesh(rGeo, roofMat);
        r2.position.set(x + halfW / 2, h + slopeH / 2, z);
        r2.rotation.z = angle;
        r2.castShadow = true;
        r2.receiveShadow = true;
        group.add(r2);

        box(x, h + slopeH + 0.1, z, 0.5, 0.3, d + 0.9, mossClumpMat);
      } else if (roofStyle === 'stepped_skylight') {
        box(x, h + 0.3, z, w + 0.5, 0.6, d + 0.5, roofMat);
        box(x, h + 1.1, z, w * 0.58, 1.0, d * 0.58, wallMat);
        box(x, h + 1.65, z, w * 0.54, 0.25, d * 0.54, matRoofGlass, false, false);
      } else if (roofStyle === 'parapet_tank') {
        box(x, h + 0.25, z, w + 0.4, 0.5, d + 0.4, roofMat);
        box(x, h + 0.75, z - d / 2 + 0.2, w + 0.4, 0.6, 0.4, wallMat);
        box(x, h + 0.75, z + d / 2 - 0.2, w + 0.4, 0.6, 0.4, wallMat);
        const tankGeo = new THREE.CylinderGeometry(1.4, 1.4, 2.4, 20);
        geometries.push(tankGeo);
        const tank = new THREE.Mesh(tankGeo, acMetalMat);
        tank.position.set(x + w * 0.25, h + 1.7, z - d * 0.2);
        tank.castShadow = true;
        group.add(tank);
      } else {
        box(x, h + 0.3, z, w + 0.4, 0.6, d + 0.4, roofMat);
        box(x - w * 0.22, h + 0.95, z + d * 0.15, 2.6, 0.8, 2.2, acMetalMat);
        box(x + w * 0.18, h + 0.8, z - d * 0.18, 4.2, 0.5, 0.7, acMetalMat);
      }

      const isLitZone =
        (Math.abs(x) < 15 && Math.abs(z + 27) < 14) ||
        (Math.abs(x) < 15 && Math.abs(z - 28) < 14) ||
        (Math.abs(x + 61) < 15 && Math.abs(z + 28) < 15) ||
        (Math.abs(x - 58) < 15 && Math.abs(z - 27) < 15);
      addContactShadow(x, z, w - 1.6, d - 1.6, !isLitZone);
    };

    // Main ground & distant outer ground
    box(0, -0.5, 0, 152, 1, 86, floorMat, false, true, false);
    box(0, -0.75, 0, 960, 1, 960, outerGroundMat, false, false, false);

    // Perimeter walls
    box(0, 5.5, -42, 150, 11, 1.5, matWallSiteA, true, true, true);
    box(0, 5.5, 42, 150, 11, 1.5, matWallSiteB, true, true, true);
    box(-75, 5.5, 0, 1.5, 11, 84, matWallTSpawn, true, true, true);
    box(75, 5.5, 0, 1.5, 11, 84, matWallCT, true, true, true);

    for (let bx = -48; bx <= 48; bx += 24) {
      box(bx, 11.2, 0, 1.2, 0.9, 82, rustBeamMat, true, true, false);
    }

    // Railway tracks & sleepers
    box(0, 0.14, -1.2, 128, 0.28, 0.35, railMat);
    box(0, 0.14, 1.2, 128, 0.28, 0.35, railMat);
    for (let rx = -62; rx <= 62; rx += 2.2) {
      box(rx, 0.05, 0, 0.6, 0.1, 3.4, sleeperMat, false, true);
      if (Math.abs(rx) % 6.6 < 2.2 && Math.random() > 0.3) {
        addMossCluster(rx, 0.08, (Math.random() - 0.5) * 2.4, 0.7 + Math.random() * 0.45);
      }
    }

    const trainChassisMat = new THREE.MeshStandardMaterial({ color: '#1b1f24', roughness: 0.62, metalness: 0.78 });
    const trainSteelMat = new THREE.MeshStandardMaterial({
      color: '#707b84',
      roughness: 0.36,
      metalness: 0.88,
      envMapIntensity: 1.35,
    });
    const trainDoorMat = new THREE.MeshStandardMaterial({ color: '#5b6670', roughness: 0.44, metalness: 0.72 });
    const trainWarningMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.55, metalness: 0.25 });
    const trainHeadlightMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const trainTaillightMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const rubberFrameMat = new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.88, metalness: 0.1 });
    materials.push(
      trainChassisMat,
      trainSteelMat,
      trainDoorMat,
      trainWarningMat,
      trainHeadlightMat,
      trainTaillightMat,
      rubberFrameMat
    );

    const addSubwayTrain = (x: number, z: number, length: number, facingDir = 1) => {
      const tg = new THREE.Group();
      tg.position.set(x, 0, z);
      group.add(tg);

      addTermCollider(x, 2.2, z, length, 3.8, 3.3, true);
      minimapWalls.push({ x, z, w: length, d: 3.3, color: '#475569' });

      const tBox = (
        lx: number,
        ly: number,
        lz: number,
        w: number,
        h: number,
        d: number,
        mat: THREE.Material,
        cast = true,
        recv = true
      ) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geometries.push(geo);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(lx, ly, lz);
        m.castShadow = cast;
        m.receiveShadow = recv;
        tg.add(m);
        return m;
      };

      tBox(0, 0.72, 0, length - 0.4, 0.42, 3.05, trainChassisMat);
      for (let eq = -length * 0.28; eq <= length * 0.28; eq += 3.8) {
        tBox(eq, 0.46, 0, 1.9, 0.36, 2.2, trainSteelMat);
      }

      const axleGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.65, 12);
      const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 20);
      geometries.push(axleGeo, wheelGeo);

      [-length * 0.34, length * 0.34].forEach((bx) => {
        tBox(bx, 0.54, 0, 3.4, 0.34, 2.55, trainChassisMat);
        [-1.05, 1.05].forEach((wx) => {
          const axle = new THREE.Mesh(axleGeo, trainSteelMat);
          axle.rotation.x = Math.PI / 2;
          axle.position.set(bx + wx, 0.44, 0);
          tg.add(axle);

          [-1.2, 1.2].forEach((wz) => {
            const wheel = new THREE.Mesh(wheelGeo, trainSteelMat);
            wheel.rotation.x = Math.PI / 2;
            wheel.position.set(bx + wx, 0.44, wz);
            wheel.castShadow = true;
            tg.add(wheel);
          });
        });
      });

      const bodyLen = length - 2.2;
      const bodyMesh = tBox(0, 2.38, 0, bodyLen, 2.95, 3.24, trainBodyMat);
      occluders.push(bodyMesh);
      tBox(0, 1.85, 0, bodyLen + 0.06, 0.46, 3.3, trainTrimMat);
      tBox(0, 1.56, 0, bodyLen + 0.08, 0.12, 3.32, trainWarningMat);
      tBox(0, 3.72, 0, bodyLen + 0.06, 0.18, 3.28, trainTrimMat);

      const cabTopGeo = new THREE.BoxGeometry(1.12, 1.52, 3.12);
      const frontGlassFrameGeo = new THREE.BoxGeometry(0.14, 1.05, 2.55);
      const frontGlassGeo = new THREE.BoxGeometry(0.16, 0.92, 2.38);
      geometries.push(cabTopGeo, frontGlassFrameGeo, frontGlassGeo);

      [-1, 1].forEach((endSign) => {
        const noseX = endSign * (bodyLen / 2 + 0.55);
        tBox(noseX, 1.65, 0, 1.15, 1.48, 3.16, trainBodyMat);
        tBox(noseX, 1.85, 0, 1.19, 0.46, 3.22, trainTrimMat);

        const cabTop = new THREE.Mesh(cabTopGeo, trainBodyMat);
        cabTop.position.set(noseX - endSign * 0.12, 3.06, 0);
        cabTop.rotation.z = -endSign * 0.14;
        cabTop.castShadow = true;
        tg.add(cabTop);

        const frontGlassFrame = new THREE.Mesh(frontGlassFrameGeo, rubberFrameMat);
        frontGlassFrame.position.set(noseX + endSign * 0.42, 3.02, 0);
        frontGlassFrame.rotation.z = -endSign * 0.14;
        tg.add(frontGlassFrame);

        const frontGlass = new THREE.Mesh(frontGlassGeo, trainWindowMat);
        frontGlass.position.set(noseX + endSign * 0.44, 3.02, 0);
        frontGlass.rotation.z = -endSign * 0.14;
        tg.add(frontGlass);

        tBox(noseX + endSign * 0.34, 3.64, 0, 0.18, 0.24, 1.65, rubberFrameMat, false, false);
        tBox(noseX + endSign * 0.64, 0.92, 0, 0.28, 0.34, 3.26, trainChassisMat);
        tBox(noseX + endSign * 0.88, 0.82, 0, 0.45, 0.24, 0.36, trainSteelMat);

        const isFront = endSign === facingDir;
        const lampMat = isFront ? trainHeadlightMat : trainTaillightMat;
        [-1.08, 1.08].forEach((lz) => {
          tBox(noseX + endSign * 0.6, 1.32, lz, 0.12, 0.22, 0.34, rubberFrameMat, false, false);
          tBox(noseX + endSign * 0.63, 1.32, lz, 0.1, 0.15, 0.26, lampMat, false, false);
        });
      });

      const doorOffsets = [-bodyLen * 0.26, bodyLen * 0.26];
      doorOffsets.forEach((dx) => {
        tBox(dx, 2.32, 0, 1.75, 2.48, 3.28, rubberFrameMat);
        tBox(dx - 0.42, 2.32, 0, 0.82, 2.4, 3.3, trainDoorMat);
        tBox(dx + 0.42, 2.32, 0, 0.82, 2.4, 3.3, trainDoorMat);
        tBox(dx - 0.42, 2.86, 0, 0.54, 0.98, 3.33, trainWindowMat, false, false);
        tBox(dx + 0.42, 2.86, 0, 0.54, 0.98, 3.33, trainWindowMat, false, false);
      });

      const winPositions = [-bodyLen * 0.42, -bodyLen * 0.08, bodyLen * 0.08, bodyLen * 0.42];
      winPositions.forEach((wx) => {
        tBox(wx, 2.86, 0, 2.05, 1.06, 3.28, rubberFrameMat, false, false);
        tBox(wx, 2.86, 0, 1.88, 0.9, 3.31, trainWindowMat, false, false);
        tBox(wx, 3.06, 0, 1.88, 0.07, 3.33, trainSteelMat, false, false);
      });

      tBox(0, 3.96, 0, bodyLen + 0.8, 0.24, 2.95, matRoofZinc);
      tBox(0, 4.1, 0, bodyLen + 0.4, 0.16, 2.35, trainSteelMat);

      [-bodyLen * 0.22, bodyLen * 0.22].forEach((ax) => {
        tBox(ax, 4.34, 0, 3.2, 0.36, 1.85, acMetalMat);
        tBox(ax - 0.75, 4.53, 0, 0.95, 0.05, 1.25, rubberFrameMat, false, false);
        tBox(ax + 0.75, 4.53, 0, 0.95, 0.05, 1.25, rubberFrameMat, false, false);
      });

      tBox(0, 4.24, 0, 1.6, 0.12, 1.4, trainChassisMat);
      const armGeo1 = new THREE.BoxGeometry(1.5, 0.08, 0.08);
      const armGeo2 = new THREE.BoxGeometry(1.4, 0.08, 0.08);
      geometries.push(armGeo1, armGeo2);
      const arm1 = new THREE.Mesh(armGeo1, trainSteelMat);
      arm1.position.set(-0.25, 4.58, 0.45);
      arm1.rotation.z = 0.55;
      tg.add(arm1);
      const arm2 = new THREE.Mesh(armGeo1, trainSteelMat);
      arm2.position.set(-0.25, 4.58, -0.45);
      arm2.rotation.z = 0.55;
      tg.add(arm2);
      const arm3 = new THREE.Mesh(armGeo2, trainSteelMat);
      arm3.position.set(0.25, 5.02, 0.45);
      arm3.rotation.z = -0.52;
      tg.add(arm3);
      const arm4 = new THREE.Mesh(armGeo2, trainSteelMat);
      arm4.position.set(0.25, 5.02, -0.45);
      arm4.rotation.z = -0.52;
      tg.add(arm4);
      tBox(0.55, 5.34, 0, 0.22, 0.07, 1.85, trainSteelMat);

      addMossCluster(x - length * 0.28, 4.18, z - 0.45, 1.15);
      addMossCluster(x + length * 0.26, 4.18, z + 0.4, 1.05);
      addContactShadow(x, z, length + 1.4, 4.4, true);
    };
    addSubwayTrain(-34, 0, 22, 1);
    addSubwayTrain(32, 0, 22, -1);

    // Mid overpass gantry
    box(0, 2.4, -7.5, 22, 0.45, 3.4, rustBeamMat, true, true, false);
    box(0, 3.05, -9.1, 22, 0.12, 0.12, rustBeamMat, true, true, false);
    box(-10.5, 1.2, -7.5, 0.5, 2.4, 3.4, rustBeamMat, true, true, true);
    box(10.5, 1.2, -7.5, 0.5, 2.4, 3.4, rustBeamMat, true, true, true);
    box(0, 1.2, -7.5, 0.5, 2.4, 3.4, rustBeamMat, true, true, true);

    // 15 Terminal structures
    buildStructure({
      x: -61,
      z: -28,
      w: 24,
      d: 24,
      h: 8.5,
      wallMat: matWallTSpawn,
      roofMat: matRoofRust,
      roofStyle: 'pitched_ns',
      doors: [
        { side: 'E', offset: -2, width: 4.6 },
        { side: 'S', offset: 2, width: 4.8 },
      ],
    });
    addStenciledZonePad(12, 12, -61, 0, -28, 'T STAGING', 'rgba(217, 119, 6, 0.8)');

    buildStructure({
      x: -40,
      z: -30,
      w: 18,
      d: 18,
      h: 8.0,
      wallMat: matWallTSpawn,
      roofMat: matRoofZinc,
      roofStyle: 'flat_ac',
      doors: [
        { side: 'W', offset: 0, width: 4.6 },
        { side: 'E', offset: 3, width: 4.4 },
        { side: 'S', offset: 0, width: 4.6 },
      ],
    });

    buildStructure({
      x: -22,
      z: -25,
      w: 16,
      d: 14,
      h: 7.8,
      wallMat: matWallSiteA,
      roofMat: matRoofZinc,
      roofStyle: 'pitched_ew',
      doors: [
        { side: 'W', offset: -2, width: 4.4 },
        { side: 'E', offset: 0, width: 4.8 },
        { side: 'S', offset: 0, width: 4.2 },
      ],
    });

    buildStructure({
      x: 0,
      z: -27,
      w: 26,
      d: 22,
      h: 8.8,
      wallMat: matWallSiteA,
      roofMat: matRoofConcrete,
      roofStyle: 'stepped_skylight',
      doors: [
        { side: 'W', offset: 2, width: 4.8 },
        { side: 'E', offset: 2, width: 4.8 },
        { side: 'S', offset: 0, width: 5.2 },
      ],
    });
    addStenciledZonePad(16, 13, 0, 0, -27, 'SITE A', 'rgba(217, 119, 6, 0.85)');

    buildStructure({
      x: 34,
      z: -29,
      w: 22,
      d: 18,
      h: 8.5,
      wallMat: matWallCT,
      roofMat: matRoofCT,
      roofStyle: 'parapet_tank',
      doors: [
        { side: 'W', offset: 4, width: 4.8 },
        { side: 'E', offset: 0, width: 4.8 },
        { side: 'S', offset: -2, width: 4.8 },
      ],
    });

    buildStructure({
      x: 60,
      z: -28,
      w: 26,
      d: 24,
      h: 9.0,
      wallMat: matWallCT,
      roofMat: matRoofZinc,
      roofStyle: 'pitched_ns',
      doors: [
        { side: 'W', offset: -1, width: 4.8 },
        { side: 'S', offset: 0, width: 5.0 },
      ],
    });

    buildStructure({
      x: -10,
      z: 7,
      w: 14,
      d: 11,
      h: 7.5,
      wallMat: matWallWare,
      roofMat: matRoofRust,
      roofStyle: 'flat_ac',
      doors: [
        { side: 'N', offset: 0, width: 4.2 },
        { side: 'S', offset: 0, width: 4.2 },
        { side: 'E', offset: 0, width: 4.0 },
      ],
    });

    buildStructure({
      x: 15,
      z: 7,
      w: 14,
      d: 11,
      h: 7.5,
      wallMat: matWallSiteA,
      roofMat: matRoofConcrete,
      roofStyle: 'flat_ac',
      doors: [
        { side: 'N', offset: 0, width: 4.2 },
        { side: 'W', offset: 0, width: 4.0 },
        { side: 'E', offset: 0, width: 4.4 },
      ],
    });

    buildStructure({
      x: -60,
      z: 0,
      w: 22,
      d: 16,
      h: 8.0,
      wallMat: matWallWare,
      roofMat: matRoofZinc,
      roofStyle: 'pitched_ew',
      doors: [
        { side: 'N', offset: 2, width: 4.8 },
        { side: 'S', offset: 2, width: 4.8 },
        { side: 'E', offset: 0, width: 5.4 },
      ],
    });

    buildStructure({
      x: 60,
      z: 0,
      w: 22,
      d: 16,
      h: 8.0,
      wallMat: matWallCT,
      roofMat: matRoofZinc,
      roofStyle: 'pitched_ew',
      doors: [
        { side: 'N', offset: 0, width: 5.0 },
        { side: 'S', offset: 0, width: 5.0 },
        { side: 'W', offset: 0, width: 5.4 },
      ],
    });

    buildStructure({
      x: -54,
      z: 26,
      w: 36,
      d: 26,
      h: 9.0,
      wallMat: matWallWare,
      roofMat: matRoofRust,
      roofStyle: 'pitched_ns',
      doors: [
        { side: 'N', offset: -4, width: 4.8 },
        { side: 'E', offset: -2, width: 4.8 },
      ],
    });

    buildStructure({
      x: -26,
      z: 24,
      w: 18,
      d: 20,
      h: 8.2,
      wallMat: matWallWare,
      roofMat: matRoofConcrete,
      roofStyle: 'flat_ac',
      doors: [
        { side: 'W', offset: 0, width: 4.8 },
        { side: 'N', offset: 0, width: 4.6 },
        { side: 'E', offset: 3, width: 4.8 },
      ],
    });

    buildStructure({
      x: 0,
      z: 28,
      w: 26,
      d: 22,
      h: 8.8,
      wallMat: matWallSiteB,
      roofMat: matRoofCT,
      roofStyle: 'stepped_skylight',
      doors: [
        { side: 'N', offset: 0, width: 5.2 },
        { side: 'W', offset: -1, width: 4.8 },
        { side: 'E', offset: -1, width: 4.8 },
      ],
    });
    addStenciledZonePad(16, 13, 0, 0, 28, 'SITE B', 'rgba(56, 189, 248, 0.85)');

    buildStructure({
      x: 26,
      z: 26,
      w: 22,
      d: 18,
      h: 8.2,
      wallMat: matWallCT,
      roofMat: matRoofConcrete,
      roofStyle: 'flat_ac',
      doors: [
        { side: 'W', offset: 1, width: 4.8 },
        { side: 'N', offset: -2, width: 4.6 },
        { side: 'E', offset: 1, width: 4.8 },
      ],
    });

    buildStructure({
      x: 58,
      z: 27,
      w: 28,
      d: 24,
      h: 8.8,
      wallMat: matWallCT,
      roofMat: matRoofCT,
      roofStyle: 'parapet_tank',
      doors: [
        { side: 'W', offset: 0, width: 4.8 },
        { side: 'N', offset: 2, width: 5.0 },
      ],
    });
    addStenciledZonePad(12, 12, 58, 0, 27, 'CT STAGING', 'rgba(56, 189, 248, 0.8)');

    const mossSpots: [number, number, number][] = [
      [-12, -22, 1.4],
      [11, -24, 1.3],
      [-11, 23, 1.45],
      [11, 25, 1.35],
      [-48, -15, 1.5],
      [46, -15, 1.4],
      [-42, 12, 1.6],
      [44, 12, 1.4],
      [-68, -14, 1.3],
      [68, 14, 1.3],
      [-18, -5, 1.25],
      [19, 5, 1.25],
    ];
    mossSpots.forEach(([mx, mz, sc]) => addMossCluster(mx, 0, mz, sc));

    const rubbleSpots: [number, number, number, number][] = [
      [-18, -16, 6, 3.2],
      [18, -18, 5, 2.8],
      [-16, 16, 6, 3.0],
      [16, 18, 5, 2.8],
      [-45, -6, 5, 2.6],
      [44, 6, 5, 2.6],
      [-8, -19, 4, 2.2],
      [8, 20, 4, 2.2],
    ];
    rubbleSpots.forEach(([rx, rz, cnt, spr]) => addRubblePile(rx, rz, cnt, spr));

    const crates: [number, number, number, number, number, THREE.Material][] = [
      [-6, -25, 2.8, 2.6, 2.8, crateWoodMat],
      [6, -29, 3.2, 2.8, 2.4, crateSteelMat],
      [0, -21, 2.4, 2.0, 2.4, crateWoodMat],
      [-6, 26, 3.0, 2.6, 2.8, crateSteelMat],
      [6, 30, 2.8, 2.5, 2.8, crateWoodMat],
      [0, 22, 2.5, 2.0, 2.5, crateWoodMat],
      [-64, -22, 3.2, 2.4, 2.6, crateWoodMat],
      [-55, -33, 2.6, 2.4, 2.6, crateSteelMat],
      [54, 24, 3.2, 2.5, 2.6, crateSteelMat],
      [63, 33, 2.8, 2.4, 2.8, crateWoodMat],
      [-28, -11, 2.6, 2.2, 2.6, crateWoodMat],
      [28, 11, 2.6, 2.2, 2.6, crateWoodMat],
      [-48, -9, 2.8, 2.4, 2.4, crateSteelMat],
      [48, 9, 2.8, 2.4, 2.4, crateSteelMat],
    ];
    crates.forEach(([x, z, w, h, d, m]) => addTacticalCrate(w, h, d, x, 0, z, m, true, '#64748b'));

    // Interior props
    const drumRedMat = buildPBRMaterial({
      type: 'corrugated',
      base: '#7c2d24',
      accent: '#3d1914',
      mossAmount: 0.4,
      repX: 1,
      repY: 1,
      roughness: 0.55,
      metalness: 0.65,
      bumpScale: 0.16,
      doubleSide: false,
    });
    const drumBlueMat = buildPBRMaterial({
      type: 'corrugated',
      base: '#284a68',
      accent: '#182b3d',
      mossAmount: 0.4,
      repX: 1,
      repY: 1,
      roughness: 0.55,
      metalness: 0.65,
      bumpScale: 0.16,
      doubleSide: false,
    });
    const consoleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.48, metalness: 0.68 });
    const benchWoodMat = new THREE.MeshStandardMaterial({ color: '#6b4c30', roughness: 0.85, metalness: 0.1 });
    materials.push(consoleMat, benchWoodMat);

    const barrelGeo = new THREE.CylinderGeometry(0.58, 0.58, 1.55, 16);
    geometries.push(barrelGeo);
    const addBarrel = (x: number, z: number, mat: THREE.Material = drumRedMat, fallen = false) => {
      const cyl = new THREE.Mesh(barrelGeo, mat);
      if (fallen) {
        cyl.rotation.z = Math.PI / 2;
        cyl.rotation.y = Math.random() * Math.PI;
        cyl.position.set(x, 0.58, z);
      } else {
        cyl.position.set(x, 0.78, z);
        addTermCollider(x, 0.78, z, 1.15, 1.55, 1.15, true);
        occluders.push(cyl);
      }
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      group.add(cyl);
    };

    const shelfPostGeo = new THREE.BoxGeometry(0.14, 4.4, 0.14);
    const shelfPlankGeo = new THREE.BoxGeometry(4.6, 0.12, 1.4);
    const shelfC1Geo = new THREE.BoxGeometry(1.3, 0.95, 1.0);
    const shelfC2Geo = new THREE.BoxGeometry(1.1, 0.82, 0.95);
    geometries.push(shelfPostGeo, shelfPlankGeo, shelfC1Geo, shelfC2Geo);

    const addWarehouseShelf = (x: number, z: number, rotY = 0) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      group.add(g);

      const w = 4.6;
      const d = 1.4;
      const h = 4.4;
      const isZeroRot = Math.abs(rotY) < 0.1;
      addTermCollider(x, h / 2, z, isZeroRot ? w : d, h, isZeroRot ? d : w, true);
      minimapWalls.push({ x, z, w: isZeroRot ? w : d, d: isZeroRot ? d : w, color: '#785c3a' });

      [
        [-w / 2 + 0.1, -d / 2 + 0.1],
        [w / 2 - 0.1, -d / 2 + 0.1],
        [-w / 2 + 0.1, d / 2 - 0.1],
        [w / 2 - 0.1, d / 2 - 0.1],
      ].forEach(([px, pz]) => {
        const post = new THREE.Mesh(shelfPostGeo, rustBeamMat);
        post.position.set(px, h / 2, pz);
        post.castShadow = true;
        g.add(post);
      });

      [1.1, 2.4, 3.7].forEach((sy, idx) => {
        const plank = new THREE.Mesh(shelfPlankGeo, crateWoodMat);
        plank.position.set(0, sy, 0);
        plank.castShadow = true;
        plank.receiveShadow = true;
        g.add(plank);

        if (idx < 2) {
          const c1 = new THREE.Mesh(shelfC1Geo, idx % 2 === 0 ? crateWoodMat : crateSteelMat);
          c1.position.set(-1.1, sy + 0.53, 0);
          c1.castShadow = true;
          g.add(c1);
          occluders.push(c1);

          const c2 = new THREE.Mesh(shelfC2Geo, crateWoodMat);
          c2.position.set(0.95, sy + 0.47, 0.05);
          c2.castShadow = true;
          g.add(c2);
          occluders.push(c2);
        }
      });
    };

    const benchSeatGeo = new THREE.BoxGeometry(3.4, 0.14, 0.72);
    const benchBackGeo = new THREE.BoxGeometry(3.4, 0.62, 0.12);
    const benchLegGeo = new THREE.BoxGeometry(0.12, 0.65, 0.68);
    geometries.push(benchSeatGeo, benchBackGeo, benchLegGeo);

    const addStationBench = (x: number, z: number, rotY = 0) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      group.add(g);

      const seat = new THREE.Mesh(benchSeatGeo, benchWoodMat);
      seat.position.set(0, 0.65, 0);
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(benchBackGeo, benchWoodMat);
      back.position.set(0, 1.02, -0.32);
      back.rotation.x = -0.14;
      back.castShadow = true;
      g.add(back);
      [-1.4, 0, 1.4].forEach((lx) => {
        const leg = new THREE.Mesh(benchLegGeo, rustBeamMat);
        leg.position.set(lx, 0.325, 0);
        g.add(leg);
      });
      const aligned = Math.abs(Math.sin(rotY)) < 0.5;
      addTermCollider(x, 0.55, z, aligned ? 3.4 : 0.8, 1.1, aligned ? 0.8 : 3.4, true);
    };

    const deskBodyGeo = new THREE.BoxGeometry(4.2, 1.15, 1.4);
    const deskMonGeo = new THREE.BoxGeometry(0.85, 0.62, 0.14);
    geometries.push(deskBodyGeo, deskMonGeo);

    const addControlDesk = (x: number, z: number, rotY = 0) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      group.add(g);

      const desk = new THREE.Mesh(deskBodyGeo, consoleMat);
      desk.position.set(0, 0.58, 0);
      desk.castShadow = true;
      g.add(desk);
      occluders.push(desk);
      [-1.1, 0.2, 1.3].forEach((mx, i) => {
        const mon = new THREE.Mesh(deskMonGeo, rubberFrameMat);
        mon.position.set(mx, 1.48, -0.15);
        mon.rotation.y = (i - 1) * 0.18;
        g.add(mon);
      });
      const aligned = Math.abs(Math.sin(rotY)) < 0.5;
      addTermCollider(x, 0.7, z, aligned ? 4.2 : 1.4, 1.4, aligned ? 1.4 : 4.2, true);
    };

    addWarehouseShelf(-64, 18, 0);
    addWarehouseShelf(-54, 18, 0);
    addWarehouseShelf(-64, 33, 0);
    addWarehouseShelf(-54, 33, 0);
    addWarehouseShelf(-42, 24, Math.PI / 2);
    box(-56, 4.5, 26, 1.4, 9.0, 1.4, matWallWare, true, true, true);
    box(-46, 4.5, 26, 1.4, 9.0, 1.4, matWallWare, true, true, true);
    box(-50, 1.3, 27, 3.2, 2.6, 2.8, crateWoodMat, true, true, true);
    box(-47.2, 1.1, 29.5, 2.4, 2.2, 2.4, crateSteelMat, true, true, true);
    addBarrel(-67, 25, drumRedMat, false);
    addBarrel(-65.6, 25.4, drumBlueMat, false);
    addBarrel(-66.4, 27.1, drumRedMat, true);

    addWarehouseShelf(-67, -21, Math.PI / 2);
    addControlDesk(-61, -35, 0);
    addBarrel(-53, -21, drumRedMat, false);
    addBarrel(-51.6, -21.5, drumRedMat, false);
    addStationBench(-67, -32, Math.PI / 2);

    addControlDesk(60, -35, 0);
    addWarehouseShelf(67, -24, Math.PI / 2);
    box(54, 1.3, -23, 3.0, 2.6, 2.6, crateSteelMat, true, true, true);
    addBarrel(51.5, -24, drumBlueMat, false);

    addControlDesk(58, 35, Math.PI);
    addWarehouseShelf(66, 22, Math.PI / 2);
    addStationBench(50, 33, Math.PI / 2);
    addBarrel(66, 33, drumBlueMat, false);
    addBarrel(64.5, 34, drumRedMat, false);

    addStationBench(-8, -33, 0);
    addStationBench(8, -33, 0);
    addBarrel(-9.5, -22, drumRedMat, false);
    addBarrel(9.5, -23, drumBlueMat, false);

    addStationBench(-8, 34, Math.PI);
    addStationBench(8, 34, Math.PI);
    addBarrel(-9.5, 23, drumBlueMat, false);
    addBarrel(9.5, 24, drumRedMat, false);

    addWarehouseShelf(-26, 30, 0);
    box(-23, 1.2, 19, 2.6, 2.4, 2.4, crateWoodMat, true, true, true);
    addWarehouseShelf(26, 31, 0);
    box(23, 1.2, 21, 2.8, 2.4, 2.4, crateSteelMat, true, true, true);
    addBarrel(31, 21, drumRedMat, false);

    addControlDesk(-10, 10, Math.PI);
    addControlDesk(15, 10, Math.PI);
    addStationBench(-64, -3, Math.PI / 2);
    addStationBench(-64, 3, Math.PI / 2);
    addStationBench(64, -3, -Math.PI / 2);
    addStationBench(64, 3, -Math.PI / 2);
    addBarrel(-54, -5, drumRedMat, false);
    addBarrel(54, 5, drumBlueMat, false);

    for (let gx = -110; gx <= 110; gx += 6) {
      for (let gz = -95; gz <= 95; gz += 6) {
        const insideMain = Math.abs(gx) < 73 && Math.abs(gz) < 40;
        if (!insideMain && Math.random() > 0.35) {
          queueGrassTuft(
            gx + (Math.random() - 0.5) * 4,
            -0.25,
            gz + (Math.random() - 0.5) * 4,
            1.35 + Math.random() * 0.7,
            3
          );
        }
      }
    }
    addWallVegetation(0, -42, 148, 11, 1.5, true);
    addWallVegetation(0, 42, 148, 11, 1.5, true);
    addWallVegetation(-75, 0, 82, 11, 1.5, false);
    addWallVegetation(75, 0, 82, 11, 1.5, false);

    const createCrossedGrassGeometry = () => {
      const p1 = new THREE.PlaneGeometry(1.15, 0.95);
      p1.translate(0, 0.475, 0);
      const p2 = new THREE.PlaneGeometry(1.15, 0.95);
      p2.rotateY(Math.PI / 3);
      p2.translate(0, 0.475, 0);
      const p3 = new THREE.PlaneGeometry(1.15, 0.95);
      p3.rotateY(-Math.PI / 3);
      p3.translate(0, 0.475, 0);

      const geos = [p1, p2, p3];
      const merged = new THREE.BufferGeometry();
      const posArr: number[] = [];
      const normArr: number[] = [];
      const uvArr: number[] = [];
      const idxArr: number[] = [];
      let vOffset = 0;
      geos.forEach((g) => {
        const pos = g.attributes.position.array;
        const norm = g.attributes.normal.array;
        const uv = g.attributes.uv.array;
        const idx = g.index!.array;
        for (let i = 0; i < pos.length; i++) posArr.push(pos[i]);
        for (let i = 0; i < norm.length; i++) normArr.push(norm[i]);
        for (let i = 0; i < uv.length; i++) uvArr.push(uv[i]);
        for (let i = 0; i < idx.length; i++) idxArr.push(idx[i] + vOffset);
        vOffset += pos.length / 3;
        g.dispose();
      });
      merged.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      merged.setIndex(idxArr);
      geometries.push(merged);
      return merged;
    };

    const dummy = new THREE.Object3D();
    if (grassTuftData.length > 0) {
      const grassInstanced = new THREE.InstancedMesh(
        createCrossedGrassGeometry(),
        grassBladeMat,
        grassTuftData.length
      );
      grassTuftData.forEach((g, idx) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, g.rotY, 0);
        dummy.scale.set(g.s, g.s, g.s);
        dummy.updateMatrix();
        grassInstanced.setMatrixAt(idx, dummy.matrix);
      });
      grassInstanced.instanceMatrix.needsUpdate = true;
      grassInstanced.receiveShadow = true;
      group.add(grassInstanced);
    }

    if (wallVineData.length > 0) {
      const vinePlaneGeo = new THREE.PlaneGeometry(1, 1);
      geometries.push(vinePlaneGeo);
      const vineInstanced = new THREE.InstancedMesh(vinePlaneGeo, wallVineMat, wallVineData.length);
      wallVineData.forEach((v, idx) => {
        dummy.position.set(v.x, v.y, v.z);
        dummy.rotation.set(0, v.rotY, 0);
        dummy.scale.set(v.w, v.h, 1);
        dummy.updateMatrix();
        vineInstanced.setMatrixAt(idx, dummy.matrix);
      });
      vineInstanced.instanceMatrix.needsUpdate = true;
      vineInstanced.receiveShadow = true;
      group.add(vineInstanced);
    }

    mapUpdateFn = (elapsed: number, dt: number) => {
      dustParticles.rotation.y += dt * 0.015;
      for (let i = 0; i < flickeringNeons.length; i++) {
        const n = flickeringNeons[i];
        if (n.flicker) {
          const wave = Math.sin(elapsed * 9.5 + n.phase) * Math.sin(elapsed * 23.0 + n.phase * 1.7);
          const pulse = wave > 0.82 ? 0.35 : 0.85 + 0.15 * Math.sin(elapsed * 3.5 + n.phase);
          n.light.intensity = n.baseIntensity * pulse;
          n.bulbMat.color.setHSL(0, 0, Math.min(1, 0.55 + pulse * 0.45));
          n.poolMat.opacity = 0.72 + pulse * 0.28;
        }
      }
    };

    bombsiteA = { id: 'A', center: new THREE.Vector3(0, 0, -27), radius: 6.5 };
    bombsiteB = { id: 'B', center: new THREE.Vector3(0, 0, 28), radius: 6.5 };

    tSpawns = [
      new THREE.Vector3(-61, 0, -28),
      new THREE.Vector3(-58, 0, -27),
      new THREE.Vector3(-63, 0, -27),
      new THREE.Vector3(-60, 0, -24),
      new THREE.Vector3(-57, 0, -29),
    ];
    ctSpawns = [
      new THREE.Vector3(58, 0, 27),
      new THREE.Vector3(55, 0, 28),
      new THREE.Vector3(61, 0, 27),
      new THREE.Vector3(57, 0, 24),
      new THREE.Vector3(60, 0, 30),
    ];

    navNodes = [
      // T-Spawn & North Lane to A (doors verified)
      { id: 0, name: 'T Spawn', pos: new THREE.Vector3(-61, 0, -28), neighbors: [1, 16], zone: 'T' },
      { id: 1, name: 'T-North', pos: new THREE.Vector3(-40, 0, -29), neighbors: [0, 2, 14], zone: 'T' },
      { id: 2, name: 'A-West Hall', pos: new THREE.Vector3(-22, 0, -25), neighbors: [1, 3, 12], zone: 'A' },
      { id: 3, name: 'Site A West', pos: new THREE.Vector3(-9.5, 0, -27), neighbors: [2, 4], zone: 'A', isHoldSpot: true },
      { id: 4, name: 'Bombsite A', pos: new THREE.Vector3(0, 0, -27), neighbors: [3, 5, 6], zone: 'A', isHoldSpot: true },
      { id: 5, name: 'Site A East', pos: new THREE.Vector3(9.5, 0, -27), neighbors: [4, 7], zone: 'A', isHoldSpot: true },
      { id: 6, name: 'Site A South', pos: new THREE.Vector3(-3.5, 0, -19), neighbors: [4, 10], zone: 'A' },
      { id: 7, name: 'CT-North', pos: new THREE.Vector3(34, 0, -29), neighbors: [5, 8, 13], zone: 'CT', isHoldSpot: true },
      { id: 8, name: 'CT-NE Depot', pos: new THREE.Vector3(59, 0, -28), neighbors: [7, 19], zone: 'CT' },

      // Mid Overpass, Yards & Bunkers (clear of gantry center post at 0,-7.5 & bunker desks)
      { id: 9, name: 'Mid-West Bunker', pos: new THREE.Vector3(-10, 0, 5), neighbors: [11, 15], zone: 'MID', isHoldSpot: true },
      { id: 10, name: 'Site A Doorway', pos: new THREE.Vector3(0, 0, -14.5), neighbors: [6, 11, 13], zone: 'A' },
      { id: 11, name: 'Mid Courtyard W', pos: new THREE.Vector3(-10, 0, -10.5), neighbors: [9, 10, 12, 14], zone: 'MID' },
      { id: 12, name: 'A-West South', pos: new THREE.Vector3(-22, 0, -15), neighbors: [2, 11, 14], zone: 'A' },
      { id: 13, name: 'Mid Courtyard E', pos: new THREE.Vector3(16, 0, -10.5), neighbors: [7, 10, 18, 22], zone: 'MID' },
      { id: 14, name: 'T-North Yard', pos: new THREE.Vector3(-40, 0, -17), neighbors: [1, 11, 12, 16], zone: 'T' },

      // Central Mid Alley & Mid-East Bunker (clear corridor between x=-3 and x=8)
      { id: 15, name: 'Mid Alley Center', pos: new THREE.Vector3(2.5, 0, 7), neighbors: [9, 22, 23, 25], zone: 'MID', isHoldSpot: true },
      { id: 16, name: 'West Station N', pos: new THREE.Vector3(-58, 0, -12), neighbors: [0, 14, 17], zone: 'T' },
      { id: 17, name: 'West Station', pos: new THREE.Vector3(-58, 0, 0), neighbors: [16, 20, 21], zone: 'T', isHoldSpot: true },
      { id: 18, name: 'East Rail Yard', pos: new THREE.Vector3(46, 0, -10), neighbors: [13, 19, 20], zone: 'CT' },
      { id: 19, name: 'East Station', pos: new THREE.Vector3(59, 0, 0), neighbors: [8, 18, 29], zone: 'CT', isHoldSpot: true },
      { id: 20, name: 'East Rail South', pos: new THREE.Vector3(46, 0, 10), neighbors: [18, 28, 29], zone: 'CT' },

      // West & South Warehouses
      { id: 21, name: 'SW Warehouse', pos: new THREE.Vector3(-55, 0, 22), neighbors: [17, 23], zone: 'T', isHoldSpot: true },
      { id: 22, name: 'Mid-East Bunker', pos: new THREE.Vector3(15, 0, 5), neighbors: [13, 15, 24], zone: 'MID', isHoldSpot: true },
      { id: 23, name: 'B-West Passage', pos: new THREE.Vector3(-26, 0, 23), neighbors: [15, 21, 25], zone: 'B' },
      { id: 24, name: 'Mid East Alley', pos: new THREE.Vector3(24, 0, 12), neighbors: [22, 28], zone: 'B' },

      // Bombsite B & East Corridor
      { id: 25, name: 'Site B West', pos: new THREE.Vector3(-12.5, 0, 27), neighbors: [15, 23, 26], zone: 'B', isHoldSpot: true },
      { id: 26, name: 'Bombsite B', pos: new THREE.Vector3(0, 0, 28), neighbors: [25, 27], zone: 'B', isHoldSpot: true },
      { id: 27, name: 'Site B East', pos: new THREE.Vector3(12.5, 0, 27), neighbors: [26, 28], zone: 'B', isHoldSpot: true },
      { id: 28, name: 'B-East Passage', pos: new THREE.Vector3(26, 0, 26), neighbors: [20, 24, 27, 29], zone: 'B', isHoldSpot: true },
      { id: 29, name: 'CT Spawn', pos: new THREE.Vector3(58, 0, 27), neighbors: [19, 20, 28], zone: 'CT' },
    ];
    waypoints = navNodes.map((n) => n.pos);
  } else if (mapId === 'hangar_nexus') {
    skyColor = 0x040812;
    fogColor = 0x060b16;
    fogDensity = 0.0032;
    tSpawnYaw = 0;
    ctSpawnYaw = Math.PI;

    const aniso = Math.min(4, maxAnisotropy);

    // ==========================================================
    // NIGHT SKY, STARS & CRATERED FULL MOON
    // ==========================================================
    const starGeo = new THREE.BufferGeometry();
    geometries.push(starGeo);
    const starCount = 1200;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46;
      const r = 260 + Math.random() * 90;
      starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 20;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xf1f5f9,
      size: 1.15,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.9,
    });
    materials.push(starMat);
    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    group.add(stars);

    const makeMoonTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const g = ctx.createRadialGradient(220, 210, 20, 256, 256, 250);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.65, '#e2e8f0');
      g.addColorStop(1, '#94a3b8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.24)';
        ctx.beginPath();
        ctx.arc(90 + Math.random() * 330, 90 + Math.random() * 330, 18 + Math.random() * 50, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 110; i++) {
        const cx = 56 + Math.random() * 400;
        const cy = 56 + Math.random() * 400;
        const cr = 3 + Math.random() * 14;
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.36)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.stroke();
      }
      const tex = registerTexture(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const moonPos = new THREE.Vector3(78, 124, -145);
    const moonGeo = new THREE.SphereGeometry(14, 32, 32);
    const moonMat = new THREE.MeshBasicMaterial({ map: makeMoonTexture(), fog: false });
    geometries.push(moonGeo);
    materials.push(moonMat);
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.position.copy(moonPos);
    moonMesh.frustumCulled = false;
    group.add(moonMesh);

    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 256;
    haloCanvas.height = 256;
    const hctx = haloCanvas.getContext('2d')!;
    const hg = hctx.createRadialGradient(128, 128, 16, 128, 128, 126);
    hg.addColorStop(0, 'rgba(241, 245, 249, 0.58)');
    hg.addColorStop(0.35, 'rgba(186, 212, 238, 0.18)');
    hg.addColorStop(1, 'rgba(186, 212, 238, 0)');
    hctx.fillStyle = hg;
    hctx.fillRect(0, 0, 256, 256);
    const haloTex = registerTexture(new THREE.CanvasTexture(haloCanvas));
    haloTex.colorSpace = THREE.SRGBColorSpace;
    const haloMat = new THREE.SpriteMaterial({ map: haloTex, transparent: true, fog: false, depthWrite: false });
    materials.push(haloMat);
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.position.copy(moonPos);
    haloSprite.scale.set(92, 92, 1);
    haloSprite.frustumCulled = false;
    group.add(haloSprite);

    const bounceLight = new THREE.PointLight(0xd99b52, 0.95, 64, 1.75);
    bounceLight.position.set(0, 1.4, 6);
    group.add(bounceLight);

    const bulbCanvas = document.createElement('canvas');
    bulbCanvas.width = 128;
    bulbCanvas.height = 128;
    const bctx = bulbCanvas.getContext('2d')!;
    const bg = bctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    bg.addColorStop(0, 'rgba(255, 250, 235, 0.94)');
    bg.addColorStop(0.35, 'rgba(255, 215, 150, 0.38)');
    bg.addColorStop(1, 'rgba(255, 215, 150, 0)');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, 128, 128);
    const bulbTex = registerTexture(new THREE.CanvasTexture(bulbCanvas));
    bulbTex.colorSpace = THREE.SRGBColorSpace;

    const contactCanvas = document.createElement('canvas');
    contactCanvas.width = 128;
    contactCanvas.height = 128;
    const cctx = contactCanvas.getContext('2d')!;
    const cg = cctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    cg.addColorStop(0, 'rgba(2, 4, 9, 0.78)');
    cg.addColorStop(0.65, 'rgba(2, 4, 9, 0.32)');
    cg.addColorStop(1, 'rgba(2, 4, 9, 0)');
    cctx.fillStyle = cg;
    cctx.fillRect(0, 0, 128, 128);
    const contactTex = registerTexture(new THREE.CanvasTexture(contactCanvas));
    contactTex.colorSpace = THREE.SRGBColorSpace;

    const addContactShadow = (x: number, y: number, z: number, w: number, d: number) => {
      const geo = new THREE.PlaneGeometry(w, d);
      const mat = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false });
      geometries.push(geo);
      materials.push(mat);
      const plane = new THREE.Mesh(geo, mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(x, y + 0.015, z);
      plane.frustumCulled = false;
      group.add(plane);
    };

    // ==========================================================
    // HIGH-CRAFT 512x512 PROCEDURAL PBR TEXTURES (MOIRÉ-SAFE)
    // ==========================================================
    const hash2D = (x: number, y: number) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
      return n - Math.floor(n);
    };

    const valueNoise = (x: number, y: number) => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2D(ix, iy);
      const b = hash2D(ix + 1, iy);
      const c = hash2D(ix, iy + 1);
      const d = hash2D(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };

    const fbm = (x: number, y: number, octaves = 4) => {
      let sum = 0;
      let amp = 0.5;
      let freq = 1;
      for (let i = 0; i < octaves; i++) {
        sum += amp * valueNoise(x * freq, y * freq);
        freq *= 2.02;
        amp *= 0.5;
      }
      return sum;
    };

    const makeUnrealPBR = (
      drawFn: (
        ctx: CanvasRenderingContext2D,
        bctx: CanvasRenderingContext2D,
        rctx: CanvasRenderingContext2D,
        size: number
      ) => void,
      repeatX: number,
      repeatY: number,
      bumpScale = 0.065
    ) => {
      const size = 512;
      const cMap = document.createElement('canvas');
      cMap.width = size;
      cMap.height = size;
      const ctx = cMap.getContext('2d')!;

      const bMap = document.createElement('canvas');
      bMap.width = size;
      bMap.height = size;
      const bctx2 = bMap.getContext('2d')!;
      bctx2.fillStyle = '#808080';
      bctx2.fillRect(0, 0, size, size);

      const rMap = document.createElement('canvas');
      rMap.width = size;
      rMap.height = size;
      const rctx = rMap.getContext('2d')!;
      rctx.fillStyle = '#b4b4b4';
      rctx.fillRect(0, 0, size, size);

      drawFn(ctx, bctx2, rctx, size);

      const map = registerTexture(new THREE.CanvasTexture(cMap));
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(repeatX, repeatY);
      map.anisotropy = aniso;

      const bumpMap = registerTexture(new THREE.CanvasTexture(bMap));
      bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.repeat.set(repeatX, repeatY);
      bumpMap.anisotropy = aniso;

      const roughnessMap = registerTexture(new THREE.CanvasTexture(rMap));
      roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
      roughnessMap.repeat.set(repeatX, repeatY);
      roughnessMap.anisotropy = aniso;

      return { map, bumpMap, roughnessMap, bumpScale };
    };

    const apronPBR = makeUnrealPBR((c, b, r, s) => {
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const n1 = fbm(x * 0.022, y * 0.022, 4);
          const n2 = hash2D(x * 1.7, y * 1.7);
          const slabTint = (Math.floor(x / 128) + Math.floor(y / 128)) % 2 === 0 ? 3 : -3;
          const baseV = 56 + slabTint + n1 * 34 + (n2 - 0.5) * 12;
          c.fillStyle = `rgb(${Math.round(baseV)},${Math.round(baseV + 2)},${Math.round(baseV + 6)})`;
          c.fillRect(x, y, 2, 2);

          const bv = Math.max(45, Math.min(215, 122 + (n1 - 0.5) * 52 + (n2 - 0.5) * 32));
          b.fillStyle = `rgb(${Math.round(bv)},${Math.round(bv)},${Math.round(bv)})`;
          b.fillRect(x, y, 2, 2);

          const rv = Math.max(70, Math.min(240, 192 + (0.5 - n1) * 65));
          r.fillStyle = `rgb(${Math.round(rv)},${Math.round(rv)},${Math.round(rv)})`;
          r.fillRect(x, y, 2, 2);
        }
      }
      [
        [145, 220, 96],
        [360, 340, 82],
        [260, 110, 68],
      ].forEach(([px, py, pr]) => {
        const cg2 = c.createRadialGradient(px, py, 8, px, py, pr);
        cg2.addColorStop(0, 'rgba(16, 20, 26, 0.52)');
        cg2.addColorStop(1, 'rgba(16, 20, 26, 0)');
        c.fillStyle = cg2;
        c.fillRect(0, 0, s, s);

        const rg = r.createRadialGradient(px, py, 6, px, py, pr);
        rg.addColorStop(0, 'rgba(52, 52, 52, 0.92)');
        rg.addColorStop(1, 'rgba(200, 200, 200, 0)');
        r.fillStyle = rg;
        r.fillRect(0, 0, s, s);
      });
      for (let g = 128; g < s; g += 128) {
        c.strokeStyle = 'rgba(18, 22, 28, 0.72)';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(g, 0);
        c.lineTo(g, s);
        c.stroke();
        c.beginPath();
        c.moveTo(0, g);
        c.lineTo(s, g);
        c.stroke();

        b.strokeStyle = '#383838';
        b.lineWidth = 3;
        b.beginPath();
        b.moveTo(g, 0);
        b.lineTo(g, s);
        b.stroke();
        b.beginPath();
        b.moveTo(0, g);
        b.lineTo(s, g);
        b.stroke();
      }
    }, 24, 24, 0.068);

    const wallPBR = makeUnrealPBR((c, b, r, s) => {
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const n = fbm(x * 0.02, y * 0.02, 4);
          const g = hash2D(x * 2.1, y * 2.1);
          const v = 80 + n * 34 + (g - 0.5) * 10;
          c.fillStyle = `rgb(${Math.round(v)},${Math.round(v + 4)},${Math.round(v + 9)})`;
          c.fillRect(x, y, 2, 2);

          const bv = Math.max(55, Math.min(205, 124 + (n - 0.5) * 48));
          b.fillStyle = `rgb(${Math.round(bv)},${Math.round(bv)},${Math.round(bv)})`;
          b.fillRect(x, y, 2, 2);

          const rv = Math.max(110, Math.min(240, 194 + (0.5 - n) * 52));
          r.fillStyle = `rgb(${Math.round(rv)},${Math.round(rv)},${Math.round(rv)})`;
          r.fillRect(x, y, 2, 2);
        }
      }
      for (let y = 128; y < s; y += 128) {
        c.fillStyle = 'rgba(26, 32, 41, 0.68)';
        c.fillRect(0, y, s, 4);
        b.fillStyle = '#444444';
        b.fillRect(0, y, s, 4);
      }
      for (let x = 128; x < s; x += 128) {
        c.fillStyle = 'rgba(26, 32, 41, 0.52)';
        c.fillRect(x, 0, 3, s);
        b.fillStyle = '#505050';
        b.fillRect(x, 0, 3, s);
      }
      const damp = c.createLinearGradient(0, s * 0.72, 0, s);
      damp.addColorStop(0, 'rgba(24, 30, 38, 0)');
      damp.addColorStop(1, 'rgba(24, 30, 38, 0.55)');
      c.fillStyle = damp;
      c.fillRect(0, s * 0.72, s, s * 0.28);
    }, 4, 2.5, 0.068);

    const brickPBR = makeUnrealPBR((c, b, r, s) => {
      c.fillStyle = '#3c434f';
      c.fillRect(0, 0, s, s);
      b.fillStyle = '#525252';
      b.fillRect(0, 0, s, s);
      r.fillStyle = '#dcdcdc';
      r.fillRect(0, 0, s, s);
      const bh = 32;
      const bw = 64;
      for (let row = 0; row < s / bh; row++) {
        const y = row * bh;
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col < s / bw + 1; col++) {
          const x = col * bw + off;
          const n = fbm((x + 500) * 0.03, (y + 500) * 0.03, 3);
          const j = hash2D(col * 7 + row, row * 13);
          const red = Math.round(102 + n * 24 + (j - 0.5) * 18);
          const grn = Math.round(68 + n * 18 + (j - 0.5) * 12);
          const blu = Math.round(52 + n * 14 + (j - 0.5) * 10);
          c.fillStyle = `rgb(${red},${grn},${blu})`;
          c.fillRect(x + 2, y + 2, bw - 4, bh - 4);

          const bv = Math.round(140 + (n - 0.5) * 34);
          b.fillStyle = `rgb(${bv},${bv},${bv})`;
          b.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        }
      }
    }, 4, 2.5, 0.068);

    const roofPBR = makeUnrealPBR((c, b, r, s) => {
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const n = fbm(x * 0.018, y * 0.018, 3);
          const v = Math.round(64 + n * 22);
          c.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
          c.fillRect(x, y, 2, 2);

          const bv = Math.round(124 + (n - 0.5) * 26);
          b.fillStyle = `rgb(${bv},${bv},${bv})`;
          b.fillRect(x, y, 2, 2);

          const rv = Math.round(166 + (0.5 - n) * 35);
          r.fillStyle = `rgb(${rv},${rv},${rv})`;
          r.fillRect(x, y, 2, 2);
        }
      }
      for (let x = 64; x < s; x += 128) {
        c.fillStyle = 'rgba(28, 36, 48, 0.65)';
        c.fillRect(x - 3, 0, 6, s);
        c.fillStyle = 'rgba(148, 163, 184, 0.28)';
        c.fillRect(x + 3, 0, 2, s);
        b.fillStyle = '#a2a2a2';
        b.fillRect(x - 3, 0, 6, s);
      }
    }, 4, 4, 0.042);

    const cratePBR = makeUnrealPBR((c, b, _r, s) => {
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const grain = fbm(x * 0.015, y * 0.1, 3);
          const red = Math.round(114 + grain * 30);
          const grn = Math.round(70 + grain * 20);
          const blu = Math.round(38 + grain * 12);
          c.fillStyle = `rgb(${red},${grn},${blu})`;
          c.fillRect(x, y, 2, 2);

          const bv = Math.round(126 + (grain - 0.5) * 42);
          b.fillStyle = `rgb(${bv},${bv},${bv})`;
          b.fillRect(x, y, 2, 2);
        }
      }
      c.strokeStyle = '#334155';
      c.lineWidth = 24;
      c.strokeRect(12, 12, s - 24, s - 24);
      c.strokeStyle = '#475569';
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(24, 24);
      c.lineTo(s - 24, s - 24);
      c.stroke();
    }, 1, 1, 0.06);

    const equipmentPBR = makeUnrealPBR((c, b, _r, s) => {
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const n = fbm(x * 0.025, y * 0.025, 3);
          const red = Math.round(120 + n * 28);
          const grn = Math.round(54 + n * 16);
          const blu = Math.round(36 + n * 10);
          c.fillStyle = `rgb(${red},${grn},${blu})`;
          c.fillRect(x, y, 2, 2);

          const bv = Math.round(126 + (n - 0.5) * 38);
          b.fillStyle = `rgb(${bv},${bv},${bv})`;
          b.fillRect(x, y, 2, 2);
        }
      }
      c.strokeStyle = '#27303f';
      c.lineWidth = 20;
      c.strokeRect(10, 10, s - 20, s - 20);
    }, 1, 1, 0.06);

    const containerPBR = makeUnrealPBR((c, b, r, s) => {
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const n = fbm(x * 0.022, y * 0.022, 3);
          const red = Math.round(44 + n * 18);
          const grn = Math.round(74 + n * 22);
          const blu = Math.round(108 + n * 28);
          c.fillStyle = `rgb(${red},${grn},${blu})`;
          c.fillRect(x, y, 2, 2);

          const bv = Math.round(126 + (n - 0.5) * 36);
          b.fillStyle = `rgb(${bv},${bv},${bv})`;
          b.fillRect(x, y, 2, 2);

          const rv = Math.round(162 + (0.5 - n) * 40);
          r.fillStyle = `rgb(${rv},${rv},${rv})`;
          r.fillRect(x, y, 2, 2);
        }
      }
      for (let x = 64; x < s; x += 128) {
        c.fillStyle = 'rgba(20, 30, 44, 0.55)';
        c.fillRect(x - 2, 0, 4, s);
        b.fillStyle = '#989898';
        b.fillRect(x - 2, 0, 4, s);
      }
      c.strokeStyle = '#1e293b';
      c.lineWidth = 20;
      c.strokeRect(10, 10, s - 20, s - 20);
    }, 2, 1, 0.055);

    const makeUnrealDoor = (baseHex: string, accentHex: string) =>
      makeUnrealPBR((c, b, _r, s) => {
        for (let y = 0; y < s; y += 2) {
          for (let x = 0; x < s; x += 2) {
            const n = fbm(x * 0.025, y * 0.025, 3);
            const col = new THREE.Color(baseHex);
            const v = 0.86 + n * 0.22;
            c.fillStyle = `rgb(${Math.min(255, Math.round(col.r * 255 * v))},${Math.min(255, Math.round(col.g * 255 * v))},${Math.min(255, Math.round(col.b * 255 * v))})`;
            c.fillRect(x, y, 2, 2);

            const bv = Math.round(124 + (n - 0.5) * 36);
            b.fillStyle = `rgb(${bv},${bv},${bv})`;
            b.fillRect(x, y, 2, 2);
          }
        }
        c.strokeStyle = '#1e293b';
        c.lineWidth = 24;
        c.strokeRect(12, 12, s - 24, s - 24);
        c.fillStyle = '#0f172a';
        c.fillRect(92, 68, 328, 112);
        c.fillStyle = '#64748b';
        c.fillRect(108, 84, 296, 80);

        c.fillStyle = accentHex;
        c.fillRect(72, 244, 368, 34);
        c.fillRect(72, 324, 368, 34);

        c.fillStyle = '#cbd5e1';
        c.fillRect(408, 286, 24, 56);
      }, 1, 1, 0.06);

    const gratingPBR = makeUnrealPBR((c, b, r, s) => {
      c.fillStyle = '#273244';
      c.fillRect(0, 0, s, s);
      r.fillStyle = '#606060';
      r.fillRect(0, 0, s, s);
      c.strokeStyle = '#64748b';
      b.strokeStyle = '#b5b5b5';
      c.lineWidth = 4;
      b.lineWidth = 4;
      for (let i = 0; i <= s; i += 64) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i, s);
        c.stroke();
        c.beginPath();
        c.moveTo(0, i);
        c.lineTo(s, i);
        c.stroke();
        b.beginPath();
        b.moveTo(i, 0);
        b.lineTo(i, s);
        b.stroke();
        b.beginPath();
        b.moveTo(0, i);
        b.lineTo(s, i);
        b.stroke();
      }
    }, 2, 2, 0.05);

    const hazardPBR = makeUnrealPBR((c, _b, r, s) => {
      c.fillStyle = '#b47b08';
      c.fillRect(0, 0, s, s);
      c.fillStyle = '#18202c';
      r.fillStyle = '#989898';
      c.fillRect(0, 0, s, s);
      for (let i = -s; i < s * 2; i += 96) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + 48, 0);
        c.lineTo(i - 208, s);
        c.lineTo(i - 256, s);
        c.closePath();
        c.fill();
      }
    }, 3, 1, 0.04);

    const concreteMat = new THREE.MeshStandardMaterial({
      map: apronPBR.map,
      bumpMap: apronPBR.bumpMap,
      bumpScale: apronPBR.bumpScale,
      roughnessMap: apronPBR.roughnessMap,
      roughness: 0.84,
      metalness: 0.2,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      bumpMap: wallPBR.bumpMap,
      bumpScale: wallPBR.bumpScale,
      roughnessMap: wallPBR.roughnessMap,
      roughness: 0.8,
      metalness: 0.24,
    });
    const brickMat = new THREE.MeshStandardMaterial({
      map: brickPBR.map,
      bumpMap: brickPBR.bumpMap,
      bumpScale: brickPBR.bumpScale,
      roughnessMap: brickPBR.roughnessMap,
      roughness: 0.84,
      metalness: 0.14,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofPBR.map,
      bumpMap: roofPBR.bumpMap,
      bumpScale: roofPBR.bumpScale,
      roughnessMap: roofPBR.roughnessMap,
      roughness: 0.78,
      metalness: 0.45,
      side: THREE.DoubleSide,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      map: cratePBR.map,
      bumpMap: cratePBR.bumpMap,
      bumpScale: cratePBR.bumpScale,
      roughnessMap: cratePBR.roughnessMap,
      roughness: 0.78,
      metalness: 0.2,
    });
    const oxideMat = new THREE.MeshStandardMaterial({
      map: equipmentPBR.map,
      bumpMap: equipmentPBR.bumpMap,
      bumpScale: equipmentPBR.bumpScale,
      roughnessMap: equipmentPBR.roughnessMap,
      roughness: 0.66,
      metalness: 0.55,
    });
    const gratingMat = new THREE.MeshStandardMaterial({
      map: gratingPBR.map,
      bumpMap: gratingPBR.bumpMap,
      bumpScale: gratingPBR.bumpScale,
      roughnessMap: gratingPBR.roughnessMap,
      roughness: 0.46,
      metalness: 0.75,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: hazardPBR.map,
      bumpMap: hazardPBR.bumpMap,
      bumpScale: hazardPBR.bumpScale,
      roughnessMap: hazardPBR.roughnessMap,
      roughness: 0.64,
      metalness: 0.26,
    });

    const tAccentMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      bumpMap: wallPBR.bumpMap,
      bumpScale: 0.05,
      roughnessMap: wallPBR.roughnessMap,
      color: 0xc47735,
      roughness: 0.72,
      metalness: 0.34,
    });
    const ctAccentMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      bumpMap: wallPBR.bumpMap,
      bumpScale: 0.05,
      roughnessMap: wallPBR.roughnessMap,
      color: 0x3b6fa3,
      roughness: 0.72,
      metalness: 0.36,
    });
    const siteAAccentMat = new THREE.MeshStandardMaterial({
      map: containerPBR.map,
      bumpMap: containerPBR.bumpMap,
      bumpScale: 0.05,
      roughnessMap: containerPBR.roughnessMap,
      color: 0xc97d2e,
      roughness: 0.65,
      metalness: 0.48,
    });
    const siteBAccentMat = new THREE.MeshStandardMaterial({
      map: containerPBR.map,
      bumpMap: containerPBR.bumpMap,
      bumpScale: 0.05,
      roughnessMap: containerPBR.roughnessMap,
      color: 0x2b6fa8,
      roughness: 0.65,
      metalness: 0.48,
    });
    const oliveAccentMat = new THREE.MeshStandardMaterial({
      map: brickPBR.map,
      bumpMap: brickPBR.bumpMap,
      bumpScale: 0.05,
      roughnessMap: brickPBR.roughnessMap,
      color: 0x527355,
      roughness: 0.78,
      metalness: 0.25,
    });

    const tDoorPBR = makeUnrealDoor('#8f5320', '#3d220a');
    const ctDoorPBR = makeUnrealDoor('#274d75', '#132047');
    const neutralDoorPBR = makeUnrealDoor('#434c59', '#1b222c');

    const tDoorMat = new THREE.MeshStandardMaterial({
      map: tDoorPBR.map,
      bumpMap: tDoorPBR.bumpMap,
      bumpScale: tDoorPBR.bumpScale,
      roughnessMap: tDoorPBR.roughnessMap,
      roughness: 0.56,
      metalness: 0.68,
    });
    const ctDoorMat = new THREE.MeshStandardMaterial({
      map: ctDoorPBR.map,
      bumpMap: ctDoorPBR.bumpMap,
      bumpScale: ctDoorPBR.bumpScale,
      roughnessMap: ctDoorPBR.roughnessMap,
      roughness: 0.56,
      metalness: 0.68,
    });
    const neutralDoorMat = new THREE.MeshStandardMaterial({
      map: neutralDoorPBR.map,
      bumpMap: neutralDoorPBR.bumpMap,
      bumpScale: neutralDoorPBR.bumpScale,
      roughnessMap: neutralDoorPBR.roughnessMap,
      roughness: 0.56,
      metalness: 0.68,
    });

    const steelMat = new THREE.MeshStandardMaterial({
      map: containerPBR.map,
      bumpMap: containerPBR.bumpMap,
      bumpScale: 0.045,
      color: 0x475569,
      roughness: 0.48,
      metalness: 0.72,
    });
    const jambMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      bumpMap: wallPBR.bumpMap,
      bumpScale: 0.055,
      color: 0x262f3d,
      roughness: 0.66,
      metalness: 0.62,
    });
    const barrierConcreteMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      bumpMap: wallPBR.bumpMap,
      bumpScale: 0.055,
      color: 0x909bab,
      roughness: 0.85,
      metalness: 0.14,
    });
    const sandbagMat = new THREE.MeshStandardMaterial({
      map: cratePBR.map,
      bumpMap: cratePBR.bumpMap,
      bumpScale: 0.055,
      color: 0xa1906e,
      roughness: 0.9,
      metalness: 0.06,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.88, metalness: 0.1 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa8ba, roughness: 0.32, metalness: 0.86 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xc49a3c, roughness: 0.72 });
    const whiteMarkMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.76 });

    materials.push(
      concreteMat,
      wallMat,
      brickMat,
      roofMat,
      crateMat,
      oxideMat,
      gratingMat,
      hazardMat,
      tAccentMat,
      ctAccentMat,
      siteAAccentMat,
      siteBAccentMat,
      oliveAccentMat,
      tDoorMat,
      ctDoorMat,
      neutralDoorMat,
      steelMat,
      jambMat,
      barrierConcreteMat,
      sandbagMat,
      tireMat,
      rimMat,
      stripeMat,
      whiteMarkMat
    );

    const groundGeo = new THREE.PlaneGeometry(200, 200);
    geometries.push(groundGeo);
    const ground = new THREE.Mesh(groundGeo, concreteMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.frustumCulled = false;
    group.add(ground);

    const dashGeo = new THREE.BoxGeometry(0.5, 0.025, 4.4);
    geometries.push(dashGeo);
    for (let z = -44; z <= 48; z += 8) {
      const dash = new THREE.Mesh(dashGeo, stripeMat);
      dash.position.set(0, 0.012, z);
      dash.receiveShadow = true;
      dash.frustumCulled = false;
      group.add(dash);
    }
    const edgeLineGeo = new THREE.BoxGeometry(0.28, 0.02, 88);
    geometries.push(edgeLineGeo);
    [-14, 14].forEach((lx) => {
      const edgeLine = new THREE.Mesh(edgeLineGeo, whiteMarkMat);
      edgeLine.position.set(lx, 0.01, 2);
      edgeLine.receiveShadow = true;
      edgeLine.frustumCulled = false;
      group.add(edgeLine);
    });

    const addHangarBox = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      solid = true,
      rotY = 0
    ) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      geometries.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      if (rotY === 0 && y - h / 2 <= 0.1 && w >= 2 && d >= 2) {
        addContactShadow(x, y - h / 2, z, w + 0.8, d + 0.8);
      }
      if (solid && rotY === 0) {
        colliders.push({
          minX: x - w / 2,
          maxX: x + w / 2,
          minY: y - h / 2,
          maxY: y + h / 2,
          minZ: z - d / 2,
          maxZ: z + d / 2,
        });
        occluders.push(mesh);
        if (h > 0.7) {
          minimapWalls.push({ x, z, w, d, color: '#94a3b8' });
        }
      }
      return mesh;
    };

    // ==========================================================
    // UNIFIED LAMP & POLE BUILDERS
    // ==========================================================
    const createLampRig = (color: number, intensity: number, distance: number, withBeam = false, beamH = 9) => {
      const g = new THREE.Group();
      g.frustumCulled = false;

      const hangerGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.35, 8);
      geometries.push(hangerGeo);
      const hanger = new THREE.Mesh(hangerGeo, steelMat);
      hanger.position.set(0, 0.15, 0);
      hanger.frustumCulled = false;
      g.add(hanger);

      const housingGeo = new THREE.BoxGeometry(1.65, 0.22, 0.56);
      geometries.push(housingGeo);
      const housing = new THREE.Mesh(housingGeo, steelMat);
      housing.position.set(0, 0, 0);
      housing.castShadow = true;
      housing.frustumCulled = false;
      g.add(housing);

      const lensMat = new THREE.MeshBasicMaterial({ color });
      materials.push(lensMat);
      const tubeGeo = new THREE.BoxGeometry(0.66, 0.1, 0.36);
      geometries.push(tubeGeo);
      const tubeL = new THREE.Mesh(tubeGeo, lensMat);
      tubeL.position.set(-0.4, -0.13, 0);
      tubeL.frustumCulled = false;
      const tubeR = new THREE.Mesh(tubeGeo, lensMat);
      tubeR.position.set(0.4, -0.13, 0);
      tubeR.frustumCulled = false;
      g.add(tubeL, tubeR);

      const glowMat = new THREE.SpriteMaterial({
        map: bulbTex,
        color,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      });
      materials.push(glowMat);
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.position.set(0, -0.18, 0);
      glowSprite.scale.set(4.6, 2.8, 1);
      glowSprite.frustumCulled = false;
      g.add(glowSprite);

      const pt = new THREE.PointLight(color, intensity, distance, 1.45);
      pt.position.set(0, -0.35, 0);
      g.add(pt);

      let coneMat: THREE.MeshBasicMaterial | null = null;
      if (withBeam) {
        coneMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.036,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        materials.push(coneMat);
        const coneGeo = new THREE.CylinderGeometry(0.55, 5.4, beamH, 22, 1, true);
        geometries.push(coneGeo);
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(0, -0.24 - beamH / 2, 0);
        cone.frustumCulled = false;
        g.add(cone);
      }

      const baseColor = new THREE.Color(color);
      const offColor = new THREE.Color(0x1f2937);

      return {
        group: g,
        setState(factor: number) {
          const clamped = Math.max(0, Math.min(1, factor));
          pt.intensity = intensity * clamped;
          lensMat.color.copy(offColor).lerp(baseColor, clamped);
          glowMat.opacity = 0.75 * clamped;
          if (coneMat) coneMat.opacity = 0.036 * clamped;
        },
      };
    };

    const addStreetPoleLamp = (
      x: number,
      z: number,
      poleHeight = 7.4,
      armDirX = 0,
      armDirZ = 0,
      color = 0xffcf87,
      intensity = 2.6,
      distance = 36,
      withBeam = true
    ) => {
      const poleGroup = new THREE.Group();
      poleGroup.position.set(x, 0, z);
      poleGroup.frustumCulled = false;

      const baseGeo = new THREE.BoxGeometry(0.78, 0.55, 0.78);
      geometries.push(baseGeo);
      const base = new THREE.Mesh(baseGeo, barrierConcreteMat);
      base.position.set(0, 0.275, 0);
      base.castShadow = true;
      base.receiveShadow = true;
      base.frustumCulled = false;
      poleGroup.add(base);

      const poleGeo = new THREE.CylinderGeometry(0.13, 0.18, poleHeight, 12);
      geometries.push(poleGeo);
      const pole = new THREE.Mesh(poleGeo, steelMat);
      pole.position.set(0, 0.55 + poleHeight / 2, 0);
      pole.castShadow = true;
      pole.receiveShadow = true;
      pole.frustumCulled = false;
      poleGroup.add(pole);

      const topY = 0.55 + poleHeight;
      const headX = armDirX * 1.1;
      const headZ = armDirZ * 1.1;

      if (armDirX !== 0 || armDirZ !== 0) {
        const armGeo = new THREE.BoxGeometry(armDirX !== 0 ? 1.2 : 0.14, 0.14, armDirZ !== 0 ? 1.2 : 0.14);
        geometries.push(armGeo);
        const arm = new THREE.Mesh(armGeo, steelMat);
        arm.position.set(headX * 0.5, topY, headZ * 0.5);
        arm.castShadow = true;
        arm.frustumCulled = false;
        poleGroup.add(arm);
      }

      const rig = createLampRig(color, intensity, distance, withBeam, Math.max(3.5, topY - 0.3));
      rig.group.position.set(headX, topY - 0.08, headZ);
      poleGroup.add(rig.group);

      addContactShadow(x, 0, z, 2.2, 2.2);
      group.add(poleGroup);
      colliders.push({
        minX: x - 0.42,
        maxX: x + 0.42,
        minY: 0,
        maxY: topY,
        minZ: z - 0.42,
        maxZ: z + 0.42,
      });
      return rig;
    };

    const addMountedLamp = (
      color: number,
      intensity: number,
      distance: number,
      x: number,
      y: number,
      z: number,
      withBeam = false,
      beamH = 9
    ) => {
      const rig = createLampRig(color, intensity, distance, withBeam, beamH);
      rig.group.position.set(x, y, z);
      group.add(rig.group);
      return rig;
    };

    // ==========================================================
    // ARCHITECTURAL DOORWAY + ZONE TRIM + CAP BUILDER
    // ==========================================================
    const addWallWithWideGate = (options: {
      orientation: 'EW' | 'NS';
      fixedCoord: number;
      start: number;
      end: number;
      wallHeight: number;
      thickness: number;
      gateCenter: number;
      gateWidth: number;
      gateHeight: number;
      wallMaterial: THREE.Material;
      doorMaterial: THREE.Material;
      accentMaterial?: THREE.Material;
    }) => {
      const {
        orientation,
        fixedCoord,
        start,
        end,
        wallHeight,
        thickness,
        gateCenter,
        gateWidth,
        gateHeight,
        wallMaterial,
        doorMaterial,
        accentMaterial,
      } = options;

      const halfGate = gateWidth / 2;
      const leftEnd = gateCenter - halfGate;
      const rightStart = gateCenter + halfGate;
      const lintelH = Math.max(0.4, wallHeight - gateHeight);
      const lintelY = gateHeight + lintelH / 2;

      const contrastWallMat = accentMaterial || (wallMaterial === wallMat ? brickMat : wallMat);
      const trimBandH = Math.min(0.85, wallHeight * 0.11);
      const trimBandY = wallHeight - trimBandH * 0.55;
      const dadoBandY = Math.min(2.2, wallHeight * 0.25);

      if (orientation === 'EW') {
        const leftLen = leftEnd - start;
        if (leftLen > 0.2) {
          addHangarBox(start + leftLen / 2, wallHeight / 2, fixedCoord, leftLen, wallHeight, thickness, wallMaterial, true);
          addHangarBox(start + leftLen / 2, 0.22, fixedCoord, leftLen, 0.44, thickness + 0.18, jambMat, false);
          if (accentMaterial) {
            addHangarBox(start + leftLen / 2, trimBandY, fixedCoord, leftLen, trimBandH, thickness + 0.14, accentMaterial, false);
            addHangarBox(start + leftLen / 2, dadoBandY, fixedCoord, leftLen, 0.24, thickness + 0.12, accentMaterial, false);
          }
        }
        const rightLen = end - rightStart;
        if (rightLen > 0.2) {
          addHangarBox(rightStart + rightLen / 2, wallHeight / 2, fixedCoord, rightLen, wallHeight, thickness, wallMaterial, true);
          addHangarBox(rightStart + rightLen / 2, 0.22, fixedCoord, rightLen, 0.44, thickness + 0.18, jambMat, false);
          if (accentMaterial) {
            addHangarBox(rightStart + rightLen / 2, trimBandY, fixedCoord, rightLen, trimBandH, thickness + 0.14, accentMaterial, false);
            addHangarBox(rightStart + rightLen / 2, dadoBandY, fixedCoord, rightLen, 0.24, thickness + 0.12, accentMaterial, false);
          }
        }
        addHangarBox(gateCenter, lintelY, fixedCoord, gateWidth, lintelH, thickness + 0.18, contrastWallMat, true);
        addHangarBox(gateCenter, gateHeight + 0.12, fixedCoord, gateWidth + 0.5, 0.24, thickness + 0.34, jambMat, false);

        addHangarBox(gateCenter, 0.05, fixedCoord, gateWidth, 0.1, thickness + 0.6, hazardMat, false);
        addHangarBox(leftEnd + 0.22, gateHeight / 2, fixedCoord, 0.44, gateHeight, thickness + 0.38, jambMat, false);
        addHangarBox(rightStart - 0.22, gateHeight / 2, fixedCoord, 0.44, gateHeight, thickness + 0.38, jambMat, false);

        const leafW = gateWidth * 0.34;
        addHangarBox(leftEnd + leafW * 0.45, gateHeight / 2, fixedCoord + 0.9, leafW, gateHeight - 0.2, 0.18, doorMaterial, false, 0.42);
        addHangarBox(rightStart - leafW * 0.45, gateHeight / 2, fixedCoord + 0.9, leafW, gateHeight - 0.2, 0.18, doorMaterial, false, -0.42);
      } else {
        const leftLen = leftEnd - start;
        if (leftLen > 0.2) {
          addHangarBox(fixedCoord, wallHeight / 2, start + leftLen / 2, thickness, wallHeight, leftLen, wallMaterial, true);
          addHangarBox(fixedCoord, 0.22, start + leftLen / 2, thickness + 0.18, 0.44, leftLen, jambMat, false);
          if (accentMaterial) {
            addHangarBox(fixedCoord, trimBandY, start + leftLen / 2, thickness + 0.14, trimBandH, leftLen, accentMaterial, false);
            addHangarBox(fixedCoord, dadoBandY, start + leftLen / 2, thickness + 0.12, 0.24, leftLen, accentMaterial, false);
          }
        }
        const rightLen = end - rightStart;
        if (rightLen > 0.2) {
          addHangarBox(fixedCoord, wallHeight / 2, rightStart + rightLen / 2, thickness, wallHeight, rightLen, wallMaterial, true);
          addHangarBox(fixedCoord, 0.22, rightStart + rightLen / 2, thickness + 0.18, 0.44, rightLen, jambMat, false);
          if (accentMaterial) {
            addHangarBox(fixedCoord, trimBandY, rightStart + rightLen / 2, thickness + 0.14, trimBandH, rightLen, accentMaterial, false);
            addHangarBox(fixedCoord, dadoBandY, rightStart + rightLen / 2, thickness + 0.12, 0.24, rightLen, accentMaterial, false);
          }
        }
        addHangarBox(fixedCoord, lintelY, gateCenter, thickness + 0.18, lintelH, gateWidth, contrastWallMat, true);
        addHangarBox(fixedCoord, gateHeight + 0.12, gateCenter, thickness + 0.34, 0.24, gateWidth + 0.5, jambMat, false);

        addHangarBox(fixedCoord, 0.05, gateCenter, thickness + 0.6, 0.1, gateWidth, hazardMat, false);
        addHangarBox(fixedCoord, gateHeight / 2, leftEnd + 0.22, thickness + 0.38, gateHeight, 0.44, jambMat, false);
        addHangarBox(fixedCoord, gateHeight / 2, rightStart - 0.22, thickness + 0.38, gateHeight, 0.44, jambMat, false);

        const leafW = gateWidth * 0.34;
        addHangarBox(fixedCoord + 0.9, gateHeight / 2, leftEnd + leafW * 0.45, 0.18, gateHeight - 0.2, leafW, doorMaterial, false, -0.42);
        addHangarBox(fixedCoord + 0.9, gateHeight / 2, rightStart - leafW * 0.45, 0.18, gateHeight - 0.2, leafW, doorMaterial, false, 0.42);
      }
    };

    const addZoneSign = (text: string, accentColor: string, x: number, y: number, z: number, rotY = 0) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 7;
      ctx.strokeRect(6, 6, 500, 116);
      ctx.fillStyle = accentColor;
      ctx.font = 'bold 46px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, 66);
      const tex = registerTexture(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      const signGeo = new THREE.BoxGeometry(5.4, 1.35, 0.22);
      const signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.3 });
      geometries.push(signGeo);
      materials.push(signMat);
      const sign = new THREE.Mesh(signGeo, signMat);
      sign.position.set(x, y, z);
      sign.rotation.y = rotY;
      sign.frustumCulled = false;
      group.add(sign);
    };

    const addJerseyBarrier = (x: number, z: number, rotY = 0) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      g.frustumCulled = false;
      const baseGeo = new THREE.BoxGeometry(3.2, 0.35, 0.85);
      const topGeo = new THREE.BoxGeometry(3.2, 0.75, 0.42);
      const stripGeo = new THREE.BoxGeometry(3.24, 0.12, 0.46);
      geometries.push(baseGeo, topGeo, stripGeo);
      const base = new THREE.Mesh(baseGeo, barrierConcreteMat);
      base.position.y = 0.175;
      base.castShadow = true;
      base.receiveShadow = true;
      base.frustumCulled = false;
      const top = new THREE.Mesh(topGeo, barrierConcreteMat);
      top.position.y = 0.72;
      top.castShadow = true;
      top.receiveShadow = true;
      top.frustumCulled = false;
      const strip = new THREE.Mesh(stripGeo, hazardMat);
      strip.position.y = 0.92;
      strip.frustumCulled = false;
      g.add(base, top, strip);
      addContactShadow(x, 0, z, 3.6, 1.4);
      group.add(g);
      occluders.push(top);
      if (rotY === 0) {
        colliders.push({ minX: x - 1.6, maxX: x + 1.6, minY: 0, maxY: 1.1, minZ: z - 0.45, maxZ: z + 0.45 });
      } else {
        colliders.push({ minX: x - 0.45, maxX: x + 0.45, minY: 0, maxY: 1.1, minZ: z - 1.6, maxZ: z + 1.6 });
      }
    };

    const addSandbagCluster = (x: number, z: number, rotY = 0) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      g.frustumCulled = false;
      const bagGeo = new THREE.BoxGeometry(0.95, 0.32, 0.52);
      geometries.push(bagGeo);
      for (let row = 0; row < 2; row++) {
        for (let i = -1; i <= 1; i++) {
          const bag = new THREE.Mesh(bagGeo, sandbagMat);
          bag.position.set(i * 0.98 - row * 0.15, 0.16 + row * 0.32, row * 0.18);
          bag.castShadow = true;
          bag.receiveShadow = true;
          bag.frustumCulled = false;
          g.add(bag);
        }
      }
      addContactShadow(x, 0, z, 3.2, 1.4);
      group.add(g);
      colliders.push({ minX: x - 1.45, maxX: x + 1.45, minY: 0, maxY: 0.65, minZ: z - 0.55, maxZ: z + 0.55 });
    };

    const cabBodyMat = new THREE.MeshStandardMaterial({
      map: equipmentPBR.map,
      bumpMap: equipmentPBR.bumpMap,
      bumpScale: 0.055,
      color: 0x64748b,
      roughness: 0.58,
      metalness: 0.65,
    });
    const cabLedMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    materials.push(cabBodyMat, cabLedMat);

    const addControlCabinet = (x: number, z: number, rotY = 0) => {
      const cabGroup = new THREE.Group();
      cabGroup.position.set(x, 0, z);
      cabGroup.rotation.y = rotY;
      cabGroup.frustumCulled = false;

      const bodyGeo = new THREE.BoxGeometry(1.65, 2.35, 0.8);
      const panelGeo = new THREE.BoxGeometry(1.25, 1.5, 0.84);
      const ledGeo = new THREE.BoxGeometry(0.18, 0.18, 0.88);
      geometries.push(bodyGeo, panelGeo, ledGeo);

      const body = new THREE.Mesh(bodyGeo, cabBodyMat);
      body.position.y = 1.175;
      body.castShadow = true;
      body.receiveShadow = true;
      body.frustumCulled = false;
      cabGroup.add(body);

      const panel = new THREE.Mesh(panelGeo, steelMat);
      panel.position.set(0, 1.15, 0);
      panel.frustumCulled = false;
      cabGroup.add(panel);

      const led = new THREE.Mesh(ledGeo, cabLedMat);
      led.position.set(0, 1.75, 0);
      led.frustumCulled = false;
      cabGroup.add(led);

      addContactShadow(x, 0, z, 2.4, 1.6);
      group.add(cabGroup);
      occluders.push(body);
      colliders.push({
        minX: x - 0.85,
        maxX: x + 0.85,
        minY: 0,
        maxY: 2.35,
        minZ: z - 0.45,
        maxZ: z + 0.45,
      });
      return cabGroup;
    };

    // Outer Perimeter Walls
    addHangarBox(0, 7.5, -78, 118, 15, 2, ctAccentMat);
    addHangarBox(0, 7.5, 78, 118, 15, 2, tAccentMat);
    addHangarBox(-58, 7.5, 0, 2, 15, 158, wallMat);
    addHangarBox(58, 7.5, 0, 2, 15, 158, wallMat);

    // ==========================================================
    // 1. T-SPAWN & CT-SPAWN
    // ==========================================================
    addWallWithWideGate({
      orientation: 'EW',
      fixedCoord: 54,
      start: -26,
      end: 26,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: 0,
      gateWidth: 7.4,
      gateHeight: 5.4,
      wallMaterial: wallMat,
      doorMaterial: tDoorMat,
      accentMaterial: tAccentMat,
    });
    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: -25.5,
      start: 54,
      end: 77,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: 65,
      gateWidth: 6.4,
      gateHeight: 5.4,
      wallMaterial: wallMat,
      doorMaterial: tDoorMat,
      accentMaterial: tAccentMat,
    });
    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: 25.5,
      start: 54,
      end: 77,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: 65,
      gateWidth: 6.4,
      gateHeight: 5.4,
      wallMaterial: wallMat,
      doorMaterial: tDoorMat,
      accentMaterial: tAccentMat,
    });
    addHangarBox(0, 7.7, 65, 52, 0.5, 24, roofMat);
    addZoneSign('T-SPAWN • TERMINAL', '#e2a857', 0, 6.4, 54.8, 0);
    addHangarBox(-15, 1.1, 64, 4.0, 2.2, 2.4, crateMat);
    addHangarBox(15, 1.1, 64, 4.0, 2.2, 2.4, crateMat);
    addMountedLamp(0xffcf87, 2.5, 36, 0, 7.35, 64, true, 6.8);

    addWallWithWideGate({
      orientation: 'EW',
      fixedCoord: -52,
      start: -26.5,
      end: 26.5,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: 0,
      gateWidth: 7.4,
      gateHeight: 5.4,
      wallMaterial: wallMat,
      doorMaterial: ctDoorMat,
      accentMaterial: ctAccentMat,
    });
    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: -26.5,
      start: -77,
      end: -52,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: -64,
      gateWidth: 6.4,
      gateHeight: 5.4,
      wallMaterial: wallMat,
      doorMaterial: ctDoorMat,
      accentMaterial: ctAccentMat,
    });
    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: 26.5,
      start: -77,
      end: -52,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: -64,
      gateWidth: 6.4,
      gateHeight: 5.4,
      wallMaterial: wallMat,
      doorMaterial: ctDoorMat,
      accentMaterial: ctAccentMat,
    });
    addHangarBox(0, 7.7, -64, 55, 0.6, 25, roofMat);
    addZoneSign('CT-SPAWN • COMMAND', '#93c5fd', 0, 6.4, -51.2, Math.PI);
    addHangarBox(-13, 1.1, -61, 4.2, 2.2, 2.2, crateMat);
    addHangarBox(13, 1.1, -61, 4.2, 2.2, 2.2, crateMat);
    addMountedLamp(0xcfe4ff, 2.5, 36, 0, 7.35, -62, true, 6.8);

    // ==========================================================
    // 2. ENCLOSED WEST & EAST CONNECTOR ROOMS
    // ==========================================================
    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: -25.5,
      start: 16,
      end: 54,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: 35,
      gateWidth: 6.4,
      gateHeight: 5.4,
      wallMaterial: brickMat,
      doorMaterial: neutralDoorMat,
      accentMaterial: siteAAccentMat,
    });
    addHangarBox(-41.5, 7.6, 35, 32, 0.5, 38, roofMat);
    addZoneSign('A-CONN • GENERATOR', '#e2a857', -38, 6.2, 17.2, 0);
    addHangarBox(-46, 1.6, 36, 4.2, 3.2, 8.5, siteAAccentMat);
    addControlCabinet(-33, 45);
    addControlCabinet(-33, 25);
    addMountedLamp(0xffcf87, 2.4, 34, -38, 7.25, 34, false);

    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: -26.5,
      start: -52,
      end: -32,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: -42,
      gateWidth: 6.4,
      gateHeight: 5.4,
      wallMaterial: brickMat,
      doorMaterial: ctDoorMat,
      accentMaterial: ctAccentMat,
    });
    addHangarBox(-42, 7.6, -54, 31, 0.5, 44, roofMat);
    addZoneSign('CT-A • RADAR CONTROL', '#93c5fd', -38, 6.2, -33.2, Math.PI);
    addControlCabinet(-49, -46);
    addControlCabinet(-49, -54);
    addMountedLamp(0xcfe4ff, 2.4, 34, -38, 7.25, -46, false);

    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: 25.5,
      start: 12,
      end: 54,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: 33,
      gateWidth: 6.4,
      gateHeight: 5.4,
      wallMaterial: brickMat,
      doorMaterial: neutralDoorMat,
      accentMaterial: siteBAccentMat,
    });
    addHangarBox(41.5, 7.6, 33, 32, 0.5, 42, roofMat);
    addZoneSign('B-CONN • STORAGE', '#e2a857', 38, 6.2, 13.2, 0);
    addHangarBox(47, 1.6, 38, 3.6, 3.2, 12.0, siteBAccentMat);
    addHangarBox(35, 1.2, 22, 3.6, 2.4, 2.8, crateMat);
    addMountedLamp(0xffcf87, 2.4, 34, 38, 7.25, 34, false);

    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: 26.5,
      start: -52,
      end: -36,
      wallHeight: 7.5,
      thickness: 1.5,
      gateCenter: -44,
      gateWidth: 6.4,
      gateHeight: 5.4,
      wallMaterial: brickMat,
      doorMaterial: ctDoorMat,
      accentMaterial: ctAccentMat,
    });
    addHangarBox(42, 7.6, -56, 31, 0.5, 40, roofMat);
    addZoneSign('CT-B • SUBSTATION', '#93c5fd', 38, 6.2, -37.2, Math.PI);
    addControlCabinet(49, -48);
    addHangarBox(36, 1.5, -58, 4.2, 3.0, 3.2, oxideMat);
    addMountedLamp(0xcfe4ff, 2.4, 34, 38, 7.25, -48, false);

    // ==========================================================
    // 3. BOMB SITE A & BOMB SITE B
    // ==========================================================
    addWallWithWideGate({
      orientation: 'EW',
      fixedCoord: -32,
      start: -57,
      end: -18,
      wallHeight: 15.0,
      thickness: 1.8,
      gateCenter: -36,
      gateWidth: 7.0,
      gateHeight: 5.6,
      wallMaterial: wallMat,
      doorMaterial: ctDoorMat,
      accentMaterial: siteAAccentMat,
    });
    addWallWithWideGate({
      orientation: 'EW',
      fixedCoord: 16,
      start: -57,
      end: -18,
      wallHeight: 15.0,
      thickness: 1.8,
      gateCenter: -36,
      gateWidth: 7.0,
      gateHeight: 5.6,
      wallMaterial: wallMat,
      doorMaterial: tDoorMat,
      accentMaterial: siteAAccentMat,
    });
    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: -18,
      start: -32,
      end: -8,
      wallHeight: 15.0,
      thickness: 1.8,
      gateCenter: -18,
      gateWidth: 6.8,
      gateHeight: 5.6,
      wallMaterial: wallMat,
      doorMaterial: tDoorMat,
      accentMaterial: siteAAccentMat,
    });
    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: -18,
      start: -8,
      end: 16,
      wallHeight: 15.0,
      thickness: 1.8,
      gateCenter: 2,
      gateWidth: 6.8,
      gateHeight: 5.6,
      wallMaterial: wallMat,
      doorMaterial: tDoorMat,
      accentMaterial: siteAAccentMat,
    });

    const roofLGeo = new THREE.BoxGeometry(22, 0.55, 50);
    const roofRGeo = new THREE.BoxGeometry(22, 0.55, 50);
    geometries.push(roofLGeo, roofRGeo);
    const roofL = new THREE.Mesh(roofLGeo, roofMat);
    roofL.position.set(-46, 16.2, -8);
    roofL.rotation.z = 0.18;
    roofL.castShadow = true;
    roofL.receiveShadow = true;
    roofL.frustumCulled = false;
    group.add(roofL);

    const roofR = new THREE.Mesh(roofRGeo, roofMat);
    roofR.position.set(-27, 16.2, -8);
    roofR.rotation.z = -0.18;
    roofR.castShadow = true;
    roofR.receiveShadow = true;
    roofR.frustumCulled = false;
    group.add(roofR);

    for (let z = -28; z <= 12; z += 10) {
      addHangarBox(-37, 14.8, z, 38, 0.5, 0.5, siteAAccentMat, false);
    }

    addHangarBox(-21.5, 5.4, -9.5, 4.4, 0.5, 19, gratingMat, false);
    addHangarBox(-23.6, 6.4, -9.5, 0.18, 1.5, 19, hazardMat, false);
    addHangarBox(-21.5, 0.12, 8.5, 3.6, 0.24, 2.4, gratingMat, false);
    for (let s = 0; s < 10; s++) {
      addHangarBox(-21.5, 0.5 + s * 0.52, 7.2 - s * 0.65, 3.4, 0.45, 0.85, gratingMat, false);
    }
    // Walkable Catwalk Platform & Stairs for Site A
    platforms.push({ minX: -23.7, maxX: -19.3, minZ: -19.0, maxZ: 0.0, y: 5.65 });
    ramps.push({ minX: -23.3, maxX: -19.7, minZ: 0.0, maxZ: 8.5, axis: 'z', startHeight: 5.65, endHeight: 0.24 });

    addHangarBox(-38, 0.08, -8, 10, 0.16, 10, hazardMat, false);
    addZoneSign('BOMB SITE A • HANGAR', '#e2a857', -17.0, 9.0, -8, Math.PI / 2);
    addHangarBox(-46, 1.4, -15, 4.0, 2.8, 3.6, crateMat);
    addHangarBox(-46, 3.8, -15, 2.4, 2.0, 2.4, crateMat);
    addHangarBox(-32, 1.3, -8, 3.6, 2.6, 3.2, siteAAccentMat);
    addSandbagCluster(-30, 6, 0.2);

    const siteAFlicker = addMountedLamp(0xffcf87, 3.1, 46, -36, 13.8, -8, true, 12.2);
    addMountedLamp(0xffbe6b, 2.2, 38, -48, 13.8, 2, false);

    addWallWithWideGate({
      orientation: 'EW',
      fixedCoord: -36,
      start: 18,
      end: 57,
      wallHeight: 14.0,
      thickness: 1.8,
      gateCenter: 38,
      gateWidth: 7.0,
      gateHeight: 5.5,
      wallMaterial: wallMat,
      doorMaterial: ctDoorMat,
      accentMaterial: siteBAccentMat,
    });
    addWallWithWideGate({
      orientation: 'EW',
      fixedCoord: 12,
      start: 18,
      end: 57,
      wallHeight: 14.0,
      thickness: 1.8,
      gateCenter: 38,
      gateWidth: 7.0,
      gateHeight: 5.5,
      wallMaterial: wallMat,
      doorMaterial: tDoorMat,
      accentMaterial: siteBAccentMat,
    });
    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: 18,
      start: -36,
      end: -12,
      wallHeight: 14.0,
      thickness: 1.8,
      gateCenter: -22,
      gateWidth: 6.8,
      gateHeight: 5.5,
      wallMaterial: wallMat,
      doorMaterial: ctDoorMat,
      accentMaterial: siteBAccentMat,
    });
    addWallWithWideGate({
      orientation: 'NS',
      fixedCoord: 18,
      start: -12,
      end: 12,
      wallHeight: 14.0,
      thickness: 1.8,
      gateCenter: -2,
      gateWidth: 6.8,
      gateHeight: 5.5,
      wallMaterial: wallMat,
      doorMaterial: tDoorMat,
      accentMaterial: siteBAccentMat,
    });

    addHangarBox(37.5, 14.2, -26, 39, 0.6, 18, roofMat);
    addHangarBox(37.5, 14.2, 2, 39, 0.6, 18, roofMat);
    for (let z = -32; z <= 8; z += 10) {
      addHangarBox(37.5, 13.6, z, 37, 0.5, 0.5, siteBAccentMat, false);
    }

    addHangarBox(38, 0.08, -14, 10, 0.16, 10, hazardMat, false);
    addZoneSign('BOMB SITE B • CARGO', '#93c5fd', 17.0, 8.4, -12, -Math.PI / 2);
    addHangarBox(32, 1.5, -24, 4.4, 3.0, 3.6, siteBAccentMat);
    addHangarBox(46, 1.5, -6, 4.4, 3.0, 3.6, crateMat);
    addSandbagCluster(31, 4, -0.25);

    const siteBFlicker = addMountedLamp(0xcfe4ff, 3.1, 46, 38, 12.8, -14, true, 11.2);
    addMountedLamp(0xe2e8f0, 2.2, 38, 48, 12.8, -2, false);

    // ==========================================================
    // 4. OPEN-AIR COURTYARD & SNIPER TOWER
    // ==========================================================
    addHangarBox(-13.5, 1.6, 16, 0.8, 3.2, 18, oliveAccentMat);
    addHangarBox(13.5, 1.6, 16, 0.8, 3.2, 18, oliveAccentMat);
    addJerseyBarrier(-7.5, 25.8, 0);
    addJerseyBarrier(7.5, 25.8, 0);

    const towerX = 0;
    const towerZ = 15.5;
    const deckY = 8.4;

    [
      [-3.6, -3.6],
      [3.6, -3.6],
      [-3.6, 3.6],
      [3.6, 3.6],
    ].forEach(([px, pz]) => {
      addHangarBox(towerX + px, 5.3, towerZ + pz, 0.5, 10.6, 0.5, steelMat, true);
    });

    addContactShadow(towerX, 0, towerZ, 8.8, 9.6);
    addHangarBox(towerX, 4.2, towerZ, 7.2, 0.4, 7.2, gratingMat, false);
    addHangarBox(towerX, deckY, towerZ, 7.4, 0.45, 7.4, gratingMat, false);

    addHangarBox(towerX, deckY + 0.65, towerZ - 3.55, 7.4, 1.2, 0.16, hazardMat, false);
    addHangarBox(towerX - 3.55, deckY + 0.65, towerZ, 0.16, 1.2, 7.4, hazardMat, false);
    addHangarBox(towerX + 3.55, deckY + 0.65, towerZ, 0.16, 1.2, 7.4, hazardMat, false);
    addHangarBox(towerX - 2.2, deckY + 0.55, towerZ + 3.55, 2.4, 1.1, 0.28, steelMat, false);
    addHangarBox(towerX + 2.2, deckY + 0.55, towerZ + 3.55, 2.4, 1.1, 0.28, steelMat, false);

    addMountedLamp(0xdbeafe, 2.7, 36, towerX, deckY + 2.15, towerZ, true, 9.8);

    addHangarBox(towerX, 0.12, towerZ + 8.0, 2.8, 0.24, 2.2, gratingMat, false);
    for (let i = 0; i < 14; i++) {
      const t = (i + 1) / 14;
      const sy = t * 4.2;
      const sz = towerZ + 7.2 - t * 3.8;
      addHangarBox(towerX, sy - 0.15, sz, 2.4, 0.3, 0.48, gratingMat, false);
    }
    addHangarBox(towerX, 4.2, towerZ + 3.4, 2.8, 0.35, 1.6, gratingMat, false);
    for (let i = 0; i < 14; i++) {
      const t = (i + 1) / 14;
      const sy = 4.2 + t * 4.2;
      const sz = towerZ + 2.8 - t * 4.6;
      addHangarBox(towerX, sy - 0.15, sz, 2.4, 0.3, 0.5, gratingMat, false);
    }
    // Walkable Sniper Tower Decks & Stairs
    platforms.push(
      { minX: towerX - 3.6, maxX: towerX + 3.6, minZ: towerZ - 3.6, maxZ: towerZ + 4.2, y: 4.4 },
      { minX: towerX - 3.7, maxX: towerX + 3.7, minZ: towerZ - 3.7, maxZ: towerZ + 3.7, y: deckY + 0.225 }
    );
    ramps.push(
      { minX: towerX - 1.4, maxX: towerX + 1.4, minZ: towerZ + 3.4, maxZ: towerZ + 8.2, axis: 'z', startHeight: 4.4, endHeight: 0.24 },
      { minX: towerX - 1.4, maxX: towerX + 1.4, minZ: towerZ - 1.8, maxZ: towerZ + 2.8, axis: 'z', startHeight: deckY + 0.225, endHeight: 4.4 }
    );

    // ==========================================================
    // 5. POLE LAMPS + DETAILED AIRCRAFT & FUEL TANKER
    // ==========================================================
    addStreetPoleLamp(-11.5, 42, 7.2, 0.8, 0, 0xffcf87, 2.7, 36, true);
    addStreetPoleLamp(11.5, 42, 7.2, -0.8, 0, 0xffcf87, 2.7, 36, true);
    addStreetPoleLamp(-11.5, -22, 7.4, 0.8, 0, 0xcfe4ff, 2.7, 36, true);
    addStreetPoleLamp(11.5, -22, 7.4, -0.8, 0, 0xcfe4ff, 2.7, 36, true);

    const planeGroup = new THREE.Group();
    planeGroup.position.set(0, 2.35, -4);
    planeGroup.rotation.y = 0.32;
    planeGroup.frustumCulled = false;

    const bodyMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      bumpMap: wallPBR.bumpMap,
      bumpScale: 0.045,
      roughnessMap: wallPBR.roughnessMap,
      color: 0xc9d1dc,
      roughness: 0.42,
      metalness: 0.74,
    });
    const planeLiveryMat = new THREE.MeshStandardMaterial({
      map: containerPBR.map,
      bumpMap: containerPBR.bumpMap,
      bumpScale: 0.04,
      color: 0x3b6fa3,
      roughness: 0.4,
      metalness: 0.68,
    });
    const cockpitGlassMat = new THREE.MeshStandardMaterial({ color: 0x162032, roughness: 0.16, metalness: 0.92 });
    materials.push(bodyMat, planeLiveryMat, cockpitGlassMat);

    const fuselageGeo = new THREE.CylinderGeometry(2.05, 1.85, 17, 24);
    const fuselageStripeGeo = new THREE.CylinderGeometry(2.07, 1.87, 2.2, 24);
    const noseConeGeo = new THREE.ConeGeometry(2.05, 3.4, 24);
    const cockpitGlassGeo = new THREE.BoxGeometry(1.7, 0.65, 2.2);
    const wingGeo = new THREE.BoxGeometry(17.5, 0.35, 3.4);
    const hStabGeo = new THREE.BoxGeometry(6.8, 0.24, 1.7);
    const nacelleGeo = new THREE.CylinderGeometry(0.66, 0.66, 3.2, 18);
    const tailFinGeo = new THREE.BoxGeometry(0.35, 4.4, 2.8);
    const gearWheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.36, 16);
    geometries.push(
      fuselageGeo,
      fuselageStripeGeo,
      noseConeGeo,
      cockpitGlassGeo,
      wingGeo,
      hStabGeo,
      nacelleGeo,
      tailFinGeo,
      gearWheelGeo
    );

    const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.castShadow = true;
    fuselage.receiveShadow = true;
    fuselage.frustumCulled = false;
    planeGroup.add(fuselage);

    const fuselageStripe = new THREE.Mesh(fuselageStripeGeo, planeLiveryMat);
    fuselageStripe.rotation.x = Math.PI / 2;
    fuselageStripe.position.set(0, 0, 2.4);
    fuselageStripe.frustumCulled = false;
    planeGroup.add(fuselageStripe);

    const noseCone = new THREE.Mesh(noseConeGeo, bodyMat);
    noseCone.rotation.x = Math.PI / 2;
    noseCone.position.set(0, 0, 10.2);
    noseCone.castShadow = true;
    noseCone.frustumCulled = false;
    planeGroup.add(noseCone);

    const cockpitGlass = new THREE.Mesh(cockpitGlassGeo, cockpitGlassMat);
    cockpitGlass.position.set(0, 1.55, 6.2);
    cockpitGlass.rotation.x = 0.25;
    cockpitGlass.frustumCulled = false;
    planeGroup.add(cockpitGlass);

    const wing = new THREE.Mesh(wingGeo, bodyMat);
    wing.position.set(0, 0.55, 1.0);
    wing.rotation.z = -0.06;
    wing.castShadow = true;
    wing.receiveShadow = true;
    wing.frustumCulled = false;
    planeGroup.add(wing);

    const hStab = new THREE.Mesh(hStabGeo, bodyMat);
    hStab.position.set(0, 0.85, -7.4);
    hStab.castShadow = true;
    hStab.frustumCulled = false;
    planeGroup.add(hStab);

    [-4.6, 4.6].forEach((ex) => {
      const nacelle = new THREE.Mesh(nacelleGeo, steelMat);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(ex, -0.18, 1.4);
      nacelle.castShadow = true;
      nacelle.frustumCulled = false;
      planeGroup.add(nacelle);
    });

    const tailFin = new THREE.Mesh(tailFinGeo, planeLiveryMat);
    tailFin.position.set(0, 2.6, -7.2);
    tailFin.castShadow = true;
    tailFin.frustumCulled = false;
    planeGroup.add(tailFin);

    [
      [-2.2, -1.85, 2.2],
      [2.2, -1.85, 2.2],
      [-2.2, -1.85, -1.2],
      [2.2, -1.85, -1.2],
    ].forEach(([gx, gy, gz]) => {
      const gearWheel = new THREE.Mesh(gearWheelGeo, tireMat);
      gearWheel.rotation.z = Math.PI / 2;
      gearWheel.position.set(gx, gy, gz);
      gearWheel.frustumCulled = false;
      planeGroup.add(gearWheel);
    });
    addContactShadow(0, 0, -4, 17.5, 21.0);
    group.add(planeGroup);
    occluders.push(fuselage);
    colliders.push({ minX: -3.2, maxX: 3.2, minY: 0, maxY: 4.6, minZ: -12, maxZ: 6 });
    minimapWalls.push({ x: 0, z: -3, w: 6.4, d: 18, color: '#94a3b8' });

    const truck = new THREE.Group();
    truck.position.set(-9.5, 0, 34);
    truck.rotation.y = -0.28;
    truck.frustumCulled = false;

    const cabMat = new THREE.MeshStandardMaterial({
      map: equipmentPBR.map,
      bumpMap: equipmentPBR.bumpMap,
      bumpScale: 0.045,
      color: 0xd98a36,
      roughness: 0.44,
      metalness: 0.42,
    });
    const cabGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.9 });
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    const tankMat = new THREE.MeshStandardMaterial({
      map: containerPBR.map,
      bumpMap: containerPBR.bumpMap,
      bumpScale: 0.04,
      color: 0xd4dde8,
      roughness: 0.34,
      metalness: 0.8,
    });
    materials.push(cabMat, cabGlassMat, hlMat, tankMat);

    const chassisGeo = new THREE.BoxGeometry(2.1, 0.35, 8.2);
    const cabGeo = new THREE.BoxGeometry(2.55, 2.15, 2.3);
    const cabGlassGeo = new THREE.BoxGeometry(2.2, 0.75, 0.14);
    const bumperGeo = new THREE.BoxGeometry(2.65, 0.38, 0.35);
    const hlGeo = new THREE.BoxGeometry(0.36, 0.18, 0.08);
    const tankGeo = new THREE.CylinderGeometry(1.22, 1.22, 5.2, 24);
    const strapGeo = new THREE.CylinderGeometry(1.24, 1.24, 0.12, 24);
    const truckWheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.42, 16);
    const truckRimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.45, 12);
    geometries.push(chassisGeo, cabGeo, cabGlassGeo, bumperGeo, hlGeo, tankGeo, strapGeo, truckWheelGeo, truckRimGeo);

    const chassis = new THREE.Mesh(chassisGeo, steelMat);
    chassis.position.set(0, 0.72, 0.2);
    chassis.castShadow = true;
    chassis.frustumCulled = false;
    truck.add(chassis);

    const cab = new THREE.Mesh(cabGeo, cabMat);
    cab.position.set(0, 1.9, 2.55);
    cab.castShadow = true;
    cab.frustumCulled = false;
    truck.add(cab);

    const cabGlass = new THREE.Mesh(cabGlassGeo, cabGlassMat);
    cabGlass.position.set(0, 2.25, 3.72);
    cabGlass.frustumCulled = false;
    truck.add(cabGlass);

    const bumper = new THREE.Mesh(bumperGeo, steelMat);
    bumper.position.set(0, 0.88, 3.8);
    bumper.frustumCulled = false;
    truck.add(bumper);

    [-0.85, 0.85].forEach((hx) => {
      const hl = new THREE.Mesh(hlGeo, hlMat);
      hl.position.set(hx, 0.96, 3.98);
      hl.frustumCulled = false;
      truck.add(hl);
    });

    const tank = new THREE.Mesh(tankGeo, tankMat);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 1.85, -1.35);
    tank.castShadow = true;
    tank.frustumCulled = false;
    truck.add(tank);

    [-2.8, -1.35, 0.1].forEach((sz) => {
      const strap = new THREE.Mesh(strapGeo, steelMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, 1.85, sz);
      strap.frustumCulled = false;
      truck.add(strap);
    });

    [
      [-1.22, 2.45],
      [1.22, 2.45],
      [-1.22, -2.15],
      [1.22, -2.15],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(truckWheelGeo, tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.55, wz);
      w.frustumCulled = false;
      const rim = new THREE.Mesh(truckRimGeo, rimMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wx, 0.55, wz);
      rim.frustumCulled = false;
      truck.add(w, rim);
    });

    addContactShadow(-9.5, 0, 34, 4.4, 9.2);
    group.add(truck);
    occluders.push(cab, tank);
    colliders.push({ minX: -11.5, maxX: -7.5, minY: 0, maxY: 3.2, minZ: 30, maxZ: 38 });
    minimapWalls.push({ x: -9.5, z: 34, w: 4.0, d: 8.0, color: '#d98a36' });

    addHangarBox(10.0, 1.8, 34, 3.2, 3.6, 8.5, siteBAccentMat);
    addHangarBox(-9.5, 1.8, -28, 3.2, 3.6, 8.5, siteAAccentMat);
    addJerseyBarrier(-4.5, -35, -0.2);
    addJerseyBarrier(4.5, -39, 0);

    const barrelGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.45, 16);
    const oxideBarrel = new THREE.MeshStandardMaterial({ color: 0x8c311e, roughness: 0.44, metalness: 0.5 });
    const navyBarrel = new THREE.MeshStandardMaterial({ color: 0x264161, roughness: 0.44, metalness: 0.5 });
    geometries.push(barrelGeo);
    materials.push(oxideBarrel, navyBarrel);
    const barrelSpecs: [number, number, number, THREE.Material][] = [
      [6.5, 0.725, 16, oxideBarrel],
      [7.4, 0.725, 17.1, oxideBarrel],
      [-28, 0.725, 9, oxideBarrel],
      [28, 0.725, -16, navyBarrel],
    ];
    barrelSpecs.forEach(([bx, by, bz, mat]) => {
      const b = new THREE.Mesh(barrelGeo, mat);
      b.position.set(bx, by, bz);
      b.castShadow = true;
      b.receiveShadow = true;
      b.frustumCulled = false;
      addContactShadow(bx, 0, bz, 1.6, 1.6);
      group.add(b);
    });

    const computeLongOffFactor = (timeSec: number, phaseOffset = 0) => {
      const cycle = 7.5;
      const t = ((timeSec + phaseOffset) % cycle + cycle) % cycle;
      if (t < 2.6) return 1.0;
      if (t < 2.75) return 0.0;
      if (t < 2.95) return 0.92;
      if (t < 3.08) return 0.0;
      if (t < 3.22) return 0.35;
      if (t < 6.8) return 0.0;
      return Math.min(1.0, (t - 6.8) / 0.7);
    };

    mapUpdateFn = (elapsed: number) => {
      siteAFlicker.setState(computeLongOffFactor(elapsed, 0));
      siteBFlicker.setState(computeLongOffFactor(elapsed, 2.4));
    };

    bombsiteA = { id: 'A', center: new THREE.Vector3(-38, 0, -8), radius: 5.5 };
    bombsiteB = { id: 'B', center: new THREE.Vector3(38, 0, -14), radius: 5.5 };

    tSpawns = [
      new THREE.Vector3(0, 0, 65),
      new THREE.Vector3(-5, 0, 65),
      new THREE.Vector3(5, 0, 65),
      new THREE.Vector3(-4, 0, 69),
      new THREE.Vector3(4, 0, 69),
    ];
    ctSpawns = [
      new THREE.Vector3(0, 0, -64),
      new THREE.Vector3(-5, 0, -64),
      new THREE.Vector3(5, 0, -64),
      new THREE.Vector3(-4, 0, -68),
      new THREE.Vector3(4, 0, -68),
    ];

    navNodes = [
      { id: 0, name: 'T Spawn', pos: new THREE.Vector3(0, 0, 65), neighbors: [1, 2, 3], zone: 'T' },
      { id: 1, name: 'T North Gate', pos: new THREE.Vector3(0, 0, 50), neighbors: [0, 4, 5, 6], zone: 'T' },
      { id: 2, name: 'T West Gate', pos: new THREE.Vector3(-25.5, 0, 65), neighbors: [0, 7], zone: 'T' },
      { id: 3, name: 'T East Gate', pos: new THREE.Vector3(25.5, 0, 65), neighbors: [0, 10], zone: 'T' },

      { id: 4, name: 'South Apron', pos: new THREE.Vector3(0, 0, 40), neighbors: [1, 5, 6, 31], zone: 'MID' },
      { id: 5, name: 'South Apron W', pos: new THREE.Vector3(-16, 0, 35), neighbors: [1, 4, 8, 13], zone: 'MID' },
      { id: 6, name: 'South Apron E', pos: new THREE.Vector3(16, 0, 33), neighbors: [1, 4, 11, 14], zone: 'MID' },

      { id: 7, name: 'A-Conn South', pos: new THREE.Vector3(-38, 0, 52), neighbors: [2, 8], zone: 'A' },
      { id: 8, name: 'A-Conn Generator', pos: new THREE.Vector3(-38, 0, 35), neighbors: [5, 7, 9], zone: 'A', isHoldSpot: true },
      { id: 9, name: 'Site A South Gate', pos: new THREE.Vector3(-36, 0, 16), neighbors: [8, 15], zone: 'A' },

      { id: 10, name: 'B-Conn South', pos: new THREE.Vector3(38, 0, 52), neighbors: [3, 11], zone: 'B' },
      { id: 11, name: 'B-Conn Storage', pos: new THREE.Vector3(39, 0, 33), neighbors: [6, 10, 12], zone: 'B', isHoldSpot: true },
      { id: 12, name: 'Site B South Gate', pos: new THREE.Vector3(40, 0, 12), neighbors: [11, 19], zone: 'B' },

      { id: 13, name: 'Mid West Lane', pos: new THREE.Vector3(-16, 0, 18), neighbors: [5, 16], zone: 'MID' },
      { id: 14, name: 'Mid East Lane', pos: new THREE.Vector3(16, 0, 18), neighbors: [6, 20], zone: 'MID' },

      { id: 15, name: 'Bombsite A', pos: new THREE.Vector3(-38, 0, -8), neighbors: [9, 16, 17, 18], zone: 'A', isHoldSpot: true },
      { id: 16, name: 'Site A Mid-S', pos: new THREE.Vector3(-18, 0, 2), neighbors: [13, 15, 23], zone: 'A' },
      { id: 17, name: 'Site A Mid-N', pos: new THREE.Vector3(-18, 0, -18), neighbors: [15, 23], zone: 'A' },
      { id: 18, name: 'Site A CT Gate', pos: new THREE.Vector3(-36, 0, -32), neighbors: [15, 32], zone: 'A' },

      { id: 19, name: 'Bombsite B', pos: new THREE.Vector3(38, 0, -14), neighbors: [12, 20, 21, 22], zone: 'B', isHoldSpot: true },
      { id: 20, name: 'Site B Mid-S', pos: new THREE.Vector3(18, 0, -2), neighbors: [14, 19, 24], zone: 'B' },
      { id: 21, name: 'Site B Mid-N', pos: new THREE.Vector3(18, 0, -22), neighbors: [19, 24], zone: 'B' },
      { id: 22, name: 'Site B CT Gate', pos: new THREE.Vector3(38, 0, -36), neighbors: [19, 33], zone: 'B' },

      { id: 23, name: 'Mid West Apron', pos: new THREE.Vector3(-10, 0, -10), neighbors: [16, 17, 27, 34], zone: 'MID', isHoldSpot: true },
      { id: 24, name: 'Mid East Apron', pos: new THREE.Vector3(10, 0, -12), neighbors: [20, 21, 27, 35], zone: 'MID', isHoldSpot: true },

      { id: 25, name: 'CT-A Radar', pos: new THREE.Vector3(-38, 0, -64), neighbors: [28, 32], zone: 'CT', isHoldSpot: true },
      { id: 26, name: 'CT-B Substation', pos: new THREE.Vector3(41, 0, -64), neighbors: [29, 33], zone: 'CT', isHoldSpot: true },
      { id: 27, name: 'Mid North Apron', pos: new THREE.Vector3(0, 0, -38), neighbors: [23, 24, 30, 32, 33], zone: 'MID', isHoldSpot: true },

      { id: 28, name: 'CT West Gate', pos: new THREE.Vector3(-26.5, 0, -64), neighbors: [25, 30], zone: 'CT' },
      { id: 29, name: 'CT East Gate', pos: new THREE.Vector3(26.5, 0, -64), neighbors: [26, 30], zone: 'CT' },
      { id: 30, name: 'CT Spawn', pos: new THREE.Vector3(0, 0, -64), neighbors: [27, 28, 29], zone: 'CT' },

      { id: 31, name: 'Tower Courtyard', pos: new THREE.Vector3(0, 0, 29), neighbors: [4, 34, 35], zone: 'MID', isHoldSpot: true },
      { id: 32, name: 'CT-A Corridor', pos: new THREE.Vector3(-36, 0, -42), neighbors: [18, 25, 27], zone: 'CT' },
      { id: 33, name: 'CT-B Corridor', pos: new THREE.Vector3(40, 0, -44), neighbors: [22, 26, 27], zone: 'CT' },
      { id: 34, name: 'Tower West Flank', pos: new THREE.Vector3(-8, 0, 12), neighbors: [23, 31], zone: 'MID' },
      { id: 35, name: 'Tower East Flank', pos: new THREE.Vector3(8, 0, 12), neighbors: [24, 31], zone: 'MID' },
    ];
    waypoints = navNodes.map((n) => n.pos);
  }

  // Winter Ops 2026 — Per-map visual-only Christmas decorations & atmosphere (zero collider changes)
  const christmasAtmosphere = applyChristmasDecorations({
    mapId,
    group,
    geometries,
    materials,
    textures,
    maxAnisotropy,
  });
  if (christmasAtmosphere.skyColor !== undefined) skyColor = christmasAtmosphere.skyColor;
  if (christmasAtmosphere.fogColor !== undefined) fogColor = christmasAtmosphere.fogColor;
  if (christmasAtmosphere.fogDensity !== undefined) fogDensity = christmasAtmosphere.fogDensity;

  const getFloorHeightAt = (x: number, z: number, currentY?: number): number => {
    let bestH = -Infinity;

    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const t =
          r.axis === 'z'
            ? (z - r.minZ) / Math.max(0.01, r.maxZ - r.minZ)
            : (x - r.minX) / Math.max(0.01, r.maxX - r.minX);
        const h = THREE.MathUtils.lerp(r.startHeight, r.endHeight, THREE.MathUtils.clamp(t, 0, 1));
        if ((currentY === undefined || h <= currentY + 0.65) && h > bestH) bestH = h;
      }
    }

    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
        if ((currentY === undefined || p.y <= currentY + 0.65) && p.y > bestH) bestH = p.y;
      }
    }

    if (currentY !== undefined) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (
          currentY >= c.maxY - 0.28 &&
          x + 0.40 > c.minX &&
          x - 0.40 < c.maxX &&
          z + 0.40 > c.minZ &&
          z - 0.40 < c.maxZ
        ) {
          if (c.maxY > bestH) bestH = c.maxY;
        }
      }
    }

    return bestH === -Infinity ? 0 : bestH;
  };

  return {
    group,
    colliders,
    occluders,
    ctSpawns,
    tSpawns,
    waypoints,
    navNodes,
    bombsiteA,
    bombsiteB,
    minimapWalls,
    skyColor,
    fogColor,
    fogDensity,
    ctSpawnYaw,
    tSpawnYaw,
    envMap,
    update: mapUpdateFn,
    getFloorHeightAt,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

// Calibrated transform constants for public/assets/maps/de_dust2.glb
// Viewer GLB uses 1/75 Hammer units (72u player = 0.96u).
// Scaling by 2.70 produces a full-scale 161m x 191m x 21.9m tactical arena matching Strike 1.6 Mobile's
// sprint speed (6.7-7.5 m/s) and 1.85m character models: 64u crates = 2.30m cover, 128u doors = 4.61m,
// tunnels = 5.2m-5.8m clearance, and perimeter walls tower up to 9.2m-21.9m.
const DUST2_SCALE = 2.70;
const DUST2_COORD_RATIO = DUST2_SCALE / 1.85;
const DUST2_VIEWER_CENTER_X = -4.266667;
const DUST2_VIEWER_BASE_Y = 1006.328;
const DUST2_VIEWER_CENTER_Z = 1217.066667;

async function buildDust2ClassicAsync(maxAnisotropy = 4): Promise<BuiltMap> {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const occluders: THREE.Mesh[] = [];

  const sky = createProceduralSkyDome('cs16_desert', 420);
  group.add(sky.mesh);
  geometries.push(sky.geometry);
  materials.push(sky.material);
  textures.push(...sky.textures);

  const response = await fetch('/assets/maps/de_dust2.glb');
  if (!response.ok) {
    throw new Error(`Gagal mengunduh model peta de_dust2.glb (HTTP ${response.status})`);
  }
  const glbBuffer = await response.arrayBuffer();

  const loader = new GLTFLoader();
  let gltf;
  try {
    gltf = await loader.parseAsync(glbBuffer, '');
  } catch {
    // Fallback for older Android WebViews where createImageBitmap fails on embedded GLB blobs
    const origCreateImageBitmap = (window as unknown as { createImageBitmap?: unknown }).createImageBitmap;
    try {
      (window as unknown as { createImageBitmap?: unknown }).createImageBitmap = undefined;
      gltf = await new GLTFLoader().parseAsync(glbBuffer, '');
    } finally {
      (window as unknown as { createImageBitmap?: unknown }).createImageBitmap = origCreateImageBitmap;
    }
  }

  const modelWrap = new THREE.Group();
  modelWrap.scale.setScalar(DUST2_SCALE);
  modelWrap.position.set(
    -DUST2_VIEWER_CENTER_X * DUST2_SCALE,
    -DUST2_VIEWER_BASE_Y * DUST2_SCALE,
    -DUST2_VIEWER_CENTER_Z * DUST2_SCALE
  );
  modelWrap.add(gltf.scene);
  modelWrap.updateMatrixWorld(true);
  group.add(modelWrap);

  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTexs = new Set<THREE.Texture>();

  gltf.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    if (mesh.geometry) {
      mesh.geometry.computeBoundingBox();
      mesh.geometry.computeBoundingSphere();
      if (!seenGeos.has(mesh.geometry)) {
        seenGeos.add(mesh.geometry);
        geometries.push(mesh.geometry);
      }
    }
    occluders.push(mesh);

    const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < matList.length; i++) {
      const m = matList[i];
      if (!m) continue;
      m.side = THREE.DoubleSide;
      if (m instanceof THREE.MeshStandardMaterial) {
        // Authentic CS 1.6 GoldSrc matte diffuse shading: no metallic sheen or glossy plastic reflections
        m.roughness = 1.0;
        m.metalness = 0.0;
        m.envMapIntensity = 0.0;
        const mapCandidates = [m.map, m.normalMap, m.roughnessMap, m.emissiveMap, m.aoMap];
        for (let t = 0; t < mapCandidates.length; t++) {
          const tex = mapCandidates[t];
          if (tex) {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.magFilter = THREE.LinearFilter;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.anisotropy = 2; // Crisp classic GoldSrc texture filtering
            if (!seenTexs.has(tex)) {
              seenTexs.add(tex);
              textures.push(tex);
            }
          }
        }
        m.needsUpdate = true;
      }
      if (!seenMats.has(m)) {
        seenMats.add(m);
        materials.push(m);
      }
    }
  });

  const meshCollision = new MeshCollisionIndex(modelWrap, -2.0);
  const minimapWalls = meshCollision.generateMinimapRects(2.2, 1.5, 14.5);

  const d2Pt = (x: number, yHint: number, z: number): THREE.Vector3 => {
    const sx = x * DUST2_COORD_RATIO;
    const sz = z * DUST2_COORD_RATIO;
    const sy = meshCollision.getFloorHeightAt(sx, sz, yHint * DUST2_COORD_RATIO, 0.74);
    return new THREE.Vector3(sx, sy, sz);
  };

  const ctSpawns = [
    d2Pt(-4.0, 0.2, -30.0),
    d2Pt(-6.5, 0.2, -30.5),
    d2Pt(-1.5, 0.2, -30.0),
    d2Pt(-5.0, 0.2, -27.5),
    d2Pt(-2.5, 0.2, -27.5),
  ];

  const tSpawns = [
    d2Pt(-24.0, 6.4, 48.0),
    d2Pt(-27.5, 6.4, 48.0),
    d2Pt(-20.5, 6.4, 48.0),
    d2Pt(-26.0, 6.4, 45.0),
    d2Pt(-22.0, 6.4, 45.0),
  ];

  const bombsiteA: BombSiteZone = {
    id: 'A',
    center: d2Pt(33.8, 5.6, -37.1),
    radius: 7.5,
  };
  const bombsiteB: BombSiteZone = {
    id: 'B',
    center: d2Pt(-38.4, 3.2, -26.0),
    radius: 7.5,
  };

  // Floor decals at Bombsite A & B for unmistakable visual clarity
  const decalConfigs: Array<{ site: BombSiteZone; letter: 'A' | 'B'; color: string }> = [
    { site: bombsiteA, letter: 'A', color: 'rgba(239, 68, 68, 0.92)' },
    { site: bombsiteB, letter: 'B', color: 'rgba(245, 158, 11, 0.92)' },
  ];
  for (let i = 0; i < decalConfigs.length; i++) {
    const cfg = decalConfigs[i];
    const decalTex = createSiteDecalTexture(cfg.letter, cfg.color);
    textures.push(decalTex);
    const decalGeo = new THREE.PlaneGeometry(6.4, 6.4);
    geometries.push(decalGeo);
    const decalMat = new THREE.MeshBasicMaterial({
      map: decalTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    materials.push(decalMat);
    const decal = new THREE.Mesh(decalGeo, decalMat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(cfg.site.center.x, cfg.site.center.y + 0.04, cfg.site.center.z);
    group.add(decal);
  }

  // 100% collision-verified 3D-aware dynamic navigation mesh generated from meshCollision
  const step = 2.4;
  const canStep = (
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toZ: number
  ): { ok: boolean; toY: number } => {
    if (Math.abs(toX) > 78 || Math.abs(toZ) > 95) return { ok: false, toY: fromY };
    const dist = Math.hypot(toX - fromX, toZ - fromZ);
    const steps = Math.max(5, Math.ceil(dist / 0.32));
    let lastY = fromY;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = fromX + (toX - fromX) * t;
      const z = fromZ + (toZ - fromZ) * t;
      const fy = meshCollision.getFloorHeightAt(x, z, lastY, 0.72);
      if (fy <= -1.9) return { ok: false, toY: fy };
      if (Math.abs(fy - lastY) > 0.72) return { ok: false, toY: fy };
      const ceil = meshCollision.getCeilingHeightAt(x, z, fy);
      if (ceil - fy < 1.65) return { ok: false, toY: fy };
      if (meshCollision.collidesCylinder(x, fy, z, 0.36, 1.72, 0.68)) {
        return { ok: false, toY: fy };
      }
      lastY = fy;
    }
    if (Math.abs(lastY - fromY) > 2.2) return { ok: false, toY: lastY };

    // Verify reverse direction so bots never take a one-way cliff drop or merge overpass/underpass
    let revY = lastY;
    for (let i = steps - 1; i >= 0; i--) {
      const t = i / steps;
      const x = fromX + (toX - fromX) * t;
      const z = fromZ + (toZ - fromZ) * t;
      const fy = meshCollision.getFloorHeightAt(x, z, revY, 0.72);
      if (Math.abs(fy - revY) > 0.72) return { ok: false, toY: lastY };
      revY = fy;
    }
    if (Math.abs(revY - fromY) > 0.65) return { ok: false, toY: lastY };

    const yCheck = Math.max(fromY, lastY);
    if (meshCollision.isSegmentBlocked(fromX, yCheck + 1.05, fromZ, toX, yCheck + 1.05, toZ)) {
      return { ok: false, toY: lastY };
    }
    return { ok: true, toY: lastY };
  };

  interface RawNavNode {
    id: number;
    pos: THREE.Vector3;
    neighbors: number[];
  }
  const rawNodes: RawNavNode[] = [];
  const xzBuckets = new Map<string, number[]>();
  const findOrCreateNode = (x: number, y: number, z: number): { id: number; created: boolean } => {
    const k = `${Math.round(x / step)},${Math.round(z / step)}`;
    const bucket = xzBuckets.get(k) || [];
    for (let i = 0; i < bucket.length; i++) {
      const id = bucket[i];
      if (Math.abs(rawNodes[id].pos.y - y) < 1.5) {
        return { id, created: false };
      }
    }
    const id = rawNodes.length;
    rawNodes.push({ id, pos: new THREE.Vector3(x, y, z), neighbors: [] });
    bucket.push(id);
    xzBuckets.set(k, bucket);
    return { id, created: true };
  };

  const queue: number[] = [];
  const seedPoints = [
    ctSpawns[0],
    tSpawns[0],
    bombsiteA.center,
    bombsiteB.center,
    d2Pt(-4.0, 0.0, -4.0),   // Mid
    d2Pt(36.0, 3.0, 0.0),    // Long A
    d2Pt(44.0, 5.5, -39.0),  // A Ramp
    d2Pt(14.5, 4.0, -15.0),  // Short A / Catwalk
    d2Pt(-38.0, 4.0, 8.0),   // Upper Tunnels
    d2Pt(-18.0, 1.0, 0.0),   // Lower Tunnels
  ];

  seedPoints.forEach((sp) => {
    const gx = Math.round(sp.x / step) * step;
    const gz = Math.round(sp.z / step) * step;
    const gy = meshCollision.getFloorHeightAt(gx, gz, sp.y, 0.74);
    if (gy > -1.9 && !meshCollision.collidesCylinder(gx, gy, gz, 0.36, 1.72, 0.68)) {
      const created = findOrCreateNode(gx, gy, gz);
      if (created.created) {
        queue.push(created.id);
      }
    }
  });

  const dirs = [
    [step, 0],
    [-step, 0],
    [0, step],
    [0, -step],
    [step, step],
    [-step, step],
    [step, -step],
    [-step, -step],
  ];

  while (queue.length > 0 && rawNodes.length < 4000) {
    const currId = queue.shift()!;
    const currNode = rawNodes[currId];

    for (let d = 0; d < dirs.length; d++) {
      const nx = currNode.pos.x + dirs[d][0];
      const nz = currNode.pos.z + dirs[d][1];
      const res = canStep(currNode.pos.x, currNode.pos.y, currNode.pos.z, nx, nz);
      if (!res.ok) continue;

      const nbr = findOrCreateNode(nx, res.toY, nz);
      if (nbr.created) {
        queue.push(nbr.id);
      }
      if (!currNode.neighbors.includes(nbr.id)) {
        currNode.neighbors.push(nbr.id);
      }
      if (!rawNodes[nbr.id].neighbors.includes(currId)) {
        rawNodes[nbr.id].neighbors.push(currId);
      }
    }
  }

  // Label semantic tactical zones and hold spots across all Dust2 lanes
  const navNodes: NavNode[] = rawNodes.map((n) => {
    const { x, y, z } = n.pos;
    const distA = Math.hypot(x - bombsiteA.center.x, z - bombsiteA.center.z);
    const distB = Math.hypot(x - bombsiteB.center.x, z - bombsiteB.center.z);
    const distCT = Math.hypot(x - ctSpawns[0].x, z - ctSpawns[0].z);
    const distT = Math.hypot(x - tSpawns[0].x, z - tSpawns[0].z);

    let zone: NavNode['zone'] = 'MID';
    let name = 'Mid';

    if (distA <= 16 && y >= 6.8) {
      zone = 'A';
      name = distA <= 8.5 ? 'Bombsite A' : 'A Site Platform';
    } else if (x >= 55 && z <= -34 && z >= -62) {
      zone = 'A';
      name = 'A Ramp';
    } else if (x >= 26 && z > -38 && z <= 44) {
      zone = 'A';
      if (y < 3.6 && x >= 56) name = 'Long A Pit';
      else if (z >= 18) name = 'A Long Doors';
      else name = 'Long A';
    } else if (x >= 8 && x <= 32 && z >= -36 && z <= 6 && y >= 4.2) {
      zone = 'A';
      name = 'Short A / Catwalk';
    } else if (distB <= 16) {
      zone = 'B';
      name = distB <= 8.5 ? 'Bombsite B' : 'B Site';
    } else if (x <= -38 && z > -24 && z <= 32) {
      zone = 'B';
      name = 'Upper Tunnels';
    } else if (x <= -28 && z > 32 && z < 56) {
      zone = 'T';
      name = 'Outside Tunnels';
    } else if (x >= -36 && x <= -16 && z <= -22 && z >= -48) {
      zone = 'B';
      name = 'B Doors';
    } else if (x >= -38 && x <= -12 && z >= -10 && z <= 6 && y < 5.0) {
      zone = 'MID';
      name = 'Lower Tunnels';
    } else if (x >= 10 && x <= 54 && z <= -32 && z >= -48 && y < 4.5) {
      zone = 'CT';
      name = 'CT Ramp A';
    } else if (distCT <= 18 && y < 2.5) {
      zone = 'CT';
      name = z > -32 ? 'CT Mid' : 'CT Spawn';
    } else if (z >= 56 || distT <= 18) {
      zone = 'T';
      name = 'T Spawn';
    } else if (x >= -14 && x <= 14 && z <= -12 && z >= -26) {
      zone = 'MID';
      name = 'Mid Doors';
    } else if (z >= 18 && x >= -14 && x <= 26) {
      zone = 'MID';
      name = 'Top Mid';
    }

    const isHoldSpot =
      n.neighbors.length <= 3 ||
      name === 'Bombsite A' ||
      name === 'Bombsite B' ||
      name === 'A Ramp' ||
      name === 'Long A Pit' ||
      name === 'Short A / Catwalk' ||
      name === 'Upper Tunnels' ||
      name === 'Lower Tunnels' ||
      name === 'B Doors' ||
      name === 'Mid Doors' ||
      name === 'CT Mid';

    return {
      id: n.id,
      pos: n.pos,
      neighbors: n.neighbors,
      zone,
      name,
      isHoldSpot,
    };
  });

  const skyColor = 0x82b2e4;
  const fogColor = 0xd8caa8;
  const fogDensity = 0.0008;

  return {
    group,
    colliders: [],
    occluders,
    ctSpawns,
    tSpawns,
    waypoints: navNodes.map((n) => n.pos),
    navNodes,
    bombsiteA,
    bombsiteB,
    minimapWalls,
    skyColor,
    fogColor,
    fogDensity,
    ctSpawnYaw: Math.PI,
    tSpawnYaw: 0,
    envMap: sky.envMap,
    meshCollision,
    getFloorHeightAt: (x: number, z: number, currentY?: number) =>
      meshCollision.getFloorHeightAt(x, z, currentY, 0.74),
    getCeilingHeightAt: (x: number, z: number, feetY: number) =>
      meshCollision.getCeilingHeightAt(x, z, feetY),
    raycastWall: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) =>
      meshCollision.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, maxDist),
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export async function buildMapAsync(_mapId?: MapId | string, maxAnisotropy = 4): Promise<BuiltMap> {
  // de_dust2 is the exclusive, definitive map for Strike 1.6 Mobile
  return buildDust2ClassicAsync(maxAnisotropy);
}

