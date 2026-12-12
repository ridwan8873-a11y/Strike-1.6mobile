import * as THREE from 'three';
import type { WeaponSkin } from '../types/game';

export type MapTextureKind =
  | 'sandstone'
  | 'sand_floor'
  | 'crate'
  | 'blue_crate'
  | 'blue_door'
  | 'olive_metal'
  | 'terracotta_trim'
  | 'awning_red'
  | 'awning_cobalt'
  | 'dust16_sandstone'
  | 'dust16_floor'
  | 'dust16_tunnel_wall'
  | 'dust16_tunnel_floor'
  | 'dust16_wood_door'
  | 'dust16_trim'
  | 'dust16_crate'
  | 'aztec_stone'
  | 'aztec_floor'
  | 'aztec_moss_vine'
  | 'aztec_gold_relief'
  | 'aztec_wood_door'
  | 'aztec_bridge_wood'
  | 'aztec_foliage'
  | 'aztec_crate'
  | 'aztec_water'
  | 'ice_block'
  | 'ice_floor'
  | 'hazard_stripe'
  | 'metal_door'
  | 'mirage_tile'
  | 'mirage_carpet'
  | 'mirage_stucco'
  | 'mirage_cobble'
  | 'mirage_wood_door'
  | 'mirage_market_tile'
  | 'christmas_gift_red'
  | 'christmas_gift_green';

export interface MapPBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface SkinPBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

// Fast deterministic PRNG & tileable 2D value noise for realistic PBR textures
function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let n = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(x: number, y: number, period: number, seed: number): number {
  const gx = x * period;
  const gy = y * period;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, period, seed);
  const b = hash2D(ix + 1, iy, period, seed);
  const c = hash2D(ix, iy + 1, period, seed);
  const d = hash2D(ix + 1, iy + 1, period, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileableFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileableValueNoise(u, v, freq, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function applyPBRMicroDetail(
  colorCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  size: number,
  seed: number,
  grainStrength = 16,
  roughBase = 200,
  roughVar = 26,
  streakY = false
) {
  const cImg = colorCtx.getImageData(0, 0, size, size);
  const bImg = bumpCtx.getImageData(0, 0, size, size);
  const rImg = roughCtx.getImageData(0, 0, size, size);
  const cd = cImg.data;
  const bd = bImg.data;
  const rd = rImg.data;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const nMacro = tileableFbm(u, streakY ? v * 0.25 : v, 6, 3, seed);
      const nMicro = tileableValueNoise(u, streakY ? v * 0.25 : v, 28, seed + 511);
      const nCombined = nMacro * 0.62 + nMicro * 0.38 - 0.5;
      const idx = (py * size + px) * 4;

      const cDelta = Math.round(nCombined * grainStrength);
      cd[idx] = Math.max(0, Math.min(255, cd[idx] + cDelta));
      cd[idx + 1] = Math.max(0, Math.min(255, cd[idx + 1] + cDelta));
      cd[idx + 2] = Math.max(0, Math.min(255, cd[idx + 2] + Math.round(cDelta * 0.9)));

      const bVal = Math.max(0, Math.min(255, bd[idx] + Math.round(nCombined * 44)));
      bd[idx] = bVal;
      bd[idx + 1] = bVal;
      bd[idx + 2] = bVal;

      const baseR = rd[idx] === 128 ? roughBase : rd[idx];
      const rVal = Math.max(20, Math.min(255, baseR + Math.round(nCombined * roughVar)));
      rd[idx] = rVal;
      rd[idx + 1] = rVal;
      rd[idx + 2] = rVal;
    }
  }

  colorCtx.putImageData(cImg, 0, 0);
  bumpCtx.putImageData(bImg, 0, 0);
  roughCtx.putImageData(rImg, 0, 0);
}

export function createMapPBRTextures(
  kind: MapTextureKind,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): MapPBRTextureSet {
  const size = 512;
  const [cColor, ctx] = makeCanvas(size);
  const [cBump, bCtx] = makeCanvas(size);
  const [cRough, rCtx] = makeCanvas(size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(128,128,128)';
  rCtx.fillRect(0, 0, size, size);
  const rand = mulberry32(kind.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 1337));

  let grainStrength = 20;
  let streakY = false;
  let seed = 42;
  let roughBase = 206;
  let roughVar = 28;

  const drawMasonry = (
    bg: string,
    tones: string[],
    rows: number,
    cols: number,
    mortarCol: string,
    mortarW: number,
    mossPatches = 0
  ) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);
    const bh = size / rows;
    const bw = size / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * bh;
      const off = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + off;
        const tone = tones[Math.floor(rand() * tones.length)];
        ctx.fillStyle = tone;
        ctx.fillRect(x + mortarW * 0.5, y + mortarW * 0.5, bw - mortarW, bh - mortarW);

        // Beveled stone highlight & shadow inside block
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fillRect(x + mortarW, y + mortarW, bw - mortarW * 2, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x + mortarW, y + bh - mortarW - 4, bw - mortarW * 2, 4);

        const bVal = Math.round(136 + rand() * 38);
        bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        bCtx.fillRect(x + mortarW * 0.5, y + mortarW * 0.5, bw - mortarW, bh - mortarW);

        const rVal = Math.round(190 + rand() * 32);
        rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
        rCtx.fillRect(x + mortarW * 0.5, y + mortarW * 0.5, bw - mortarW, bh - mortarW);
      }
    }
    ctx.strokeStyle = mortarCol;
    ctx.lineWidth = mortarW;
    bCtx.strokeStyle = 'rgb(42,42,42)';
    bCtx.lineWidth = mortarW + 1;
    rCtx.strokeStyle = 'rgb(245,245,245)';
    rCtx.lineWidth = mortarW + 1;
    for (let r = 0; r <= rows; r++) {
      const y = r * bh;
      [ctx, bCtx, rCtx].forEach((g) => {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(size, y);
        g.stroke();
      });
      const off = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + off;
        [ctx, bCtx, rCtx].forEach((g) => {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x, y + bh);
          g.stroke();
        });
      }
    }

    if (mossPatches > 0) {
      for (let m = 0; m < mossPatches; m++) {
        const mx = rand() * size;
        const my = rand() * size;
        const mr = 14 + rand() * 38;
        const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
        mg.addColorStop(0, 'rgba(46, 94, 48, 0.44)');
        mg.addColorStop(1, 'rgba(46, 94, 48, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();

        bCtx.fillStyle = 'rgba(185,185,185,0.3)';
        bCtx.beginPath();
        bCtx.arc(mx, my, mr * 0.85, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  };

  if (kind === 'dust16_sandstone' || kind === 'sandstone') {
    seed = 101;
    drawMasonry(
      '#d1ba92',
      ['#d9c39b', '#cfb68c', '#e0ccaa', '#c6aa7e', '#d3bc94'],
      6,
      4,
      'rgba(92, 70, 44, 0.46)',
      4,
      0
    );
    const wGrad = ctx.createLinearGradient(0, 0, 0, size);
    wGrad.addColorStop(0, 'rgba(255, 246, 224, 0.14)');
    wGrad.addColorStop(0.68, 'rgba(0,0,0,0)');
    wGrad.addColorStop(1, 'rgba(58, 42, 24, 0.30)');
    ctx.fillStyle = wGrad;
    ctx.fillRect(0, 0, size, size);
    grainStrength = 28;
    roughBase = 224;
  } else if (kind === 'dust16_floor' || kind === 'sand_floor') {
    seed = 102;
    ctx.fillStyle = '#c8ae82';
    ctx.fillRect(0, 0, size, size);
    // Worn sandstone flagstones + drifted desert sand ripples
    ctx.strokeStyle = 'rgba(104, 80, 50, 0.24)';
    ctx.lineWidth = 3;
    bCtx.strokeStyle = 'rgb(75,75,75)';
    bCtx.lineWidth = 4;
    for (let y = 0; y < size; y += 128) {
      const off = (y / 128) % 2 === 0 ? 0 : 64;
      for (let x = -64; x < size; x += 128) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(235, 218, 184, 0.14)' : 'rgba(128, 98, 62, 0.12)';
        ctx.fillRect(x + off + 3, y + 3, 122, 122);
        ctx.strokeRect(x + off, y, 128, 128);
        bCtx.strokeRect(x + off, y, 128, 128);
      }
    }
    for (let i = 0; i < 42; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const sr = 20 + rand() * 52;
      const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
      sg.addColorStop(0, i % 2 === 0 ? 'rgba(238, 220, 186, 0.22)' : 'rgba(132, 102, 64, 0.18)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    grainStrength = 26;
    roughBase = 230;
  } else if (kind === 'dust16_tunnel_wall') {
    seed = 103;
    drawMasonry(
      '#7f7262',
      ['#8b7e6d', '#7c6f5f', '#948775', '#6e6253'],
      8,
      4,
      'rgba(32, 26, 20, 0.62)',
      4,
      6
    );
    grainStrength = 30;
    roughBase = 232;
  } else if (kind === 'dust16_tunnel_floor') {
    seed = 104;
    drawMasonry('#756a5c', ['#7d7263', '#6f6558', '#867a6b'], 4, 4, 'rgba(28, 24, 18, 0.62)', 5, 0);
    grainStrength = 28;
    roughBase = 226;
  } else if (kind === 'dust16_wood_door' || kind === 'mirage_wood_door' || kind === 'aztec_wood_door') {
    seed = 105;
    streakY = true;
    const baseHex =
      kind === 'dust16_wood_door' ? '#6d4728' : kind === 'mirage_wood_door' ? '#5c3a21' : '#4a3624';
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    const planks = kind === 'mirage_wood_door' ? 5 : 6;
    const pw = size / planks;
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(32,18,8,0.18)' : 'rgba(225,180,128,0.08)';
      ctx.fillRect(i * pw + 2, 0, pw - 4, size);
      ctx.fillStyle = 'rgba(18,10,4,0.72)';
      ctx.fillRect((i + 1) * pw - 3, 0, 4, size);
      bCtx.fillStyle = 'rgb(45,45,45)';
      bCtx.fillRect((i + 1) * pw - 3, 0, 4, size);
    }
    ctx.strokeStyle = '#362112';
    ctx.lineWidth = 26;
    ctx.strokeRect(13, 13, size - 26, size - 26);
    bCtx.strokeStyle = 'rgb(220,220,220)';
    bCtx.lineWidth = 24;
    bCtx.strokeRect(13, 13, size - 26, size - 26);

    // Forged iron straps + rivets
    ctx.fillStyle = '#252729';
    ctx.fillRect(24, 84, size - 48, 34);
    ctx.fillRect(24, size - 118, size - 48, 34);
    bCtx.fillStyle = 'rgb(215,215,215)';
    bCtx.fillRect(24, 84, size - 48, 34);
    bCtx.fillRect(24, size - 118, size - 48, 34);
    rCtx.fillStyle = 'rgb(110,110,110)';
    rCtx.fillRect(24, 84, size - 48, 34);
    rCtx.fillRect(24, size - 118, size - 48, 34);

    for (let bx = 56; bx < size - 48; bx += 78) {
      [101, size - 101].forEach((by) => {
        ctx.fillStyle = '#6b7280';
        ctx.beginPath();
        ctx.arc(bx, by, 7, 0, Math.PI * 2);
        ctx.fill();
        bCtx.fillStyle = 'rgb(250,250,250)';
        bCtx.beginPath();
        bCtx.arc(bx, by, 7, 0, Math.PI * 2);
        bCtx.fill();
      });
    }
    grainStrength = 22;
    roughBase = 198;
  } else if (kind === 'dust16_trim' || kind === 'terracotta_trim') {
    seed = 106;
    const isTerra = kind === 'terracotta_trim';
    ctx.fillStyle = isTerra ? '#ad5637' : '#bda076';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = isTerra ? '#cc6c40' : '#a18257';
    ctx.fillRect(0, 38, size, 52);
    ctx.fillRect(0, size - 90, size, 52);
    bCtx.fillStyle = 'rgb(195,195,195)';
    bCtx.fillRect(0, 38, size, 52);
    bCtx.fillRect(0, size - 90, size, 52);
    ctx.strokeStyle = 'rgba(58, 34, 20, 0.45)';
    ctx.lineWidth = 4;
    bCtx.strokeStyle = 'rgb(65,65,65)';
    bCtx.lineWidth = 4;
    for (let x = 0; x < size; x += 64) {
      ctx.strokeRect(x, 96, 64, size - 192);
      bCtx.strokeRect(x, 96, 64, size - 192);
    }
    grainStrength = 22;
    roughBase = 210;
  } else if (kind === 'dust16_crate' || kind === 'crate' || kind === 'aztec_crate') {
    seed = 107;
    const woodMain = kind === 'aztec_crate' ? '#6b4c2e' : '#8f6236';
    const frameCol = kind === 'aztec_crate' ? '#422c17' : '#573719';
    ctx.fillStyle = woodMain;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6; i++) {
      const y = i * (size / 6);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(38,22,8,0.18)' : 'rgba(245,208,162,0.08)';
      ctx.fillRect(0, y, size, size / 6 - 3);
      ctx.fillStyle = 'rgba(24,14,4,0.58)';
      ctx.fillRect(0, y - 2, size, 4);
      bCtx.fillStyle = 'rgb(52,52,52)';
      bCtx.fillRect(0, y - 2, size, 4);
    }
    ctx.strokeStyle = frameCol;
    ctx.lineWidth = 42;
    ctx.strokeRect(21, 21, size - 42, size - 42);
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(28, 28);
    ctx.lineTo(size - 28, size - 28);
    ctx.stroke();

    bCtx.strokeStyle = 'rgb(212,212,212)';
    bCtx.lineWidth = 40;
    bCtx.strokeRect(21, 21, size - 42, size - 42);
    bCtx.lineWidth = 28;
    bCtx.beginPath();
    bCtx.moveTo(28, 28);
    bCtx.lineTo(size - 28, size - 28);
    bCtx.stroke();

    if (kind === 'crate') {
      ctx.fillStyle = 'rgba(20,14,10,0.58)';
      ctx.font = 'bold 44px monospace';
      ctx.fillText('ORD-16', 284, 102);
    }
    grainStrength = 26;
    roughBase = 205;
  } else if (kind === 'blue_crate') {
    seed = 108;
    ctx.fillStyle = '#234e73';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#14314a';
    ctx.lineWidth = 34;
    ctx.strokeRect(17, 17, size - 34, size - 34);
    bCtx.strokeStyle = 'rgb(220,220,220)';
    bCtx.lineWidth = 32;
    bCtx.strokeRect(17, 17, size - 34, size - 34);
    ctx.lineWidth = 14;
    bCtx.lineWidth = 14;
    for (let y = 84; y < size - 60; y += 72) {
      ctx.beginPath();
      ctx.moveTo(42, y);
      ctx.lineTo(size - 42, y);
      ctx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(42, y);
      bCtx.lineTo(size - 42, y);
      bCtx.stroke();
    }
    ctx.fillStyle = 'rgba(250, 204, 21, 0.82)';
    ctx.fillRect(54, 58, 114, 34);
    grainStrength = 14;
    roughBase = 128;
    roughVar = 42;
  } else if (kind === 'blue_door' || kind === 'olive_metal' || kind === 'metal_door') {
    seed = 109;
    const base = kind === 'blue_door' ? '#275b84' : kind === 'olive_metal' ? '#4c5b43' : '#475569';
    const border = kind === 'blue_door' ? '#173852' : kind === 'olive_metal' ? '#2c3626' : '#1e293b';
    const panel = kind === 'blue_door' ? '#3371a1' : kind === 'olive_metal' ? '#627456' : '#64748b';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = border;
    ctx.lineWidth = 22;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.fillStyle = panel;
    ctx.fillRect(56, 56, size - 112, size / 2 - 76);
    ctx.fillRect(56, size / 2 + 20, size - 112, size / 2 - 76);
    bCtx.fillStyle = 'rgb(190,190,190)';
    bCtx.fillRect(56, 56, size - 112, size / 2 - 76);
    bCtx.fillRect(56, size / 2 + 20, size - 112, size / 2 - 76);
    grainStrength = 14;
    roughBase = 115;
  } else if (kind === 'awning_red' || kind === 'awning_cobalt') {
    seed = 110;
    const stripeMain = kind === 'awning_red' ? '#a61b1b' : '#1d4ed8';
    const stripeAlt = '#f2e8d2';
    for (let x = 0; x < size; x += 64) {
      ctx.fillStyle = (x / 64) % 2 === 0 ? stripeMain : stripeAlt;
      ctx.fillRect(x, 0, 64, size);
      bCtx.fillStyle = (x / 64) % 2 === 0 ? 'rgb(155,155,155)' : 'rgb(135,135,135)';
      bCtx.fillRect(x, 0, 64, size);
    }
    grainStrength = 16;
    roughBase = 215;
  } else if (kind === 'aztec_stone') {
    seed = 201;
    drawMasonry(
      '#586155',
      ['#636d60', '#545d51', '#6b7566', '#4c5449'],
      6,
      4,
      'rgba(18, 24, 18, 0.64)',
      5,
      26
    );
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(180, 195, 175, 0.09)');
    grad.addColorStop(0.65, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(14, 20, 14, 0.38)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    grainStrength = 30;
    roughBase = 218;
  } else if (kind === 'aztec_floor') {
    seed = 202;
    drawMasonry('#444e42', ['#4d574b', '#3e473c', '#545f51'], 4, 4, 'rgba(14, 20, 14, 0.66)', 6, 22);
    // Subtle damp puddle sheen in roughness map
    for (let p = 0; p < 5; p++) {
      const px = rand() * size;
      const py = rand() * size;
      const pr = 36 + rand() * 72;
      const rg = rCtx.createRadialGradient(px, py, 6, px, py, pr);
      rg.addColorStop(0, 'rgb(42,42,42)');
      rg.addColorStop(1, 'rgba(200,200,200,0)');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.arc(px, py, pr, 0, Math.PI * 2);
      rCtx.fill();
    }
    grainStrength = 26;
    roughBase = 208;
    roughVar = 48;
  } else if (kind === 'aztec_moss_vine' || kind === 'aztec_foliage') {
    seed = 203;
    ctx.fillStyle = kind === 'aztec_moss_vine' ? '#285732' : '#214a28';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 86; i++) {
      const lx = rand() * size;
      const ly = rand() * size;
      ctx.fillStyle = i % 3 === 0 ? '#3b7c46' : i % 3 === 1 ? '#2b6134' : '#17381c';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 22 + rand() * 40, 10 + rand() * 16, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = i % 2 === 0 ? 'rgb(185,185,185)' : 'rgb(110,110,110)';
      bCtx.beginPath();
      bCtx.ellipse(lx, ly, 20 + rand() * 36, 9 + rand() * 14, rand() * Math.PI, 0, Math.PI * 2);
      bCtx.fill();
    }
    grainStrength = 18;
    roughBase = 212;
  } else if (kind === 'aztec_gold_relief') {
    seed = 204;
    ctx.fillStyle = '#6b6145';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#8b7b50';
    ctx.fillRect(0, 44, size, size - 88);
    bCtx.fillStyle = 'rgb(185,185,185)';
    bCtx.fillRect(0, 44, size, size - 88);
    ctx.fillStyle = '#384538';
    bCtx.fillStyle = 'rgb(75,75,75)';
    for (let x = 28; x < size; x += 96) {
      ctx.fillRect(x, 108, 48, 296);
      bCtx.fillRect(x, 108, 48, 296);
    }
    ctx.strokeStyle = '#a89666';
    ctx.lineWidth = 8;
    ctx.strokeRect(16, 52, size - 32, size - 104);
    grainStrength = 22;
    roughBase = 178;
  } else if (kind === 'aztec_bridge_wood') {
    seed = 205;
    ctx.fillStyle = '#5f442a';
    ctx.fillRect(0, 0, size, size);
    const ph = size / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#694d30' : '#533b23';
      ctx.fillRect(0, i * ph + 4, size, ph - 9);
      ctx.fillStyle = 'rgba(12, 10, 6, 0.78)';
      ctx.fillRect(0, (i + 1) * ph - 5, size, 5);
      bCtx.fillStyle = 'rgb(40,40,40)';
      bCtx.fillRect(0, (i + 1) * ph - 5, size, 5);
    }
    ctx.fillStyle = '#8b7355';
    ctx.fillRect(34, 0, 20, size);
    ctx.fillRect(size - 54, 0, 20, size);
    bCtx.fillStyle = 'rgb(215,215,215)';
    bCtx.fillRect(34, 0, 20, size);
    bCtx.fillRect(size - 54, 0, 20, size);
    grainStrength = 24;
    roughBase = 216;
  } else if (kind === 'aztec_water') {
    seed = 206;
    ctx.fillStyle = '#127b74';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 72; i++) {
      const wx = rand() * size;
      const wy = rand() * size;
      const ww = 42 + rand() * 96;
      const wh = 8 + rand() * 14;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 224, 212, 0.24)' : 'rgba(6, 54, 52, 0.28)';
      ctx.beginPath();
      ctx.ellipse(wx, wy, ww * 0.5, wh * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = i % 2 === 0 ? 'rgb(195,195,195)' : 'rgb(88,88,88)';
      bCtx.beginPath();
      bCtx.ellipse(wx, wy, ww * 0.5, wh * 0.5, 0, 0, Math.PI * 2);
      bCtx.fill();
    }
    grainStrength = 8;
    roughBase = 48;
    roughVar = 22;
  } else if (kind === 'ice_block') {
    seed = 301;
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#c7ebff');
    grad.addColorStop(0.5, '#3cbef8');
    grad.addColorStop(1, '#0382c4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    bCtx.strokeStyle = 'rgb(210,210,210)';
    bCtx.lineWidth = 12;
    bCtx.strokeRect(10, 10, size - 20, size - 20);
    // Internal crystal fracture veins
    for (let i = 0; i < 24; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const ex = sx + (rand() - 0.5) * 160;
      const ey = sy + (rand() - 0.5) * 160;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(232,247,255,0.62)' : 'rgba(7,89,133,0.34)';
      ctx.lineWidth = 2 + rand() * 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      bCtx.strokeStyle = i % 2 === 0 ? 'rgb(225,225,225)' : 'rgb(65,65,65)';
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.moveTo(sx, sy);
      bCtx.lineTo(ex, ey);
      bCtx.stroke();
    }
    grainStrength = 14;
    roughBase = 58;
    roughVar = 42;
  } else if (kind === 'ice_floor') {
    seed = 302;
    ctx.fillStyle = '#d4e8f7';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(56,142,204,0.42)';
    ctx.lineWidth = 4;
    bCtx.strokeStyle = 'rgb(70,70,70)';
    bCtx.lineWidth = 4;
    for (let i = 0; i < size; i += 128) {
      [ctx, bCtx].forEach((g) => {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, size);
        g.moveTo(0, i);
        g.lineTo(size, i);
        g.stroke();
      });
    }
    for (let i = 0; i < 28; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      ctx.strokeStyle = 'rgba(255,255,255,0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rand() - 0.5) * 90, sy + (rand() - 0.5) * 90);
      ctx.stroke();
    }
    grainStrength = 12;
    roughBase = 72;
    roughVar = 38;
  } else if (kind === 'hazard_stripe') {
    seed = 303;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#f59e0b';
    for (let x = -size; x < size * 2; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 48, 0);
      ctx.lineTo(x - 208, size);
      ctx.lineTo(x - 256, size);
      ctx.closePath();
      ctx.fill();
    }
    grainStrength = 16;
    roughBase = 148;
  } else if (kind === 'mirage_tile') {
    seed = 401;
    drawMasonry('#cfb48e', ['#d8c09c', '#c7ab82', '#dfc9a8'], 4, 4, 'rgba(92, 68, 40, 0.42)', 5, 0);
    grainStrength = 18;
    roughBase = 192;
  } else if (kind === 'mirage_carpet') {
    seed = 402;
    ctx.fillStyle = '#8b1e24';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 18;
    ctx.strokeRect(30, 30, size - 60, size - 60);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 6;
    ctx.strokeRect(62, 62, size - 124, size - 124);
    ctx.fillStyle = '#5c1116';
    ctx.fillRect(114, 114, size - 228, size - 228);
    bCtx.strokeStyle = 'rgb(200,200,200)';
    bCtx.lineWidth = 16;
    bCtx.strokeRect(30, 30, size - 60, size - 60);
    grainStrength = 18;
    roughBase = 234;
  } else if (kind === 'mirage_stucco') {
    seed = 403;
    ctx.fillStyle = '#dec8a4';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 64; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const sr = 28 + rand() * 72;
      const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
      sg.addColorStop(0, i % 2 === 0 ? 'rgba(186, 152, 108, 0.24)' : 'rgba(250, 238, 214, 0.22)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c1a178';
    ctx.fillRect(0, size - 128, size, 128);
    ctx.fillStyle = '#9e5638';
    ctx.fillRect(0, size - 140, size, 12);
    bCtx.fillStyle = 'rgb(195,195,195)';
    bCtx.fillRect(0, size - 140, size, 12);
    const wGrad = ctx.createLinearGradient(0, 0, 0, size);
    wGrad.addColorStop(0, 'rgba(255, 246, 228, 0.14)');
    wGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
    wGrad.addColorStop(1, 'rgba(72, 50, 30, 0.26)');
    ctx.fillStyle = wGrad;
    ctx.fillRect(0, 0, size, size);
    grainStrength = 26;
    roughBase = 216;
  } else if (kind === 'mirage_cobble') {
    seed = 404;
    drawMasonry('#c4ac88', ['#ccb694', '#bfa580', '#d4c09e', '#b69c77'], 8, 6, 'rgba(78, 58, 36, 0.45)', 5, 0);
    grainStrength = 24;
    roughBase = 204;
  } else if (kind === 'mirage_market_tile') {
    seed = 405;
    ctx.fillStyle = '#dfd8c8';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 128) {
      for (let x = 0; x < size; x += 128) {
        const isAccent = (x / 128 + y / 128) % 2 === 0;
        ctx.fillStyle = isAccent ? '#cfc5b2' : '#e5dfd1';
        ctx.fillRect(x + 4, y + 4, 120, 120);
        if (isAccent) {
          ctx.fillStyle = 'rgba(42, 118, 124, 0.28)';
          ctx.fillRect(x + 44, y + 44, 40, 40);
        }
      }
    }
    ctx.strokeStyle = 'rgba(92, 82, 68, 0.34)';
    ctx.lineWidth = 4;
    bCtx.strokeStyle = 'rgb(65,65,65)';
    bCtx.lineWidth = 4;
    for (let g = 0; g <= size; g += 128) {
      [ctx, bCtx].forEach((c) => {
        c.beginPath();
        c.moveTo(g, 0);
        c.lineTo(g, size);
        c.moveTo(0, g);
        c.lineTo(size, g);
        c.stroke();
      });
    }
    grainStrength = 14;
    roughBase = 165;
  } else if (kind === 'christmas_gift_red' || kind === 'christmas_gift_green') {
    seed = 501;
    const isRed = kind === 'christmas_gift_red';
    ctx.fillStyle = isRed ? '#b91c1c' : '#15803d';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(size / 2 - 36, 0, 72, size);
    ctx.fillRect(0, size / 2 - 36, size, 72);
    bCtx.fillStyle = 'rgb(205,205,205)';
    bCtx.fillRect(size / 2 - 36, 0, 72, size);
    bCtx.fillRect(0, size / 2 - 36, size, 72);
    grainStrength = 10;
    roughBase = 152;
  }

  applyPBRMicroDetail(ctx, bCtx, rCtx, size, seed, grainStrength, roughBase, roughVar, streakY);

  return {
    map: configureTexture(cColor, true, repeatX, repeatY, maxAnisotropy),
    bumpMap: configureTexture(cBump, false, repeatX, repeatY, maxAnisotropy),
    roughnessMap: configureTexture(cRough, false, repeatX, repeatY, maxAnisotropy),
  };
}

export function createMapTexture(
  kind: MapTextureKind,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  return createMapPBRTextures(kind, repeatX, repeatY, maxAnisotropy).map;
}

export function createSkinPBRTextures(skin: WeaponSkin, maxAnisotropy = 4): SkinPBRTextureSet {
  const size = 512;
  const [cColor, ctx] = makeCanvas(size);
  const [cBump, bCtx] = makeCanvas(size);
  const [cRough, rCtx] = makeCanvas(size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(128,128,128)';
  rCtx.fillRect(0, 0, size, size);

  ctx.fillStyle = skin.primaryColor;
  ctx.fillRect(0, 0, size, size);

  if (skin.pattern === 'redline') {
    // Detailed 2x2 carbon fiber weave with raised diagonal twill bump + sheen contrast
    ctx.fillStyle = skin.secondaryColor;
    for (let y = 0; y < size; y += 12) {
      for (let x = 0; x < size; x += 12) {
        const alt = ((x + y) / 12) % 2 === 0;
        ctx.fillStyle = alt ? skin.secondaryColor : '#12151a';
        ctx.fillRect(x, y, 6, 6);
        bCtx.fillStyle = alt ? 'rgb(176,176,176)' : 'rgb(96,96,96)';
        bCtx.fillRect(x, y, 6, 6);
        rCtx.fillStyle = alt ? 'rgb(74,74,74)' : 'rgb(138,138,138)';
        rCtx.fillRect(x, y, 6, 6);
      }
    }
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(0, size * 0.42, size, 22);
    ctx.fillRect(0, size * 0.56, size, 8);
    rCtx.fillStyle = 'rgb(52,52,52)';
    rCtx.fillRect(0, size * 0.42, size, 22);
  } else if (skin.pattern === 'asiimov') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(0, 60);
    ctx.lineTo(300, 60);
    ctx.lineTo(380, 190);
    ctx.lineTo(0, 190);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.moveTo(180, 240);
    ctx.lineTo(size, 240);
    ctx.lineTo(size, 350);
    ctx.lineTo(100, 350);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 390, size, 40);

    // Panel seam lines for realism
    ctx.strokeStyle = 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 4;
    bCtx.strokeStyle = 'rgb(65,65,65)';
    bCtx.lineWidth = 4;
    [190, 240, 390].forEach((py) => {
      [ctx, bCtx].forEach((c) => {
        c.beginPath();
        c.moveTo(0, py);
        c.lineTo(size, py);
        c.stroke();
      });
    });
  } else if (skin.pattern === 'fade') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, skin.primaryColor);
    grad.addColorStop(0.55, skin.secondaryColor);
    grad.addColorStop(1, skin.accentColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(58,58,58)';
    rCtx.fillRect(0, 0, size, size);
  } else if (skin.pattern === 'dragon_lore') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, 96);
    ctx.fillRect(0, size - 96, size, 96);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 7;
    bCtx.strokeStyle = 'rgb(205,205,205)';
    bCtx.lineWidth = 6;
    for (let x = 0; x < size; x += 64) {
      [ctx, bCtx].forEach((c) => {
        c.beginPath();
        c.arc(x + 32, 256, 44, 0, Math.PI, false);
        c.stroke();
      });
    }
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.moveTo(80, 220);
    ctx.lineTo(320, 172);
    ctx.lineTo(440, 256);
    ctx.lineTo(280, 304);
    ctx.closePath();
    ctx.fill();
  } else if (skin.pattern === 'printstream') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, 104);
    ctx.fillRect(0, size - 72, size, 72);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 9;
    for (let x = -80; x < size + 80; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 120);
      ctx.lineTo(x + 72, 380);
      ctx.stroke();
    }
  } else if (skin.pattern === 'blaze') {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, skin.primaryColor);
    grad.addColorStop(0.55, skin.primaryColor);
    grad.addColorStop(0.78, skin.secondaryColor);
    grad.addColorStop(1, skin.accentColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else if (skin.pattern === 'crimson') {
    ctx.strokeStyle = skin.secondaryColor;
    ctx.lineWidth = 5;
    bCtx.strokeStyle = 'rgb(185,185,185)';
    bCtx.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      [ctx, bCtx].forEach((c) => {
        c.beginPath();
        c.moveTo(256, 256);
        c.lineTo(256 + Math.cos(a) * 360, 256 + Math.sin(a) * 360);
        c.stroke();
      });
    }
    for (let r = 64; r < 320; r += 68) {
      [ctx, bCtx].forEach((c) => {
        c.beginPath();
        c.arc(256, 256, r, 0, Math.PI * 2);
        c.stroke();
      });
    }
  } else if (skin.pattern === 'gold' || skin.pattern === 'emerald') {
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 6;
    bCtx.strokeStyle = 'rgb(210,210,210)';
    bCtx.lineWidth = 5;
    for (let y = 32; y < size; y += 64) {
      [ctx, bCtx].forEach((c) => {
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(128, y - 32, 384, y + 32, size, y);
        c.stroke();
      });
    }
  } else if (skin.pattern === 'inferno_core') {
    ctx.fillStyle = '#0c0f14';
    ctx.fillRect(0, 0, size, size);
    const drawVein = (col: string, w: number, target: CanvasRenderingContext2D) => {
      target.strokeStyle = col;
      target.lineWidth = w;
      for (let i = 0; i < 6; i++) {
        const sy = 40 + i * 84;
        target.beginPath();
        target.moveTo(0, sy);
        target.lineTo(164, sy + (i % 2 === 0 ? 36 : -32));
        target.lineTo(348, sy + (i % 2 === 0 ? -24 : 40));
        target.lineTo(size, sy + 8);
        target.stroke();
      }
    };
    drawVein('#9a3412', 16, ctx);
    drawVein('#fb923c', 7, ctx);
    drawVein('#fef08a', 2.8, ctx);
    drawVein('rgb(55,55,55)', 12, bCtx);
    drawVein('rgb(40,40,40)', 10, rCtx);
  } else if (skin.pattern === 'christmas_candy') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = skin.primaryColor;
    for (let x = -size; x < size * 2; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 48, 0);
      ctx.lineTo(x - 220, size);
      ctx.lineTo(x - 268, size);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, size, 48);
    ctx.fillRect(0, size - 48, size, 48);
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(0, 48, size, 12);
    ctx.fillRect(0, size - 60, size, 12);
  } else if (skin.pattern === 'winter_frost') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(0.6, '#dbeafe');
    grad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(0, 52);
    ctx.lineTo(296, 52);
    ctx.lineTo(384, 184);
    ctx.lineTo(0, 184);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(0, 244, size, 24);
  } else if (skin.pattern === 'santa_gold') {
    ctx.fillStyle = skin.primaryColor;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, 60);
    ctx.fillRect(0, size - 60, size, 60);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(20, 76, size - 40, size - 152);
    for (let y = 148; y < size - 100; y += 72) {
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.bezierCurveTo(160, y - 28, 352, y + 28, size - 36, y);
      ctx.stroke();
    }
  }

  applyPBRMicroDetail(ctx, bCtx, rCtx, size, 77, 12, 108, 22, false);

  return {
    map: configureTexture(cColor, true, 1, 1, maxAnisotropy),
    bumpMap: configureTexture(cBump, false, 1, 1, maxAnisotropy),
    roughnessMap: configureTexture(cRough, false, 1, 1, maxAnisotropy),
  };
}

export function createSkinTexture(skin: WeaponSkin, maxAnisotropy = 4): THREE.CanvasTexture {
  return createSkinPBRTextures(skin, maxAnisotropy).map;
}

export function createGunmetalTextures(
  variant: 'parkerized' | 'brushed_steel' | 'walnut_wood' | 'polymer_grip' = 'parkerized',
  maxAnisotropy = 4
): SkinPBRTextureSet {
  const size = 512;
  const [cColor, ctx] = makeCanvas(size);
  const [cBump, bCtx] = makeCanvas(size);
  const [cRough, rCtx] = makeCanvas(size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(128,128,128)';
  rCtx.fillRect(0, 0, size, size);
  const rand = mulberry32(variant.length * 919);

  let roughBase = 112;
  let roughVar = 22;

  if (variant === 'walnut_wood') {
    ctx.fillStyle = '#5c3419';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 6) {
      const wave = Math.sin(y * 0.08) * 26;
      ctx.strokeStyle = y % 12 === 0 ? 'rgba(32,14,4,0.42)' : 'rgba(146,88,44,0.28)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + wave, 340, y - wave, size, y);
      ctx.stroke();

      bCtx.strokeStyle = y % 12 === 0 ? 'rgb(92,92,92)' : 'rgb(164,164,164)';
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.bezierCurveTo(170, y + wave, 340, y - wave, size, y);
      bCtx.stroke();
    }
    roughBase = 178;
    roughVar = 26;
  } else if (variant === 'polymer_grip') {
    ctx.fillStyle = '#181b20';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 12) {
      for (let x = 0; x < size; x += 12) {
        const alt = ((x + y) / 12) % 2 === 0;
        ctx.fillStyle = alt ? '#232830' : '#121519';
        ctx.fillRect(x, y, 6, 6);
        bCtx.fillStyle = alt ? 'rgb(196,196,196)' : 'rgb(74,74,74)';
        bCtx.fillRect(x, y, 6, 6);
        rCtx.fillStyle = alt ? 'rgb(148,148,148)' : 'rgb(208,208,208)';
        rCtx.fillRect(x, y, 6, 6);
      }
    }
    roughBase = 186;
    roughVar = 24;
  } else {
    const isBright = variant === 'brushed_steel';
    ctx.fillStyle = isBright ? '#9aa3af' : '#20242a';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 640; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 18 + rand() * 88;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, w, 2);
      bCtx.fillStyle = i % 2 === 0 ? 'rgb(154,154,154)' : 'rgb(104,104,104)';
      bCtx.fillRect(x, y, w, 2);
    }
    roughBase = isBright ? 76 : 112;
    roughVar = 24;
  }

  applyPBRMicroDetail(ctx, bCtx, rCtx, size, variant.length * 131, 10, roughBase, roughVar, false);

  return {
    map: configureTexture(cColor, true, 1, 1, maxAnisotropy),
    bumpMap: configureTexture(cBump, false, 1, 1, maxAnisotropy),
    roughnessMap: configureTexture(cRough, false, 1, 1, maxAnisotropy),
  };
}

export function createProceduralSkyDome(
  preset: 'sandstorm' | 'kasbah' | 'jade_ruins' | 'frostbite' | 'cs16_desert',
  radius = 340
): {
  mesh: THREE.Mesh;
  envMap: THREE.CanvasTexture;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  textures: THREE.Texture[];
} {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(preset.length * 313);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  let sunX = 280;
  let sunY = 112;
  let sunCore = 'rgba(255, 252, 236, 1.0)';
  let sunHalo = 'rgba(255, 214, 142, 0.48)';
  let cloudTint = 'rgba(255, 248, 235, 0.36)';

  if (preset === 'cs16_desert' || preset === 'sandstorm') {
    grad.addColorStop(0.0, '#143f75');
    grad.addColorStop(0.26, '#3675b8');
    grad.addColorStop(0.50, '#7eb4e0');
    grad.addColorStop(0.67, '#e8d4b4');
    grad.addColorStop(0.84, '#cc9d62');
    grad.addColorStop(1.0, '#7c5d38');
    sunX = 330;
    sunY = 108;
    sunCore = 'rgba(255, 252, 232, 1.0)';
    sunHalo = 'rgba(255, 210, 122, 0.52)';
    cloudTint = 'rgba(255, 250, 238, 0.32)';
  } else if (preset === 'kasbah') {
    grad.addColorStop(0.0, '#101d34');
    grad.addColorStop(0.32, '#243c5e');
    grad.addColorStop(0.55, '#5b728e');
    grad.addColorStop(0.70, '#c28b62');
    grad.addColorStop(1.0, '#3a3028');
    sunX = 720;
    sunY = 230;
    sunCore = 'rgba(255, 218, 160, 0.96)';
    sunHalo = 'rgba(245, 140, 72, 0.48)';
    cloudTint = 'rgba(255, 210, 175, 0.28)';
  } else if (preset === 'jade_ruins') {
    grad.addColorStop(0.0, '#243c40');
    grad.addColorStop(0.35, '#466669');
    grad.addColorStop(0.60, '#728f88');
    grad.addColorStop(0.74, '#9ab0a4');
    grad.addColorStop(1.0, '#2c3931');
    sunX = 260;
    sunY = 148;
    sunCore = 'rgba(236, 246, 242, 0.88)';
    sunHalo = 'rgba(182, 214, 206, 0.38)';
    cloudTint = 'rgba(218, 232, 228, 0.34)';
  } else {
    grad.addColorStop(0.0, '#132c4c');
    grad.addColorStop(0.32, '#2a5a8a');
    grad.addColorStop(0.55, '#629cd0');
    grad.addColorStop(0.70, '#bedff6');
    grad.addColorStop(1.0, '#789bb8');
    sunX = 240;
    sunY = 124;
    sunCore = 'rgba(245, 252, 255, 1.0)';
    sunHalo = 'rgba(148, 210, 255, 0.45)';
    cloudTint = 'rgba(240, 249, 255, 0.38)';
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft volumetric cloud wisps
  for (let i = 0; i < 48; i++) {
    const cx = rand() * w;
    const cy = 54 + rand() * 185;
    const rx = 48 + rand() * 130;
    const ry = 10 + rand() * 24;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, cloudTint);
    cg.addColorStop(0.6, 'rgba(255, 244, 224, 0.12)');
    cg.addColorStop(1, 'rgba(255, 244, 224, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Atmospheric sun corona
  const sGrad = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 148);
  sGrad.addColorStop(0, sunCore);
  sGrad.addColorStop(0.18, sunHalo);
  sGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sGrad;
  ctx.fillRect(0, 0, w, h);

  // Smooth distant dune / mountain silhouette
  ctx.fillStyle =
    preset === 'kasbah'
      ? 'rgba(28, 26, 32, 0.70)'
      : preset === 'frostbite'
        ? 'rgba(84, 128, 172, 0.56)'
        : preset === 'jade_ruins'
          ? 'rgba(30, 48, 42, 0.62)'
          : 'rgba(128, 96, 58, 0.52)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.68);
  for (let x = 0; x <= w; x += 12) {
    const ridge =
      preset === 'cs16_desert' || preset === 'sandstorm'
        ? Math.sin(x * 0.02) * 18 + Math.cos(x * 0.052) * 9
        : Math.sin(x * 0.016) * 16 +
          Math.cos(x * 0.04) * 8 +
          (preset === 'frostbite' ? Math.abs(Math.sin(x * 0.028)) * 22 : 0);
    ctx.lineTo(x, h * 0.68 - ridge);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  const skyTex = new THREE.CanvasTexture(c);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.mapping = THREE.EquirectangularReflectionMapping;
  skyTex.magFilter = THREE.LinearFilter;
  skyTex.minFilter = THREE.LinearMipmapLinearFilter;

  const geometry = new THREE.SphereGeometry(radius, 36, 20);
  const material = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const mesh = new THREE.Mesh(geometry, material);

  return { mesh, envMap: skyTex, geometry, material, textures: [skyTex] };
}

export function createSoftParticleTexture(
  kind: 'smoke' | 'spark' | 'flare' | 'fire'
): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const half = size / 2;

  if (kind === 'flare') {
    const rad = ctx.createRadialGradient(half, half, 6, half, half, 108);
    rad.addColorStop(0, 'rgba(255, 255, 232, 1.0)');
    rad.addColorStop(0.28, 'rgba(255, 206, 86, 0.94)');
    rad.addColorStop(0.65, 'rgba(249, 115, 22, 0.34)');
    rad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      const rayGrad = ctx.createLinearGradient(-120, 0, 120, 0);
      rayGrad.addColorStop(0, 'rgba(255,160,40,0)');
      rayGrad.addColorStop(0.5, 'rgba(255,246,192,0.95)');
      rayGrad.addColorStop(1, 'rgba(255,160,40,0)');
      ctx.fillStyle = rayGrad;
      ctx.fillRect(-120, -10, 240, 20);
    }
    ctx.restore();
  } else if (kind === 'fire') {
    const grad = ctx.createRadialGradient(half, 156, 8, half, half, 114);
    grad.addColorStop(0, 'rgba(255, 250, 200, 1.0)');
    grad.addColorStop(0.35, 'rgba(251, 146, 60, 0.88)');
    grad.addColorStop(0.72, 'rgba(220, 38, 38, 0.42)');
    grad.addColorStop(1, 'rgba(180, 20, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else if (kind === 'smoke') {
    const grad = ctx.createRadialGradient(half, half, 14, half, half, 122);
    grad.addColorStop(0, 'rgba(218, 224, 234, 0.90)');
    grad.addColorStop(0.55, 'rgba(148, 160, 176, 0.62)');
    grad.addColorStop(1, 'rgba(100, 116, 139, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    const grad = ctx.createRadialGradient(half, half, 4, half, half, 106);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.38, 'rgba(253, 224, 71, 0.88)');
    grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

export type UE5MapTextureKind =
  | 'ue5_sand'
  | 'ue5_wall'
  | 'ue5_brick_wall'
  | 'ue5_stone'
  | 'ue5_crate'
  | 'ue5_cliff'
  | 'ue5_roof'
  | 'ue5_copper_dome'
  | 'ue5_gold_trim'
  | 'ue5_fabric'
  | 'ue5_palm_bark'
  | 'ue5_palm_frond'
  | 'ue5_barrel'
  | 'ue5_sign_a'
  | 'ue5_sign_b'
  | 'ue5_sign_mid';

export interface UE5PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function configureUE5Texture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function buildNormalCanvasFromHeight(
  heights: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x: number, y: number) =>
    heights[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function createUE5MapPBRTextures(
  kind: UE5MapTextureKind,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): UE5PBRTextureSet {
  const size = 512;
  const [cColor, ctx] = makeCanvas(size);
  const [cRough, rCtx] = makeCanvas(size);
  const heights = new Float32Array(size * size);
  const rand = mulberry32(
    kind.split('').reduce((acc, ch) => acc * 37 + ch.charCodeAt(0), 2026)
  );
  const seed = kind.length * 173 + kind.charCodeAt(4) * 19;

  const paintRoughFill = (v: number) => {
    const g = Math.max(0, Math.min(255, Math.round(v * 255)));
    rCtx.fillStyle = `rgb(${g},${g},${g})`;
    rCtx.fillRect(0, 0, size, size);
  };

  const s = size / 256;
  let normalStrength = 2.4;
  let noiseScale = 10;
  let noiseHeightAmp = 0.08;
  let noiseColorAmp = 6;
  let noiseRoughAmp = 0.05;

  const addGrain = (count: number, alpha: number) => {
    for (let i = 0; i < count; i++) {
      const v = (65 + rand() * 175) | 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
      ctx.fillRect(rand() * size, rand() * size, 2 * s, 2 * s);
    }
  };

  const addGrainHeights = (count: number, delta: number) => {
    for (let i = 0; i < count; i++) {
      const gx = Math.floor(rand() * size);
      const gy = Math.floor(rand() * size);
      const idx = gy * size + gx;
      heights[idx] = Math.max(0, Math.min(1, heights[idx] + (rand() - 0.5) * delta));
    }
  };

  const drawWallGraffitiAndTrim = () => {
    ctx.fillStyle = '#bfa988';
    ctx.fillRect(0, 198 * s, size, 58 * s);
    ctx.fillStyle = '#8f7550';
    ctx.fillRect(0, 193 * s, size, 5 * s);
    ctx.fillStyle = '#ab926c';
    ctx.fillRect(0, 0, size, 12 * s);

    ctx.save();
    // Tactical directional arrow stencil
    ctx.strokeStyle = 'rgba(42, 34, 24, 0.34)';
    ctx.lineWidth = 4 * s;
    ctx.strokeRect(24 * s, 118 * s, 56 * s, 38 * s);
    ctx.beginPath();
    ctx.moveTo(34 * s, 137 * s);
    ctx.lineTo(68 * s, 137 * s);
    ctx.moveTo(58 * s, 127 * s);
    ctx.lineTo(68 * s, 137 * s);
    ctx.lineTo(58 * s, 147 * s);
    ctx.stroke();

    // Terracotta graffiti curve
    ctx.strokeStyle = 'rgba(178, 58, 42, 0.42)';
    ctx.lineWidth = 5 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(126 * s, 152 * s);
    ctx.bezierCurveTo(142 * s, 118 * s, 156 * s, 166 * s, 174 * s, 126 * s);
    ctx.bezierCurveTo(188 * s, 104 * s, 198 * s, 158 * s, 224 * s, 134 * s);
    ctx.stroke();

    // Teal chalk slash
    ctx.strokeStyle = 'rgba(38, 86, 118, 0.38)';
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.moveTo(122 * s, 162 * s);
    ctx.lineTo(228 * s, 154 * s);
    ctx.stroke();

    // Desert wall hairline crack
    ctx.strokeStyle = 'rgba(55, 45, 32, 0.28)';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(92 * s, 34 * s);
    ctx.lineTo(104 * s, 58 * s);
    ctx.lineTo(96 * s, 82 * s);
    ctx.lineTo(110 * s, 102 * s);
    ctx.stroke();
    ctx.restore();
  };

  if (kind === 'ue5_sand') {
    ctx.fillStyle = '#e0d2b6';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.88);
    for (let i = 0; i < 38; i++) {
      const a = 0.035 + rand() * 0.05;
      ctx.fillStyle = `rgba(110,88,58,${a})`;
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, (10 + rand() * 26) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    addGrain(3800, 0.2);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const ripple = Math.sin((u * 5 + tileableFbm(u, v, 2.5, 2, 11) * 1.2) * Math.PI * 2);
        heights[y * size + x] = 0.5 + ripple * 0.12;
      }
    }
    addGrainHeights(3800, 0.1);
    normalStrength = 1.8;
    noiseScale = 8;
    noiseHeightAmp = 0.06;
    noiseColorAmp = 6;
  } else if (kind === 'ue5_wall') {
    ctx.fillStyle = '#e7ddc9';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.88);
    heights.fill(0.5);

    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 4; c++) {
        if ((r + c) % 3 === 0 || rand() < 0.28) {
          const g = (195 + rand() * 28) | 0;
          ctx.fillStyle = `rgb(${g},${g - 15},${g - 34})`;
          const bx = (c * 64 + (r % 2 ? 28 : 4)) * s;
          const by = (r * 24 + 16) * s;
          const bw = 54 * s;
          const bh = 18 * s;
          ctx.fillRect(bx, by, bw, bh);
          ctx.strokeStyle = 'rgba(95,75,50,0.28)';
          ctx.lineWidth = 1.5 * s;
          ctx.strokeRect(bx, by, bw, bh);

          for (let py = Math.max(0, Math.floor(by)); py < Math.min(size, Math.floor(by + bh)); py++) {
            for (let px = Math.max(0, Math.floor(bx)); px < Math.min(size, Math.floor(bx + bw)); px++) {
              heights[py * size + px] = 0.68;
            }
          }
        }
      }
    }
    drawWallGraffitiAndTrim();
    addGrain(3600, 0.18);

    for (let py = Math.floor(193 * s); py < Math.floor(198 * s); py++) {
      for (let px = 0; px < size; px++) heights[py * size + px] = 0.32;
    }
    for (let py = Math.floor(198 * s); py < size; py++) {
      for (let px = 0; px < size; px++) heights[py * size + px] = 0.62;
    }
    for (let py = 0; py < Math.floor(12 * s); py++) {
      for (let px = 0; px < size; px++) heights[py * size + px] = 0.64;
    }
    addGrainHeights(3200, 0.08);

    normalStrength = 2.4;
    noiseScale = 10;
    noiseHeightAmp = 0.08;
    noiseColorAmp = 6;
  } else if (kind === 'ue5_brick_wall') {
    ctx.fillStyle = '#b9ab92';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.90);
    heights.fill(0.3);

    for (let r = 0; r < 8; r++) {
      const by = (r * 32 + 2) * s;
      const bh = 28 * s;
      for (let c = -1; c < 4; c++) {
        const g = (202 + rand() * 34) | 0;
        ctx.fillStyle = `rgb(${g},${g - 12},${g - 28})`;
        const bx = (c * 64 + (r % 2 ? 32 : 0) + 2) * s;
        const bw = 60 * s;
        ctx.fillRect(bx, by, bw, bh);

        ctx.fillStyle = 'rgba(255,248,232,0.12)';
        ctx.fillRect(bx + 1 * s, by + 1 * s, bw - 2 * s, 3 * s);
        ctx.fillStyle = 'rgba(42,28,14,0.16)';
        ctx.fillRect(bx + 1 * s, by + bh - 4 * s, bw - 2 * s, 3 * s);

        for (let py = Math.max(0, Math.floor(by)); py < Math.min(size, Math.floor(by + bh)); py++) {
          for (let px = Math.max(0, Math.floor(bx)); px < Math.min(size, Math.floor(bx + bw)); px++) {
            heights[py * size + px] = 0.72;
          }
        }
      }
    }
    drawWallGraffitiAndTrim();
    addGrain(4000, 0.22);
    addGrainHeights(3600, 0.08);

    normalStrength = 2.8;
    noiseScale = 10;
    noiseHeightAmp = 0.08;
    noiseColorAmp = 6;
  } else if (kind === 'ue5_stone') {
    ctx.fillStyle = '#d1c5ae';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.88);
    heights.fill(0.25);

    for (let r = 0; r < 4; r++) {
      const by = (r * 64 + 2) * s;
      const bh = 60 * s;
      for (let c = 0; c < 4; c++) {
        const g = (202 + rand() * 35) | 0;
        ctx.fillStyle = `rgb(${g},${g - 8},${g - 20})`;
        const bx = (c * 64 + 2) * s;
        const bw = 60 * s;
        ctx.fillRect(bx, by, bw, bh);

        ctx.fillStyle = 'rgba(255,250,238,0.14)';
        ctx.fillRect(bx + 2 * s, by + 2 * s, bw - 4 * s, 4 * s);
        ctx.fillStyle = 'rgba(40,30,18,0.16)';
        ctx.fillRect(bx + 2 * s, by + bh - 6 * s, bw - 4 * s, 4 * s);

        for (let py = Math.max(0, Math.floor(by)); py < Math.min(size, Math.floor(by + bh)); py++) {
          for (let px = Math.max(0, Math.floor(bx)); px < Math.min(size, Math.floor(bx + bw)); px++) {
            heights[py * size + px] = 0.72;
          }
        }
      }
    }
    addGrain(3000, 0.2);
    addGrainHeights(3000, 0.08);

    normalStrength = 2.6;
    noiseScale = 12;
    noiseHeightAmp = 0.08;
    noiseColorAmp = 6;
  } else if (kind === 'ue5_crate') {
    ctx.fillStyle = '#ab7f48';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.78);
    heights.fill(0.5);

    for (let i = 0; i < 4; i++) {
      const g = (158 + rand() * 35) | 0;
      ctx.fillStyle = `rgb(${g},${g - 32},${g - 68})`;
      const px = (i * 64 + 2) * s;
      const pw = 60 * s;
      ctx.fillRect(px, 0, pw, size);

      for (let k = 0; k < 18; k++) {
        const gx = px + 4 * s + rand() * (pw - 8 * s);
        ctx.strokeStyle = k % 2 === 0 ? 'rgba(60,34,12,0.2)' : 'rgba(218,170,104,0.14)';
        ctx.lineWidth = 1.5 * s;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx + (rand() - 0.5) * 6 * s, size);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(48,28,10,0.78)';
    ctx.lineWidth = 10 * s;
    ctx.strokeRect(8 * s, 8 * s, 240 * s, 240 * s);
    ctx.beginPath();
    ctx.moveTo(8 * s, 8 * s);
    ctx.lineTo(248 * s, 248 * s);
    ctx.moveTo(248 * s, 8 * s);
    ctx.lineTo(8 * s, 248 * s);
    ctx.stroke();

    addGrain(1800, 0.2);

    for (let y = 0; y < size; y++) {
      const ny = y / s;
      for (let x = 0; x < size; x++) {
        const nx = x / s;
        const isBorder = nx < 13 || nx > 243 || ny < 13 || ny > 243;
        const isDiag = Math.abs(nx - ny) < 7 || Math.abs(nx + ny - 256) < 7;
        const isPlankGap = nx % 64 < 3;
        heights[y * size + x] = isBorder || isDiag ? 0.85 : isPlankGap ? 0.22 : 0.56;
      }
    }

    normalStrength = 2.9;
    noiseScale = 12;
    noiseHeightAmp = 0.06;
    noiseColorAmp = 6;
  } else if (kind === 'ue5_cliff') {
    ctx.fillStyle = '#6f4c38';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.94);

    for (let i = 0; i < 65; i++) {
      const v = (65 + rand() * 65) | 0;
      ctx.fillStyle = `rgb(${v + 30},${v + 8},${v})`;
      ctx.fillRect(
        rand() * 230 * s,
        rand() * 230 * s,
        (14 + rand() * 28) * s,
        (10 + rand() * 24) * s
      );
    }
    addGrain(3500, 0.25);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const strata = Math.sin(v * Math.PI * 14 + tileableFbm(u, v, 3, 2, 71) * 2.8);
        heights[y * size + x] = 0.5 + strata * 0.28;
      }
    }
    addGrainHeights(3500, 0.12);

    normalStrength = 3.8;
    noiseScale = 8;
    noiseHeightAmp = 0.12;
    noiseColorAmp = 8;
  } else if (kind === 'ue5_roof') {
    ctx.fillStyle = '#7e6a50';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.75);

    ctx.strokeStyle = '#d6b46c';
    ctx.lineWidth = 10 * s;
    ctx.strokeRect(10 * s, 10 * s, 236 * s, 236 * s);

    ctx.strokeStyle = 'rgba(235, 205, 138, 0.45)';
    ctx.lineWidth = 3 * s;
    for (let i = 32; i < 224; i += 32) {
      ctx.strokeRect(i * s, 32 * s, (256 - i * 2) * s, (256 - i * 2) * s);
    }

    ctx.beginPath();
    ctx.moveTo(128 * s, 10 * s);
    ctx.lineTo(246 * s, 128 * s);
    ctx.lineTo(128 * s, 246 * s);
    ctx.lineTo(10 * s, 128 * s);
    ctx.closePath();
    ctx.stroke();

    addGrain(2400, 0.18);

    for (let y = 0; y < size; y++) {
      const ny = y / s;
      for (let x = 0; x < size; x++) {
        const nx = x / s;
        const isBorder = nx < 15 || nx > 241 || ny < 15 || ny > 241;
        const d = Math.abs(nx - 128) + Math.abs(ny - 128);
        const isDiamond = Math.abs(d - 118) < 4;
        heights[y * size + x] = isBorder || isDiamond ? 0.8 : 0.48;
      }
    }

    normalStrength = 2.4;
    noiseScale = 10;
    noiseHeightAmp = 0.08;
    noiseColorAmp = 6;
  } else if (kind === 'ue5_copper_dome') {
    ctx.fillStyle = '#457b78';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.40);
    const cols = 12;
    const cw = size / cols;
    for (let c = 0; c < cols; c++) {
      const grad = ctx.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
      grad.addColorStop(0, '#34625f');
      grad.addColorStop(0.5, '#5aa39e');
      grad.addColorStop(1, '#34625f');
      ctx.fillStyle = grad;
      ctx.fillRect(c * cw, 0, cw, size);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const rib = Math.sin((x / cw) * Math.PI);
        heights[y * size + x] = 0.45 + rib * 0.35;
      }
    }
    normalStrength = 1.8;
    noiseScale = 8;
    noiseHeightAmp = 0.05;
    noiseColorAmp = 6;
  } else if (kind === 'ue5_gold_trim') {
    ctx.fillStyle = '#d9b35c';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.32);
    for (let y = 0; y < size; y += 8 * s) {
      ctx.fillStyle = y % (16 * s) === 0 ? 'rgba(255,244,196,0.22)' : 'rgba(130,92,24,0.18)';
      ctx.fillRect(0, y, size, 3 * s);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        heights[y * size + x] = 0.5 + Math.sin((y / size) * Math.PI * 32) * 0.12;
      }
    }
    normalStrength = 1.6;
    noiseScale = 16;
    noiseHeightAmp = 0.04;
    noiseColorAmp = 5;
  } else if (kind === 'ue5_fabric') {
    ctx.fillStyle = '#c9b48c';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.88);
    for (let y = 0; y < size; y += 8 * s) {
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, y, size, 2 * s);
      ctx.fillRect(y, 0, 2 * s, size);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        heights[y * size + x] =
          0.5 + Math.sin((x / size) * Math.PI * 64) * 0.14 + Math.cos((y / size) * Math.PI * 64) * 0.14;
      }
    }
    normalStrength = 1.8;
    noiseScale = 12;
    noiseHeightAmp = 0.08;
    noiseColorAmp = 6;
  } else if (kind === 'ue5_palm_bark') {
    ctx.fillStyle = '#6e5136';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.92);
    for (let y = 0; y < size; y += 28 * s) {
      ctx.fillStyle = y % (56 * s) === 0 ? '#5a4029' : '#7d5c3d';
      ctx.fillRect(0, y, size, 24 * s);
      ctx.fillStyle = 'rgba(28,16,8,0.35)';
      ctx.fillRect(0, y + 23 * s, size, 5 * s);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        heights[y * size + x] = 0.35 + (((y / s) % 28) / 28) * 0.55;
      }
    }
    normalStrength = 2.8;
    noiseScale = 14;
    noiseHeightAmp = 0.12;
    noiseColorAmp = 8;
  } else if (kind === 'ue5_palm_frond') {
    ctx.fillStyle = '#3b662b';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.75);
    ctx.strokeStyle = '#54873c';
    ctx.lineWidth = 6 * s;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();
    for (let y = 24 * s; y < size; y += 22 * s) {
      ctx.strokeStyle = 'rgba(24,48,14,0.38)';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(size / 2, y);
      ctx.lineTo(16 * s, y - 36 * s);
      ctx.moveTo(size / 2, y);
      ctx.lineTo(size - 16 * s, y - 36 * s);
      ctx.stroke();
    }
    heights.fill(0.5);
    normalStrength = 1.8;
    noiseScale = 12;
    noiseHeightAmp = 0.08;
    noiseColorAmp = 8;
  } else if (kind === 'ue5_barrel') {
    ctx.fillStyle = '#785331';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.65);
    ctx.fillStyle = '#2c3238';
    ctx.fillRect(0, 70 * s, size, 32 * s);
    ctx.fillRect(0, (256 - 102) * s, size, 32 * s);
    rCtx.fillStyle = 'rgb(95,95,95)';
    rCtx.fillRect(0, 70 * s, size, 32 * s);
    rCtx.fillRect(0, (256 - 102) * s, size, 32 * s);
    for (let y = 0; y < size; y++) {
      const ny = y / s;
      const band = (ny >= 70 && ny <= 102) || (ny >= 256 - 102 && ny <= 256 - 70);
      for (let x = 0; x < size; x++) {
        const nx = x / s;
        heights[y * size + x] = band ? 0.85 : 0.5 + (nx % 32 < 3 ? -0.25 : 0);
      }
    }
    normalStrength = 2.4;
    noiseScale = 12;
    noiseHeightAmp = 0.08;
    noiseColorAmp = 8;
  } else {
    // ue5_sign_a | ue5_sign_b | ue5_sign_mid
    const isA = kind === 'ue5_sign_a';
    const isB = kind === 'ue5_sign_b';
    ctx.fillStyle = '#cbb38a';
    ctx.fillRect(0, 0, size, size);
    paintRoughFill(0.84);
    ctx.strokeStyle = '#6f512e';
    ctx.lineWidth = 18;
    ctx.strokeRect(12, 12, size - 24, size - 24);
    ctx.fillStyle = isA ? '#991b1b' : isB ? '#1d4ed8' : '#334155';
    ctx.fillRect(36, 56, size - 72, size - 112);
    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 72px sans-serif';
    ctx.fillText(isA ? 'JALUR A' : isB ? 'JALUR B' : 'MID', size / 2, size * 0.4);
    ctx.font = '900 92px sans-serif';
    ctx.fillText(isA ? 'SITE A ➔' : isB ? '⬅ SITE B' : '⬆ LEMBAH', size / 2, size * 0.68);
    heights.fill(0.5);
    normalStrength = 1.6;
    noiseScale = 8;
    noiseHeightAmp = 0.08;
    noiseColorAmp = 8;
  }

  // Apply tileable multi-octave FBM micro-relief across albedo, height & roughness
  const cImg = ctx.getImageData(0, 0, size, size);
  const rImg = rCtx.getImageData(0, 0, size, size);
  const cd = cImg.data;
  const rd = rImg.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = tileableFbm(u, v, noiseScale, 3, seed) - 0.5;
      const fine = tileableValueNoise(u, v, noiseScale * 4, seed + 97) - 0.5;
      const combined = n * 0.72 + fine * 0.28;
      const idx = (y * size + x) * 4;
      const cDelta = Math.round(combined * noiseColorAmp);
      cd[idx] = Math.max(0, Math.min(255, cd[idx] + cDelta));
      cd[idx + 1] = Math.max(0, Math.min(255, cd[idx + 1] + cDelta));
      cd[idx + 2] = Math.max(0, Math.min(255, cd[idx + 2] + Math.round(cDelta * 0.88)));

      const rDelta = Math.round(combined * noiseRoughAmp * 255);
      const rVal = Math.max(24, Math.min(255, rd[idx] + rDelta));
      rd[idx] = rVal;
      rd[idx + 1] = rVal;
      rd[idx + 2] = rVal;

      heights[y * size + x] = Math.max(
        0,
        Math.min(1, heights[y * size + x] + combined * noiseHeightAmp)
      );
    }
  }
  ctx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const cNormal = buildNormalCanvasFromHeight(heights, size, normalStrength);

  return {
    map: configureUE5Texture(cColor, true, repeatX, repeatY, maxAnisotropy),
    normalMap: configureUE5Texture(cNormal, false, repeatX, repeatY, maxAnisotropy),
    roughnessMap: configureUE5Texture(cRough, false, repeatX, repeatY, maxAnisotropy),
  };
}

export function createUE5DesertSkyDome(radius = 390): {
  mesh: THREE.Mesh;
  envMap: THREE.CanvasTexture;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  textures: THREE.Texture[];
} {
  const w = 1024;
  const h = 512;
  const [c, ctx] = makeCanvas(1);
  c.width = w;
  c.height = h;
  const rand = mulberry32(8086);

  // Unreal Engine 5 style atmospheric scattering sky gradient (golden-hour desert)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0.0, '#133d73');
  skyGrad.addColorStop(0.24, '#2f72b5');
  skyGrad.addColorStop(0.46, '#7cb7e4');
  skyGrad.addColorStop(0.62, '#edd8ba');
  skyGrad.addColorStop(0.73, '#f3b778');
  skyGrad.addColorStop(0.86, '#c78c52');
  skyGrad.addColorStop(1.0, '#6a4b2c');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit volumetric cloud wisps
  for (let i = 0; i < 48; i++) {
    const cx = rand() * w;
    const cy = 62 + rand() * 175;
    const rx = 50 + rand() * 130;
    const ry = 10 + rand() * 24;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    g.addColorStop(0, 'rgba(255, 246, 232, 0.34)');
    g.addColorStop(0.55, 'rgba(255, 224, 184, 0.14)');
    g.addColorStop(1, 'rgba(255, 224, 184, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Intense solar corona
  const sunX = 330;
  const sunY = 128;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 160);
  sunGrad.addColorStop(0.0, 'rgba(255, 253, 240, 1.0)');
  sunGrad.addColorStop(0.08, 'rgba(255, 242, 198, 0.96)');
  sunGrad.addColorStop(0.28, 'rgba(255, 206, 128, 0.45)');
  sunGrad.addColorStop(1.0, 'rgba(255, 196, 118, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, w, h);

  // Distant desert mesas & atmospheric horizon haze
  ctx.fillStyle = 'rgba(130, 96, 62, 0.48)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.67);
  for (let x = 0; x <= w; x += 12) {
    const ridge = Math.sin(x * 0.018) * 18 + Math.cos(x * 0.052) * 9 + Math.sin(x * 0.11) * 4;
    ctx.lineTo(x, h * 0.68 - ridge);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  const skyTex = new THREE.CanvasTexture(c);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.mapping = THREE.EquirectangularReflectionMapping;
  skyTex.magFilter = THREE.LinearFilter;
  skyTex.minFilter = THREE.LinearMipmapLinearFilter;

  const geometry = new THREE.SphereGeometry(radius, 36, 20);
  const material = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
  });
  const mesh = new THREE.Mesh(geometry, material);

  return { mesh, envMap: skyTex, geometry, material, textures: [skyTex] };
}

export function createUE5NightDesertSkyDome(radius = 420): {
  mesh: THREE.Mesh;
  envMap: THREE.CanvasTexture;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  textures: THREE.Texture[];
} {
  const w = 1024;
  const h = 512;
  const [c, ctx] = makeCanvas(1);
  c.width = w;
  c.height = h;
  const rand = mulberry32(9917);

  // Pitch-dark eerie midnight desert sky — tense, ominous atmosphere
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0.0, '#010205');
  skyGrad.addColorStop(0.28, '#02040a');
  skyGrad.addColorStop(0.52, '#040812');
  skyGrad.addColorStop(0.66, '#070d18');
  skyGrad.addColorStop(0.76, '#04070e');
  skyGrad.addColorStop(0.90, '#020408');
  skyGrad.addColorStop(1.0, '#010204');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Sparse cold pinpoint stars peeking through the dark night sky
  for (let i = 0; i < 240; i++) {
    const sx = rand() * w;
    const sy = rand() * (h * 0.54);
    const bright = rand();
    const r = bright > 0.94 ? 1.25 : bright > 0.65 ? 0.85 : 0.55;
    const alpha = 0.16 + bright * 0.42;
    ctx.fillStyle =
      bright > 0.85
        ? `rgba(198, 214, 240, ${alpha.toFixed(2)})`
        : `rgba(148, 170, 205, ${(alpha * 0.78).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint misty crescent-era moon behind eerie night haze
  const moonX = 720;
  const moonY = 118;
  const moonHalo = ctx.createRadialGradient(moonX, moonY, 2, moonX, moonY, 74);
  moonHalo.addColorStop(0.0, 'rgba(180, 198, 224, 0.48)');
  moonHalo.addColorStop(0.09, 'rgba(116, 138, 174, 0.22)');
  moonHalo.addColorStop(0.35, 'rgba(38, 54, 84, 0.08)');
  moonHalo.addColorStop(1.0, 'rgba(6, 10, 20, 0)');
  ctx.fillStyle = moonHalo;
  ctx.fillRect(0, 0, w, h);

  // Ominous dark storm/night cloud wisps drifting over stars & moon
  for (let i = 0; i < 54; i++) {
    const cx = rand() * w;
    const cy = 42 + rand() * 210;
    const rx = 55 + rand() * 145;
    const ry = 10 + rand() * 24;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    g.addColorStop(0, 'rgba(5, 8, 16, 0.72)');
    g.addColorStop(0.55, 'rgba(10, 16, 28, 0.38)');
    g.addColorStop(1, 'rgba(4, 7, 14, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pitch-black silhouetted desert mesas along the horizon
  ctx.fillStyle = 'rgba(2, 4, 9, 0.96)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.67);
  for (let x = 0; x <= w; x += 12) {
    const ridge = Math.sin(x * 0.018) * 18 + Math.cos(x * 0.052) * 9 + Math.sin(x * 0.11) * 4;
    ctx.lineTo(x, h * 0.68 - ridge);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  const skyTex = new THREE.CanvasTexture(c);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.mapping = THREE.EquirectangularReflectionMapping;
  skyTex.magFilter = THREE.LinearFilter;
  skyTex.minFilter = THREE.LinearMipmapLinearFilter;

  const geometry = new THREE.SphereGeometry(radius, 36, 20);
  const material = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
  });
  const mesh = new THREE.Mesh(geometry, material);

  return { mesh, envMap: skyTex, geometry, material, textures: [skyTex] };
}

