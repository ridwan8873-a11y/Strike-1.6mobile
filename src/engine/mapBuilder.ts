import * as THREE from 'three';
import type { MapId } from '../types/game';
import { applyChristmasDecorations } from './christmasDecor';
import { createMapTexture } from './proceduralTextures';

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
  getFloorHeightAt: (x: number, z: number, currentY?: number) => number;
  dispose: () => void;
}

function createSiteDecalTexture(letter: 'A' | 'B', color = 'rgba(239, 68, 68, 0.92)'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(20, 14, 12, 0.25)';
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([18, 12]);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = color;
  ctx.font = 'bold 124px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 128, 134);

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

  const registerTexture = (t: THREE.CanvasTexture) => {
    textures.push(t);
    return t;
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

  let skyColor = 0x72b6ea;
  let fogColor = 0xdbeafe;
  let fogDensity = 0.0055;
  let ctSpawnYaw: number | undefined;
  let tSpawnYaw: number | undefined;
  let ctSpawns: THREE.Vector3[] = [];
  let tSpawns: THREE.Vector3[] = [];
  let waypoints: THREE.Vector3[] = [];
  let navNodes: NavNode[] = [];
  let bombsiteA: BombSiteZone = { id: 'A', center: new THREE.Vector3(), radius: 4.5 };
  let bombsiteB: BombSiteZone = { id: 'B', center: new THREE.Vector3(), radius: 4.5 };

  if (mapId === 'sandstorm') {
    skyColor = 0x7cb9e8; // Classic CS 1.6 Dust2 dry desert daylight sky
    fogColor = 0xdac8a6; // Warm sandstone haze
    fogDensity = 0.0036;

    const floorTex = registerTexture(createMapTexture('dust16_floor', 36, 36, maxAnisotropy));
    const wallTex = registerTexture(createMapTexture('dust16_sandstone', 3.5, 1.5, maxAnisotropy));
    const tallWallTex = registerTexture(createMapTexture('dust16_sandstone', 12, 2.2, maxAnisotropy));
    const trimTex = registerTexture(createMapTexture('dust16_trim', 5, 1, maxAnisotropy));
    const tunnelWallTex = registerTexture(createMapTexture('dust16_tunnel_wall', 3.5, 1.5, maxAnisotropy));
    const tunnelFloorTex = registerTexture(createMapTexture('dust16_tunnel_floor', 6, 6, maxAnisotropy));
    const crateTex = registerTexture(createMapTexture('dust16_crate', 1, 1, maxAnisotropy));
    const woodDoorTex = registerTexture(createMapTexture('dust16_wood_door', 1, 1.2, maxAnisotropy));

    // Matte GoldSrc-inspired surface materials (no glossy futuristic plastics)
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.94, metalness: 0.02 });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92, metalness: 0.02 });
    const tallWallMat = new THREE.MeshStandardMaterial({ map: tallWallTex, roughness: 0.93, metalness: 0.02 });
    const trimMat = new THREE.MeshStandardMaterial({ map: trimTex, roughness: 0.9, metalness: 0.03 });
    const tunnelWallMat = new THREE.MeshStandardMaterial({ map: tunnelWallTex, roughness: 0.94, metalness: 0.02 });
    const tunnelFloorMat = new THREE.MeshStandardMaterial({ map: tunnelFloorTex, roughness: 0.94, metalness: 0.02 });
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.88, metalness: 0.04 });
    const woodDoorMat = new THREE.MeshStandardMaterial({ map: woodDoorTex, roughness: 0.86, metalness: 0.06 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b321c, roughness: 0.9, metalness: 0.05 });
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
      darkWoodMat,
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
    addBox(2.2, 2.0, 2.2, -14, 1.8, 43, crateMat, true, '#8f6338');
    addBox(2.2, 2.0, 2.2, 14, 1.8, 43, crateMat, true, '#8f6338');
    addBox(2.0, 2.0, 2.0, 16.5, 1.8, 43, crateMat, true, '#8f6338');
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
    addBox(2.2, 2.0, 2.2, -47, 1.6, -46, crateMat, true, '#8f6338');

    // Classic Bombsite B crate stacks, Car & Closet cover
    addBox(2.6, 2.2, 2.6, -33, 0.8, -27, crateMat, true, '#8f6338');
    addBox(2.0, 2.0, 2.0, -33, 3.0, -27, crateMat, true, '#8f6338');
    addBox(2.4, 2.0, 2.4, -41, 0.8, -25, crateMat, true, '#8f6338');
    addBox(3.2, 1.7, 5.2, -49, 0.8, -16, darkWoodMat, true, '#4b321c'); // B Car / Container cover
    addBox(2.4, 2.2, 2.4, -27, 0.8, -44, crateMat, true, '#8f6338'); // B Closet crates

    bombsiteB = { id: 'B', center: new THREE.Vector3(-36, 0.8, -18), radius: 5.8 };
    addSiteMarker('B', -36, 0.8, -18, 'rgba(239, 68, 68, 0.94)');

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
    addBox(2.2, 2.0, 2.2, -5.5, 0, -23, crateMat, true, '#8f6338');
    addBox(1.8, 1.8, 1.8, -5.5, 2.0, -23, crateMat, true, '#8f6338');
    addBox(2.0, 1.9, 2.0, 3.8, 0, -20, crateMat, true, '#8f6338');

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
    addBox(2.4, 2.1, 2.4, 22, 0, 3, crateMat, true, '#8f6338');
    addBox(2.2, 2.0, 2.2, 31, 0, -5, crateMat, true, '#8f6338');
    addBox(3.0, 1.8, 5.4, 48, 0, -10, darkWoodMat, true, '#4b321c'); // A Car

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
    addBox(2.4, 2.2, 2.4, 32, 1.5, -35, crateMat, true, '#8f6338');
    addBox(2.0, 2.0, 2.0, 32, 3.7, -35, crateMat, true, '#8f6338');
    addBox(2.4, 2.2, 2.4, 40, 1.5, -37, crateMat, true, '#8f6338');
    addBox(2.2, 2.0, 2.2, 27, 1.5, -41, crateMat, true, '#8f6338');
    addBox(2.2, 2.0, 2.2, 49, 1.5, -45, crateMat, true, '#8f6338'); // Goose corner crate

    bombsiteA = { id: 'A', center: new THREE.Vector3(36, 1.5, -35), radius: 5.8 };
    addSiteMarker('A', 36, 1.5, -35, 'rgba(239, 68, 68, 0.94)');

    // --- CT SPAWN & CLASSIC CT OVERPASS ARCHWAY (North, z: -52..-36) ---
    addBox(4.0, 7.2, 2.4, -19, 0, -36, wallMat, true, '#cbb086');
    addBox(4.0, 7.2, 2.4, 12, 0, -36, wallMat, true, '#cbb086');
    addArchway('z', -3.5, 0, -36, 27, 2.4, 4.4, wallMat);
    // CT Spawn Wooden Crates & North Colonnade
    addBox(2.4, 2.2, 2.4, 10, 0, -47, crateMat, true, '#8f6338');
    addBox(2.2, 2.0, 2.2, -14, 0, -46, crateMat, true, '#8f6338');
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
    skyColor = 0x67b8f4;
    fogColor = 0xe5d4b7;
    fogDensity = 0.0034;
    tSpawnYaw = Math.PI / 2; // T Spawn on East facing West (-X)
    ctSpawnYaw = -Math.PI * 0.35; // CT Spawn on South-West facing East-North-East toward Jungle & A

    const floorTex = registerTexture(createMapTexture('mirage_cobble', 34, 34, maxAnisotropy));
    const tileTex = registerTexture(createMapTexture('mirage_tile', 18, 18, maxAnisotropy));
    const marketTileTex = registerTexture(createMapTexture('mirage_market_tile', 6, 6, maxAnisotropy));
    const wallTex = registerTexture(createMapTexture('mirage_stucco', 3.5, 1.8, maxAnisotropy));
    const tallWallTex = registerTexture(createMapTexture('mirage_stucco', 12, 2.4, maxAnisotropy));
    const trimTex = registerTexture(createMapTexture('terracotta_trim', 6, 1, maxAnisotropy));
    const crateTex = registerTexture(createMapTexture('crate', 1, 1, maxAnisotropy));
    const blueCrateTex = registerTexture(createMapTexture('blue_crate', 1, 1, maxAnisotropy));
    const woodDoorTex = registerTexture(createMapTexture('mirage_wood_door', 1, 1.2, maxAnisotropy));
    const carpetTex = registerTexture(createMapTexture('mirage_carpet', 3, 6, maxAnisotropy));
    const redAwningTex = registerTexture(createMapTexture('awning_red', 3, 1, maxAnisotropy));
    const cobaltAwningTex = registerTexture(createMapTexture('awning_cobalt', 3, 1, maxAnisotropy));

    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.88, metalness: 0.02 });
    const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.84, metalness: 0.03 });
    const marketMat = new THREE.MeshStandardMaterial({ map: marketTileTex, roughness: 0.78, metalness: 0.04 });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, metalness: 0.03 });
    const tallWallMat = new THREE.MeshStandardMaterial({ map: tallWallTex, roughness: 0.86, metalness: 0.03 });
    const trimMat = new THREE.MeshStandardMaterial({ map: trimTex, roughness: 0.76, metalness: 0.05 });
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.76, metalness: 0.06 });
    const blueCrateMat = new THREE.MeshStandardMaterial({ map: blueCrateTex, roughness: 0.52, metalness: 0.3 });
    const woodDoorMat = new THREE.MeshStandardMaterial({ map: woodDoorTex, roughness: 0.82, metalness: 0.06 });
    const carpetMat = new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.9, metalness: 0.02 });
    const redAwningMat = new THREE.MeshStandardMaterial({ map: redAwningTex, roughness: 0.85, side: THREE.DoubleSide });
    const cobaltAwningMat = new THREE.MeshStandardMaterial({ map: cobaltAwningTex, roughness: 0.85, side: THREE.DoubleSide });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f8545, roughness: 0.82 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.9 });
    const potMat = new THREE.MeshStandardMaterial({ color: 0xb45a3a, roughness: 0.82 });

    materials.push(
      floorMat,
      tileMat,
      marketMat,
      wallMat,
      tallWallMat,
      trimMat,
      crateMat,
      blueCrateMat,
      woodDoorMat,
      carpetMat,
      redAwningMat,
      cobaltAwningMat,
      foliageMat,
      trunkMat,
      potMat
    );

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

    // Sub-ground safety floor + y = 0 slabs split cleanly around Underpass trench (x: -10..-2, z: -32..-6)
    addWalkablePlatform(260, 1.0, 260, 0, -1.9, 0, floorMat);
    addWalkablePlatform(48, 1.9, 108, -34, 0, 0, floorMat); // West ground (x: -58..-10)
    addWalkablePlatform(60, 1.9, 108, 28, 0, 0, floorMat); // East ground (x: -2..+58)
    addWalkablePlatform(8, 1.9, 22, -6, 0, -43, floorMat); // North center strip (z: -54..-32)
    addWalkablePlatform(8, 1.9, 60, -6, 0, 24, floorMat); // South center strip (z: -6..+54)

    // Outer courtyard apron outside perimeter walls
    addBox(320, 0.4, 96, 0, -0.4, -104, floorMat, false);
    addBox(320, 0.4, 96, 0, -0.4, 104, floorMat, false);
    addBox(96, 0.4, 116, -108, -0.4, 0, floorMat, false);
    addBox(96, 0.4, 116, 108, -0.4, 0, floorMat, false);

    // Outer Grand Mirage Perimeter (116m x 108m arena)
    addBox(118, 10.6, 2.4, 0, -1.6, -54, tallWallMat, true, '#dfcaa7');
    addBox(118, 0.7, 2.7, 0, 8.9, -54, trimMat, false);
    addBox(118, 10.6, 2.4, 0, -1.6, 54, tallWallMat, true, '#dfcaa7');
    addBox(118, 0.7, 2.7, 0, 8.9, 54, trimMat, false);
    addBox(2.4, 10.6, 110, -58, -1.6, 0, tallWallMat, true, '#dfcaa7');
    addBox(2.7, 0.7, 110, -58, 8.9, 0, trimMat, false);
    addBox(2.4, 10.6, 110, 58, -1.6, 0, tallWallMat, true, '#dfcaa7');
    addBox(2.7, 0.7, 110, 58, 8.9, 0, trimMat, false);

    // Distant Moroccan minarets, domes & upper-story facades
    const skylineMat = new THREE.MeshStandardMaterial({ color: 0xd9ba8c, roughness: 0.9 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xa44a34, roughness: 0.7 });
    materials.push(skylineMat, domeMat);
    addBox(26, 22, 18, -74, 0, -64, skylineMat, false);
    addBox(12, 6, 12, -74, 22, -64, domeMat, false);
    addBox(30, 26, 20, 72, 0, -60, skylineMat, false);
    addBox(14, 7, 14, 72, 26, -60, trimMat, false);
    addBox(24, 18, 20, 74, 0, 62, skylineMat, false);
    addBox(22, 20, 18, -72, 0, 60, skylineMat, false);

    // =========================================================================
    // 1. TERRORIST SPAWN (EAST SIDE: x: +36..+56, z: -20..+24, facing West)
    // =========================================================================
    addBox(5.5, 0.25, 16, 52, 5.4, -10, redAwningMat, false);
    addBox(5.5, 0.25, 16, 52, 5.4, 10, cobaltAwningMat, false);
    addBox(4.2, 0.25, 12, 36, 5.2, -4, redAwningMat, false); // Top Mid exit awning
    addBox(2.6, 2.1, 2.6, 42, 0, -11, crateMat, true, '#9a6b3e');
    addBox(2.6, 2.1, 2.6, 42, 0, 11, crateMat, true, '#9a6b3e');
    addBox(3.4, 3.8, 0.35, 56.7, 0, -14, woodDoorMat, false);
    addBox(3.4, 3.8, 0.35, 56.7, 0, 14, woodDoorMat, false);

    // Top Mid Arch Wall (x = +35) separating T Spawn from Mid/A/B lanes
    addBox(2.0, 7.2, 14, 35, 0, -17, wallMat, true, '#dfcaa7'); // North of Top Mid Arch (z: -24..-10)
    addBox(2.0, 7.2, 12, 35, 0, 8, wallMat, true, '#dfcaa7'); // South of Top Mid Arch (z: +2..+14)
    addArchway('x', 35, 0, -4, 12, 2.0, 4.6, wallMat); // Wide Top Mid Archway (z: -10..+2)

    // =========================================================================
    // 2. EAST-WEST DIVIDERS (Separating Mid from A-Site South & B-Apps North)
    // =========================================================================
    // South Divider Wall (z = +12, x: +12..+35): separates Top Mid from A Ramp
    addBox(23, 7.2, 2.2, 23.5, 0, 12, tallWallMat, true, '#dfcaa7');
    addBox(23, 0.6, 2.5, 23.5, 7.1, 12, trimMat, false);

    // North Divider Wall (z = -24, x: +8..+35): separates Catwalk/Mid from T Alley & B Apps
    addBox(27, 7.2, 2.2, 21.5, 0, -24, tallWallMat, true, '#dfcaa7');
    addBox(27, 0.6, 2.5, 21.5, 7.1, -24, trimMat, false);

    // =========================================================================
    // 3. UNDERPASS (x: -10..-2, z: -32..-6, y = -1.5m) beneath Catwalk
    // =========================================================================
    addWalkablePlatform(8, 0.5, 12, -6, -1.5, -18, tileMat);
    addRamp(8, 6, -6, -9, 'z', -1.5, 0, tileMat); // South stairs up to Mid (z: -12..-6)
    addRamp(8, 8, -6, -28, 'z', 0, -1.5, tileMat); // North stairs up to T Alley (z: -32..-24)
    // Trench retaining walls (under Catwalk z: -22..-14 capped at y = 1.0m so Catwalk is unobstructed!)
    addBox(1.0, 2.8, 10, -10.5, -1.9, -27, wallMat, true, '#c4a67d');
    addBox(1.0, 2.8, 10, -1.5, -1.9, -27, wallMat, true, '#c4a67d');
    addBox(1.0, 2.9, 8, -10.5, -1.9, -18, wallMat, true, '#c4a67d');
    addBox(1.0, 2.9, 8, -1.5, -1.9, -18, wallMat, true, '#c4a67d');
    addBox(1.0, 2.8, 8, -10.5, -1.9, -10, wallMat, true, '#c4a67d');
    addBox(1.0, 2.8, 8, -1.5, -1.9, -10, wallMat, true, '#c4a67d');
    const underpassLight = new THREE.PointLight(0xffb454, 2.4, 18, 1.6);
    underpassLight.position.set(-6, 0.4, -18);
    group.add(underpassLight);

    // =========================================================================
    // 4. GRAND MID (East-West), CATWALK & B SHORT (North of Mid)
    // =========================================================================
    addBox(2.6, 2.2, 2.6, 18, 0, -2, crateMat, true, '#9a6b3e'); // Top Mid boxes
    addBox(2.0, 2.0, 2.0, 18, 2.2, -2, blueCrateMat, true, '#25547a');
    addBox(1.4, 1.5, 5.5, 22, 0, 5.5, trimMat, true, '#b45a3a'); // Top Mid crouch cover
    addBox(2.4, 1.9, 3.4, 3, 0, -5, crateMat, true, '#9a6b3e'); // Mid Cart
    addBox(1.8, 1.6, 1.8, 3, 0, -7.8, woodDoorMat, true, '#5e3c23');

    // Catwalk & B Short (z: -22..-14, x: -28..+10, y = 1.2m) bridging over Underpass!
    addRamp(8, 8, 6, -18, 'x', 1.2, 0, floorMat); // Mid -> Catwalk East stairs (x: +2..+10)
    addWalkablePlatform(14, 0.35, 8, -5, 1.2, -18, tileMat); // Bridge deck over Underpass (x: -12..+2)
    colliders.push({ minX: -12, maxX: 2, minY: 0.85, maxY: 1.2, minZ: -22, maxZ: -14 });
    minimapWalls.push({ x: -5, z: -18, w: 14, d: 8, color: '#a8967d' });

    addWalkablePlatform(10, 1.2, 8, -17, 1.2, -18, tileMat); // West Catwalk / B Short (x: -22..-12)
    addBox(10, 1.1, 8, -17, 0, -18, wallMat, true);
    addRamp(6, 8, -25, -18, 'x', 0, 1.2, tileMat); // B Short ramp down into Bombsite B (x: -28..-22)
    addBox(20, 0.9, 0.85, -8, 1.2, -14.4, trimMat, true, '#b45a3a'); // Mid-facing parapet (leaves Ladder x:-24..-18 clear)
    addBox(16, 4.4, 1.4, -14, 1.2, -22.5, wallMat, true, '#dfcaa7'); // North wall behind West Catwalk
    addArchway('x', -22, 1.2, -18, 8, 2.0, 3.6, wallMat); // B Short Arches

    // =========================================================================
    // 5. SNIPER'S NEST / CT WINDOW (West of Mid, x: -28..-16, z: -12..+4, y=1.6m)
    // =========================================================================
    addBox(12, 1.5, 16, -22, 0, -4, wallMat, true);
    addWalkablePlatform(12, 0.25, 16, -22, 1.6, -4, tileMat);
    addRamp(6, 10, -31, -2, 'x', 0, 1.6, tileMat); // Back stairs from CT/Market (x: -34..-28)
    // East Sniper Window wall overlooking Mid (x = -16.6)
    addBox(1.2, 4.4, 5, -16.6, 1.6, -9.5, wallMat, true, '#dfcaa7');
    addBox(1.2, 0.9, 6, -16.6, 1.6, -4, trimMat, true, '#b45a3a'); // Sniper Window sill
    addBox(1.2, 1.5, 6, -16.6, 4.5, -4, wallMat, false); // Window lintel
    addBox(1.2, 4.4, 5, -16.6, 1.6, 1.5, wallMat, true, '#dfcaa7');
    addBox(12, 0.6, 16, -22, 5.4, -4, wallMat, false); // Window room roof
    // Ladder Room / North Window link up/down to B Short (x: -24..-18, z: -16..-12)
    addRamp(6, 6, -21, -14, 'z', 1.2, 1.6, tileMat);
    addBox(4, 4.0, 1.2, -26, 1.6, -12, wallMat, true, '#dfcaa7');
    addBox(2, 4.0, 1.2, -17, 1.6, -12, wallMat, true, '#dfcaa7');

    // =========================================================================
    // 6. CONNECTOR, JUNGLE & A STAIRS (Mid <-> South Bombsite A)
    // =========================================================================
    // Connector enclosed corridor (x: +4..+12, z: -2..+14, slopes 0 -> 1.4m)
    addRamp(8, 16, 8, 6, 'z', 0, 1.4, tileMat);
    addBox(1.4, 5.6, 12, 3.6, 0, 6, wallMat, true, '#dfcaa7'); // West wall
    addBox(1.8, 7.2, 16, 12.4, 0, 6, tallWallMat, true, '#dfcaa7'); // East wall
    addArchway('z', 8, 0, -1.5, 8, 1.6, 4.4, wallMat);
    addArchway('z', 8, 1.4, 13.5, 8, 1.6, 3.8, wallMat);
    // South exit ramp from Connector top (y=1.4 at z=14) down into A Site (y=0 at z=21)
    addRamp(8, 7, 8, 17.5, 'z', 1.4, 0, tileMat);

    // Jungle elevated gallery (x: -22..-4, z: +12..+24, y = 1.4m) & Link to Window
    addBox(18, 1.3, 12, -13, 0, 18, wallMat, true);
    addWalkablePlatform(18, 0.25, 12, -13, 1.4, 18, tileMat);
    addRamp(8, 8, -20, 8, 'z', 1.55, 1.4, tileMat); // Window <-> Jungle walkway
    addBox(8, 1.35, 8, -20, 0, 8, wallMat, true);
    addBox(0.9, 0.95, 8, -16.4, 1.4, 8, trimMat, true, '#b45a3a');
    addRamp(6, 8, -25, 18, 'x', 0, 1.4, tileMat); // CT Spawn -> Jungle stairs
    addBox(12, 0.95, 1.0, -10, 1.4, 12.5, trimMat, true, '#b45a3a'); // Jungle North parapet
    addBox(2.4, 3.6, 1.8, -12, 1.4, 18, trimMat, true, '#b45a3a'); // Jungle cover pillar
    addBox(18, 0.55, 12, -13, 5.4, 18, wallMat, false); // Jungle roof

    // A Stairs connecting Jungle (x=-4, y=1.4) down East onto A Site (x=+4, y=0)
    addRamp(8, 10, 0, 19, 'x', 1.4, 0, tileMat);

    // =========================================================================
    // 7. A RAMP, PALACE, TICKET BOOTH & BOMBSITE A (South Quadrant)
    // =========================================================================
    // A Ramp & Tetris & Sandwich
    addBox(3.2, 2.2, 3.2, 18, 0, 29, crateMat, true, '#9a6b3e'); // Tetris
    addBox(2.1, 2.0, 2.1, 18, 2.2, 29, blueCrateMat, true, '#25547a');
    addBox(4.0, 2.6, 3.0, 13, 0, 21, wallMat, true, '#c9a675'); // Sandwich cover
    addBox(2.2, 5.8, 10, 26, 0, 17, wallMat, true, '#dfcaa7'); // A Ramp arch pier
    addArchway('x', 26, 0, 29, 14, 2.2, 5.0, wallMat); // A Ramp entrance arch

    // Palace 2nd-story carpeted hall along far South (x: +14..+48, z: +40..+52, y = 2.4m)
    addBox(34, 2.3, 12, 31, 0, 46, wallMat, true);
    addWalkablePlatform(34, 0.25, 12, 31, 2.4, 46, carpetMat);
    addRamp(14, 10, 46, 35, 'z', 0, 2.4, tileMat); // T-South stairs up into Palace (z: 30..40)
    addBox(32, 6.4, 1.8, 30, 0, 39.2, wallMat, true, '#c9a675'); // Palace North wall
    addBox(34, 0.65, 12.6, 31, 6.2, 46, wallMat, false); // Palace roof
    // Palace Balcony overhanging Bombsite A (x: +8..+14, z: +40..+51, y = 2.4m)
    addWalkablePlatform(6, 0.4, 11, 11, 2.4, 45.5, tileMat);
    addBox(0.8, 0.9, 6.5, 8.4, 2.4, 47.8, trimMat, true, '#b45a3a'); // Balcony rail (North side open to drop)
    addBox(3.6, 1.2, 3.8, 8.2, 0, 41.2, crateMat, true, '#9a6b3e'); // Scaffold step box
    addBox(4.5, 0.25, 11, 12, 5.8, 45.5, redAwningMat, false);
    const palaceLight = new THREE.PointLight(0xffb454, 2.2, 18, 1.6);
    palaceLight.position.set(30, 5.2, 46);
    group.add(palaceLight);

    // Bombsite A Cover: Triple Box, Default Box, Firebox & Ticket Booth
    addBox(2.8, 2.5, 2.8, 2, 0, 34, crateMat, true, '#9a6b3e'); // Triple Box
    addBox(2.2, 2.1, 2.2, 2, 2.5, 34, blueCrateMat, true, '#25547a');
    addBox(2.8, 2.3, 2.8, -3, 0, 44, crateMat, true, '#9a6b3e'); // Default Box
    addBox(2.6, 2.4, 2.6, 9, 0, 48, blueCrateMat, true, '#25547a'); // Firebox
    addBox(5.0, 4.2, 5.0, -21, 0, 44, trimMat, true, '#b45a3a'); // Ticket Booth
    addBox(2.0, 2.0, 2.0, -17.5, 0, 44, crateMat, true, '#9a6b3e'); // Ticket step box

    bombsiteA = { id: 'A', center: new THREE.Vector3(1, 0, 38), radius: 6.0 };
    addSiteMarker('A', 1, 0, 38, 'rgba(239, 68, 68, 0.94)');

    // =========================================================================
    // 8. B APARTMENTS, B VAN, MARKET & BOMBSITE B (North-West Quadrant)
    // =========================================================================
    // B Apartments 2nd-story hall along far North (x: -24..+16, z: -52..-38, y = 2.0m)
    addBox(40, 1.9, 14, -4, 0, -45, wallMat, true);
    addWalkablePlatform(40, 0.25, 14, -4, 2.0, -45, carpetMat);
    addRamp(10, 14, 21, -45, 'x', 2.0, 0, tileMat); // T Alley -> Apartments Ramp (x: +16..+26)
    // Apartments South wall (z = -38.2) with 2 windows overlooking Underpass/T Alley
    addBox(10, 6.0, 1.8, 11, 0, -38.2, wallMat, true, '#c9a675');
    addBox(5, 2.95, 1.8, 3.5, 0, -38.2, wallMat, true, '#c9a675'); // Window 1 sill
    addBox(5, 1.6, 1.8, 3.5, 4.4, -38.2, wallMat, false);
    addBox(10, 6.0, 1.8, -4, 0, -38.2, wallMat, true, '#c9a675');
    addBox(5, 2.95, 1.8, -11.5, 0, -38.2, wallMat, true, '#c9a675'); // Window 2 sill
    addBox(5, 1.6, 1.8, -11.5, 4.4, -38.2, wallMat, false);
    addBox(10, 6.0, 1.8, -19, 0, -38.2, wallMat, true, '#c9a675');
    addBox(40, 0.65, 14.6, -4, 5.8, -45, wallMat, false); // Apartments roof
    // Apartments Balcony overhanging B Van & Bombsite B (x: -30..-24, z: -50..-38, y = 2.0m)
    addWalkablePlatform(6, 0.35, 12, -27, 2.0, -44, tileMat);
    addBox(0.8, 0.85, 6.5, -29.6, 2.0, -46.8, trimMat, true, '#b45a3a'); // Balcony rail (South open to Van)
    addBox(4.5, 0.25, 12, -26, 5.4, -44, cobaltAwningMat, false);
    const aptsLight = new THREE.PointLight(0xffb454, 2.2, 18, 1.6);
    aptsLight.position.set(-4, 4.8, -45);
    group.add(aptsLight);

    // Bombsite B: B Van, Center Pillar, Bench & Back Site Cover
    addBox(6.2, 2.2, 3.4, -34, 0, -35, blueCrateMat, true, '#25547a'); // B Van cargo
    addBox(2.4, 1.35, 3.0, -38.2, 0, -35, blueCrateMat, true, '#25547a'); // Van hood/cab
    addBox(1.8, 1.1, 1.8, -33, 0, -38.8, crateMat, true, '#9a6b3e'); // Van climb crate
    addBox(3.4, 5.6, 3.4, -41, 0, -29, wallMat, true, '#dfcaa7'); // Center B Pillar
    addBox(2.4, 2.2, 2.4, -41, 0, -25.4, crateMat, true, '#9a6b3e');
    addBox(4.4, 2.0, 2.6, -52, 0, -43, crateMat, true, '#9a6b3e'); // Bench cover
    addBox(2.4, 2.0, 2.4, -50, 0, -20, crateMat, true, '#9a6b3e'); // Back Site B / Jail box

    bombsiteB = { id: 'B', center: new THREE.Vector3(-42, 0, -32), radius: 5.8 };
    addSiteMarker('B', -42, 0, -32, 'rgba(239, 68, 68, 0.94)');

    // Market / Kitchen enclosed shop directly South of Bombsite B (x: -54..-32, z: -12..+8)
    addWalkablePlatform(22, 0.1, 20, -43, 0.04, -2, marketMat);
    // Market North Wall (z = -12) with Market Window (x: -48..-43) & Market B-Door (x: -38..-33)
    addBox(6, 5.2, 1.8, -51, 0, -12, wallMat, true, '#dfcaa7');
    addBox(5, 0.9, 1.8, -45.5, 0, -12, trimMat, true, '#b45a3a'); // Market Window sill
    addBox(5, 1.6, 1.8, -45.5, 3.6, -12, wallMat, false);
    addBox(4, 5.2, 1.8, -41, 0, -12, wallMat, true, '#dfcaa7');
    addArchway('z', -35.5, 0, -12, 5.2, 1.8, 3.6, wallMat); // Market Door to Site B
    addBox(1.6, 0.55, 1.6, -45.5, 0, -13.8, crateMat, true, '#9a6b3e'); // Window jump box
    // Market East Wall (x = -32) separating Market from Window Stairs
    addBox(1.8, 5.2, 20, -32, 0, -2, wallMat, true, '#dfcaa7');
    // Market South Wall (z = +8) with Market CT-Doorway (x: -47..-41)
    addBox(7, 5.2, 1.8, -50.5, 0, 8, wallMat, true, '#dfcaa7');
    addBox(9, 5.2, 1.8, -36.5, 0, 8, wallMat, true, '#dfcaa7');
    addArchway('z', -44, 0, 8, 6.2, 1.8, 3.6, wallMat);
    addBox(4.2, 1.8, 2.2, -43, 0, -2, crateMat, true, '#9a6b3e'); // Market interior counter
    addBox(22.6, 0.55, 20.6, -43, 5.2, -2, wallMat, false); // Market roof
    addBox(4.2, 0.25, 10, -44, 4.8, 9.5, cobaltAwningMat, false);

    // =========================================================================
    // 9. COUNTER-TERRORIST SPAWN (SOUTH-WEST: x: -54..-26, z: +24..+50)
    // =========================================================================
    addBox(2.4, 2.0, 2.4, -49, 0, 36, crateMat, true, '#9a6b3e');
    addBox(2.4, 2.0, 2.4, -36, 0, 48, blueCrateMat, true, '#25547a');
    addBox(4.2, 0.25, 10, -51, 5.2, 34, cobaltAwningMat, false);

    // --- 10. OPTIMIZED INSTANCED PALMS & CLAY POTS ---
    const palmSpots: [number, number][] = [
      [-64, -44],
      [64, -42],
      [64, 44],
      [-64, 42],
      [48, -22],
      [48, 22],
      [14, -4],
      [-34, 20],
      [28, 30],
      [-51, 47],
    ];
    const trunkGeo = new THREE.BoxGeometry(0.9, 8.8, 0.9);
    const frondLowerGeo = new THREE.BoxGeometry(5.0, 1.3, 5.0);
    const frondUpperGeo = new THREE.BoxGeometry(3.2, 1.1, 3.2);
    geometries.push(trunkGeo, frondLowerGeo, frondUpperGeo);

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmSpots.length);
    const frondLowerInst = new THREE.InstancedMesh(frondLowerGeo, foliageMat, palmSpots.length);
    const frondUpperInst = new THREE.InstancedMesh(frondUpperGeo, foliageMat, palmSpots.length);
    trunkInst.castShadow = true;
    frondLowerInst.castShadow = true;
    const dummy = new THREE.Object3D();
    palmSpots.forEach(([px, pz], idx) => {
      dummy.position.set(px, 4.4, pz);
      dummy.rotation.set(0, idx * 0.4, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(px, 9.0, pz);
      dummy.rotation.set(0, idx * 0.65, 0);
      dummy.updateMatrix();
      frondLowerInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(px, 10.1, pz);
      dummy.rotation.set(0, idx * 0.65 + 0.78, 0);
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
      [50, 0, -14],
      [50, 0, 14],
      [27, 0, -7],
      [27, 0, 7],
      [18, 2.4, 49],
      [-18, 2.0, -49],
      [-51, 0, 26],
      [-26, 0, 49],
    ];
    const potGeo = new THREE.CylinderGeometry(0.45, 0.34, 0.95, 7);
    geometries.push(potGeo);
    const potInst = new THREE.InstancedMesh(potGeo, potMat, potSpots.length);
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

    ctSpawns = [
      new THREE.Vector3(-40, 0, 34),
      new THREE.Vector3(-45, 0, 38),
      new THREE.Vector3(-36, 0, 38),
      new THREE.Vector3(-44, 0, 29),
      new THREE.Vector3(-35, 0, 29),
    ];
    tSpawns = [
      new THREE.Vector3(46, 0, -2),
      new THREE.Vector3(46, 0, 5),
      new THREE.Vector3(46, 0, -9),
      new THREE.Vector3(50, 0, 2),
      new THREE.Vector3(50, 0, -6),
    ];

    navNodes = [
      { id: 0, name: 'T Spawn', pos: new THREE.Vector3(46, 0, -2), neighbors: [1, 2, 12], zone: 'T' },
      { id: 1, name: 'Top Mid', pos: new THREE.Vector3(24, 0, -4), neighbors: [0, 3, 4], zone: 'MID' },
      { id: 2, name: 'T Ramp A', pos: new THREE.Vector3(36, 0, 26), neighbors: [0, 5, 6], zone: 'T' },
      { id: 3, name: 'Mid Tengah', pos: new THREE.Vector3(5, 0, -4), neighbors: [1, 4, 7, 14], zone: 'MID', isHoldSpot: true },
      { id: 4, name: 'Mid Cart', pos: new THREE.Vector3(-4, 0, -5), neighbors: [1, 3, 14, 15], zone: 'MID' },
      { id: 5, name: 'A Ramp', pos: new THREE.Vector3(20, 0, 32), neighbors: [2, 9], zone: 'A', isHoldSpot: true },
      { id: 6, name: 'Palace', pos: new THREE.Vector3(28, 2.4, 46), neighbors: [2, 9], zone: 'A', isHoldSpot: true },
      { id: 7, name: 'Connector', pos: new THREE.Vector3(8, 0.7, 6), neighbors: [3, 8, 9], zone: 'A', isHoldSpot: true },
      { id: 8, name: 'Jungle', pos: new THREE.Vector3(-13, 1.4, 18), neighbors: [7, 9, 10, 11], zone: 'A', isHoldSpot: true },
      { id: 9, name: 'Bombsite A', pos: new THREE.Vector3(1, 0, 38), neighbors: [5, 6, 7, 8, 11], zone: 'A', isHoldSpot: true },
      { id: 10, name: 'Window / Nest', pos: new THREE.Vector3(-22, 1.6, -4), neighbors: [4, 8, 11, 16], zone: 'CT', isHoldSpot: true },
      { id: 11, name: 'CT Spawn', pos: new THREE.Vector3(-40, 0, 34), neighbors: [8, 9, 10, 18], zone: 'CT' },
      { id: 12, name: 'T Apartments', pos: new THREE.Vector3(30, 0, -38), neighbors: [0, 13, 14], zone: 'T' },
      { id: 13, name: 'Apartments', pos: new THREE.Vector3(-4, 2.0, -45), neighbors: [12, 17], zone: 'B', isHoldSpot: true },
      { id: 14, name: 'Underpass', pos: new THREE.Vector3(-6, -1.5, -18), neighbors: [3, 4, 12], zone: 'MID', isHoldSpot: true },
      { id: 15, name: 'Catwalk', pos: new THREE.Vector3(-8, 1.2, -18), neighbors: [3, 4, 16], zone: 'MID', isHoldSpot: true },
      { id: 16, name: 'B Short', pos: new THREE.Vector3(-22, 1.2, -18), neighbors: [10, 15, 17], zone: 'B', isHoldSpot: true },
      { id: 17, name: 'Bombsite B', pos: new THREE.Vector3(-42, 0, -32), neighbors: [13, 16, 18, 19], zone: 'B', isHoldSpot: true },
      { id: 18, name: 'Market', pos: new THREE.Vector3(-42, 0, -2), neighbors: [11, 17, 19], zone: 'B', isHoldSpot: true },
      { id: 19, name: 'Back Site B', pos: new THREE.Vector3(-48, 0, -24), neighbors: [17, 18], zone: 'B', isHoldSpot: true },
    ];
    waypoints = navNodes.map((n) => n.pos);
  } else if (mapId === 'jade_ruins') {
    skyColor = 0x5c7f77; // Overcast misty CS 1.6 Aztec jungle sky
    fogColor = 0x5f7d74;
    fogDensity = 0.0068;

    const floorTex = registerTexture(createMapTexture('aztec_floor', 28, 28, maxAnisotropy));
    const stoneTex = registerTexture(createMapTexture('aztec_stone', 3, 1.5, maxAnisotropy));
    const tallStoneTex = registerTexture(createMapTexture('aztec_stone', 10, 2, maxAnisotropy));
    const vineTex = registerTexture(createMapTexture('aztec_moss_vine', 2, 2, maxAnisotropy));
    const reliefTex = registerTexture(createMapTexture('aztec_gold_relief', 3, 1, maxAnisotropy));
    const doorTex = registerTexture(createMapTexture('aztec_wood_door', 1, 1.2, maxAnisotropy));
    const bridgeTex = registerTexture(createMapTexture('aztec_bridge_wood', 1, 4, maxAnisotropy));
    const crateTex = registerTexture(createMapTexture('aztec_crate', 1, 1, maxAnisotropy));
    const foliageTex = registerTexture(createMapTexture('aztec_foliage', 2, 2, maxAnisotropy));
    const waterTex = registerTexture(createMapTexture('aztec_water', 16, 4, maxAnisotropy));

    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.03 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92, metalness: 0.02 });
    const tallStoneMat = new THREE.MeshStandardMaterial({ map: tallStoneTex, roughness: 0.93, metalness: 0.02 });
    const vineMat = new THREE.MeshStandardMaterial({ map: vineTex, roughness: 0.95, metalness: 0.0 });
    const reliefMat = new THREE.MeshStandardMaterial({ map: reliefTex, roughness: 0.78, metalness: 0.12 });
    const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.88, metalness: 0.06 });
    const bridgeWoodMat = new THREE.MeshStandardMaterial({ map: bridgeTex, roughness: 0.9, metalness: 0.03 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x7c6447, roughness: 0.94, metalness: 0.0 });
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.88, metalness: 0.04 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3928, roughness: 0.95, metalness: 0.0 });
    const foliageMat = new THREE.MeshStandardMaterial({ map: foliageTex, roughness: 0.88, metalness: 0.02 });
    const bushMat = new THREE.MeshStandardMaterial({ map: foliageTex, roughness: 0.92, metalness: 0.0 });
    const pyramidMat = new THREE.MeshStandardMaterial({ color: 0x424e42, roughness: 0.94, metalness: 0.02 });
    const torchEmberMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    const waterMat = new THREE.MeshStandardMaterial({
      map: waterTex,
      color: 0x20a49b,
      emissive: 0x083834,
      emissiveIntensity: 0.25,
      roughness: 0.24,
      metalness: 0.14,
      transparent: true,
      opacity: 0.82,
    });
    materials.push(
      floorMat,
      stoneMat,
      tallStoneMat,
      vineMat,
      reliefMat,
      doorMat,
      bridgeWoodMat,
      ropeMat,
      crateMat,
      trunkMat,
      foliageMat,
      bushMat,
      pyramidMat,
      torchEmberMat,
      waterMat
    );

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
    addBox(2.4, 2.2, 2.4, 34, 0, -22, crateMat, true, '#6d4e31');
    addBox(2.2, 2.1, 2.2, 35, 0, -38, crateMat, true, '#6d4e31');
    addBox(1.9, 1.9, 1.9, 35, 2.1, -38, crateMat, true, '#6d4e31');
    bombsiteA = { id: 'A', center: new THREE.Vector3(34, 0, -30), radius: 5.8 };
    addSiteMarker('A', 34, 0, -30, 'rgba(245, 158, 11, 0.95)');

    // BOMBSITE B (North-West Temple Courtyard + Raised Altar y = 0.8m)
    addWalkablePlatform(16, 0.8, 12, -36, 0.8, -36, floorMat); // x: -44..-28, z: -42..-30
    addRamp(8, 5, -36, -27.5, 'z', 0.8, 0, floorMat); // Front ramp up to B Altar (z: -30..-25)
    addBox(4, 0.8, 1.2, -42, 0, -30, stoneMat, true, '#556054');
    addBox(4, 0.8, 1.2, -30, 0, -30, stoneMat, true, '#556054');
    addBox(2.8, 6.6, 2.8, -48, 0, -29, stoneMat, true, '#556054');
    addBox(2.8, 6.6, 2.8, -24, 0, -28, stoneMat, true, '#556054');
    addBox(2.2, 2.0, 2.2, -31, 0.8, -38, crateMat, true, '#6d4e31');
    addBox(2.2, 2.0, 2.2, -41, 0.8, -34, crateMat, true, '#6d4e31');
    addBox(2.4, 2.2, 2.4, -22, 0, -42, crateMat, true, '#6d4e31');
    bombsiteB = { id: 'B', center: new THREE.Vector3(-36, 0.8, -36), radius: 5.8 };
    addSiteMarker('B', -36, 0.8, -36, 'rgba(245, 158, 11, 0.95)');

    // CT SPAWN Backdrop & Cover (North-Center, z: -50..-34)
    addBox(2.4, 5.4, 2.4, -8, 0, -48, stoneMat, true, '#556054');
    addBox(2.4, 5.4, 2.4, 8, 0, -48, stoneMat, true, '#556054');
    addBox(18.4, 1.2, 2.6, 0, 5.4, -48, reliefMat, false);
    addBox(2.2, 2.0, 2.2, -6, 0, -35, crateMat, true, '#6d4e31');
    addBox(2.2, 2.0, 2.2, 7, 0, -38, crateMat, true, '#6d4e31');

    // T SPAWN Backdrop & Cover (South-Center, z: 36..50)
    addBox(2.4, 5.4, 2.4, -10, 0, 48, stoneMat, true, '#556054');
    addBox(2.4, 5.4, 2.4, 10, 0, 48, stoneMat, true, '#556054');
    addBox(22.4, 1.2, 2.6, 0, 5.4, 48, reliefMat, false);
    addBox(2.2, 2.0, 2.2, -8, 0, 34, crateMat, true, '#6d4e31');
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
    const trunkGeo = new THREE.CylinderGeometry(0.26, 0.44, 1, 6);
    const canopyGeo = new THREE.ConeGeometry(2.5, 1.8, 6);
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

    // Low-poly jungle ferns & bushes along walls & riverbanks (1 draw call)
    const bushCoords: [number, number, number, number][] = [
      [-49, 0, -34, 1.1], [-48, 0, -14, 1.0], [-49, 0, 26, 1.2], [-37, 0, 48, 1.1],
      [-20, 0, 48, 0.9], [20, 0, 48, 1.0], [36, 0, 48, 1.1], [48, 0, 32, 1.2],
      [49, 0, -20, 1.0], [49, 0, -38, 1.1], [20, 0, -49, 1.0], [-20, 0, -49, 1.0],
      [-36, -2.0, -7, 0.9], [-20, -2.0, 6, 0.85], [16, -2.0, -6, 0.9], [34, -2.0, 6, 0.95],
      [48, -2.0, -6, 0.9], [-5, 0, 34, 0.85], [30, 0, 36, 1.0], [-30, 0, -14, 0.85],
    ];
    const bushGeo = new THREE.DodecahedronGeometry(1.1, 0);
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
  } else {
    // fy_iceworld (Vibrant Arctic Blue + Hazard Tactical Arena!)
    skyColor = 0x8cc9f5;
    fogColor = 0xc5e4fb;
    fogDensity = 0.0052;

    const floorTex = registerTexture(createMapTexture('ice_floor', 22, 22, maxAnisotropy));
    const iceTex = registerTexture(createMapTexture('ice_block', 1.5, 1.5, maxAnisotropy));
    const hazardTex = registerTexture(createMapTexture('hazard_stripe', 3, 1, maxAnisotropy));

    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.28, metalness: 0.12 });
    const iceMat = new THREE.MeshStandardMaterial({
      map: iceTex,
      roughness: 0.16,
      metalness: 0.12,
      emissive: 0x075985,
      emissiveIntensity: 0.22,
    });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.85, metalness: 0.02 });
    const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.65, metalness: 0.2 });
    const ctLaneMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5, metalness: 0.15 });
    const tLaneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, metalness: 0.15 });
    materials.push(floorMat, iceMat, snowCapMat, hazardMat, ctLaneMat, tLaneMat);

    const groundGeo = new THREE.PlaneGeometry(240, 240);
    geometries.push(groundGeo);
    const ground = new THREE.Mesh(groundGeo, floorMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);

    // Color-coded team spawn floor trims & center ring
    addBox(38, 0.04, 1.2, 0, 0, -17, ctLaneMat, false);
    addBox(38, 0.04, 1.2, 0, 0, 17, tLaneMat, false);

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

    // Center raised hazard buy-pedestal + spawn cover barriers
    addBox(3.4, 1.5, 3.4, 0, 0, 0, hazardMat, true, '#f59e0b');
    addBox(3.5, 0.2, 3.5, 0, 1.5, 0, snowCapMat, false);
    addBox(6, 1.4, 1.2, 0, 0, -15, hazardMat, true, '#f59e0b');
    addBox(6, 1.4, 1.2, 0, 0, 15, hazardMat, true, '#f59e0b');

    bombsiteA = { id: 'A', center: new THREE.Vector3(-17, 0, 0), radius: 4.5 };
    bombsiteB = { id: 'B', center: new THREE.Vector3(17, 0, 0), radius: 4.5 };
    addSiteMarker('A', -17, 0, 0, 'rgba(249, 115, 22, 0.94)');
    addSiteMarker('B', 17, 0, 0, 'rgba(14, 165, 233, 0.94)');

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
        const height = c.maxY - c.minY;
        if (
          height <= 3.2 &&
          c.minY < 3.5 &&
          currentY >= c.maxY - 0.24 &&
          x + 0.42 > c.minX &&
          x - 0.42 < c.maxX &&
          z + 0.42 > c.minZ &&
          z - 0.42 < c.maxZ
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
    getFloorHeightAt,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
