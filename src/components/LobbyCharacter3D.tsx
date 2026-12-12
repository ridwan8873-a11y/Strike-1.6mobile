import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildWeaponModel } from '../engine/weaponModels';
import type { SkinWeaponId, TeamId, WeaponSkin } from '../types/game';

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

function createSpotlightConeTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.12)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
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

function createCorrugatedWallPBR(
  team: TeamId,
  maxAniso: number
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = '#253142';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = 'rgb(126,126,126)';
  bCtx.fillRect(0, 0, w, h);

  // Corrugated vertical ribs
  for (let x = 0; x < w; x += 24) {
    const ribGrad = ctx.createLinearGradient(x, 0, x + 24, 0);
    ribGrad.addColorStop(0, '#1a2330');
    ribGrad.addColorStop(0.35, '#2f3e52');
    ribGrad.addColorStop(0.65, '#273446');
    ribGrad.addColorStop(1, '#161e29');
    ctx.fillStyle = ribGrad;
    ctx.fillRect(x, 0, 24, h);

    const bGrad = bCtx.createLinearGradient(x, 0, x + 24, 0);
    bGrad.addColorStop(0, 'rgb(65,65,65)');
    bGrad.addColorStop(0.45, 'rgb(200,200,200)');
    bGrad.addColorStop(1, 'rgb(65,65,65)');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(x, 0, 24, h);
  }

  // Horizontal panel seams & rivets
  [128, 256, 384].forEach((y) => {
    ctx.fillStyle = '#111822';
    ctx.fillRect(0, y - 3, w, 6);
    bCtx.fillStyle = 'rgb(40,40,40)';
    bCtx.fillRect(0, y - 3, w, 6);

    for (let x = 12; x < w; x += 48) {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.fillRect(x, y - 10, 4, 4);
      ctx.fillRect(x, y + 6, 4, 4);
    }
  });

  // Lower grime weathering + caution stencil band
  const grime = ctx.createLinearGradient(0, h * 0.65, 0, h);
  grime.addColorStop(0, 'rgba(8, 12, 18, 0)');
  grime.addColorStop(1, 'rgba(8, 12, 18, 0.65)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);

  ctx.fillStyle = team === 'CT' ? 'rgba(56, 189, 248, 0.42)' : 'rgba(245, 158, 11, 0.42)';
  ctx.fillRect(0, h - 54, w, 12);

  // Stenciled hangar bay number
  ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.font = 'bold 42px monospace';
  ctx.fillText('BAY-04', 44, 198);
  ctx.font = 'bold 18px monospace';
  ctx.fillText('STRIKE OPS SECTOR // RESTRICTED', 44, 226);

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = Math.max(1, maxAniso);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.anisotropy = Math.max(1, maxAniso);

  return { map, bumpMap };
}

function createSteelBeamPBR(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = '#1c2533';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = 'rgb(126,126,126)';
  bCtx.fillRect(0, 0, w, h);

  // Brushed industrial grain & flange edges
  for (let i = 0; i < 2000; i++) {
    const px = (i * 41) % w;
    const py = (i * 113) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.1)';
    ctx.fillRect(px, py, 2, 6);
  }

  // Bolted splice plates & rivets
  [90, 250, 410].forEach((y) => {
    ctx.fillStyle = '#141b26';
    ctx.fillRect(0, y, w, 26);
    bCtx.fillStyle = 'rgb(185,185,185)';
    bCtx.fillRect(0, y, w, 26);
    for (let x = 22; x < w; x += 42) {
      ctx.fillStyle = 'rgba(148,163,184,0.4)';
      ctx.beginPath();
      ctx.arc(x, y + 13, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Base caution stripe at bottom of steel column
  ctx.fillStyle = '#b45309';
  for (let x = -40; x < w + 40; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + 18, h);
    ctx.lineTo(x + 36, h - 42);
    ctx.lineTo(x + 18, h - 42);
    ctx.closePath();
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = Math.max(1, maxAniso);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.anisotropy = Math.max(1, maxAniso);

  return { map, bumpMap };
}

function createMilitaryCratePBR(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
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

  ctx.fillStyle = '#3c4936';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(126,126,126)';
  bCtx.fillRect(0, 0, size, size);

  // Horizontal wooden/composite slats
  for (let y = 0; y < size; y += 42) {
    ctx.fillStyle = '#293225';
    ctx.fillRect(0, y, size, 4);
    bCtx.fillStyle = 'rgb(52,52,52)';
    bCtx.fillRect(0, y, size, 5);
  }

  // Outer reinforced brace border
  ctx.strokeStyle = '#2a3326';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, size - 22, size - 22);
  bCtx.strokeStyle = 'rgb(195,195,195)';
  bCtx.lineWidth = 22;
  bCtx.strokeRect(11, 11, size - 22, size - 22);

  // Military stencil markings
  ctx.fillStyle = 'rgba(245, 196, 81, 0.72)';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('5.56 NATO', 48, 108);
  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.fillText('ORDNANCE // LOT-16', 44, 138);
  ctx.fillRect(44, 154, 168, 4);
  ctx.fillText('FRAGILE - THIS SIDE UP', 44, 180);

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = Math.max(1, maxAniso);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.anisotropy = Math.max(1, maxAniso);

  return { map, bumpMap };
}

function createConcreteBarrierPBR(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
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

  ctx.fillStyle = '#6c665b';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2400; i++) {
    const px = (i * 59) % size;
    const py = (i * 103) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(px, py, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? 'rgb(162,162,162)' : 'rgb(94,94,94)';
    bCtx.fillRect(px, py, 2, 2);
  }

  // Hazard stripe band along top
  ctx.fillStyle = '#d97706';
  for (let x = -32; x < size + 32; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 42);
    ctx.lineTo(x + 16, 42);
    ctx.lineTo(x + 28, 12);
    ctx.lineTo(x + 12, 12);
    ctx.closePath();
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = Math.max(1, maxAniso);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.anisotropy = Math.max(1, maxAniso);

  return { map, bumpMap };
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

  const sunGlow = ctx.createRadialGradient(w * 0.5, h * 0.67, 12, w * 0.5, h * 0.67, 260);
  sunGlow.addColorStop(0, 'rgba(255, 196, 124, 0.38)');
  sunGlow.addColorStop(1, 'rgba(255, 196, 124, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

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
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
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

  for (let i = 0; i < 3600; i++) {
    const px = (i * 73) % size;
    const py = (i * 139) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.038)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(px, py, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? 'rgb(156,156,156)' : 'rgb(106,106,106)';
    bCtx.fillRect(px, py, 2, 2);
  }

  // Polished tactical hangar epoxy reflection puddles
  for (let p = 0; p < 6; p++) {
    const rx = ((p * 173 + 64) % 420) + 46;
    const ry = ((p * 251 + 92) % 420) + 46;
    const rg = rCtx.createRadialGradient(rx, ry, 8, rx, ry, 88);
    rg.addColorStop(0, 'rgb(38,38,38)');
    rg.addColorStop(1, 'rgba(145,145,145,0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(rx, ry, 88, 0, Math.PI * 2);
    rCtx.fill();
  }

  ctx.strokeStyle = 'rgba(8, 12, 18, 0.84)';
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

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.34)';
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
  wallMat: THREE.MeshStandardMaterial;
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
  const skyGeo = new THREE.SphereGeometry(26, 36, 20);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  geos.push(skyGeo);
  mats.push(skyMat);
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. High-detail concrete hangar deck floor with real bump & roughness PBR
  const floorPBR = createHangarFloorPBR(maxAniso);
  texs.push(floorPBR.map, floorPBR.bumpMap, floorPBR.roughnessMap);
  const floorGeo = new THREE.CircleGeometry(15, 48);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorPBR.map,
    bumpMap: floorPBR.bumpMap,
    bumpScale: 0.018,
    roughnessMap: floorPBR.roughnessMap,
    roughness: 0.56,
    metalness: 0.24,
  });
  geos.push(floorGeo);
  mats.push(floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -0.145;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Subtle floor perimeter warning ring around the podium
  const floorRingGeo = new THREE.RingGeometry(1.55, 1.62, 64);
  const floorRingMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
  });
  geos.push(floorRingGeo);
  mats.push(floorRingMat);
  const floorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = -0.14;
  group.add(floorRing);

  // Volumetric overhead spotlight cone aligned to overhead rig -> podium
  const coneTex = createSpotlightConeTexture();
  texs.push(coneTex);
  const beamGeo = new THREE.CylinderGeometry(0.24, 1.62, 4.7, 32, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    color: team === 'CT' ? 0xbae6fd : 0xfde68a,
    transparent: true,
    opacity: 0.085,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  geos.push(beamGeo);
  mats.push(beamMat);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0.08, 2.38, 0.14);
  beamMesh.rotation.z = 0.035;
  beamMesh.rotation.x = -0.04;
  group.add(beamMesh);

  // 3. Textured Structural Hangar Bay Columns, Corrugated Cladding & Overhead Gantry Trusses
  const steelPBR = createSteelBeamPBR(maxAniso);
  const wallPBR = createCorrugatedWallPBR(team, maxAniso);
  const concretePBR = createConcreteBarrierPBR(maxAniso);
  const cratePBR = createMilitaryCratePBR(maxAniso);
  texs.push(
    steelPBR.map,
    steelPBR.bumpMap,
    wallPBR.map,
    wallPBR.bumpMap,
    concretePBR.map,
    concretePBR.bumpMap,
    cratePBR.map,
    cratePBR.bumpMap
  );

  const steelMat = new THREE.MeshStandardMaterial({
    map: steelPBR.map,
    bumpMap: steelPBR.bumpMap,
    bumpScale: 0.025,
    roughness: 0.38,
    metalness: 0.72,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map,
    bumpMap: wallPBR.bumpMap,
    bumpScale: 0.032,
    roughness: 0.48,
    metalness: 0.58,
  });
  const concreteBarrierMat = new THREE.MeshStandardMaterial({
    map: concretePBR.map,
    bumpMap: concretePBR.bumpMap,
    bumpScale: 0.03,
    roughness: 0.88,
    metalness: 0.05,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    map: cratePBR.map,
    bumpMap: cratePBR.bumpMap,
    bumpScale: 0.025,
    roughness: 0.78,
    metalness: 0.08,
  });
  const crateStripeMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.45,
    metalness: 0.25,
  });
  const accentStripMat = new THREE.MeshBasicMaterial({
    color: team === 'CT' ? 0x38bdf8 : 0xf59e0b,
  });
  const lampLensMat = new THREE.MeshBasicMaterial({
    color: 0xfff7ed,
  });
  mats.push(
    steelMat,
    wallMat,
    concreteBarrierMat,
    crateMat,
    crateStripeMat,
    accentStripMat,
    lampLensMat
  );

  const pillarGeo = new THREE.BoxGeometry(0.46, 6.2, 0.58);
  const crossBeamGeo = new THREE.BoxGeometry(4.2, 0.36, 0.4);
  const stripGeo = new THREE.BoxGeometry(0.1, 2.8, 0.08);
  const backPanelGeo = new THREE.BoxGeometry(3.8, 3.8, 0.24);
  const rafterGeo = new THREE.BoxGeometry(0.24, 0.28, 6.2);
  geos.push(pillarGeo, crossBeamGeo, stripGeo, backPanelGeo, rafterGeo);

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
      Math.sin(angle) * (bayRadius - 0.32),
      2.1,
      Math.cos(angle) * (bayRadius - 0.32)
    );
    strip.rotation.y = angle;
    group.add(strip);

    const beam = new THREE.Mesh(crossBeamGeo, steelMat);
    beam.position.set(
      Math.sin(angle + 0.31) * (bayRadius - 0.2),
      5.75,
      Math.cos(angle + 0.31) * (bayRadius - 0.2)
    );
    beam.rotation.y = angle + 0.31;
    group.add(beam);

    if (i % 2 === 0) {
      const rafter = new THREE.Mesh(rafterGeo, steelMat);
      rafter.position.set(Math.sin(angle) * 4.2, 5.2, Math.cos(angle) * 4.2);
      rafter.rotation.y = angle;
      rafter.rotation.x = 0.14;
      group.add(rafter);
    }

    const isRearArch = pz < -4.5 && Math.abs(px) < 4.2;
    if (!isRearArch && i % 2 === 0) {
      const panel = new THREE.Mesh(backPanelGeo, wallMat);
      panel.position.set(
        Math.sin(angle + 0.31) * (bayRadius + 0.35),
        1.75,
        Math.cos(angle + 0.31) * (bayRadius + 0.35)
      );
      panel.rotation.y = angle + 0.31;
      group.add(panel);
    }
  }

  // Overhead Central Spotlight Rig / Truss & Lamp Cans above the Podium
  const trussRingGeo = new THREE.TorusGeometry(0.95, 0.065, 10, 32);
  const lampCanGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.26, 14);
  const lampLensGeo = new THREE.CircleGeometry(0.155, 14);
  geos.push(trussRingGeo, lampCanGeo, lampLensGeo);

  const trussRing = new THREE.Mesh(trussRingGeo, steelMat);
  trussRing.rotation.x = Math.PI / 2;
  trussRing.position.set(0.08, 4.72, 0.14);
  group.add(trussRing);

  [
    [0.2, 4.66, 0.48],
    [-0.52, 4.66, -0.22],
    [0.58, 4.66, -0.18],
  ].forEach(([lx, ly, lz]) => {
    const can = new THREE.Mesh(lampCanGeo, steelMat);
    can.position.set(lx, ly, lz);
    can.lookAt(0, 0.6, 0);
    can.rotateX(Math.PI / 2);
    group.add(can);

    const lens = new THREE.Mesh(lampLensGeo, lampLensMat);
    lens.position.set(lx, ly - 0.13, lz);
    lens.rotation.x = Math.PI / 2;
    group.add(lens);
  });

  // 4. Tactical Mid-ground Armory Props (Stenciled Military Cases, Steel Ammo Crates & Barriers)
  const crateGeo = new THREE.BoxGeometry(1.12, 0.88, 1.12);
  const crateFrameTopGeo = new THREE.BoxGeometry(1.18, 0.1, 1.18);
  const crateFrameBotGeo = new THREE.BoxGeometry(1.18, 0.12, 1.18);
  const crateLatchGeo = new THREE.BoxGeometry(0.16, 0.22, 1.16);
  const barrierGeo = new THREE.BoxGeometry(2.1, 0.62, 0.48);
  const barrierTopGeo = new THREE.BoxGeometry(2.1, 0.28, 0.28);
  geos.push(crateGeo, crateFrameTopGeo, crateFrameBotGeo, crateLatchGeo, barrierGeo, barrierTopGeo);

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e242b,
    roughness: 0.44,
    metalness: 0.55,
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

  // 5. Subdued Tactical Winter Pine & Hard-Shell Weapon Pelican Cases
  const treeBaseX = 2.15;
  const treeBaseZ = -2.45;
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1b3425, roughness: 0.88, metalness: 0.02 });
  const pineSnowMat = new THREE.MeshStandardMaterial({ color: 0xd9e2ec, roughness: 0.82, metalness: 0.02 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x473020, roughness: 0.9, metalness: 0.02 });
  const pelicanOliveMat = new THREE.MeshStandardMaterial({ color: 0x363f30, roughness: 0.62, metalness: 0.14 });
  const pelicanTanMat = new THREE.MeshStandardMaterial({ color: 0x625846, roughness: 0.62, metalness: 0.14 });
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

  // Warm tungsten bay marker beacons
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

  // Hard-shell rifle Pelican cases flanking the stage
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
  const dustCount = 62;
  const positions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const ang = (i / dustCount) * Math.PI * 2 * 3;
    const rad = 0.75 + ((i * 37) % 100) * 0.036;
    positions[i * 3] = Math.cos(ang) * rad;
    positions[i * 3 + 1] = ((i * 53) % 100) * 0.032;
    positions[i * 3 + 2] = Math.sin(ang) * rad;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xfde68a,
    size: 0.036,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  mats.push(dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  // 7. Toggleable Falling 3D Snow in the Lobby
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
    wallMat,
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
  paused = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const holderRef = useRef<THREE.Group | null>(null);
  const builtRef = useRef<ReturnType<typeof buildOperativeWithWeapon> | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const backdropStripMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const beamMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const kickerLightRef = useRef<THREE.DirectionalLight | null>(null);
  const podiumSpotRef = useRef<THREE.SpotLight | null>(null);
  const maxAnisoRef = useRef(4);
  const snowEnabledRef = useRef(snowEnabled);
  snowEnabledRef.current = snowEnabled;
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
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);
    maxAnisoRef.current = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const ambient = new THREE.AmbientLight(0xd8e2ee, 0.52);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x201c18, 0.72);
    scene.add(hemi);

    // Warm front-right tactical key light casting soft studio ground & boot shadows
    const keyLight = new THREE.DirectionalLight(0xffe6c0, 1.45);
    keyLight.position.set(2.5, 4.3, 3.0);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      const d = 1.7;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0004;
    }
    scene.add(keyLight);

    // Overhead Dramatic Podium Spotlight casting operative & boot shadows downward
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, 0.45, 0);
    scene.add(spotTarget);

    const podiumSpot = new THREE.SpotLight(0xfff4df, 18, 12, 0.42, 0.72, 1.5);
    podiumSpot.position.set(0.22, 4.65, 0.48);
    podiumSpot.target = spotTarget;
    podiumSpot.castShadow = !isSoftwareGl;
    if (podiumSpot.castShadow) {
      podiumSpot.shadow.mapSize.set(1024, 1024);
      podiumSpot.shadow.camera.near = 1.1;
      podiumSpot.shadow.camera.far = 9.0;
      podiumSpot.shadow.bias = -0.0004;
    }
    scene.add(podiumSpot);
    podiumSpotRef.current = podiumSpot;

    // Dual Rim Lights separating operative shoulders, helmet & rifle from hangar backdrop
    const rimLight = new THREE.DirectionalLight(team === 'CT' ? 0x38bdf8 : 0xfb923c, 1.65);
    rimLight.position.set(-2.6, 2.65, -2.5);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    const kickerLight = new THREE.DirectionalLight(team === 'CT' ? 0x93c5fd : 0xfcd34d, 1.05);
    kickerLight.position.set(2.6, 2.25, -2.35);
    scene.add(kickerLight);
    kickerLightRef.current = kickerLight;

    // 360-degree Tactical Operations Hangar Environment Backdrop
    const hangar = buildHangarBackdrop(team, maxAnisoRef.current);
    backdropStripMatRef.current = hangar.accentStripMat;
    beamMatRef.current = hangar.beamMat;
    scene.add(hangar.group);

    // Multi-tiered Textured Spotlight Podium
    const stageGroup = new THREE.Group();
    const deckPBR = createPodiumDeckPBR(maxAnisoRef.current);
    const hazardTex = createHazardChevronTexture(maxAnisoRef.current);
    const spotPoolTex = createSpotlightPoolTexture();

    const pedBaseGeo = new THREE.CylinderGeometry(1.04, 1.18, 0.06, 40);
    const pedBaseMat = new THREE.MeshStandardMaterial({
      color: 0x121923,
      roughness: 0.46,
      metalness: 0.58,
    });
    const pedBaseMesh = new THREE.Mesh(pedBaseGeo, pedBaseMat);
    pedBaseMesh.position.y = -0.11;
    pedBaseMesh.receiveShadow = true;
    stageGroup.add(pedBaseMesh);

    const pedCollarGeo = new THREE.CylinderGeometry(0.92, 1.03, 0.055, 40);
    const pedCollarMat = new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.62,
      metalness: 0.24,
    });
    const pedCollarMesh = new THREE.Mesh(pedCollarGeo, pedCollarMat);
    pedCollarMesh.position.y = -0.058;
    pedCollarMesh.receiveShadow = true;
    stageGroup.add(pedCollarMesh);

    const pedGeo = new THREE.CylinderGeometry(0.86, 0.91, 0.036, 40);
    const pedMat = new THREE.MeshStandardMaterial({
      map: deckPBR.map,
      bumpMap: deckPBR.bumpMap,
      bumpScale: 0.015,
      roughnessMap: deckPBR.roughnessMap,
      roughness: 0.42,
      metalness: 0.68,
    });
    const pedMesh = new THREE.Mesh(pedGeo, pedMat);
    pedMesh.position.y = -0.018;
    pedMesh.receiveShadow = true;
    stageGroup.add(pedMesh);

    const ringGeo = new THREE.RingGeometry(0.84, 0.885, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: team === 'CT' ? 0x38bdf8 : 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
    });
    ringMatRef.current = ringMat;
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.002;
    stageGroup.add(ringMesh);

    // Subtle illuminated spotlight pool on podium surface
    const poolGeo = new THREE.PlaneGeometry(1.75, 1.75);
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
    const shadowGeo = new THREE.PlaneGeometry(1.12, 0.94);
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

    const dustAttr = hangar.dustGeo.getAttribute('position') as THREE.BufferAttribute;
    const snowAttr = hangar.snowGeo.getAttribute('position') as THREE.BufferAttribute;

    const tick = () => {
      if (disposed || pausedRef.current) {
        loopActive = false;
        return;
      }
      loopActive = true;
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
      hangar.dispose();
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

    const accentHex = team === 'CT' ? 0x38bdf8 : 0xf59e0b;
    if (ringMatRef.current) {
      ringMatRef.current.color.setHex(accentHex);
    }
    if (backdropStripMatRef.current) {
      backdropStripMatRef.current.color.setHex(accentHex);
    }
    if (beamMatRef.current) {
      beamMatRef.current.color.setHex(team === 'CT' ? 0xbae6fd : 0xfde68a);
    }
    if (rimLightRef.current) {
      rimLightRef.current.color.setHex(team === 'CT' ? 0x38bdf8 : 0xfb923c);
    }
    if (kickerLightRef.current) {
      kickerLightRef.current.color.setHex(team === 'CT' ? 0x93c5fd : 0xfcd34d);
    }
    if (podiumSpotRef.current) {
      podiumSpotRef.current.color.setHex(team === 'CT' ? 0xf0f9ff : 0xfff4df);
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
