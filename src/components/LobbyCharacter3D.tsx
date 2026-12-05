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
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRipstopFabricMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 128;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = 'rgb(122,122,122)';
  bCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(212,212,212)';
  rCtx.fillRect(0, 0, size, size);

  bCtx.strokeStyle = 'rgb(168,168,168)';
  bCtx.lineWidth = 1;
  rCtx.strokeStyle = 'rgb(185,185,185)';
  rCtx.lineWidth = 1;
  for (let i = 0; i < size; i += 8) {
    [bCtx, rCtx].forEach((ctx) => {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    });
  }

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 6);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 6);

  return { bumpMap, roughnessMap };
}

function makePlateCarrierGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw * 0.85, -hh);
  shape.lineTo(hw * 0.85, -hh);
  shape.lineTo(hw, -hh * 0.25);
  shape.lineTo(hw * 0.72, hh);
  shape.lineTo(hw * 0.34, hh);
  shape.lineTo(hw * 0.24, hh * 0.72);
  shape.lineTo(-hw * 0.24, hh * 0.72);
  shape.lineTo(-hw * 0.34, hh);
  shape.lineTo(-hw * 0.72, hh);
  shape.lineTo(-hw, -hh * 0.25);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createTwilightSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#070e1b');
  grad.addColorStop(0.32, '#102036');
  grad.addColorStop(0.5, '#223855');
  grad.addColorStop(0.62, '#694a39');
  grad.addColorStop(0.72, '#a35d31');
  grad.addColorStop(0.84, '#1a222d');
  grad.addColorStop(1.0, '#090d14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Sunset atmospheric glow
  const sunGlow = ctx.createRadialGradient(w * 0.5, h * 0.67, 12, w * 0.5, h * 0.67, 260);
  sunGlow.addColorStop(0, 'rgba(255, 196, 124, 0.38)');
  sunGlow.addColorStop(1, 'rgba(255, 196, 124, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // Subtle distant compound / industrial skyline silhouettes along horizon
  ctx.fillStyle = '#0e1520';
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
      ctx.fillStyle = 'rgba(251, 191, 36, 0.6)';
      ctx.fillRect(x + 6, horizonY - bh + 6, 4, 3);
      ctx.fillStyle = '#0e1520';
    }
    x += bw + 4;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createHangarFloorPBR(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#1b2330';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(132,132,132)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(138,138,138)';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3200; i++) {
    const px = (i * 73) % size;
    const py = (i * 139) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(px, py, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? 'rgb(154,154,154)' : 'rgb(108,108,108)';
    bCtx.fillRect(px, py, 2, 2);
  }

  // Polished tactical hangar epoxy reflection puddles
  for (let p = 0; p < 6; p++) {
    const rx = ((p * 173 + 64) % 420) + 46;
    const ry = ((p * 251 + 92) % 420) + 46;
    const rg = rCtx.createRadialGradient(rx, ry, 8, rx, ry, 88);
    rg.addColorStop(0, 'rgb(42,42,42)');
    rg.addColorStop(1, 'rgba(145,145,145,0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(rx, ry, 88, 0, Math.PI * 2);
    rCtx.fill();
  }

  ctx.strokeStyle = 'rgba(8, 12, 18, 0.8)';
  ctx.lineWidth = 4;
  bCtx.strokeStyle = 'rgb(45,45,45)';
  bCtx.lineWidth = 5;
  for (let k = 0; k <= size; k += 128) {
    [ctx, bCtx].forEach((c) => {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k, size);
      c.moveTo(0, k);
      c.lineTo(size, k);
      c.stroke();
    });
  }

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.32)';
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 14]);
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.setLineDash([]);

  const setup = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 5);
    t.anisotropy = maxAniso;
    return t;
  };

  return {
    map: setup(cColor, true),
    bumpMap: setup(cBump, false),
    roughnessMap: setup(cRough, false),
  };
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
  beamMat: THREE.MeshBasicMaterial;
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

  // 2. Tactical concrete hangar deck floor with PBR bump & reflection sheen
  const floorPBR = createHangarFloorPBR(maxAniso);
  texs.push(floorPBR.map, floorPBR.bumpMap, floorPBR.roughnessMap);
  const floorGeo = new THREE.CircleGeometry(15, 48);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorPBR.map,
    bumpMap: floorPBR.bumpMap,
    bumpScale: 0.015,
    roughnessMap: floorPBR.roughnessMap,
    roughness: 0.72,
    metalness: 0.28,
    envMapIntensity: 1.25,
  });
  geos.push(floorGeo);
  mats.push(floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -0.145;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Volumetric spotlight shafts shining onto the operative platform
  const beamGeo = new THREE.ConeGeometry(2.6, 6.2, 24, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: team === 'CT' ? 0x93c5fd : 0xfcd34d,
    transparent: true,
    opacity: 0.045,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  geos.push(beamGeo);
  mats.push(beamMat);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0.5, 2.95, 0.3);
  beamMesh.rotation.z = 0.16;
  group.add(beamMesh);

  // 3. Structural Hangar Bay Columns & Overhead Trusses
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1e2736,
    metalness: 0.72,
    roughness: 0.36,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    metalness: 0.28,
    roughness: 0.68,
  });
  const concreteBarrierMat = new THREE.MeshStandardMaterial({
    color: 0x6b6254,
    metalness: 0.08,
    roughness: 0.86,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x3b4836,
    metalness: 0.18,
    roughness: 0.72,
  });
  const crateStripeMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.25,
    roughness: 0.5,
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

    const strip = new THREE.Mesh(stripGeo, accentStripMat);
    strip.position.set(
      Math.sin(angle) * (bayRadius - 0.3),
      2.1,
      Math.cos(angle) * (bayRadius - 0.3)
    );
    strip.rotation.y = angle;
    group.add(strip);

    const beam = new THREE.Mesh(crossBeamGeo, steelMat);
    beam.position.set(
      Math.sin(angle + 0.31) * (bayRadius - 0.2),
      5.8,
      Math.cos(angle + 0.31) * (bayRadius - 0.2)
    );
    beam.rotation.y = angle + 0.31;
    group.add(beam);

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

  // 4. Tactical Mid-ground Armory Props (Ribbed Military Cases, Steel Ammo Crates & Barriers)
  const crateGeo = new THREE.BoxGeometry(1.12, 0.88, 1.12);
  const crateFrameTopGeo = new THREE.BoxGeometry(1.18, 0.1, 1.18);
  const crateFrameBotGeo = new THREE.BoxGeometry(1.18, 0.12, 1.18);
  const crateLatchGeo = new THREE.BoxGeometry(0.16, 0.22, 1.16);
  const barrierGeo = new THREE.BoxGeometry(2.1, 0.62, 0.48);
  const barrierTopGeo = new THREE.BoxGeometry(2.1, 0.28, 0.28);
  geos.push(crateGeo, crateFrameTopGeo, crateFrameBotGeo, crateLatchGeo, barrierGeo, barrierTopGeo);

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e242b,
    metalness: 0.72,
    roughness: 0.38,
  });
  mats.push(darkTrimMat);

  const crateSpots: [number, number, number, number][] = [
    [-3.4, -0.14 + 0.44, -3.5, 0.28],
    [-4.3, -0.14 + 0.44, -2.5, -0.18],
    [-3.7, -0.14 + 1.32, -3.3, 0.08],
    [3.6, -0.14 + 0.44, -3.2, -0.34],
    [4.4, -0.14 + 0.44, -2.1, 0.22],
    [-3.1, -0.14 + 0.44, 3.8, 0.42],
    [3.4, -0.14 + 0.44, 3.5, -0.25],
  ];
  crateSpots.forEach(([cx, cy, cz, ry]) => {
    const crate = new THREE.Mesh(crateGeo, crateMat);
    crate.position.set(cx, cy, cz);
    crate.rotation.y = ry;
    crate.castShadow = true;
    crate.receiveShadow = true;
    group.add(crate);

    const topRim = new THREE.Mesh(crateFrameTopGeo, darkTrimMat);
    topRim.position.set(cx, cy + 0.4, cz);
    topRim.rotation.y = ry;
    group.add(topRim);

    const botRim = new THREE.Mesh(crateFrameBotGeo, darkTrimMat);
    botRim.position.set(cx, cy - 0.38, cz);
    botRim.rotation.y = ry;
    group.add(botRim);

    const latch = new THREE.Mesh(crateLatchGeo, crateStripeMat);
    latch.position.set(cx, cy + 0.22, cz);
    latch.rotation.y = ry;
    group.add(latch);
  });

  const barrierSpots: [number, number, number, number][] = [
    [-2.4, -0.14 + 0.31, -4.8, 0.32],
    [2.5, -0.14 + 0.31, -4.7, -0.28],
  ];
  barrierSpots.forEach(([bx, by, bz, ry]) => {
    const barrier = new THREE.Mesh(barrierGeo, concreteBarrierMat);
    barrier.position.set(bx, by, bz);
    barrier.rotation.y = ry;
    barrier.receiveShadow = true;
    group.add(barrier);

    const bTop = new THREE.Mesh(barrierTopGeo, concreteBarrierMat);
    bTop.position.set(bx, by + 0.44, bz);
    bTop.rotation.y = ry;
    bTop.receiveShadow = true;
    group.add(bTop);
  });

  // 5. Subdued Tactical Winter Pine & Hard-Shell Weapon Pelican Cases (zero toy/gift colors)
  const treeBaseX = 2.15;
  const treeBaseZ = -2.45;
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1b3425, roughness: 0.88, metalness: 0.02 });
  const pineSnowMat = new THREE.MeshStandardMaterial({ color: 0xd9e2ec, roughness: 0.78, metalness: 0.02 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x473020, roughness: 0.94 });
  const pelicanOliveMat = new THREE.MeshStandardMaterial({ color: 0x363f30, roughness: 0.62, metalness: 0.18 });
  const pelicanTanMat = new THREE.MeshStandardMaterial({ color: 0x625846, roughness: 0.64, metalness: 0.15 });
  mats.push(pineMat, pineSnowMat, trunkMat, pelicanOliveMat, pelicanTanMat);

  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.52, 8);
  const tier1Geo = new THREE.ConeGeometry(0.92, 1.15, 10);
  const tier2Geo = new THREE.ConeGeometry(0.72, 0.98, 10);
  const tier3Geo = new THREE.ConeGeometry(0.48, 0.8, 10);
  const snowCapGeo = new THREE.ConeGeometry(0.5, 0.34, 10);
  geos.push(trunkGeo, tier1Geo, tier2Geo, tier3Geo, snowCapGeo);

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

  // Warm tungsten bay marker beacons (consistent industrial lighting, no multi-color bulbs)
  const bulbGeo = new THREE.BoxGeometry(0.12, 0.08, 0.08);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
  geos.push(bulbGeo);
  mats.push(bulbMat);
  const lobbyBeacons = new THREE.InstancedMesh(bulbGeo, bulbMat, numBays);
  const bDummy = new THREE.Object3D();
  for (let i = 0; i < numBays; i++) {
    const angle = (i / numBays) * Math.PI * 2;
    const rad = bayRadius - 0.34;
    bDummy.position.set(Math.sin(angle) * rad, 3.65, Math.cos(angle) * rad);
    bDummy.rotation.set(0, angle, 0);
    bDummy.scale.setScalar(1);
    bDummy.updateMatrix();
    lobbyBeacons.setMatrixAt(i, bDummy.matrix);
  }
  lobbyBeacons.instanceMatrix.needsUpdate = true;
  lobbyBeacons.computeBoundingSphere();
  group.add(lobbyBeacons);

  // Hard-shell rifle Pelican cases & ammo canisters flanking the stage
  const caseBodyGeo = new THREE.BoxGeometry(0.86, 0.26, 0.44);
  const caseLidGeo = new THREE.BoxGeometry(0.88, 0.07, 0.46);
  const caseStrapGeo = new THREE.BoxGeometry(0.08, 0.34, 0.47);
  geos.push(caseBodyGeo, caseLidGeo, caseStrapGeo);

  const casePlacements: [number, number, number, number, boolean][] = [
    [1.68, -0.14 + 0.13, -1.78, 0.35, true],
    [1.72, -0.14 + 0.42, -1.76, 0.18, false],
    [-1.88, -0.14 + 0.13, -1.92, -0.4, true],
    [-2.25, -0.14 + 0.13, -1.48, 0.22, false],
  ];
  casePlacements.forEach(([gx, gy, gz, ry, isOlive]) => {
    const cMat = isOlive ? pelicanOliveMat : pelicanTanMat;
    const body = new THREE.Mesh(caseBodyGeo, cMat);
    body.position.set(gx, gy, gz);
    body.rotation.y = ry;
    body.receiveShadow = true;
    group.add(body);

    const lid = new THREE.Mesh(caseLidGeo, cMat);
    lid.position.set(gx, gy + 0.15, gz);
    lid.rotation.y = ry;
    group.add(lid);

    [-0.24, 0.24].forEach((off) => {
      const s = new THREE.Mesh(caseStrapGeo, darkTrimMat);
      s.position.set(gx + Math.cos(ry) * off, gy + 0.01, gz - Math.sin(ry) * off);
      s.rotation.y = ry;
      group.add(s);
    });
  });

  // 6. Floating Dust / Ember Particles around the spotlight stage
  const dustCount = 54;
  const positions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const ang = (i / dustCount) * Math.PI * 2 * 3;
    const rad = 1.0 + ((i * 37) % 100) * 0.045;
    positions[i * 3] = Math.cos(ang) * rad;
    positions[i * 3 + 1] = ((i * 53) % 100) * 0.028;
    positions[i * 3 + 2] = Math.sin(ang) * rad;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xfde68a,
    size: 0.038,
    transparent: true,
    opacity: 0.52,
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
    beamMat,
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
  const textures: THREE.Texture[] = [];

  const isCT = team === 'CT';
  const fabric = createRipstopFabricMaps();
  textures.push(fabric.bumpMap, fabric.roughnessMap);

  const clothMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x24364a : 0x5c503a,
    bumpMap: fabric.bumpMap,
    bumpScale: 0.008,
    roughnessMap: fabric.roughnessMap,
    roughness: 0.82,
    metalness: 0.08,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x1e2b3a : 0x453e31,
    bumpMap: fabric.bumpMap,
    bumpScale: 0.008,
    roughnessMap: fabric.roughnessMap,
    roughness: 0.86,
    metalness: 0.06,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x141e29 : 0x262821,
    bumpMap: fabric.bumpMap,
    bumpScale: 0.012,
    roughness: 0.56,
    metalness: 0.22,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x11151a,
    roughness: 0.52,
    metalness: 0.24,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x181b1f,
    roughness: 0.62,
    metalness: 0.14,
  });
  const skinToneMat = new THREE.MeshStandardMaterial({
    color: 0xc99c7c,
    roughness: 0.62,
    metalness: 0.04,
  });
  const gearMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x202b38 : 0x923828,
    bumpMap: fabric.bumpMap,
    bumpScale: 0.01,
    roughness: 0.52,
    metalness: 0.28,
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

  // Sculpted Anatomical Legs & Combat Boots
  const buildLobbyLeg = (side: -1 | 1, stepZ: number, yaw: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.145, 0.85, stepZ);
    legGroup.rotation.y = yaw;
    root.add(legGroup);

    mkPart(new THREE.CapsuleGeometry(0.095, 0.25, 6, 12), pantsMat, 0, -0.2, 0.01, 0.04, 0, -side * 0.03, legGroup);
    mkPart(new THREE.CapsuleGeometry(0.08, 0.24, 6, 12), pantsMat, 0, -0.52, -0.01, -0.04, 0, 0, legGroup);
    mkPart(new THREE.SphereGeometry(0.075, 10, 8), vestMat, 0, -0.37, 0.08, 0, 0, 0, legGroup).scale.set(1.05, 1.15, 0.55);
    mkPart(new THREE.CylinderGeometry(0.078, 0.085, 0.14, 12), bootMat, 0, -0.69, 0.0, 0, 0, 0, legGroup);
    mkPart(new THREE.CapsuleGeometry(0.072, 0.13, 6, 10), bootMat, 0, -0.78, 0.06, Math.PI / 2, 0, 0, legGroup);
    mkPart(new THREE.BoxGeometry(0.155, 0.036, 0.29), bootMat, 0, -0.822, 0.055, 0, 0, 0, legGroup);
    return legGroup;
  };
  buildLobbyLeg(-1, -0.02, 0.14);
  const rightLeg = buildLobbyLeg(1, 0.04, -0.12);
  mkPart(new THREE.BoxGeometry(0.065, 0.17, 0.12), vestMat, 0.095, -0.19, 0.01, 0, 0, -0.05, rightLeg);

  // Pelvis + Tactical Duty Belt
  mkPart(new THREE.CapsuleGeometry(0.16, 0.18, 6, 12), pantsMat, 0, 0.85, 0, 0, 0, Math.PI / 2).scale.set(0.85, 1, 0.72);
  mkPart(new THREE.CylinderGeometry(0.22, 0.23, 0.085, 16), bootMat, 0, 0.88, 0.01).scale.set(1.12, 1, 0.72);

  upperBody.position.set(0, 0.88, 0);
  upperBody.rotation.y = -0.22;
  root.add(upperBody);

  // Anatomical Chest + Beveled Plate Carrier + MOLLE Pouches + Shoulder Armor
  mkPart(new THREE.CylinderGeometry(0.235, 0.195, 0.56, 14), clothMat, 0, 0.31, 0, 0, 0, 0, upperBody).scale.set(1.08, 1, 0.68);
  mkPart(makePlateCarrierGeo(0.46, 0.44, 0.27), vestMat, 0, 0.33, 0.005, 0, 0, 0, upperBody);
  [-0.125, 0, 0.125].forEach((px) => {
    mkPart(new THREE.BoxGeometry(0.092, 0.155, 0.058), gearMat, px, 0.22, 0.178, 0, 0, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.084, 0.036, 0.062), bootMat, px, 0.28, 0.18, 0, 0, 0, upperBody);
  });
  mkPart(new THREE.BoxGeometry(0.24, 0.3, 0.095), vestMat, 0, 0.35, -0.175, 0, 0, 0, upperBody);
  mkPart(new THREE.CylinderGeometry(0.006, 0.008, 0.26, 6), bootMat, -0.14, 0.57, -0.19, 0, 0, 0, upperBody);
  [-1, 1].forEach((side) => {
    mkPart(
      new THREE.CapsuleGeometry(0.085, 0.08, 6, 10),
      vestMat,
      side * 0.26,
      0.51,
      0.01,
      Math.PI / 2,
      0,
      side * 0.22,
      upperBody
    ).scale.set(1, 1, 0.55);
  });

  // Sculpted Head + Neck Gaiter + Helmet / Shemagh + Polycarbonate Visor
  mkPart(new THREE.CylinderGeometry(0.075, 0.088, 0.12, 12), vestMat, 0, 0.63, 0.01, 0, 0.2, 0, upperBody);
  mkPart(new THREE.SphereGeometry(0.145, 16, 14), skinToneMat, 0, 0.78, 0.02, 0, 0.2, 0, upperBody).scale.set(0.92, 1.06, 0.98);
  mkPart(
    new THREE.SphereGeometry(0.148, 14, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58),
    vestMat,
    0,
    0.77,
    0.02,
    0,
    0.2,
    0,
    upperBody
  ).scale.set(0.94, 1.06, 1.02);

  if (isCT) {
    mkPart(
      new THREE.SphereGeometry(0.172, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      gearMat,
      0,
      0.82,
      0.01,
      0,
      0.2,
      0,
      upperBody
    ).scale.set(0.98, 0.95, 1.05);
    mkPart(new THREE.BoxGeometry(0.072, 0.062, 0.025), bootMat, 0.032, 0.88, 0.175, -0.15, 0.2, 0, upperBody);
    [-1, 1].forEach((side) => {
      mkPart(
        new THREE.CylinderGeometry(0.048, 0.048, 0.045, 12),
        bootMat,
        side * 0.152,
        0.77,
        0.02 - side * 0.028,
        0,
        0.2,
        Math.PI / 2,
        upperBody
      );
    });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      metalness: 0.72,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.42,
      envMapIntensity: 1.8,
    });
    materials.push(visorMat);
    mkPart(
      new THREE.CylinderGeometry(0.152, 0.152, 0.068, 16, 1, false, -0.78, 1.56),
      visorMat,
      0,
      0.79,
      0.02,
      0,
      0.2,
      0,
      upperBody
    );
  } else {
    mkPart(
      new THREE.SphereGeometry(0.168, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      gearMat,
      0,
      0.82,
      0.02,
      0,
      0.2,
      0,
      upperBody
    ).scale.set(0.98, 0.92, 1.05);
    mkPart(new THREE.TorusGeometry(0.145, 0.032, 8, 18), gearMat, 0, 0.84, 0.02, Math.PI / 2 - 0.18, 0, -0.2, upperBody);
    mkPart(new THREE.CapsuleGeometry(0.08, 0.14, 6, 10), gearMat, -0.02, 0.67, -0.11, 0.18, 0.2, 0, upperBody).scale.set(1.2, 1, 0.45);
    const shadesMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.88,
      roughness: 0.1,
      clearcoat: 1.0,
    });
    materials.push(shadesMat);
    mkPart(
      new THREE.CylinderGeometry(0.148, 0.148, 0.06, 16, 1, false, -0.72, 1.44),
      shadesMat,
      0,
      0.79,
      0.025,
      0,
      0.2,
      0,
      upperBody
    );
  }

  // Sculpted Cylindrical Arms + Elbow Pads + Gloved Hands
  const isOneHanded = weaponId === 'deagle' || weaponId === 'knife';
  if (isOneHanded) {
    mkPart(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, 0.33, 0.41, 0.08, -0.58, 0, -0.14, upperBody);
    mkPart(new THREE.CapsuleGeometry(0.056, 0.21, 6, 10), clothMat, 0.26, 0.34, 0.29, -1.25, 0.35, 0, upperBody);
    mkPart(new THREE.SphereGeometry(0.056, 10, 8), gloveMat, 0.16, 0.36, 0.42, 0, 0.2, 0, upperBody).scale.set(1.05, 0.88, 1.25);

    mkPart(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, -0.33, 0.39, 0.03, -0.3, 0, 0.15, upperBody);
    mkPart(new THREE.CapsuleGeometry(0.056, 0.2, 6, 10), clothMat, -0.25, 0.27, 0.22, -1.0, -0.45, 0, upperBody);
    mkPart(new THREE.SphereGeometry(0.056, 10, 8), gloveMat, -0.1, 0.32, 0.35, 0, 0.2, 0, upperBody).scale.set(1.05, 0.88, 1.25);
  } else {
    mkPart(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, 0.33, 0.4, 0.06, -0.62, 0, -0.15, upperBody);
    mkPart(new THREE.CapsuleGeometry(0.056, 0.21, 6, 10), clothMat, 0.23, 0.29, 0.25, -1.35, 0.5, 0, upperBody);
    mkPart(new THREE.SphereGeometry(0.056, 10, 8), gloveMat, 0.13, 0.31, 0.33, 0, 0.45, 0, upperBody).scale.set(1.05, 0.88, 1.25);

    mkPart(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, -0.33, 0.4, 0.1, -0.78, 0, 0.2, upperBody);
    mkPart(new THREE.CapsuleGeometry(0.056, 0.22, 6, 10), clothMat, -0.2, 0.31, 0.32, -1.38, -0.62, 0, upperBody);
    mkPart(new THREE.SphereGeometry(0.056, 10, 8), gloveMat, -0.08, 0.34, 0.38, 0, -0.45, 0, upperBody).scale.set(1.05, 0.88, 1.25);
  }

  const builtWeapon = buildWeaponModel(weaponId, skin, maxAniso);
  const weaponMount = new THREE.Group();
  if (weaponId === 'knife') {
    weaponMount.position.set(0.16, 0.4, 0.46);
    weaponMount.rotation.set(0.32, Math.PI * 0.85, -0.25);
    weaponMount.scale.setScalar(1.44);
  } else if (weaponId === 'deagle') {
    weaponMount.position.set(0.14, 0.39, 0.44);
    weaponMount.rotation.set(-0.08, Math.PI * 0.8, 0.05);
    weaponMount.scale.setScalar(1.34);
  } else if (weaponId === 'awp') {
    weaponMount.position.set(0.05, 0.34, 0.36);
    weaponMount.rotation.set(0.12, Math.PI * 0.62, -0.14);
    weaponMount.scale.setScalar(1.0);
  } else {
    weaponMount.position.set(0.06, 0.34, 0.36);
    weaponMount.rotation.set(0.12, Math.PI * 0.62, -0.14);
    weaponMount.scale.setScalar(1.14);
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
      textures.forEach((t) => t.dispose());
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
  const beamMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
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

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    camera.position.set(0.0, 1.24, 3.95);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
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

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2b2620, 0.96);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe8c4, 2.05);
    keyLight.position.set(2.5, 4.4, 3.0);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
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

    const rimLight = new THREE.DirectionalLight(team === 'CT' ? 0x38bdf8 : 0xfb923c, 1.35);
    rimLight.position.set(-2.8, 2.4, -2.6);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    // 360-degree Tactical Operations Hangar Environment Backdrop
    const hangar = buildHangarBackdrop(team, maxAnisoRef.current);
    backdropStripMatRef.current = hangar.accentStripMat;
    beamMatRef.current = hangar.beamMat;
    scene.add(hangar.group);

    // Turntable Stage Pedestal
    const stageGroup = new THREE.Group();
    const pedGeo = new THREE.CylinderGeometry(0.84, 0.98, 0.14, 36);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x161f2c,
      metalness: 0.78,
      roughness: 0.28,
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
      opacity: 0.9,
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

      const arr = dustAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += 0.0032;
        if (arr[i + 1] > 2.9) arr[i + 1] = 0.05;
      }
      dustAttr.needsUpdate = true;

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
    if (beamMatRef.current) {
      beamMatRef.current.color.setHex(team === 'CT' ? 0x93c5fd : 0xfcd34d);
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
