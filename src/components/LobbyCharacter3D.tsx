import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWeaponModel } from '../engine/weaponModels';
import type { SkinWeaponId, TeamId, WeaponSkin } from '../types/game';
import { buildDesertLobbyBackdrop, type DesertLobbyBackdrop } from './desertLobbyBackdrop';

interface LobbyCharacter3DProps {
  team: TeamId;
  weaponId: SkinWeaponId;
  skin: WeaponSkin;
  snowEnabled?: boolean;
  paused?: boolean;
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

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBootContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.translate(64, 64);
  ctx.scale(0.68, 1.0);
  const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, 58);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.94)');
  grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.68)');
  grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSpotlightPoolTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  grad.addColorStop(0, 'rgba(255, 245, 224, 0.44)');
  grad.addColorStop(0.5, 'rgba(255, 240, 210, 0.16)');
  grad.addColorStop(0.82, 'rgba(255, 236, 195, 0.04)');
  grad.addColorStop(1, 'rgba(255, 236, 195, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPodiumDeckPBR(maxAniso: number): {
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

  const cx = size / 2;
  const cy = size / 2;

  const baseGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 256);
  baseGrad.addColorStop(0, '#2a3546');
  baseGrad.addColorStop(0.55, '#1d2634');
  baseGrad.addColorStop(1, '#111822');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = 'rgb(126,126,126)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(108,108,108)';
  rCtx.fillRect(0, 0, size, size);

  // Radial brushed metal grain
  for (let i = 0; i < 420; i++) {
    const r = 18 + (i * 0.55);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, (i * 1.3) % (Math.PI * 2), ((i * 1.3) % (Math.PI * 2)) + 1.4);
    ctx.stroke();
  }

  // Diamond-plate tread embossing inside inner deck
  for (let y = 24; y < size - 24; y += 22) {
    for (let x = 24; x < size - 24; x += 22) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > 225 * 225) continue;
      const diag = ((x + y) / 22) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;
      [ctx, bCtx, rCtx].forEach((c, idx) => {
        c.save();
        c.translate(x, y);
        c.rotate(diag);
        c.fillStyle =
          idx === 0
            ? 'rgba(180,200,225,0.09)'
            : idx === 1
              ? 'rgb(178,178,178)'
              : 'rgb(76,76,76)';
        c.fillRect(-5, -1.6, 10, 3.2);
        c.restore();
      });
    }
  }

  // Concentric tactical calibration rings & radial ticks
  [105, 168, 224].forEach((radius, idx) => {
    ctx.strokeStyle = idx === 2 ? 'rgba(250,204,21,0.34)' : 'rgba(148,163,184,0.22)';
    ctx.lineWidth = idx === 2 ? 3 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    bCtx.strokeStyle = 'rgb(75,75,75)';
    bCtx.lineWidth = 3;
    bCtx.beginPath();
    bCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    bCtx.stroke();
  });

  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    ctx.strokeStyle = i % 6 === 0 ? 'rgba(248,250,252,0.38)' : 'rgba(148,163,184,0.18)';
    ctx.lineWidth = i % 6 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 185, cy + Math.sin(ang) * 185);
    ctx.lineTo(cx + Math.cos(ang) * 218, cy + Math.sin(ang) * 218);
    ctx.stroke();
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = Math.max(1, maxAniso);
    return t;
  };

  return {
    map: setup(cColor, true),
    bumpMap: setup(cBump, false),
    roughnessMap: setup(cRough, false),
  };
}

function createHazardChevronTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181d26';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#d97706';
  for (let x = -h; x < w + h; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + 24, h);
    ctx.lineTo(x + 24 + h * 0.7, 0);
    ctx.lineTo(x + h * 0.7, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Dark weathered wear & top/bottom metallic lip
  ctx.fillStyle = 'rgba(10, 14, 20, 0.35)';
  for (let i = 0; i < 320; i++) {
    ctx.fillRect((i * 79) % w, (i * 37) % h, 3, 2);
  }
  ctx.fillStyle = '#0f141c';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillRect(0, h - 14, w, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.max(1, maxAniso);
  return tex;
}

function createUniformPBR(
  team: TeamId,
  maxAniso: number
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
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

  const isCT = team === 'CT';
  ctx.fillStyle = isCT ? '#223346' : '#584c36';
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = 'rgb(122,122,122)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(206,206,206)';
  rCtx.fillRect(0, 0, size, size);

  // Digital tactical camo blotches
  const palette = isCT
    ? ['#182433', '#2b4057', '#141e29', '#314961']
    : ['#463c2a', '#695c42', '#393224', '#756649'];
  let seed = isCT ? 1337 : 4242;
  for (let i = 0; i < 220; i++) {
    seed = (seed * 16807) % 2147483647;
    const x = (seed % 32) * 8;
    seed = (seed * 16807) % 2147483647;
    const y = (seed % 32) * 8;
    seed = (seed * 16807) % 2147483647;
    const bw = 12 + (seed % 28);
    const bh = 8 + ((seed >> 3) % 20);
    ctx.fillStyle = palette[i % palette.length];
    ctx.fillRect(x, y, bw, bh);
  }

  // Ripstop crosshatch weave + fabric micro-creases
  bCtx.strokeStyle = 'rgb(164,164,164)';
  bCtx.lineWidth = 1;
  rCtx.strokeStyle = 'rgb(184,184,184)';
  rCtx.lineWidth = 1;
  for (let i = 0; i < size; i += 6) {
    [bCtx, rCtx].forEach((c) => {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, size);
      c.moveTo(0, i);
      c.lineTo(size, i);
      c.stroke();
    });
  }

  // Diagonal tactical fold/seam lines
  for (let s = 0; s < 14; s++) {
    const sy = s * 18 + 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.bezierCurveTo(size * 0.35, sy + 5, size * 0.65, sy - 4, size, sy + 2);
    ctx.stroke();

    bCtx.strokeStyle = 'rgb(96,96,96)';
    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(0, sy);
    bCtx.bezierCurveTo(size * 0.35, sy + 5, size * 0.65, sy - 4, size, sy + 2);
    bCtx.stroke();
  }

  const setup = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = Math.max(1, maxAniso);
    return t;
  };

  return {
    map: setup(cColor, true),
    bumpMap: setup(cBump, false),
    roughnessMap: setup(cRough, false),
  };
}

function createVestCorduraPBR(
  team: TeamId,
  maxAniso: number
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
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

  const isCT = team === 'CT';
  ctx.fillStyle = isCT ? '#17222f' : '#2a2c23';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(112,112,112)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(168,168,168)';
  rCtx.fillRect(0, 0, size, size);

  // Heavy ballistic Cordura grain
  for (let i = 0; i < 4200; i++) {
    const px = (i * 53) % size;
    const py = (i * 97) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(px, py, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? 'rgb(142,142,142)' : 'rgb(96,96,96)';
    bCtx.fillRect(px, py, 2, 2);
  }

  // Horizontal PALS/MOLLE webbing rows + bartack stitches
  for (let y = 16; y < size; y += 32) {
    ctx.fillStyle = isCT ? '#0f1722' : '#1d1f18';
    ctx.fillRect(0, y, size, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, y, size, 2);

    bCtx.fillStyle = 'rgb(198,198,198)';
    bCtx.fillRect(0, y, size, 12);
    rCtx.fillStyle = 'rgb(122,122,122)';
    rCtx.fillRect(0, y, size, 12);

    for (let x = 16; x < size; x += 32) {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.18)';
      ctx.fillRect(x, y + 2, 2, 8);
    }
  }

  const setup = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = Math.max(1, maxAniso);
    return t;
  };

  return {
    map: setup(cColor, true),
    bumpMap: setup(cBump, false),
    roughnessMap: setup(cRough, false),
  };
}

function createBootLeatherPBR(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 128;
  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = '#151920';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(126,126,126)';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const px = (i * 37) % size;
    const py = (i * 71) % size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(px, py, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? 'rgb(160,160,160)' : 'rgb(96,96,96)';
    bCtx.fillRect(px, py, 2, 2);
  }

  // Toe scuff highlights
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 10; k++) {
    ctx.beginPath();
    ctx.moveTo((k * 17) % size, (k * 29) % size);
    ctx.lineTo(((k * 17) % size) + 12, ((k * 29) % size) + 4);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = Math.max(1, maxAniso);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.anisotropy = Math.max(1, maxAniso);

  return { map, bumpMap };
}

function createUnitPatchTexture(team: TeamId, maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const isCT = team === 'CT';

  ctx.fillStyle = isCT ? '#0f172a' : '#261f18';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = isCT ? '#38bdf8' : '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  ctx.fillStyle = isCT ? '#38bdf8' : '#f59e0b';
  ctx.beginPath();
  if (isCT) {
    // Tactical shield chevron emblem
    ctx.moveTo(64, 24);
    ctx.lineTo(96, 40);
    ctx.lineTo(88, 84);
    ctx.lineTo(64, 104);
    ctx.lineTo(40, 84);
    ctx.lineTo(32, 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(46, 56, 36, 8);
    ctx.fillRect(58, 44, 12, 32);
  } else {
    // Tactical spearhead / star emblem
    ctx.moveTo(64, 22);
    ctx.lineTo(98, 96);
    ctx.lineTo(64, 78);
    ctx.lineTo(30, 96);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.max(1, maxAniso);
  return tex;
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

function buildOperativeWithWeapon(
  team: TeamId,
  weaponId: SkinWeaponId,
  skin: WeaponSkin,
  maxAniso: number
): {
  root: THREE.Group;
  upperBody: THREE.Group;
  weaponMount: THREE.Group;
  baseWeaponPosY: number;
  baseWeaponRotX: number;
  baseWeaponRotZ: number;
  updateWeaponEffect?: (elapsedSec: number) => void;
  dispose: () => void;
} {
  const root = new THREE.Group();
  const upperBody = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const isCT = team === 'CT';
  const uniformPBR = createUniformPBR(team, maxAniso);
  const vestPBR = createVestCorduraPBR(team, maxAniso);
  const bootPBR = createBootLeatherPBR(maxAniso);
  const patchTex = createUnitPatchTexture(team, maxAniso);
  const bootShadowTex = createBootContactShadowTexture();
  textures.push(
    uniformPBR.map,
    uniformPBR.bumpMap,
    uniformPBR.roughnessMap,
    vestPBR.map,
    vestPBR.bumpMap,
    vestPBR.roughnessMap,
    bootPBR.map,
    bootPBR.bumpMap,
    patchTex,
    bootShadowTex
  );

  const clothMat = new THREE.MeshStandardMaterial({
    map: uniformPBR.map,
    bumpMap: uniformPBR.bumpMap,
    bumpScale: 0.015,
    roughnessMap: uniformPBR.roughnessMap,
    roughness: 0.86,
    metalness: 0.04,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0xcad6e3 : 0xd6cfc2,
    map: uniformPBR.map,
    bumpMap: uniformPBR.bumpMap,
    bumpScale: 0.015,
    roughnessMap: uniformPBR.roughnessMap,
    roughness: 0.86,
    metalness: 0.04,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    map: vestPBR.map,
    bumpMap: vestPBR.bumpMap,
    bumpScale: 0.022,
    roughnessMap: vestPBR.roughnessMap,
    roughness: 0.72,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    map: bootPBR.map,
    bumpMap: bootPBR.bumpMap,
    bumpScale: 0.015,
    roughness: 0.56,
    metalness: 0.14,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    map: bootPBR.map,
    bumpMap: bootPBR.bumpMap,
    bumpScale: 0.014,
    roughness: 0.62,
    metalness: 0.08,
  });
  const skinToneMat = new THREE.MeshStandardMaterial({
    color: 0xc99c7c,
    roughness: 0.66,
    metalness: 0.02,
  });
  const gearMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x263547 : 0x8f3a2a,
    roughness: 0.54,
    metalness: 0.22,
  });
  const patchMat = new THREE.MeshStandardMaterial({
    map: patchTex,
    roughness: 0.72,
    metalness: 0.06,
  });
  const chemLightMat = new THREE.MeshBasicMaterial({
    color: isCT ? 0x38bdf8 : 0xf59e0b,
  });
  const bootShadowMat = new THREE.MeshBasicMaterial({
    map: bootShadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  materials.push(
    clothMat,
    pantsMat,
    vestMat,
    bootMat,
    gloveMat,
    skinToneMat,
    gearMat,
    patchMat,
    chemLightMat,
    bootShadowMat
  );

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

  // Sculpted Anatomical Legs & Detailed Combat Boots
  const bootShadowGeo = new THREE.PlaneGeometry(0.28, 0.45);
  geometries.push(bootShadowGeo);

  const buildLobbyLeg = (side: -1 | 1, stepZ: number, yaw: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.145, 0.85, stepZ);
    legGroup.rotation.y = yaw;
    root.add(legGroup);

    mkPart(new THREE.CapsuleGeometry(0.095, 0.25, 6, 12), pantsMat, 0, -0.2, 0.01, 0.04, 0, -side * 0.03, legGroup);
    mkPart(new THREE.CapsuleGeometry(0.08, 0.24, 6, 12), pantsMat, 0, -0.52, -0.01, -0.04, 0, 0, legGroup);
    // Knee pad + elastic retention straps
    mkPart(new THREE.SphereGeometry(0.075, 10, 8), vestMat, 0, -0.37, 0.08, 0, 0, 0, legGroup).scale.set(1.05, 1.15, 0.55);
    mkPart(new THREE.CylinderGeometry(0.084, 0.084, 0.022, 12), bootMat, 0, -0.34, 0.005, 0, 0, 0, legGroup);
    mkPart(new THREE.CylinderGeometry(0.082, 0.082, 0.022, 12), bootMat, 0, -0.40, 0.005, 0, 0, 0, legGroup);

    // Boot shaft, reinforced toe cap, ankle laces & lugged outsole
    mkPart(new THREE.CylinderGeometry(0.078, 0.086, 0.14, 12), bootMat, 0, -0.695, 0.0, 0, 0, 0, legGroup);
    mkPart(new THREE.CapsuleGeometry(0.072, 0.13, 6, 10), bootMat, 0, -0.785, 0.06, Math.PI / 2, 0, 0, legGroup);
    mkPart(new THREE.SphereGeometry(0.068, 10, 8), gearMat, 0, -0.79, 0.14, 0, 0, 0, legGroup).scale.set(1.02, 0.65, 0.9);
    mkPart(new THREE.BoxGeometry(0.162, 0.038, 0.3), bootMat, 0, -0.827, 0.055, 0, 0, 0, legGroup);

    // Crisp combat-boot contact shadow directly beneath each sole on the podium deck
    const bShadow = new THREE.Mesh(bootShadowGeo, bootShadowMat);
    bShadow.rotation.x = -Math.PI / 2;
    bShadow.position.set(0, -0.8465, 0.058);
    legGroup.add(bShadow);
    return legGroup;
  };
  buildLobbyLeg(-1, -0.02, 0.14);
  const rightLeg = buildLobbyLeg(1, 0.04, -0.12);
  // Drop-leg tactical holster + double retention thigh straps
  mkPart(new THREE.BoxGeometry(0.065, 0.17, 0.12), vestMat, 0.098, -0.19, 0.01, 0, 0, -0.05, rightLeg);
  mkPart(new THREE.CylinderGeometry(0.102, 0.102, 0.024, 12), bootMat, 0, -0.16, 0.01, 0, 0, 0, rightLeg);
  mkPart(new THREE.CylinderGeometry(0.098, 0.098, 0.024, 12), bootMat, 0, -0.24, 0.01, 0, 0, 0, rightLeg);

  // Pelvis + Tactical Duty Belt & Buckle
  mkPart(new THREE.CapsuleGeometry(0.16, 0.18, 6, 12), pantsMat, 0, 0.85, 0, 0, 0, Math.PI / 2).scale.set(0.85, 1, 0.72);
  mkPart(new THREE.CylinderGeometry(0.22, 0.23, 0.085, 16), bootMat, 0, 0.88, 0.01).scale.set(1.12, 1, 0.72);
  mkPart(new THREE.BoxGeometry(0.075, 0.06, 0.03), gearMat, 0, 0.88, 0.175);

  upperBody.position.set(0, 0.88, 0);
  upperBody.rotation.y = -0.22;
  root.add(upperBody);

  // Anatomical Chest + Beveled Plate Carrier + MOLLE Pouches + Shoulder Armor + Tactical Gear
  mkPart(new THREE.CylinderGeometry(0.235, 0.195, 0.56, 14), clothMat, 0, 0.31, 0, 0, 0, 0, upperBody).scale.set(1.08, 1, 0.68);
  mkPart(makePlateCarrierGeo(0.46, 0.44, 0.27), vestMat, 0, 0.33, 0.005, 0, 0, 0, upperBody);
  [-0.125, 0, 0.125].forEach((px) => {
    mkPart(new THREE.BoxGeometry(0.092, 0.155, 0.058), gearMat, px, 0.22, 0.178, 0, 0, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.084, 0.036, 0.062), bootMat, px, 0.28, 0.18, 0, 0, 0, upperBody);
  });
  // Chest unit insignia patch, PTT radio speaker mic, and glowstick
  mkPart(new THREE.BoxGeometry(0.11, 0.052, 0.015), patchMat, 0.06, 0.43, 0.164, 0, 0, 0, upperBody);
  mkPart(new THREE.BoxGeometry(0.048, 0.072, 0.032), bootMat, -0.145, 0.45, 0.158, 0.1, 0.12, 0, upperBody);
  mkPart(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 8), chemLightMat, -0.16, 0.35, 0.17, 0, 0, 0.18, upperBody);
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
    // Helmet NVG shroud + side ARC accessory rails + counterweight pack
    mkPart(new THREE.BoxGeometry(0.072, 0.062, 0.025), bootMat, 0.032, 0.88, 0.175, -0.15, 0.2, 0, upperBody);
    mkPart(new THREE.BoxGeometry(0.08, 0.055, 0.04), vestMat, -0.028, 0.83, -0.165, 0.12, 0.2, 0, upperBody);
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
      mkPart(
        new THREE.BoxGeometry(0.02, 0.026, 0.12),
        bootMat,
        side * 0.165,
        0.84,
        0.01,
        0,
        0.2,
        0,
        upperBody
      );
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.14,
      metalness: 0.65,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.42,
    });
    materials.push(visorMat);
    mkPart(
      new THREE.CylinderGeometry(0.152, 0.152, 0.068, 18, 1, false, -0.78, 1.56),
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
      new THREE.SphereGeometry(0.168, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      gearMat,
      0,
      0.82,
      0.02,
      0,
      0.2,
      0,
      upperBody
    ).scale.set(0.98, 0.92, 1.05);
    mkPart(new THREE.TorusGeometry(0.145, 0.032, 10, 20), gearMat, 0, 0.84, 0.02, Math.PI / 2 - 0.18, 0, -0.2, upperBody);
    mkPart(new THREE.CapsuleGeometry(0.08, 0.14, 6, 12), gearMat, -0.02, 0.67, -0.11, 0.18, 0.2, 0, upperBody).scale.set(1.2, 1, 0.45);
    const shadesMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.12,
      metalness: 0.72,
    });
    materials.push(shadesMat);
    mkPart(
      new THREE.CylinderGeometry(0.148, 0.148, 0.06, 18, 1, false, -0.72, 1.44),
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

  // Sculpted Cylindrical Arms + Shoulder Unit Patches + Knuckle-Armored Gloves
  const isOneHanded = weaponId === 'deagle' || weaponId === 'knife';
  if (isOneHanded) {
    mkPart(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, 0.33, 0.41, 0.08, -0.58, 0, -0.14, upperBody);
    mkPart(new THREE.BoxGeometry(0.014, 0.072, 0.072), patchMat, 0.39, 0.45, 0.04, -0.45, 0, -0.14, upperBody);
    mkPart(new THREE.CapsuleGeometry(0.056, 0.21, 6, 10), clothMat, 0.26, 0.34, 0.29, -1.25, 0.35, 0, upperBody);
    mkPart(new THREE.SphereGeometry(0.056, 10, 8), gloveMat, 0.16, 0.36, 0.42, 0, 0.2, 0, upperBody).scale.set(1.05, 0.88, 1.25);

    mkPart(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, -0.33, 0.39, 0.03, -0.3, 0, 0.15, upperBody);
    mkPart(new THREE.BoxGeometry(0.014, 0.072, 0.072), patchMat, -0.39, 0.43, 0.01, -0.25, 0, 0.15, upperBody);
    mkPart(new THREE.CapsuleGeometry(0.056, 0.2, 6, 10), clothMat, -0.25, 0.27, 0.22, -1.0, -0.45, 0, upperBody);
    mkPart(new THREE.SphereGeometry(0.056, 10, 8), gloveMat, -0.1, 0.32, 0.35, 0, 0.2, 0, upperBody).scale.set(1.05, 0.88, 1.25);
  } else {
    mkPart(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, 0.33, 0.4, 0.06, -0.62, 0, -0.15, upperBody);
    mkPart(new THREE.BoxGeometry(0.014, 0.072, 0.072), patchMat, 0.39, 0.44, 0.02, -0.45, 0, -0.15, upperBody);
    mkPart(new THREE.CapsuleGeometry(0.056, 0.21, 6, 10), clothMat, 0.23, 0.29, 0.25, -1.35, 0.5, 0, upperBody);
    mkPart(new THREE.SphereGeometry(0.056, 10, 8), gloveMat, 0.13, 0.31, 0.33, 0, 0.45, 0, upperBody).scale.set(1.05, 0.88, 1.25);

    mkPart(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, -0.33, 0.4, 0.1, -0.78, 0, 0.2, upperBody);
    mkPart(new THREE.BoxGeometry(0.014, 0.072, 0.072), patchMat, -0.39, 0.44, 0.06, -0.55, 0, 0.2, upperBody);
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
    weaponMount,
    baseWeaponPosY: weaponMount.position.y,
    baseWeaponRotX: weaponMount.rotation.x,
    baseWeaponRotZ: weaponMount.rotation.z,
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
  paused = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const holderRef = useRef<THREE.Group | null>(null);
  const builtRef = useRef<ReturnType<typeof buildOperativeWithWeapon> | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const outerRingMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const backdropRef = useRef<DesertLobbyBackdrop | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const kickerLightRef = useRef<THREE.DirectionalLight | null>(null);
  const podiumSpotRef = useRef<THREE.SpotLight | null>(null);
  const maxAnisoRef = useRef(4);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const resumeLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!paused) {
      resumeLoopRef.current?.();
    }
  }, [paused]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde2f2);
    scene.fog = new THREE.FogExp2(0xead6b6, 0.022);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 90);
    camera.position.set(0.0, 1.24, 4.1);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);
    maxAnisoRef.current = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // Crisp IBL reflections for weapon finishes, visors, and metallic platform trim
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // Cool sky / warm desert sand hemisphere bounce
    const hemi = new THREE.HemisphereLight(0xa4d2ff, 0xc79a63, 0.92);
    scene.add(hemi);

    // Warm golden Mediterranean sunlight key light casting soft ground & boot shadows
    const keyLight = new THREE.DirectionalLight(0xffebc8, 2.25);
    keyLight.position.set(4.5, 6.2, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 26;
      const d = 8.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    // Overhead Podium Accent Fill highlighting operative gear
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, 0.45, 0);
    scene.add(spotTarget);

    const podiumSpot = new THREE.SpotLight(0xfff6e3, 14, 14, 0.48, 0.72, 1.4);
    podiumSpot.position.set(0.3, 4.8, 1.2);
    podiumSpot.target = spotTarget;
    scene.add(podiumSpot);
    podiumSpotRef.current = podiumSpot;

    // Subtle rim lights separating operative silhouette from warm sandstone towers
    const rimLight = new THREE.DirectionalLight(team === 'CT' ? 0x19bceb : 0xffc928, 1.35);
    rimLight.position.set(-3.2, 2.8, -2.8);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    const kickerLight = new THREE.DirectionalLight(0xffe4b5, 0.85);
    kickerLight.position.set(3.2, 2.3, -2.6);
    scene.add(kickerLight);
    kickerLightRef.current = kickerLight;

    // 360-degree Sunlit Mediterranean Desert Military Base Environment
    const desertBackdrop = buildDesertLobbyBackdrop(team, maxAnisoRef.current);
    backdropRef.current = desertBackdrop;
    scene.add(desertBackdrop.group);

    // Multi-tiered Circular Illuminated Navy / Yellow / Blue Platform
    const stageGroup = new THREE.Group();
    const deckPBR = createPodiumDeckPBR(maxAnisoRef.current);
    const hazardTex = createHazardChevronTexture(maxAnisoRef.current);
    const spotPoolTex = createSpotlightPoolTexture();

    const pedBaseGeo = new THREE.CylinderGeometry(1.12, 1.26, 0.065, 48);
    const pedBaseMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.44,
      metalness: 0.62,
    });
    const pedBaseMesh = new THREE.Mesh(pedBaseGeo, pedBaseMat);
    pedBaseMesh.position.y = -0.11;
    pedBaseMesh.receiveShadow = true;
    stageGroup.add(pedBaseMesh);

    const pedCollarGeo = new THREE.CylinderGeometry(0.96, 1.09, 0.055, 48);
    const pedCollarMat = new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.56,
      metalness: 0.28,
    });
    const pedCollarMesh = new THREE.Mesh(pedCollarGeo, pedCollarMat);
    pedCollarMesh.position.y = -0.056;
    pedCollarMesh.receiveShadow = true;
    stageGroup.add(pedCollarMesh);

    const pedGeo = new THREE.CylinderGeometry(0.88, 0.94, 0.036, 48);
    const pedMat = new THREE.MeshStandardMaterial({
      map: deckPBR.map,
      bumpMap: deckPBR.bumpMap,
      bumpScale: 0.015,
      roughnessMap: deckPBR.roughnessMap,
      roughness: 0.4,
      metalness: 0.72,
    });
    const pedMesh = new THREE.Mesh(pedGeo, pedMat);
    pedMesh.position.y = -0.018;
    pedMesh.receiveShadow = true;
    stageGroup.add(pedMesh);

    const accentHex = team === 'CT' ? 0x19bceb : 0xffc928;
    const ringGeo = new THREE.RingGeometry(0.84, 0.895, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
    });
    ringMatRef.current = ringMat;
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.002;
    stageGroup.add(ringMesh);

    const outerRingGeo = new THREE.RingGeometry(1.18, 1.24, 64);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: team === 'CT' ? 0x19bceb : 0xffc928,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    outerRingMatRef.current = outerRingMat;
    const outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRingMesh.rotation.x = -Math.PI / 2;
    outerRingMesh.position.y = -0.132;
    stageGroup.add(outerRingMesh);

    // Subtle warm illuminated spotlight pool on podium surface
    const poolGeo = new THREE.PlaneGeometry(1.85, 1.85);
    const poolMat = new THREE.MeshBasicMaterial({
      map: spotPoolTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const poolMesh = new THREE.Mesh(poolGeo, poolMat);
    poolMesh.rotation.x = -Math.PI / 2;
    poolMesh.position.y = 0.0018;
    stageGroup.add(poolMesh);

    // Ambient stance occlusion shadow directly beneath operative
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.16, 0.96);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, 0.0026, 0.04);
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
    let loopActive = false;
    const startTime = performance.now();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      loopActive = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as Partial<WebGL2RenderingContext> | null;
      if (!gl || typeof gl.fenceSync !== 'function' || typeof gl.getSyncParameter !== 'function') {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE!, 0);
      gl.flush?.();
      const poll = () => {
        if (disposed || pausedRef.current) {
          loopActive = false;
          return;
        }
        const state = sync ? gl.getSyncParameter!(sync, gl.SYNC_STATUS!) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync?.(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed || pausedRef.current) {
        loopActive = false;
        return;
      }
      loopActive = true;
      const elapsed = (performance.now() - startTime) * 0.001;

      if (builtRef.current) {
        const b = builtRef.current;
        // Natural breathing, torso sway, and subtle weapon bob
        b.upperBody.position.y = 0.88 + Math.sin(elapsed * 1.9) * 0.012;
        b.upperBody.rotation.y = -0.22 + Math.sin(elapsed * 0.72) * 0.032;
        b.upperBody.rotation.z = Math.sin(elapsed * 0.95) * 0.009;
        b.weaponMount.position.y = b.baseWeaponPosY + Math.sin(elapsed * 1.9 + 0.45) * 0.008;
        b.weaponMount.rotation.x = b.baseWeaponRotX + Math.sin(elapsed * 1.35) * 0.016;
        b.weaponMount.rotation.z = b.baseWeaponRotZ + Math.cos(elapsed * 0.9) * 0.01;
        b.updateWeaponEffect?.(elapsed);
      }

      if (outerRingMatRef.current) {
        outerRingMatRef.current.opacity = 0.42 + Math.sin(elapsed * 2.2) * 0.16;
      }

      desertBackdrop.update(elapsed);

      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    resumeLoopRef.current = () => {
      if (!disposed && !pausedRef.current && !loopActive) {
        tick();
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
    if (!pausedRef.current) {
      tick();
    }

    return () => {
      disposed = true;
      loopActive = false;
      resumeLoopRef.current = null;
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
      backdropRef.current = null;
      desertBackdrop.dispose();
      envRT.dispose();
      deckPBR.map.dispose();
      deckPBR.bumpMap.dispose();
      deckPBR.roughnessMap.dispose();
      hazardTex.dispose();
      spotPoolTex.dispose();
      pedBaseGeo.dispose();
      pedBaseMat.dispose();
      pedCollarGeo.dispose();
      pedCollarMat.dispose();
      pedGeo.dispose();
      pedMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      poolGeo.dispose();
      poolMat.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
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

    const accentHex = team === 'CT' ? 0x19bceb : 0xffc928;
    if (ringMatRef.current) {
      ringMatRef.current.color.setHex(accentHex);
    }
    if (outerRingMatRef.current) {
      outerRingMatRef.current.color.setHex(accentHex);
    }
    backdropRef.current?.setTeamAccent(team);
    if (rimLightRef.current) {
      rimLightRef.current.color.setHex(accentHex);
    }
    if (kickerLightRef.current) {
      kickerLightRef.current.color.setHex(team === 'CT' ? 0xbae6fd : 0xffe4b5);
    }
    if (podiumSpotRef.current) {
      podiumSpotRef.current.color.setHex(team === 'CT' ? 0xf0f9ff : 0xfff6e3);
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
