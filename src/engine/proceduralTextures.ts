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

export function createMapTexture(
  kind: MapTextureKind,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const noise = (alpha: number, dark = false) => {
    for (let i = 0; i < 1400; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const s = 1 + Math.random() * 2.4;
      ctx.fillStyle = dark ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
      ctx.fillRect(x, y, s, s);
    }
  };

  if (kind === 'dust16_sandstone') {
    // Classic CS 1.6 creamy sandstone masonry with subtle baked-light look & gritty texture
    ctx.fillStyle = '#d6c19b';
    ctx.fillRect(0, 0, size, size);
    const blockH = 42;
    const tones = ['#d9c49e', '#cfb890', '#dfd0b0', '#c9b086'];
    for (let row = 0; row < 6; row++) {
      const y = row * blockH;
      const off = (row % 2) * 32;
      for (let col = -1; col < 4; col++) {
        const x = col * 64 + off;
        ctx.fillStyle = tones[(row * 3 + col + 4) % tones.length];
        ctx.fillRect(x + 1, y + 1, 62, blockH - 2);
      }
    }
    ctx.strokeStyle = 'rgba(104, 84, 56, 0.34)';
    ctx.lineWidth = 2;
    for (let row = 0; row <= 6; row++) {
      const y = row * blockH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    // Weathered base darkening near bottom of wall
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(255, 246, 224, 0.14)');
    grad.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(72, 54, 34, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    noise(0.08, true);
    noise(0.05, false);
  } else if (kind === 'dust16_floor') {
    // Classic compacted desert sand & rough dust courtyard
    ctx.fillStyle = '#cbb38a';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 112, 74, 0.16)' : 'rgba(238, 222, 190, 0.14)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 10 + Math.random() * 26, 6 + Math.random() * 18);
    }
    // Subtle GoldSrc stone flagstone hints
    ctx.strokeStyle = 'rgba(112, 88, 56, 0.16)';
    ctx.lineWidth = 2;
    for (let g = 0; g < size; g += 64) {
      ctx.strokeRect(g, 0, 64, 128);
      ctx.strokeRect((g + 32) % size, 128, 64, 128);
    }
    noise(0.09, true);
    noise(0.05, false);
  } else if (kind === 'dust16_tunnel_wall') {
    // Cool-taupe weathered stone blocks inside Upper & Lower Tunnels
    ctx.fillStyle = '#8b7e6d';
    ctx.fillRect(0, 0, size, size);
    const blockH = 32;
    const tones = ['#8f8271', '#817464', '#988b79', '#776a5a'];
    for (let row = 0; row < 8; row++) {
      const y = row * blockH;
      const off = (row % 2) * 32;
      for (let col = -1; col < 4; col++) {
        const x = col * 64 + off;
        ctx.fillStyle = tones[(row * 5 + col + 4) % tones.length];
        ctx.fillRect(x + 1, y + 1, 62, blockH - 2);
      }
    }
    ctx.strokeStyle = 'rgba(40, 34, 26, 0.45)';
    ctx.lineWidth = 2;
    for (let row = 0; row <= 8; row++) {
      ctx.beginPath();
      ctx.moveTo(0, row * blockH);
      ctx.lineTo(size, row * blockH);
      ctx.stroke();
    }
    noise(0.11, true);
  } else if (kind === 'dust16_tunnel_floor') {
    ctx.fillStyle = '#7c7163';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(38, 32, 24, 0.4)';
    ctx.lineWidth = 3;
    for (let y = 0; y < size; y += 64) {
      for (let x = 0; x < size; x += 64) {
        ctx.strokeRect(x, y, 64, 64);
      }
    }
    noise(0.1, true);
  } else if (kind === 'dust16_wood_door') {
    // Classic CS 1.6 heavy wooden double doors (Mid Doors / B Doors / Long Doors)
    ctx.fillStyle = '#734b2b';
    ctx.fillRect(0, 0, size, size);
    // Vertical rough timber planks
    const plankW = size / 6;
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 24, 10, 0.18)' : 'rgba(220, 175, 125, 0.08)';
      ctx.fillRect(i * plankW, 0, plankW - 2, size);
      ctx.fillStyle = 'rgba(28, 16, 6, 0.55)';
      ctx.fillRect((i + 1) * plankW - 2, 0, 2, size);
    }
    // Outer wooden doorframe molding
    ctx.strokeStyle = '#4a2e18';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, size - 14, size - 14);
    // Wrought-iron horizontal hinge straps + bolts
    ctx.fillStyle = '#2b2826';
    ctx.fillRect(14, 42, size - 28, 18);
    ctx.fillRect(14, size - 60, size - 28, 18);
    ctx.fillStyle = '#57534e';
    for (let bx = 28; bx < size - 24; bx += 42) {
      ctx.fillRect(bx, 48, 6, 6);
      ctx.fillRect(bx, size - 54, 6, 6);
    }
    // Iron ring handle
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(size - 42, size / 2 + 8, 12, 0, Math.PI * 2);
    ctx.stroke();
    noise(0.08, true);
  } else if (kind === 'dust16_trim') {
    ctx.fillStyle = '#bfa278';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#a4865c';
    ctx.fillRect(0, 22, size, 28);
    ctx.fillRect(0, size - 50, size, 28);
    ctx.strokeStyle = 'rgba(72, 54, 34, 0.4)';
    ctx.lineWidth = 3;
    for (let x = 0; x < size; x += 32) {
      ctx.strokeRect(x, 54, 32, size - 108);
    }
    noise(0.08, true);
  } else if (kind === 'dust16_crate') {
    ctx.fillStyle = '#8f6338';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(48,28,12,0.2)' : 'rgba(245,208,162,0.08)';
      ctx.fillRect(0, i * (size / 6), size, size / 6 - 2);
      ctx.fillStyle = 'rgba(32,18,6,0.5)';
      ctx.fillRect(0, i * (size / 6) - 2, size, 3);
    }
    ctx.strokeStyle = '#5c3b1c';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, size - 22, size - 22);
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(size - 16, size - 16);
    ctx.stroke();
    noise(0.09, true);
  } else if (kind === 'sandstone') {
    ctx.fillStyle = '#d4af7a';
    ctx.fillRect(0, 0, size, size);
    // Warm sunlit upper sandstone band
    ctx.fillStyle = 'rgba(245, 215, 165, 0.25)';
    ctx.fillRect(0, 0, size, 48);
    ctx.strokeStyle = 'rgba(108,74,38,0.36)';
    ctx.lineWidth = 3;
    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      const offset = (row % 2) * 64;
      for (let col = 0; col < 3; col++) {
        const x = (col * 128 + offset) % size;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 64);
        ctx.stroke();
      }
    }
    noise(0.06, true);
    noise(0.05, false);
  } else if (kind === 'sand_floor') {
    ctx.fillStyle = '#c8a675';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(146,104,54,0.14)' : 'rgba(245,222,182,0.14)';
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 8 + Math.random() * 24, 0, Math.PI * 2);
      ctx.fill();
    }
    noise(0.07, true);
  } else if (kind === 'terracotta_trim') {
    ctx.fillStyle = '#b45a3a';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#d97746';
    ctx.fillRect(0, 18, size, 24);
    ctx.fillRect(0, size - 42, size, 24);
    ctx.strokeStyle = 'rgba(65, 25, 14, 0.45)';
    ctx.lineWidth = 3;
    for (let x = 0; x < size; x += 32) {
      ctx.strokeRect(x, 48, 32, size - 96);
    }
    noise(0.06, true);
  } else if (kind === 'awning_red' || kind === 'awning_cobalt') {
    const stripeMain = kind === 'awning_red' ? '#b91c1c' : '#1d4ed8';
    const stripeAlt = '#f5ebd6';
    for (let x = 0; x < size; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? stripeMain : stripeAlt;
      ctx.fillRect(x, 0, 32, size);
    }
    noise(0.05, true);
  } else if (kind === 'crate') {
    ctx.fillStyle = '#9b6b3b';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(60,36,16,0.18)' : 'rgba(255,220,170,0.08)';
      ctx.fillRect(0, i * (size / 6), size, size / 6 - 2);
      ctx.fillStyle = 'rgba(38,22,8,0.45)';
      ctx.fillRect(0, i * (size / 6) - 2, size, 3);
    }
    ctx.strokeStyle = '#654120';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, size - 22, size - 22);
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(size - 16, size - 16);
    ctx.stroke();
    ctx.fillStyle = 'rgba(25,18,12,0.5)';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('CS-16', 148, 54);
    noise(0.06, true);
  } else if (kind === 'blue_crate') {
    ctx.fillStyle = '#25547a';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#183954';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, size - 18, size - 18);
    ctx.lineWidth = 8;
    for (let y = 44; y < size - 32; y += 36) {
      ctx.beginPath();
      ctx.moveTo(22, y);
      ctx.lineTo(size - 22, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.fillRect(28, 30, 58, 18);
    noise(0.05, true);
  } else if (kind === 'blue_door') {
    ctx.fillStyle = '#275b84';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#173852';
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    ctx.fillStyle = '#3371a1';
    ctx.fillRect(30, 28, size - 60, size / 2 - 38);
    ctx.fillRect(30, size / 2 + 10, size - 60, size / 2 - 38);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(size - 44, size / 2 - 14, 12, 28);
    noise(0.06, true);
  } else if (kind === 'olive_metal') {
    ctx.fillStyle = '#4c5b43';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#2c3626';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    ctx.fillStyle = '#627456';
    ctx.fillRect(28, 28, size - 56, size / 2 - 36);
    ctx.fillRect(28, size / 2 + 8, size - 56, size / 2 - 36);
    noise(0.07, true);
  } else if (kind === 'aztec_stone') {
    // Classic CS 1.6 weathered grey-mossy Aztec temple masonry
    ctx.fillStyle = '#5f685c';
    ctx.fillRect(0, 0, size, size);
    const blockH = 42;
    const tones = ['#636d60', '#586155', '#6b7566', '#4f584c'];
    for (let row = 0; row < 6; row++) {
      const y = row * blockH;
      const off = (row % 2) * 32;
      for (let col = -1; col < 4; col++) {
        const x = col * 64 + off;
        ctx.fillStyle = tones[(row * 3 + col + 4) % tones.length];
        ctx.fillRect(x + 1, y + 1, 62, blockH - 2);
      }
    }
    ctx.strokeStyle = 'rgba(22, 28, 22, 0.55)';
    ctx.lineWidth = 2;
    for (let row = 0; row <= 6; row++) {
      ctx.beginPath();
      ctx.moveTo(0, row * blockH);
      ctx.lineTo(size, row * blockH);
      ctx.stroke();
    }
    // Damp moss patches & weathered bottom darkening
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(54, 102, 56, 0.34)' : 'rgba(34, 72, 40, 0.28)';
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 8 + Math.random() * 20, 0, Math.PI * 2);
      ctx.fill();
    }
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(180, 195, 175, 0.08)');
    grad.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(18, 26, 18, 0.32)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    noise(0.09, true);
  } else if (kind === 'aztec_floor') {
    // Damp dark temple flagstones & mossy jungle soil joints
    ctx.fillStyle = '#485246';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(18, 24, 18, 0.58)';
    ctx.lineWidth = 3;
    for (let y = 0; y < size; y += 64) {
      for (let x = 0; x < size; x += 64) {
        ctx.fillStyle = (x / 64 + y / 64) % 2 === 0 ? 'rgba(110, 125, 104, 0.08)' : 'rgba(28, 36, 28, 0.1)';
        ctx.fillRect(x, y, 64, 64);
        ctx.strokeRect(x, y, 64, 64);
      }
    }
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = 'rgba(46, 104, 54, 0.24)';
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 9 + Math.random() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
    noise(0.09, true);
    noise(0.04, false);
  } else if (kind === 'aztec_moss_vine') {
    ctx.fillStyle = '#2d5e37';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3b7c47' : '#1d4525';
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 12 + Math.random() * 22, 0, Math.PI * 2);
      ctx.fill();
    }
    noise(0.06, false);
  } else if (kind === 'aztec_gold_relief') {
    // Muted carved stone-bronze frieze (classic GoldSrc temple trim, not shiny)
    ctx.fillStyle = '#6f6548';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#8b7b52';
    ctx.fillRect(0, 22, size, size - 44);
    ctx.fillStyle = '#3d4a3c';
    for (let x = 14; x < size; x += 48) {
      ctx.fillRect(x, 54, 24, 148);
    }
    ctx.strokeStyle = '#a89668';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 26, size - 16, size - 52);
    noise(0.08, true);
  } else if (kind === 'aztec_wood_door') {
    // Classic CS 1.6 Aztec heavy timber & weathered iron Double Doors
    ctx.fillStyle = '#4e3927';
    ctx.fillRect(0, 0, size, size);
    const plankW = size / 6;
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(24, 16, 10, 0.24)' : 'rgba(170, 138, 100, 0.08)';
      ctx.fillRect(i * plankW, 0, plankW - 2, size);
      ctx.fillStyle = 'rgba(14, 10, 6, 0.6)';
      ctx.fillRect((i + 1) * plankW - 2, 0, 2, size);
    }
    ctx.strokeStyle = '#2d2116';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, size - 14, size - 14);
    // Heavy dark iron straps & weathered stone rivets
    ctx.fillStyle = '#232724';
    ctx.fillRect(14, 40, size - 28, 20);
    ctx.fillRect(14, size - 62, size - 28, 20);
    ctx.fillStyle = '#4b554c';
    for (let bx = 28; bx < size - 24; bx += 42) {
      ctx.fillRect(bx, 47, 7, 7);
      ctx.fillRect(bx, size - 55, 7, 7);
    }
    noise(0.1, true);
  } else if (kind === 'aztec_bridge_wood') {
    // Weathered suspension bridge planks with gaps & damp moss
    ctx.fillStyle = '#63482d';
    ctx.fillRect(0, 0, size, size);
    const plankH = size / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#694d30' : '#573f26';
      ctx.fillRect(0, i * plankH + 2, size, plankH - 5);
      ctx.fillStyle = 'rgba(16, 12, 8, 0.72)';
      ctx.fillRect(0, (i + 1) * plankH - 3, size, 3);
    }
    // Rope lashings near edges
    ctx.fillStyle = '#8b7355';
    ctx.fillRect(18, 0, 10, size);
    ctx.fillRect(size - 28, 0, 10, size);
    noise(0.09, true);
  } else if (kind === 'aztec_foliage') {
    // Crisp low-poly tropical fern & jungle canopy
    ctx.fillStyle = '#25522d';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#377540' : i % 3 === 1 ? '#2b6134' : '#1b3d21';
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * size,
        Math.random() * size,
        14 + Math.random() * 24,
        6 + Math.random() * 10,
        Math.random() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    noise(0.06, true);
  } else if (kind === 'aztec_crate') {
    ctx.fillStyle = '#6d4e31';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(36, 22, 10, 0.24)' : 'rgba(200, 165, 120, 0.08)';
      ctx.fillRect(0, i * (size / 6), size, size / 6 - 2);
      ctx.fillStyle = 'rgba(20, 14, 8, 0.55)';
      ctx.fillRect(0, i * (size / 6) - 2, size, 3);
    }
    ctx.strokeStyle = '#47301b';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, size - 22, size - 22);
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(size - 16, size - 16);
    ctx.stroke();
    noise(0.09, true);
  } else if (kind === 'aztec_water') {
    // Classic CS 1.6 turquoise-teal river water with subtle current streaks
    ctx.fillStyle = '#137e77';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 198, 186, 0.22)' : 'rgba(8, 62, 60, 0.24)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 28 + Math.random() * 58, 4 + Math.random() * 6);
    }
    noise(0.04, false);
  } else if (kind === 'ice_block') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#bae6fd');
    grad.addColorStop(0.5, '#38bdf8');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.lineWidth = 7;
    ctx.strokeRect(6, 6, size - 12, size - 12);
    ctx.strokeStyle = 'rgba(224,242,254,0.6)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      const sx = Math.random() * size;
      const sy = Math.random() * size;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (Math.random() - 0.5) * 84, sy + (Math.random() - 0.5) * 84);
      ctx.stroke();
    }
  } else if (kind === 'ice_floor') {
    ctx.fillStyle = '#d6e9f7';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(56,142,204,0.38)';
    ctx.lineWidth = 2;
    for (let i = 0; i < size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    noise(0.04, true);
  } else if (kind === 'hazard_stripe') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#f59e0b';
    for (let x = -size; x < size * 2; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 24, 0);
      ctx.lineTo(x - 104, size);
      ctx.lineTo(x - 128, size);
      ctx.closePath();
      ctx.fill();
    }
    noise(0.06, true);
  } else if (kind === 'metal_door') {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(28, 28, size - 56, size / 2 - 36);
    ctx.fillRect(28, size / 2 + 8, size - 56, size / 2 - 36);
    noise(0.07, true);
  } else if (kind === 'mirage_tile') {
    ctx.fillStyle = '#d3b892';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(110, 82, 50, 0.34)';
    ctx.lineWidth = 3;
    for (let y = 0; y < size; y += 64) {
      for (let x = 0; x < size; x += 64) {
        ctx.fillStyle = (x / 64 + y / 64) % 2 === 0 ? 'rgba(255,245,225,0.12)' : 'rgba(120,86,48,0.08)';
        ctx.fillRect(x, y, 64, 64);
        ctx.strokeRect(x, y, 64, 64);
      }
    }
    noise(0.06, true);
  } else if (kind === 'mirage_carpet') {
    ctx.fillStyle = '#8b1e24';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, size - 32, size - 32);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, size - 64, size - 64);
    ctx.fillStyle = '#5c1116';
    ctx.fillRect(58, 58, size - 116, size - 116);
    noise(0.05, true);
  } else if (kind === 'mirage_stucco') {
    // Classic CS:GO Mirage warm cream/sandstone Moroccan plaster walls
    ctx.fillStyle = '#dfcaa7';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(196, 164, 122, 0.22)' : 'rgba(248, 236, 212, 0.2)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 24 + Math.random() * 52, 16 + Math.random() * 44);
    }
    // Lower sandstone wainscoting band & terracotta dado trim
    ctx.fillStyle = '#c4a67d';
    ctx.fillRect(0, size - 64, size, 64);
    ctx.fillStyle = '#a45d3f';
    ctx.fillRect(0, size - 70, size, 6);
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(255, 246, 228, 0.14)');
    grad.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(82, 60, 36, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    noise(0.06, true);
    noise(0.04, false);
  } else if (kind === 'mirage_cobble') {
    // Classic Mirage Mid & courtyard sandstone pavers
    ctx.fillStyle = '#c9b28f';
    ctx.fillRect(0, 0, size, size);
    const rowH = 32;
    const tones = ['#ccb694', '#bfa580', '#d4c09e', '#b69c77'];
    for (let row = 0; row < 8; row++) {
      const y = row * rowH;
      const off = (row % 2) * 24;
      for (let col = -1; col < 6; col++) {
        const x = col * 48 + off;
        ctx.fillStyle = tones[(row * 5 + col + 6) % tones.length];
        ctx.fillRect(x + 2, y + 2, 44, rowH - 4);
      }
    }
    ctx.strokeStyle = 'rgba(86, 66, 42, 0.34)';
    ctx.lineWidth = 2;
    for (let row = 0; row <= 8; row++) {
      ctx.beginPath();
      ctx.moveTo(0, row * rowH);
      ctx.lineTo(size, row * rowH);
      ctx.stroke();
    }
    noise(0.07, true);
  } else if (kind === 'mirage_wood_door') {
    // Traditional Mirage carved Moroccan cedar door with brass/iron trim
    ctx.fillStyle = '#5e3c23';
    ctx.fillRect(0, 0, size, size);
    const plankW = size / 5;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(32, 18, 8, 0.2)' : 'rgba(180, 130, 84, 0.08)';
      ctx.fillRect(i * plankW + 1, 0, plankW - 2, size);
    }
    ctx.strokeStyle = '#3d2413';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, size - 14, size - 14);
    ctx.strokeStyle = '#7b5130';
    ctx.lineWidth = 6;
    ctx.strokeRect(28, 28, size - 56, size / 2 - 40);
    ctx.strokeRect(28, size / 2 + 12, size - 56, size / 2 - 40);
    ctx.fillStyle = '#c49a45';
    ctx.fillRect(size - 44, size / 2 - 10, 12, 20);
    noise(0.07, true);
  } else if (kind === 'mirage_market_tile') {
    // Cool-cream & teal Moroccan ceramic floor/wall tile for Market & A Palace
    ctx.fillStyle = '#dfd8c8';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 64) {
      for (let x = 0; x < size; x += 64) {
        const isAccent = (x / 64 + y / 64) % 2 === 0;
        ctx.fillStyle = isAccent ? '#cfc5b2' : '#e5dfd1';
        ctx.fillRect(x + 2, y + 2, 60, 60);
        if (isAccent) {
          ctx.fillStyle = 'rgba(42, 118, 124, 0.24)';
          ctx.fillRect(x + 22, y + 22, 20, 20);
        }
      }
    }
    ctx.strokeStyle = 'rgba(92, 82, 68, 0.28)';
    ctx.lineWidth = 2;
    for (let g = 0; g <= size; g += 64) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, size);
      ctx.moveTo(0, g);
      ctx.lineTo(size, g);
      ctx.stroke();
    }
    noise(0.04, true);
  } else if (kind === 'christmas_gift_red' || kind === 'christmas_gift_green') {
    const isRed = kind === 'christmas_gift_red';
    ctx.fillStyle = isRed ? '#b91c1c' : '#15803d';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = isRed ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.08)';
    for (let y = 16; y < size; y += 32) {
      for (let x = 16; x < size; x += 32) {
        ctx.fillRect(x - 3, y - 3, 6, 6);
      }
    }
    // Crisp golden satin cross ribbons
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(size / 2 - 18, 0, 36, size);
    ctx.fillRect(0, size / 2 - 18, size, 36);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 3;
    ctx.strokeRect(size / 2 - 18, 0, 36, size);
    ctx.strokeRect(0, size / 2 - 18, size, 36);
    noise(0.04, true);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = Math.min(8, maxAnisotropy);
  return texture;
}

export function createSkinTexture(skin: WeaponSkin, maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skin.primaryColor;
  ctx.fillRect(0, 0, size, size);

  if (skin.pattern === 'redline') {
    // Carbon fiber weave
    ctx.fillStyle = skin.secondaryColor;
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        if (((x + y) / 8) % 2 === 0) {
          ctx.fillRect(x, y, 4, 4);
        }
      }
    }
    // Signature red pinstripes
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(0, size * 0.42, size, 12);
    ctx.fillRect(0, size * 0.56, size, 4);
  } else if (skin.pattern === 'asiimov') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(0, 30);
    ctx.lineTo(150, 30);
    ctx.lineTo(190, 95);
    ctx.lineTo(0, 95);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.moveTo(90, 120);
    ctx.lineTo(size, 120);
    ctx.lineTo(size, 175);
    ctx.lineTo(50, 175);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 195, size, 20);
  } else if (skin.pattern === 'fade') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, skin.primaryColor);
    grad.addColorStop(0.55, skin.secondaryColor);
    grad.addColorStop(1, skin.accentColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else if (skin.pattern === 'dragon_lore') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, 48);
    ctx.fillRect(0, size - 48, size, 48);
    // Ornamental gold scales & red dragon crest lines
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    for (let x = 0; x < size; x += 32) {
      ctx.beginPath();
      ctx.arc(x + 16, 128, 22, 0, Math.PI, false);
      ctx.stroke();
    }
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.moveTo(40, 110);
    ctx.lineTo(160, 86);
    ctx.lineTo(220, 128);
    ctx.lineTo(140, 152);
    ctx.closePath();
    ctx.fill();
  } else if (skin.pattern === 'printstream') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, 52);
    ctx.fillRect(0, size - 36, size, 36);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 5;
    for (let x = -40; x < size + 40; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 60);
      ctx.lineTo(x + 36, 190);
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
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(128 + Math.cos(a) * 180, 128 + Math.sin(a) * 180);
      ctx.stroke();
    }
    for (let r = 32; r < 160; r += 34) {
      ctx.beginPath();
      ctx.arc(128, 128, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (skin.pattern === 'gold' || skin.pattern === 'emerald') {
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 3;
    for (let y = 16; y < size; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(64, y - 16, 192, y + 16, size, y);
      ctx.stroke();
    }
  } else if (skin.pattern === 'inferno_core') {
    // Obsidian base with glowing magma veins and hot core seams
    ctx.fillStyle = '#0c0f14';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 8;
    for (let i = 0; i < 6; i++) {
      const sy = 20 + i * 42;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(82, sy + (i % 2 === 0 ? 18 : -16));
      ctx.lineTo(174, sy + (i % 2 === 0 ? -12 : 20));
      ctx.lineTo(size, sy + 4);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 6; i++) {
      const sy = 20 + i * 42;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(82, sy + (i % 2 === 0 ? 18 : -16));
      ctx.lineTo(174, sy + (i % 2 === 0 ? -12 : 20));
      ctx.lineTo(size, sy + 4);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const sy = 20 + i * 42;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(82, sy + (i % 2 === 0 ? 18 : -16));
      ctx.lineTo(174, sy + (i % 2 === 0 ? -12 : 20));
      ctx.lineTo(size, sy + 4);
      ctx.stroke();
    }
  } else if (skin.pattern === 'christmas_candy') {
    // Crisp candy-cane diagonal red & snow-white stripes with pine green & gold trim
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = skin.primaryColor;
    for (let x = -size; x < size * 2; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 24, 0);
      ctx.lineTo(x - 110, size);
      ctx.lineTo(x - 134, size);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, size, 24);
    ctx.fillRect(0, size - 24, size, 24);
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(0, 24, size, 6);
    ctx.fillRect(0, size - 30, size, 6);
  } else if (skin.pattern === 'winter_frost') {
    // Frosted snow-white base with pine-emerald geometric shards & gold star accents
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(0.6, '#dbeafe');
    grad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = skin.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(148, 26);
    ctx.lineTo(192, 92);
    ctx.lineTo(0, 92);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(0, 122, size, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let sx = 28; sx < size; sx += 56) {
      ctx.fillRect(sx, 160, 14, 4);
      ctx.fillRect(sx + 5, 155, 4, 14);
    }
  } else if (skin.pattern === 'santa_gold') {
    // Deep crimson sleigh lacquer with gold filigree & snow-white trim cuff
    ctx.fillStyle = skin.primaryColor;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, 30);
    ctx.fillRect(0, size - 30, size, 30);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 38, size - 20, size - 76);
    for (let y = 74; y < size - 50; y += 36) {
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.bezierCurveTo(80, y - 14, 176, y + 14, size - 18, y);
      ctx.stroke();
    }
  } else {
    // Classic subtle metal grain
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 3, 2);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  return texture;
}
