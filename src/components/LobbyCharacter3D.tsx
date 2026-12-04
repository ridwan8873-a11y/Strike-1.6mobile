import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWeaponModel } from '../engine/weaponModels';
import type { SkinWeaponId, TeamId, WeaponSkin } from '../types/game';

interface LobbyCharacter3DProps {
  team: TeamId;
  weaponId: SkinWeaponId;
  skin: WeaponSkin;
  snowEnabled?: boolean;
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

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTwilightSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#09111e');
  grad.addColorStop(0.32, '#132238');
  grad.addColorStop(0.5, '#253954');
  grad.addColorStop(0.62, '#644a3a');
  grad.addColorStop(0.72, '#9a5b32');
  grad.addColorStop(0.84, '#1b222c');
  grad.addColorStop(1.0, '#0b0f17');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle distant compound / industrial skyline silhouettes along horizon
  ctx.fillStyle = '#111824';
  const horizonY = h * 0.67;
  let x = 0;
  let seed = 17;
  while (x < w) {
    seed = (seed * 16807) % 2147483647;
    const bw = 22 + (seed % 46);
    seed = (seed * 16807) % 2147483647;
    const bh = 12 + (seed % 44);
    ctx.fillRect(x, horizonY - bh, bw, bh + 50);
    if (seed % 5 === 0) {
      // Distant warm window / floodlight speck
      ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.fillRect(x + 6, horizonY - bh + 6, 4, 3);
      ctx.fillStyle = '#111824';
    }
    x += bw + 4;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createHangarFloorTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1d2532';
  ctx.fillRect(0, 0, size, size);

  // Concrete aggregate noise
  for (let i = 0; i < 2400; i++) {
    const px = (i * 73) % size;
    const py = (i * 139) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Expansion slab seams
  ctx.strokeStyle = 'rgba(10, 15, 22, 0.72)';
  ctx.lineWidth = 3;
  for (let k = 0; k <= size; k += 128) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, k);
    ctx.lineTo(size, k);
    ctx.stroke();
  }

  // Subtle tactical yellow dashed staging lines
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 14]);
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = maxAniso;
  return tex;
}

function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  grad.addColorStop(0.55, 'rgba(226, 232, 240, 0.72)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHangarBackdrop(
  team: TeamId,
  maxAniso: number
): {
  group: THREE.Group;
  accentStripMat: THREE.MeshBasicMaterial;
  dustPoints: THREE.Points;
  dustGeo: THREE.BufferGeometry;
  snowPoints: THREE.Points;
  snowGeo: THREE.BufferGeometry;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  // 1. Panoramic twilight sky dome
  const skyTex = createTwilightSkyTexture();
  texs.push(skyTex);
  const skyGeo = new THREE.SphereGeometry(26, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  geos.push(skyGeo);
  mats.push(skyMat);
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Tactical concrete hangar deck floor
  const floorTex = createHangarFloorTexture(maxAniso);
  texs.push(floorTex);
  const floorGeo = new THREE.CircleGeometry(15, 48);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.78,
    metalness: 0.22,
  });
  geos.push(floorGeo);
  mats.push(floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -0.145;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // 3. Structural Hangar Bay Columns & Overhead Trusses (360-deg bay perimeter)
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1e2736,
    metalness: 0.68,
    roughness: 0.42,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    metalness: 0.25,
    roughness: 0.72,
  });
  const concreteBarrierMat = new THREE.MeshStandardMaterial({
    color: 0x6b6254,
    metalness: 0.08,
    roughness: 0.86,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x3b4836,
    metalness: 0.16,
    roughness: 0.74,
  });
  const crateStripeMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.2,
    roughness: 0.55,
  });
  const accentStripMat = new THREE.MeshBasicMaterial({
    color: team === 'CT' ? 0x38bdf8 : 0xf59e0b,
  });
  mats.push(steelMat, wallMat, concreteBarrierMat, crateMat, crateStripeMat, accentStripMat);

  const pillarGeo = new THREE.BoxGeometry(0.42, 6.2, 0.55);
  const crossBeamGeo = new THREE.BoxGeometry(3.8, 0.34, 0.38);
  const stripGeo = new THREE.BoxGeometry(0.1, 2.8, 0.08);
  const backPanelGeo = new THREE.BoxGeometry(3.4, 3.6, 0.24);
  geos.push(pillarGeo, crossBeamGeo, stripGeo, backPanelGeo);

  const bayRadius = 7.4;
  const numBays = 10;
  for (let i = 0; i < numBays; i++) {
    const angle = (i / numBays) * Math.PI * 2;
    const px = Math.sin(angle) * bayRadius;
    const pz = Math.cos(angle) * bayRadius;

    const pillar = new THREE.Mesh(pillarGeo, steelMat);
    pillar.position.set(px, 2.95, pz);
    pillar.rotation.y = angle;
    group.add(pillar);

    // Subtle vertical light strips on columns facing inward
    const strip = new THREE.Mesh(stripGeo, accentStripMat);
    strip.position.set(
      Math.sin(angle) * (bayRadius - 0.3),
      2.1,
      Math.cos(angle) * (bayRadius - 0.3)
    );
    strip.rotation.y = angle;
    group.add(strip);

    // Overhead gantry beam
    const beam = new THREE.Mesh(crossBeamGeo, steelMat);
    beam.position.set(
      Math.sin(angle + 0.31) * (bayRadius - 0.2),
      5.8,
      Math.cos(angle + 0.31) * (bayRadius - 0.2)
    );
    beam.rotation.y = angle + 0.31;
    group.add(beam);

    // Leave open hangar bay windows in the rear center (-Z) so the twilight horizon glows through
    const isRearArch = pz < -4.5 && Math.abs(px) < 4.5;
    if (!isRearArch && i % 2 === 0) {
      const panel = new THREE.Mesh(backPanelGeo, wallMat);
      panel.position.set(
        Math.sin(angle + 0.31) * (bayRadius + 0.35),
        1.65,
        Math.cos(angle + 0.31) * (bayRadius + 0.35)
      );
      panel.rotation.y = angle + 0.31;
      group.add(panel);
    }
  }

  // 4. Tactical Mid-ground Props (Military Supply Crates & Jersey Barriers on flanks)
  const crateGeo = new THREE.BoxGeometry(1.15, 0.92, 1.15);
  const crateBandGeo = new THREE.BoxGeometry(1.18, 0.14, 1.18);
  const barrierGeo = new THREE.BoxGeometry(2.1, 0.78, 0.48);
  geos.push(crateGeo, crateBandGeo, barrierGeo);

  const crateSpots: [number, number, number, number][] = [
    [-3.4, -0.14 + 0.46, -3.5, 0.28],
    [-4.3, -0.14 + 0.46, -2.5, -0.18],
    [-3.7, -0.14 + 1.38, -3.3, 0.08],
    [3.6, -0.14 + 0.46, -3.2, -0.34],
    [4.4, -0.14 + 0.46, -2.1, 0.22],
    [-3.1, -0.14 + 0.46, 3.8, 0.42],
    [3.4, -0.14 + 0.46, 3.5, -0.25],
  ];
  crateSpots.forEach(([cx, cy, cz, ry]) => {
    const crate = new THREE.Mesh(crateGeo, crateMat);
    crate.position.set(cx, cy, cz);
    crate.rotation.y = ry;
    crate.receiveShadow = true;
    group.add(crate);

    const band = new THREE.Mesh(crateBandGeo, crateStripeMat);
    band.position.set(cx, cy + 0.16, cz);
    band.rotation.y = ry;
    group.add(band);
  });

  const barrierSpots: [number, number, number, number][] = [
    [-2.4, -0.14 + 0.39, -4.8, 0.32],
    [2.5, -0.14 + 0.39, -4.7, -0.28],
  ];
  barrierSpots.forEach(([bx, by, bz, ry]) => {
    const barrier = new THREE.Mesh(barrierGeo, concreteBarrierMat);
    barrier.position.set(bx, by, bz);
    barrier.rotation.y = ry;
    barrier.receiveShadow = true;
    group.add(barrier);
  });

  // 5. Winter Ops 2026 — Christmas Lobby Props (Decorated Tree, Gift Boxes & Festive Bulbs)
  const treeBaseX = 2.05;
  const treeBaseZ = -2.35;
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85, metalness: 0.04 });
  const pineSnowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72, metalness: 0.02 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const goldStarMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.75,
    metalness: 0.85,
    roughness: 0.2,
  });
  const giftRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });
  const giftGreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 });
  const giftRibbonMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.6 });
  mats.push(pineMat, pineSnowMat, trunkMat, goldStarMat, giftRedMat, giftGreenMat, giftRibbonMat);

  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.52, 7);
  const tier1Geo = new THREE.ConeGeometry(0.95, 1.15, 8);
  const tier2Geo = new THREE.ConeGeometry(0.74, 0.98, 8);
  const tier3Geo = new THREE.ConeGeometry(0.5, 0.8, 8);
  const snowCapGeo = new THREE.ConeGeometry(0.52, 0.34, 8);
  const starGeo = new THREE.OctahedronGeometry(0.16, 0);
  geos.push(trunkGeo, tier1Geo, tier2Geo, tier3Geo, snowCapGeo, starGeo);

  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.position.set(treeBaseX, -0.14 + 0.26, treeBaseZ);
  group.add(trunkMesh);

  const t1 = new THREE.Mesh(tier1Geo, pineMat);
  t1.position.set(treeBaseX, -0.14 + 0.92, treeBaseZ);
  group.add(t1);

  const t2 = new THREE.Mesh(tier2Geo, pineMat);
  t2.position.set(treeBaseX, -0.14 + 1.56, treeBaseZ);
  group.add(t2);

  const t3 = new THREE.Mesh(tier3Geo, pineMat);
  t3.position.set(treeBaseX, -0.14 + 2.12, treeBaseZ);
  group.add(t3);

  const cap = new THREE.Mesh(snowCapGeo, pineSnowMat);
  cap.position.set(treeBaseX, -0.14 + 2.38, treeBaseZ);
  group.add(cap);

  const star = new THREE.Mesh(starGeo, goldStarMat);
  star.position.set(treeBaseX, -0.14 + 2.62, treeBaseZ);
  group.add(star);

  // Ornaments & Festive Hangar Bulbs (single InstancedMesh)
  const bulbGeo = new THREE.SphereGeometry(0.055, 6, 5);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  geos.push(bulbGeo);
  mats.push(bulbMat);
  const bulbColors = [new THREE.Color(0xef4444), new THREE.Color(0x22c55e), new THREE.Color(0xfbbf24), new THREE.Color(0x38bdf8)];
  const treeBulbAngles = 18;
  const totalLobbyBulbs = treeBulbAngles + numBays * 2;
  const lobbyBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, totalLobbyBulbs);
  const bDummy = new THREE.Object3D();
  let bIdx = 0;
  for (let i = 0; i < treeBulbAngles; i++) {
    const t = i / treeBulbAngles;
    const ang = t * Math.PI * 5;
    const r = THREE.MathUtils.lerp(0.84, 0.22, t);
    const by = -0.14 + THREE.MathUtils.lerp(0.62, 2.25, t);
    bDummy.position.set(treeBaseX + Math.cos(ang) * r, by, treeBaseZ + Math.sin(ang) * r);
    bDummy.scale.setScalar(1);
    bDummy.updateMatrix();
    lobbyBulbs.setMatrixAt(bIdx, bDummy.matrix);
    lobbyBulbs.setColorAt(bIdx, bulbColors[i % bulbColors.length]);
    bIdx++;
  }
  for (let i = 0; i < numBays; i++) {
    const angle = (i / numBays) * Math.PI * 2;
    const rad = bayRadius - 0.34;
    for (let hIdx = 0; hIdx < 2; hIdx++) {
      bDummy.position.set(Math.sin(angle) * rad, hIdx === 0 ? 3.55 : 0.72, Math.cos(angle) * rad);
      bDummy.scale.setScalar(1.25);
      bDummy.updateMatrix();
      lobbyBulbs.setMatrixAt(bIdx, bDummy.matrix);
      lobbyBulbs.setColorAt(bIdx, bulbColors[(i + hIdx) % bulbColors.length]);
      bIdx++;
    }
  }
  lobbyBulbs.instanceMatrix.needsUpdate = true;
  if (lobbyBulbs.instanceColor) lobbyBulbs.instanceColor.needsUpdate = true;
  lobbyBulbs.computeBoundingSphere();
  group.add(lobbyBulbs);

  // Wrapped Christmas Gift Boxes flanking the stage
  const giftGeo = new THREE.BoxGeometry(0.46, 0.42, 0.46);
  const ribXGeo = new THREE.BoxGeometry(0.48, 0.43, 0.08);
  const ribZGeo = new THREE.BoxGeometry(0.08, 0.43, 0.48);
  geos.push(giftGeo, ribXGeo, ribZGeo);

  const giftPlacements: [number, number, number, number, boolean][] = [
    [1.65, -0.14 + 0.21, -1.75, 0.35, true],
    [2.38, -0.14 + 0.17, -1.72, -0.25, false],
    [-1.85, -0.14 + 0.21, -1.95, -0.4, true],
    [-2.25, -0.14 + 0.16, -1.55, 0.22, false],
  ];
  giftPlacements.forEach(([gx, gy, gz, ry, isRed]) => {
    const gScale = gy < 0.04 ? 0.78 : 1;
    const box = new THREE.Mesh(giftGeo, isRed ? giftRedMat : giftGreenMat);
    box.position.set(gx, gy, gz);
    box.rotation.y = ry;
    box.scale.setScalar(gScale);
    box.receiveShadow = true;
    group.add(box);

    const r1 = new THREE.Mesh(ribXGeo, giftRibbonMat);
    r1.position.set(gx, gy, gz);
    r1.rotation.y = ry;
    r1.scale.setScalar(gScale);
    group.add(r1);

    const r2 = new THREE.Mesh(ribZGeo, giftRibbonMat);
    r2.position.set(gx, gy, gz);
    r2.rotation.y = ry;
    r2.scale.setScalar(gScale);
    group.add(r2);
  });

  // 6. Floating Dust / Ember Particles around the spotlight stage
  const dustCount = 48;
  const positions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const ang = (i / dustCount) * Math.PI * 2 * 3;
    const rad = 1.1 + ((i * 37) % 100) * 0.045;
    positions[i * 3] = Math.cos(ang) * rad;
    positions[i * 3 + 1] = ((i * 53) % 100) * 0.028;
    positions[i * 3 + 2] = Math.sin(ang) * rad;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xfde68a,
    size: 0.04,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  mats.push(dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  // 7. Toggleable Falling 3D Christmas Snow in the Lobby
  const snowTex = createSnowflakeTexture();
  texs.push(snowTex);
  const snowCount = 135;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (((i * 79) % 200) / 200 - 0.5) * 9.5;
    snowPos[i * 3 + 1] = ((i * 43) % 100) * 0.042;
    snowPos[i * 3 + 2] = (((i * 113) % 200) / 200 - 0.5) * 8.5 - 0.8;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    map: snowTex,
    color: 0xf8fafc,
    size: 0.11,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  mats.push(snowMat);
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  group.add(snowPoints);

  return {
    group,
    accentStripMat,
    dustPoints,
    dustGeo,
    snowPoints,
    snowGeo,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      dustGeo.dispose();
      snowGeo.dispose();
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}

function buildOperativeWithWeapon(
  team: TeamId,
  weaponId: SkinWeaponId,
  skin: WeaponSkin,
  maxAniso: number
): {
  root: THREE.Group;
  upperBody: THREE.Group;
  updateWeaponEffect?: (elapsedSec: number) => void;
  dispose: () => void;
} {
  const root = new THREE.Group();
  const upperBody = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const isCT = team === 'CT';

  const clothMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x24364a : 0x5c503a,
    roughness: 0.78,
    metalness: 0.12,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x1e2b3a : 0x453e31,
    roughness: 0.84,
    metalness: 0.08,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x141e29 : 0x262821,
    roughness: 0.52,
    metalness: 0.28,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x11151a,
    roughness: 0.65,
    metalness: 0.2,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x181b1f,
    roughness: 0.6,
    metalness: 0.15,
  });
  const skinToneMat = new THREE.MeshStandardMaterial({
    color: 0xc99c7c,
    roughness: 0.68,
    metalness: 0.04,
  });
  const gearMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x202b38 : 0x923828,
    roughness: 0.45,
    metalness: 0.35,
  });

  materials.push(clothMat, pantsMat, vestMat, bootMat, gloveMat, skinToneMat, gearMat);

  const mkPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    parent: THREE.Object3D = root
  ) => {
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  mkPart(new THREE.BoxGeometry(0.22, 0.76, 0.23), pantsMat, -0.15, 0.48, -0.02, 0.05, 0.12, -0.04);
  mkPart(new THREE.BoxGeometry(0.22, 0.76, 0.23), pantsMat, 0.15, 0.48, 0.04, -0.06, -0.1, 0.04);
  mkPart(new THREE.BoxGeometry(0.24, 0.14, 0.26), vestMat, -0.15, 0.47, 0.0, 0.05, 0.12, -0.04);
  mkPart(new THREE.BoxGeometry(0.24, 0.14, 0.26), vestMat, 0.15, 0.47, 0.05, -0.06, -0.1, 0.04);
  mkPart(new THREE.BoxGeometry(0.11, 0.2, 0.16), vestMat, 0.26, 0.68, 0.04);
  mkPart(new THREE.BoxGeometry(0.23, 0.18, 0.31), bootMat, -0.16, 0.09, 0.01, 0, 0.12, 0);
  mkPart(new THREE.BoxGeometry(0.23, 0.18, 0.31), bootMat, 0.16, 0.09, 0.06, 0, -0.1, 0);
  mkPart(new THREE.BoxGeometry(0.51, 0.1, 0.31), bootMat, 0, 0.87, 0.01);

  upperBody.position.set(0, 0.88, 0);
  upperBody.rotation.y = -0.22;
  root.add(upperBody);

  mkPart(new THREE.BoxGeometry(0.5, 0.58, 0.29), clothMat, 0, 0.31, 0, 0, 0, 0, upperBody);
  mkPart(new THREE.BoxGeometry(0.54, 0.48, 0.34), vestMat, 0, 0.33, 0, 0, 0, 0, upperBody);
  mkPart(new THREE.BoxGeometry(0.11, 0.16, 0.07), gearMat, -0.14, 0.22, 0.19, 0, 0, 0, upperBody);
  mkPart(new THREE.BoxGeometry(0.11, 0.16, 0.07), gearMat, 0.0, 0.22, 0.19, 0, 0, 0, upperBody);
  mkPart(new THREE.BoxGeometry(0.11, 0.16, 0.07), gearMat, 0.14, 0.22, 0.19, 0, 0, 0, upperBody);
  mkPart(new THREE.BoxGeometry(0.19, 0.18, 0.24), vestMat, -0.32, 0.5, 0.02, 0, 0, 0.14, upperBody);
  mkPart(new THREE.BoxGeometry(0.19, 0.18, 0.24), vestMat, 0.32, 0.5, 0.02, 0, 0, -0.14, upperBody);

  mkPart(new THREE.BoxGeometry(0.26, 0.28, 0.26), skinToneMat, 0, 0.77, 0.02, 0, 0.2, 0, upperBody);
  if (isCT) {
    mkPart(new THREE.BoxGeometry(0.32, 0.19, 0.33), gearMat, 0, 0.86, 0.01, 0, 0.2, 0, upperBody);
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.9,
      roughness: 0.14,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.35,
    });
    materials.push(visorMat);
    mkPart(new THREE.BoxGeometry(0.26, 0.09, 0.06), visorMat, 0.02, 0.79, 0.15, 0, 0.2, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.06, 0.12, 0.1), bootMat, -0.16, 0.78, 0.02, 0, 0.2, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.28, 0.11, 0.28), vestMat, 0, 0.66, 0.02, 0, 0.2, 0, upperBody);
  } else {
    mkPart(new THREE.BoxGeometry(0.3, 0.12, 0.3), gearMat, 0, 0.88, 0.01, 0, 0.2, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.29, 0.12, 0.29), vestMat, 0, 0.69, 0.02, 0, 0.2, 0, upperBody);
    const shadesMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.88,
      roughness: 0.18,
    });
    materials.push(shadesMat);
    mkPart(new THREE.BoxGeometry(0.24, 0.065, 0.05), shadesMat, 0.02, 0.79, 0.15, 0, 0.2, 0, upperBody);
  }

  const isOneHanded = weaponId === 'deagle' || weaponId === 'knife';
  if (isOneHanded) {
    mkPart(new THREE.BoxGeometry(0.15, 0.32, 0.15), clothMat, 0.34, 0.41, 0.08, -0.58, 0, -0.12, upperBody);
    mkPart(new THREE.BoxGeometry(0.13, 0.3, 0.13), clothMat, 0.27, 0.34, 0.29, -1.25, 0.35, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.11, 0.12, 0.11), gloveMat, 0.17, 0.36, 0.42, 0, 0.2, 0, upperBody);

    mkPart(new THREE.BoxGeometry(0.15, 0.32, 0.15), clothMat, -0.34, 0.39, 0.03, -0.3, 0, 0.15, upperBody);
    mkPart(new THREE.BoxGeometry(0.13, 0.28, 0.13), clothMat, -0.26, 0.27, 0.22, -1.0, -0.45, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.11, 0.12, 0.11), gloveMat, -0.1, 0.32, 0.35, 0, 0.2, 0, upperBody);
  } else {
    mkPart(new THREE.BoxGeometry(0.15, 0.32, 0.15), clothMat, 0.34, 0.4, 0.06, -0.62, 0, -0.15, upperBody);
    mkPart(new THREE.BoxGeometry(0.13, 0.3, 0.13), clothMat, 0.23, 0.29, 0.25, -1.35, 0.5, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.11, 0.12, 0.12), gloveMat, 0.13, 0.31, 0.33, 0, 0.45, 0, upperBody);

    mkPart(new THREE.BoxGeometry(0.15, 0.32, 0.15), clothMat, -0.34, 0.4, 0.1, -0.78, 0, 0.2, upperBody);
    mkPart(new THREE.BoxGeometry(0.13, 0.32, 0.13), clothMat, -0.2, 0.31, 0.32, -1.38, -0.62, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.11, 0.12, 0.12), gloveMat, -0.08, 0.34, 0.38, 0, -0.45, 0, upperBody);
  }

  const builtWeapon = buildWeaponModel(weaponId, skin, maxAniso);
  const weaponMount = new THREE.Group();
  if (weaponId === 'knife') {
    weaponMount.position.set(0.16, 0.4, 0.46);
    weaponMount.rotation.set(0.32, Math.PI * 0.85, -0.25);
    weaponMount.scale.setScalar(1.38);
  } else if (weaponId === 'deagle') {
    weaponMount.position.set(0.14, 0.39, 0.44);
    weaponMount.rotation.set(-0.08, Math.PI * 0.8, 0.05);
    weaponMount.scale.setScalar(1.26);
  } else if (weaponId === 'awp') {
    weaponMount.position.set(0.05, 0.34, 0.36);
    weaponMount.rotation.set(0.12, Math.PI * 0.62, -0.14);
    weaponMount.scale.setScalar(0.95);
  } else {
    weaponMount.position.set(0.06, 0.34, 0.36);
    weaponMount.rotation.set(0.12, Math.PI * 0.62, -0.14);
    weaponMount.scale.setScalar(1.08);
  }
  weaponMount.add(builtWeapon.group);
  upperBody.add(weaponMount);

  return {
    root,
    upperBody,
    updateWeaponEffect: builtWeapon.updateEffect,
    dispose: () => {
      builtWeapon.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export const LobbyCharacter3D: React.FC<LobbyCharacter3DProps> = ({
  team,
  weaponId,
  skin,
  snowEnabled = true,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const holderRef = useRef<THREE.Group | null>(null);
  const builtRef = useRef<ReturnType<typeof buildOperativeWithWeapon> | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const backdropStripMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const maxAnisoRef = useRef(4);
  const snowEnabledRef = useRef(snowEnabled);
  snowEnabledRef.current = snowEnabled;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x131b28);
    scene.fog = new THREE.FogExp2(0x161f2d, 0.036);

    // Framed with extra headroom so top bar / HUD never touches the character's head or face
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    camera.position.set(0.0, 1.24, 3.95);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);
    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2b2620, 0.92);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe8c4, 1.95);
    keyLight.position.set(2.5, 4.4, 3.0);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(512, 512);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      const d = 1.8;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(team === 'CT' ? 0x38bdf8 : 0xfb923c, 1.25);
    rimLight.position.set(-2.8, 2.4, -2.6);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    // 360-degree Tactical Operations Hangar Environment Backdrop
    const hangar = buildHangarBackdrop(team, maxAnisoRef.current);
    backdropStripMatRef.current = hangar.accentStripMat;
    scene.add(hangar.group);

    // Turntable Stage Pedestal
    const stageGroup = new THREE.Group();
    const pedGeo = new THREE.CylinderGeometry(0.84, 0.98, 0.14, 36);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x161f2c,
      metalness: 0.7,
      roughness: 0.34,
    });
    const pedMesh = new THREE.Mesh(pedGeo, pedMat);
    pedMesh.position.y = -0.07;
    pedMesh.receiveShadow = true;
    stageGroup.add(pedMesh);

    const ringGeo = new THREE.RingGeometry(0.82, 0.87, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: team === 'CT' ? 0x38bdf8 : 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    ringMatRef.current = ringMat;
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.004;
    stageGroup.add(ringMesh);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.45, 1.45);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.008;
    stageGroup.add(shadowMesh);
    scene.add(stageGroup);

    const holder = new THREE.Group();
    scene.add(holder);
    holderRef.current = holder;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minPolarAngle = 0.98;
    controls.maxPolarAngle = 1.54;
    controls.target.set(0, 1.0, 0);
    controls.update();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    const startTime = performance.now();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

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
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const dustAttr = hangar.dustGeo.getAttribute('position') as THREE.BufferAttribute;
    const snowAttr = hangar.snowGeo.getAttribute('position') as THREE.BufferAttribute;

    const tick = () => {
      if (disposed) return;
      const elapsed = (performance.now() - startTime) * 0.001;
      if (builtRef.current) {
        builtRef.current.upperBody.position.y = 0.88 + Math.sin(elapsed * 2.0) * 0.011;
        builtRef.current.updateWeaponEffect?.(elapsed);
      }

      // Gentle upward ember/dust drift in the hangar spotlight
      const arr = dustAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += 0.0032;
        if (arr[i + 1] > 2.9) arr[i + 1] = 0.05;
      }
      dustAttr.needsUpdate = true;

      // Toggleable 3D snowfall
      hangar.snowPoints.visible = snowEnabledRef.current;
      if (snowEnabledRef.current) {
        const sArr = snowAttr.array as Float32Array;
        for (let i = 0; i < sArr.length; i += 3) {
          sArr[i + 1] -= 0.013;
          sArr[i] += Math.sin(elapsed * 1.4 + i) * 0.0022;
          if (sArr[i + 1] < -0.1) sArr[i + 1] = 4.2;
        }
        snowAttr.needsUpdate = true;
      }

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
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    window.addEventListener('resize', handleResize);
    tick();

    return () => {
      disposed = true;
      ro.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      if (builtRef.current) {
        builtRef.current.dispose();
        builtRef.current = null;
      }
      hangar.dispose();
      pedGeo.dispose();
      pedMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;

    if (builtRef.current) {
      holder.remove(builtRef.current.root);
      builtRef.current.dispose();
      builtRef.current = null;
    }

    const built = buildOperativeWithWeapon(team, weaponId, skin, maxAnisoRef.current);
    holder.add(built.root);
    builtRef.current = built;

    const accentHex = team === 'CT' ? 0x38bdf8 : 0xf59e0b;
    if (ringMatRef.current) {
      ringMatRef.current.color.setHex(accentHex);
    }
    if (backdropStripMatRef.current) {
      backdropStripMatRef.current.color.setHex(accentHex);
    }
    if (rimLightRef.current) {
      rimLightRef.current.color.setHex(team === 'CT' ? 0x38bdf8 : 0xfb923c);
    }
  }, [team, weaponId, skin]);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 z-0 h-full w-full cursor-grab active:cursor-grabbing touch-none select-none"
      aria-label="Karakter 3D lobi (geser untuk memutar)"
    />
  );
};
