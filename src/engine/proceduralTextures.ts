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
  tex.anisotropy = Math.min(8, maxAnisotropy || 4);
  return tex;
}

function overlayTileableGrain(
  colorCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  size: number,
  seed: number,
  grainStrength = 18,
  roughBase = 210,
  roughVar = 34,
  streakY = false
) {
  const cImg = colorCtx.getImageData(0, 0, size, size);
  const bImg = bumpCtx.getImageData(0, 0, size, size);
  const rImg = roughCtx.getImageData(0, 0, size, size);
  const cd = cImg.data;
  const bd = bImg.data;
  const rd = rImg.data;

  // Compute on coarse 256 grid or direct 256 -> upsample? Let's compute directly at 256/512 cleanly:
  // At 512x512 = 262k px, fast integer math runs in <8ms!
  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const nMacro = tileableFbm(u, streakY ? v * 0.25 : v, 4, 3, seed);
      const nMicro = tileableValueNoise(u, streakY ? v * 0.25 : v, 32, seed + 511);
      const nCombined = (nMacro * 0.65 + nMicro * 0.35) - 0.5;
      const idx = (py * size + px) * 4;

      const delta = nCombined * grainStrength;
      cd[idx] = Math.max(0, Math.min(255, cd[idx] + delta));
      cd[idx + 1] = Math.max(0, Math.min(255, cd[idx + 1] + delta));
      cd[idx + 2] = Math.max(0, Math.min(255, cd[idx + 2] + delta * 0.9));

      const bh = Math.max(0, Math.min(255, bd[idx] + nCombined * 62));
      bd[idx] = bd[idx + 1] = bd[idx + 2] = bh;
      bd[idx + 3] = 255;

      const rh = Math.max(25, Math.min(255, roughBase + (rd[idx] - 128) * 0.6 - nCombined * roughVar));
      rd[idx] = rd[idx + 1] = rd[idx + 2] = rh;
      rd[idx + 3] = 255;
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
  const rand = mulberry32(kind.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 1337));

  bCtx.fillStyle = 'rgb(140,140,140)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(180,180,180)';
  rCtx.fillRect(0, 0, size, size);

  let grainStrength = 22;
  let roughBase = 214;
  let roughVar = 34;
  let streakY = false;
  let seed = 42;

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

  overlayTileableGrain(ctx, bCtx, rCtx, size, seed, grainStrength, roughBase, roughVar, streakY);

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

  ctx.fillStyle = skin.primaryColor;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(132,132,132)';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = `rgb(${Math.round(skin.roughness * 255)},${Math.round(skin.roughness * 255)},${Math.round(skin.roughness * 255)})`;
  rCtx.fillRect(0, 0, size, size);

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

  // Brushed gunmetal grain + subtle machining lines across every weapon skin
  const rand = mulberry32(skin.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 77));
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  bCtx.fillStyle = 'rgba(255,255,255,0.09)';
  rCtx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 16 + rand() * 58;
    ctx.fillRect(x, y, len, 1.5);
    bCtx.fillRect(x, y, len, 1.5);
    if (i % 2 === 0) rCtx.fillRect(x, y, len, 2);
  }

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
  const size = 256;
  const [cColor, ctx] = makeCanvas(size);
  const [cBump, bCtx] = makeCanvas(size);
  const [cRough, rCtx] = makeCanvas(size);
  const rand = mulberry32(variant.length * 919);

  if (variant === 'walnut_wood') {
    ctx.fillStyle = '#5c3419';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(130,130,130)';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(172,172,172)';
    rCtx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 3) {
      const wave = Math.sin(y * 0.12) * 14;
      ctx.strokeStyle = y % 6 === 0 ? 'rgba(32,14,4,0.36)' : 'rgba(138,84,42,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + wave, 170, y - wave, size, y);
      ctx.stroke();

      bCtx.strokeStyle = y % 6 === 0 ? 'rgb(96,96,96)' : 'rgb(156,156,156)';
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.bezierCurveTo(85, y + wave, 170, y - wave, size, y);
      bCtx.stroke();
    }
  } else if (variant === 'polymer_grip') {
    ctx.fillStyle = '#181b20';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(100,100,100)';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(208,208,208)';
    rCtx.fillRect(0, 0, size, size);
    // Stippled tactical diamond knurling
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        ctx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#232830' : '#121519';
        ctx.fillRect(x, y, 4, 4);
        bCtx.fillStyle = ((x + y) / 8) % 2 === 0 ? 'rgb(210,210,210)' : 'rgb(70,70,70)';
        bCtx.fillRect(x, y, 4, 4);
      }
    }
  } else {
    const isBright = variant === 'brushed_steel';
    ctx.fillStyle = isBright ? '#9aa3af' : '#1d2126';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(128,128,128)';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = isBright ? 'rgb(64,64,64)' : 'rgb(92,92,92)';
    rCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 12 + rand() * 44;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.065)';
      ctx.fillRect(x, y, w, 1.5);
      bCtx.fillStyle = i % 2 === 0 ? 'rgb(154,154,154)' : 'rgb(104,104,104)';
      bCtx.fillRect(x, y, w, 1.5);
      rCtx.fillStyle = i % 2 === 0 ? 'rgb(112,112,112)' : 'rgb(68,68,68)';
      rCtx.fillRect(x, y, w, 1.5);
    }
  }

  return {
    map: configureTexture(cColor, true, 1, 1, maxAnisotropy),
    bumpMap: configureTexture(cBump, false, 1, 1, maxAnisotropy),
    roughnessMap: configureTexture(cRough, false, 1, 1, maxAnisotropy),
  };
}

export function createProceduralSkyDome(
  preset: 'sandstorm' | 'kasbah' | 'jade_ruins' | 'frostbite' | 'cs16_desert',
  radius = 320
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
  let sunCore = 'rgba(255, 250, 230, 1.0)';
  let sunHalo = 'rgba(255, 214, 142, 0.45)';
  let cloudTint = 'rgba(255, 250, 240, 0.44)';

  if (preset === 'cs16_desert' || preset === 'sandstorm') {
    // Authentic CS 1.6 GoldSrc de_dust2 'desert' skybox colors
    grad.addColorStop(0.0, '#1b4e85');
    grad.addColorStop(0.28, '#3d7fc5');
    grad.addColorStop(0.52, '#7cb4e8');
    grad.addColorStop(0.68, '#e2d5bd');
    grad.addColorStop(0.85, '#cca977');
    grad.addColorStop(1.0, '#9e8156');
    sunX = 330;
    sunY = 98;
    sunCore = 'rgba(255, 252, 235, 1.0)';
    sunHalo = 'rgba(255, 215, 115, 0.52)';
    cloudTint = 'rgba(255, 255, 255, 0.44)';
  } else if (preset === 'kasbah') {
    grad.addColorStop(0.0, '#0a1426');
    grad.addColorStop(0.28, '#172b4a');
    grad.addColorStop(0.48, '#365475');
    grad.addColorStop(0.62, '#9e6c52');
    grad.addColorStop(0.74, '#cf884e');
    grad.addColorStop(1.0, '#2b2420');
    sunX = 720;
    sunY = 235;
    sunCore = 'rgba(255, 214, 150, 0.96)';
    sunHalo = 'rgba(249, 132, 62, 0.48)';
    cloudTint = 'rgba(255, 198, 156, 0.34)';
  } else if (preset === 'jade_ruins') {
    grad.addColorStop(0.0, '#233a3e');
    grad.addColorStop(0.35, '#416163');
    grad.addColorStop(0.60, '#6a8a82');
    grad.addColorStop(0.74, '#92aa9e');
    grad.addColorStop(1.0, '#28362e');
    sunX = 260;
    sunY = 148;
    sunCore = 'rgba(236, 246, 242, 0.85)';
    sunHalo = 'rgba(182, 214, 206, 0.36)';
    cloudTint = 'rgba(214, 228, 224, 0.42)';
  } else {
    // frostbite arctic crisp sky
    grad.addColorStop(0.0, '#102744');
    grad.addColorStop(0.32, '#245282');
    grad.addColorStop(0.55, '#5995cc');
    grad.addColorStop(0.70, '#b9dcf6');
    grad.addColorStop(1.0, '#7398ba');
    sunX = 240;
    sunY = 124;
    sunCore = 'rgba(245, 252, 255, 1.0)';
    sunHalo = 'rgba(148, 210, 255, 0.48)';
    cloudTint = 'rgba(240, 249, 255, 0.48)';
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Volumetric layered clouds
  for (let i = 0; i < 42; i++) {
    const cx = rand() * w;
    const cy = 44 + rand() * 210;
    const rx = 56 + rand() * 140;
    const ry = 14 + rand() * 34;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, cloudTint);
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Sun / twilight disc + atmospheric bloom
  const sGrad = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 150);
  sGrad.addColorStop(0, sunCore);
  sGrad.addColorStop(0.24, sunHalo);
  sGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sGrad;
  ctx.fillRect(0, 0, w, h);

  // Distant mountain / dune horizon silhouette
  ctx.fillStyle =
    preset === 'kasbah'
      ? 'rgba(24, 22, 28, 0.72)'
      : preset === 'frostbite'
        ? 'rgba(84, 128, 172, 0.58)'
        : preset === 'jade_ruins'
          ? 'rgba(30, 48, 42, 0.65)'
          : 'rgba(128, 98, 62, 0.54)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.68);
  for (let x = 0; x <= w; x += 18) {
    const ridge =
      preset === 'cs16_desert' || preset === 'sandstorm'
        ? Math.sin(x * 0.02) * 22 + Math.cos(x * 0.052) * 11 + Math.sin(x * 0.1) * 6
        : Math.sin(x * 0.014) * 18 + Math.cos(x * 0.037) * 9 + (preset === 'frostbite' ? Math.abs(Math.sin(x * 0.025)) * 26 : 0);
    ctx.lineTo(x, h * 0.68 - ridge);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  const skyTex = new THREE.CanvasTexture(c);
  skyTex.colorSpace = THREE.SRGBColorSpace;

  const envTex = new THREE.CanvasTexture(c);
  envTex.colorSpace = THREE.SRGBColorSpace;
  envTex.mapping = THREE.EquirectangularReflectionMapping;

  const geometry = new THREE.SphereGeometry(radius, 32, 20);
  const material = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const mesh = new THREE.Mesh(geometry, material);

  return { mesh, envMap: envTex, geometry, material, textures: [skyTex, envTex] };
}

export function createSoftParticleTexture(
  kind: 'smoke' | 'spark' | 'flare' | 'fire'
): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size);

  if (kind === 'flare') {
    const rad = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
    rad.addColorStop(0, 'rgba(255, 255, 240, 1.0)');
    rad.addColorStop(0.22, 'rgba(255, 212, 118, 0.92)');
    rad.addColorStop(0.55, 'rgba(249, 115, 22, 0.35)');
    rad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);
    // Star rays
    ctx.save();
    ctx.translate(64, 64);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 6);
      const rayGrad = ctx.createLinearGradient(-58, 0, 58, 0);
      rayGrad.addColorStop(0, 'rgba(255,200,100,0)');
      rayGrad.addColorStop(0.5, 'rgba(255,248,220,0.85)');
      rayGrad.addColorStop(1, 'rgba(255,200,100,0)');
      ctx.fillStyle = rayGrad;
      ctx.fillRect(-58, -3.5, 116, 7);
    }
    ctx.restore();
  } else if (kind === 'fire') {
    const grad = ctx.createRadialGradient(64, 78, 4, 64, 64, 58);
    grad.addColorStop(0, 'rgba(255, 250, 200, 1.0)');
    grad.addColorStop(0.32, 'rgba(251, 146, 60, 0.88)');
    grad.addColorStop(0.7, 'rgba(220, 38, 38, 0.38)');
    grad.addColorStop(1, 'rgba(180, 20, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else if (kind === 'smoke') {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(226, 232, 240, 0.92)');
    grad.addColorStop(0.52, 'rgba(148, 163, 184, 0.62)');
    grad.addColorStop(1, 'rgba(100, 116, 139, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 56);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.35, 'rgba(253, 224, 71, 0.85)');
    grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
