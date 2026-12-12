import * as THREE from 'three';
import { applyChristmasDecorations } from './christmasDecor';
import type { AABB, BuiltMap, MinimapRect, NavNode, RampZone } from './mapBuilder';
import {
  createUE5DesertSkyDome,
  createUE5MapPBRTextures,
  createUE5NightDesertSkyDome,
  type UE5MapTextureKind,
  type UE5PBRTextureSet,
} from './proceduralTextures';

function createDustLineSiteDecalTexture(
  letter: 'A' | 'B',
  colorHex: string
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const q = c.getContext('2d')!;

  q.fillStyle = `${colorHex}34`;
  q.fillRect(0, 0, size, size);
  q.strokeStyle = colorHex;
  q.lineWidth = 12;
  q.setLineDash([22, 12]);
  q.strokeRect(14, 14, size - 28, size - 28);
  q.setLineDash([]);

  q.fillStyle = colorHex;
  q.font = 'bold 22px monospace';
  q.textAlign = 'center';
  q.textBaseline = 'middle';
  q.fillText('TARGET ZONE', 128, 62);
  q.font = '900 108px sans-serif';
  q.fillText(letter, 128, 146);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function applyBoxWorldUV(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  tile: number
): void {
  const uv = geo.attributes.uv;
  const dims = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(
        idx,
        (uv.getX(idx) * dims[f][0]) / tile,
        (uv.getY(idx) * dims[f][1]) / tile
      );
    }
  }
}

export function buildDustLineMap(maxAnisotropy = 4, isNight = false): BuiltMap {
  const S = 0.3;
  const BASE_Y = -2.2;
  const X = (x: number) => (x - 195) * S;
  const Z = (y: number) => (y - 265) * S;

  const group = new THREE.Group();
  const colliders: AABB[] = [];
  const occluders: THREE.Mesh[] = [];
  const minimapWalls: MinimapRect[] = [];
  const ramps: RampZone[] = [];
  const platforms: { minX: number; maxX: number; minZ: number; maxZ: number; y: number }[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // UE5 Desert Sky Dome & IBL Environment (Day or Pitch-Dark Night without map lights)
  const sky = isNight ? createUE5NightDesertSkyDome(420) : createUE5DesertSkyDome(420);
  group.add(sky.mesh);
  geometries.push(sky.geometry);
  materials.push(sky.material);
  textures.push(...sky.textures);

  // Cache 512x512 PBR texture triplets (Albedo + Sobel Tangent Normal + Roughness)
  const texCache = new Map<UE5MapTextureKind, UE5PBRTextureSet>();
  const getTexSet = (kind: UE5MapTextureKind): UE5PBRTextureSet => {
    let set = texCache.get(kind);
    if (!set) {
      set = createUE5MapPBRTextures(kind, 1, 1, maxAnisotropy);
      texCache.set(kind, set);
      textures.push(set.map, set.normalMap, set.roughnessMap);
    }
    return set;
  };

  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const getMat = (
    kind: UE5MapTextureKind,
    col = 0xffffff,
    opts: {
      roughness?: number;
      metalness?: number;
      normalScale?: number;
      envMapIntensity?: number;
      side?: THREE.Side;
    } = {}
  ): THREE.MeshStandardMaterial => {
    const key = `${kind}_${col}_${opts.roughness ?? ''}_${opts.metalness ?? ''}_${opts.side ?? 0}`;
    let mat = matCache.get(key);
    if (!mat) {
      const pbr = getTexSet(kind);
      const ns =
        opts.normalScale ??
        (kind === 'ue5_cliff'
          ? 1.5
          : kind === 'ue5_brick_wall' || kind === 'ue5_crate'
            ? 1.15
            : kind === 'ue5_roof'
              ? 1.05
              : 0.9);
      mat = new THREE.MeshStandardMaterial({
        color: col,
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(ns, ns),
        roughnessMap: pbr.roughnessMap,
        roughness:
          opts.roughness ??
          (kind === 'ue5_copper_dome'
            ? 0.38
            : kind === 'ue5_gold_trim'
              ? 0.28
              : kind === 'ue5_crate'
                ? 0.78
                : 0.88),
        metalness:
          opts.metalness ??
          (kind === 'ue5_gold_trim'
            ? 0.82
            : kind === 'ue5_copper_dome'
              ? 0.24
              : kind === 'ue5_barrel'
                ? 0.28
                : 0.04),
        envMapIntensity:
          opts.envMapIntensity ??
          (isNight
            ? kind === 'ue5_gold_trim'
              ? 0.32
              : 0.16
            : kind === 'ue5_gold_trim'
              ? 1.3
              : 0.72),
        side: opts.side ?? THREE.FrontSide,
      });
      matCache.set(key, mat);
      materials.push(mat);
    }
    return mat;
  };

  const DOME_MATS = [
    getMat('ue5_copper_dome', 0x5c7c8a, { roughness: 0.42, metalness: 0.22 }),
    getMat('ue5_copper_dome', 0x457b78, { roughness: 0.40, metalness: 0.20 }),
    getMat('ue5_copper_dome', 0x6c8794, { roughness: 0.46, metalness: 0.18 }),
  ];
  const GOLD_MAT = getMat('ue5_gold_trim', 0xd9b35c, { roughness: 0.32, metalness: 0.78 });
  const PALM_TRUNK_MAT = getMat('ue5_palm_bark', 0x6e5136, { roughness: 0.92, metalness: 0.02 });
  const PALM_LEAF_MAT = getMat('ue5_palm_frond', 0x3b662b, {
    roughness: 0.75,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const CLOTH_MATS = [
    getMat('ue5_fabric', 0xc9b48c, { roughness: 0.88, side: THREE.DoubleSide }),
    getMat('ue5_fabric', 0x9c4636, { roughness: 0.85, side: THREE.DoubleSide }),
    getMat('ue5_fabric', 0x396378, { roughness: 0.85, side: THREE.DoubleSide }),
  ];
  const WIN_MAT = new THREE.MeshStandardMaterial({
    color: isNight ? 0x0b0a09 : 0x1e1812,
    roughness: 0.88,
    metalness: 0.06,
  });
  materials.push(WIN_MAT);

  const pushBoxCollider = (
    x: number,
    y: number,
    w: number,
    h: number,
    ht: number,
    y0: number,
    mapColor = '#78716c'
  ) => {
    const minX = X(x);
    const maxX = X(x + w);
    const minZ = Z(y);
    const maxZ = Z(y + h);
    colliders.push({
      minX,
      maxX,
      minY: y0,
      maxY: y0 + ht,
      minZ,
      maxZ,
    });
    if (ht > 0.7 && y0 < 5.0 && Math.abs((minX + maxX) * 0.5) < 56 && Math.abs((minZ + maxZ) * 0.5) < 92) {
      minimapWalls.push({
        x: (minX + maxX) * 0.5,
        z: (minZ + maxZ) * 0.5,
        w: maxX - minX,
        d: maxZ - minZ,
        color: mapColor,
      });
    }
  };

  const addBox = (
    x: number,
    y: number,
    w: number,
    h: number,
    ht: number,
    col: number,
    kind: UE5MapTextureKind = 'ue5_wall',
    solid = true,
    y0 = 0,
    isWalkableSurfaceOnly = false
  ): THREE.Mesh => {
    const geo = new THREE.BoxGeometry(w * S, ht, h * S);
    const tile =
      kind === 'ue5_crate'
        ? 1.5
        : kind === 'ue5_sand'
          ? 7.5
          : kind === 'ue5_roof'
            ? 4.8
            : 4.2;
    applyBoxWorldUV(geo, w * S, ht, h * S, tile);
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, getMat(kind, col));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(X(x + w / 2), y0 + ht / 2, Z(y + h / 2));
    group.add(mesh);

    if (solid && !isWalkableSurfaceOnly) {
      const mapColor =
        kind === 'ue5_crate'
          ? '#a8763e'
          : kind === 'ue5_cliff'
            ? '#6b4735'
            : kind === 'ue5_brick_wall'
              ? '#b49e7e'
              : '#cbb796';
      pushBoxCollider(x, y, w, h, ht, y0, mapColor);
      occluders.push(mesh);
    } else if (isWalkableSurfaceOnly) {
      occluders.push(mesh);
    }
    return mesh;
  };

  // Floors go into walkable `platforms` + `occluders` ONLY (never horizontal `colliders`),
  // so players & bots seamlessly transition across ramp crests onto terraces.
  // Roofs go into `colliders` + `occluders` ONLY (never `platforms`) to block jumping overhead.
  const addFloor = (
    x: number,
    y: number,
    w: number,
    h: number,
    topY: number,
    _thickness = 2.6,
    col = 0xe0d2b6,
    kind: UE5MapTextureKind = 'ue5_sand',
    isRoof = false
  ) => {
    const pad = isRoof ? 0 : 0.35;
    const fx = x - pad;
    const fy = y - pad;
    const fw = w + pad * 2;
    const fh = h + pad * 2;
    const y0 = isRoof ? topY - 0.55 : BASE_Y;
    const actualThick = topY - y0;

    if (isRoof) {
      addBox(fx, fy, fw, fh, actualThick, col, kind, true, y0, false);
    } else {
      addBox(fx, fy, fw, fh, actualThick, col, kind, false, y0, true);
      platforms.push({
        minX: X(x - 0.15),
        maxX: X(x + w + 0.15),
        minZ: Z(y - 0.15),
        maxZ: Z(y + h + 0.15),
        y: topY,
      });
    }
  };

  const addRamp = (
    x: number,
    y: number,
    w: number,
    h: number,
    axis: 'x' | 'z',
    h0: number,
    h1: number,
    col = 0xd6c7a9,
    kind: UE5MapTextureKind = 'ue5_stone'
  ) => {
    ramps.push({
      minX: X(x),
      maxX: X(x + w),
      minZ: Z(y),
      maxZ: Z(y + h),
      axis,
      startHeight: h0,
      endHeight: h1,
    });

    const T = 0.85;
    const sidePad = 0.15;
    const rw = axis === 'z' ? w + sidePad * 2 : w;
    const rh = axis === 'x' ? h + sidePad * 2 : h;
    const spanWorld = (axis === 'z' ? h : w) * S;
    const dh = h1 - h0;
    const len = Math.hypot(spanWorld, dh);

    const geo =
      axis === 'z'
        ? new THREE.BoxGeometry(rw * S, T, len)
        : new THREE.BoxGeometry(len, T, rh * S);
    applyBoxWorldUV(
      geo,
      axis === 'z' ? rw * S : len,
      T,
      axis === 'z' ? len : rh * S,
      3.2
    );
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, getMat(kind, col));
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const cxTop = X(x + w / 2);
    const cyTop = (h0 + h1) / 2;
    const czTop = Z(y + h / 2);

    if (axis === 'z') {
      const alpha = -Math.atan2(dh, spanWorld);
      mesh.rotation.x = alpha;
      mesh.position.set(
        cxTop,
        cyTop - (T / 2) * Math.cos(alpha),
        czTop - (T / 2) * Math.sin(alpha)
      );
    } else {
      const beta = Math.atan2(dh, spanWorld);
      mesh.rotation.z = beta;
      mesh.position.set(
        cxTop + (T / 2) * Math.sin(beta),
        cyTop - (T / 2) * Math.cos(beta),
        czTop
      );
    }
    group.add(mesh);
    occluders.push(mesh);

    const minH = Math.min(h0, h1);
    const deckH = Math.max(0.4, minH - BASE_Y);
    const deckGeo = new THREE.BoxGeometry(rw * S, deckH, rh * S);
    applyBoxWorldUV(deckGeo, rw * S, deckH, rh * S, 4.0);
    geometries.push(deckGeo);
    const deckMesh = new THREE.Mesh(deckGeo, getMat('ue5_brick_wall', 0xc2b092));
    deckMesh.receiveShadow = true;
    deckMesh.position.set(cxTop, BASE_Y + deckH / 2, czTop);
    group.add(deckMesh);
    occluders.push(deckMesh);
  };

  const addWallCrown = (
    x: number,
    y: number,
    w: number,
    h: number,
    horizontal: boolean,
    baseTopY: number,
    style: 'arcade' | 'lattice' | 'dome' = 'arcade'
  ) => {
    const crownH = 1.65;
    const col = 0xdcccb0;
    const trimCol = 0xc9a65e;

    if (style === 'dome') {
      const rMain = Math.min(w, h) * S * 0.22;
      const dGeo = new THREE.SphereGeometry(rMain, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
      geometries.push(dGeo);
      const domeMain = new THREE.Mesh(dGeo, DOME_MATS[1]);
      domeMain.position.set(X(x + w / 2), baseTopY, Z(y + h / 2));
      domeMain.castShadow = true;
      domeMain.receiveShadow = true;
      group.add(domeMain);

      const sGeo = new THREE.CylinderGeometry(0.08, 0.16, rMain * 0.65, 10);
      geometries.push(sGeo);
      const spire = new THREE.Mesh(sGeo, GOLD_MAT);
      spire.position.set(X(x + w / 2), baseTopY + rMain + rMain * 0.3, Z(y + h / 2));
      spire.castShadow = true;
      group.add(spire);
      return;
    }

    const spacing = 10.5;
    const postW = 2.6;
    const overlapBase = 0.25;
    if (horizontal) {
      const cw = w + 1.0;
      const cx = x - 0.5;
      const ch = Math.max(2.2, h - 0.6);
      const cy = y + (h - ch) / 2;
      addBox(cx, cy, cw, ch, 0.36, trimCol, 'ue5_stone', false, baseTopY + crownH - 0.32);
      addBox(cx, cy, postW, ch, crownH + overlapBase, col, 'ue5_wall', false, baseTopY - overlapBase);
      addBox(
        cx + cw - postW,
        cy,
        postW,
        ch,
        crownH + overlapBase,
        col,
        'ue5_wall',
        false,
        baseTopY - overlapBase
      );
      for (let px = cx + spacing; px < cx + cw - postW - 2; px += spacing) {
        addBox(px, cy, postW, ch, crownH + overlapBase, col, 'ue5_wall', false, baseTopY - overlapBase);
      }
      if (style === 'lattice') {
        addBox(
          cx + postW,
          y + h / 2 - 0.55,
          cw - postW * 2,
          1.1,
          0.36,
          trimCol,
          'ue5_stone',
          false,
          baseTopY + crownH * 0.5
        );
      }
    } else {
      const ch = h + 1.0;
      const cy = y - 0.5;
      const cw = Math.max(2.2, w - 0.6);
      const cx = x + (w - cw) / 2;
      addBox(cx, cy, cw, ch, 0.36, trimCol, 'ue5_stone', false, baseTopY + crownH - 0.32);
      addBox(cx, cy, cw, postW, crownH + overlapBase, col, 'ue5_wall', false, baseTopY - overlapBase);
      addBox(
        cx,
        cy + ch - postW,
        cw,
        postW,
        crownH + overlapBase,
        col,
        'ue5_wall',
        false,
        baseTopY - overlapBase
      );
      for (let py = cy + spacing; py < cy + ch - postW - 2; py += spacing) {
        addBox(cx, py, cw, postW, crownH + overlapBase, col, 'ue5_wall', false, baseTopY - overlapBase);
      }
      if (style === 'lattice') {
        addBox(
          x + w / 2 - 0.55,
          cy + postW,
          1.1,
          ch - postW * 2,
          0.36,
          trimCol,
          'ue5_stone',
          false,
          baseTopY + crownH * 0.5
        );
      }
    }
  };

  type WallGap = [number, number, 'd' | 'w' | 'o'];
  const addWall = (
    x: number,
    y: number,
    w: number,
    h: number,
    horizontal: boolean,
    gaps: WallGap[],
    col = 0xe7ddc9,
    height = 5.4,
    baseY = 0,
    doorH = 2.95,
    kind: UE5MapTextureKind = 'ue5_wall',
    crownStyle: 'arcade' | 'lattice' | 'dome' | null = null
  ) => {
    const ext = 1.0;
    const start = (horizontal ? x : y) - ext;
    const end = (horizontal ? x + w : y + h) + ext;
    let cursor = start;
    const topY = baseY + height;
    const totalH = topY - BASE_Y;

    const seg = (p: number, q: number) => {
      if (q <= p) return;
      if (horizontal) addBox(p, y, q - p, h, totalH, col, kind, true, BASE_Y);
      else addBox(x, p, w, q - p, totalH, col, kind, true, BASE_Y);
    };
    const gapFill = (p: number, q: number, ht: number, yOff: number) => {
      if (q <= p || ht <= 0.02) return;
      if (horizontal) addBox(p, y, q - p, h, ht, col, kind, true, baseY + yOff);
      else addBox(x, p, w, q - p, ht, col, kind, true, baseY + yOff);
    };

    gaps
      .slice()
      .sort((a, b) => a[0] - b[0])
      .forEach((g) => {
        seg(cursor, g[0]);
        if (g[2] === 'd') {
          gapFill(g[0], g[1], height - doorH, doorH);
        } else if (g[2] === 'w') {
          const winBottom = baseY + 1.1;
          gapFill(g[0], g[1], winBottom - BASE_Y, BASE_Y - baseY);
          gapFill(g[0], g[1], height - 2.45, 2.45);
        }
        cursor = g[1];
      });
    seg(cursor, end);

    if (crownStyle) {
      addWallCrown(
        x - (horizontal ? ext : 0),
        y - (horizontal ? 0 : ext),
        w + (horizontal ? ext * 2 : 0),
        h + (horizontal ? 0 : ext * 2),
        horizontal,
        topY,
        crownStyle
      );
    }
  };

  const addPillar = (sx: number, sy: number, size = 6.8, topY = 6.8, col = 0xd3c3a4) => {
    const ht = topY - BASE_Y;
    addBox(sx - size / 2, sy - size / 2, size, size, ht, col, 'ue5_brick_wall', true, BASE_Y);
    addBox(
      sx - size / 2 - 0.6,
      sy - size / 2 - 0.6,
      size + 1.2,
      size + 1.2,
      0.38,
      0xb59c74,
      'ue5_stone',
      false,
      topY
    );
  };

  const addDecoratedRoof = (
    x: number,
    y: number,
    w: number,
    h: number,
    topY: number,
    col = 0x7e6a50,
    hasDome = false
  ) => {
    addFloor(x - 0.5, y - 0.5, w + 1.0, h + 1.0, topY, 0.6, col, 'ue5_roof', true);
    const trimCol = 0xd6b46c;
    addBox(x - 0.5, y - 0.5, w + 1.0, 2.8, 0.42, trimCol, 'ue5_stone', false, topY);
    addBox(x - 0.5, y + h - 2.3, w + 1.0, 2.8, 0.42, trimCol, 'ue5_stone', false, topY);
    addBox(x - 0.5, y + 2.3, 2.8, h - 4.6, 0.42, trimCol, 'ue5_stone', false, topY);
    addBox(x + w - 2.3, y + 2.3, 2.8, h - 4.6, 0.42, trimCol, 'ue5_stone', false, topY);

    if (hasDome) {
      const r = Math.min(w, h) * S * 0.24;
      const domeGeo = new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
      geometries.push(domeGeo);
      const dome = new THREE.Mesh(domeGeo, DOME_MATS[1]);
      dome.position.set(X(x + w / 2), topY + 0.3, Z(y + h / 2));
      dome.castShadow = true;
      dome.receiveShadow = true;
      group.add(dome);
    }
  };

  const addBombZone = (sx: number, sy: number, yTop: number, labelText: 'A' | 'B', colorHex: string) => {
    const tex = createDustLineSiteDecalTexture(labelText, colorHex);
    textures.push(tex);
    const planeGeo = new THREE.PlaneGeometry(26 * S, 26 * S);
    geometries.push(planeGeo);
    const planeMat = isNight
      ? new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.86,
          metalness: 0.04,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      : new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
    materials.push(planeMat);
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.receiveShadow = true;
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(X(sx), yTop + 0.04, Z(sy));
    group.add(plane);

    // Low tactical pallet base on site
    addBox(sx - 4, sy - 4, 8, 8, 0.38, 0x4b5c42, 'ue5_crate', false, yTop);
  };

  // Helper to sculpt non-colliding archway trim & directional signboards around T-Spawn portals
  const addPortalArchTrim = (
    x: number,
    y: number,
    w: number,
    h: number,
    baseY: number,
    doorH: number,
    signKind?: 'ue5_sign_a' | 'ue5_sign_b' | 'ue5_sign_mid',
    signAt: 'west' | 'east' | 'north' = 'west'
  ) => {
    const trimCol = 0xc9ab78;
    // Overhead sandstone lintel beam spanning the open doorway
    addBox(x - 0.3, y - 0.3, w + 0.6, h + 0.6, 0.55, trimCol, 'ue5_stone', false, baseY + doorH - 0.15);
    // Decorative jamb pilasters flanking doorway
    if (h > w) {
      addBox(x - 0.5, y - 0.8, w + 1.0, 1.4, doorH, trimCol, 'ue5_stone', false, baseY);
      addBox(x - 0.5, y + h - 0.6, w + 1.0, 1.4, doorH, trimCol, 'ue5_stone', false, baseY);
    } else {
      addBox(x - 0.8, y - 0.5, 1.4, h + 1.0, doorH, trimCol, 'ue5_stone', false, baseY);
      addBox(x + w - 0.6, y - 0.5, 1.4, h + 1.0, doorH, trimCol, 'ue5_stone', false, baseY);
    }

    if (signKind) {
      const signGeo = new THREE.PlaneGeometry(2.6, 1.25);
      geometries.push(signGeo);
      const signMat = getMat(signKind, 0xffffff, { roughness: 0.72, metalness: 0.05 });
      const signMesh = new THREE.Mesh(signGeo, signMat);
      if (signAt === 'west') {
        signMesh.rotation.y = Math.PI / 2;
        signMesh.position.set(X(x + w + 0.25), baseY + 2.4, Z(y - 3.6));
      } else if (signAt === 'east') {
        signMesh.rotation.y = -Math.PI / 2;
        signMesh.position.set(X(x - 0.25), baseY + 2.4, Z(y - 3.6));
      } else {
        signMesh.position.set(X(x + w / 2), baseY + doorH + 0.7, Z(y + h + 0.35));
      }
      group.add(signMesh);
    }
  };

  // =========================================================================
  // 1. T SPAWN (Elevated Terrace Y = 1.2 - Jalur A, B & Mid clearly open!)
  // =========================================================================
  addFloor(145, 455, 100, 62, 1.2, 3.4, 0xe2d4b8, 'ue5_sand');
  addWall(145, 512, 100, 5, true, [], 0xd9cbb1, 5.4, 1.2, 2.95, 'ue5_brick_wall');
  // West exit -> Jalur B (wide 11.4m doorway [466, 504], doorH = 4.2m + archway + sign)
  addWall(145, 455, 5, 62, false, [[466, 504, 'd']], 0xe4d9c4, 5.4, 1.2, 4.2, 'ue5_wall');
  addPortalArchTrim(145, 466, 5, 38, 1.2, 4.2, 'ue5_sign_b', 'west');
  // East exit -> Jalur A (wide 11.4m doorway [466, 504], doorH = 4.2m + archway + sign)
  addWall(240, 455, 5, 62, false, [[466, 504, 'd']], 0xe4d9c4, 5.4, 1.2, 4.2, 'ue5_wall');
  addPortalArchTrim(240, 466, 5, 38, 1.2, 4.2, 'ue5_sign_a', 'east');
  // North exit -> Mid Valley ([168, 222] wide 16.2m portal)
  addWall(145, 455, 100, 5, true, [[168, 222, 'd']], 0xe4d9c4, 5.4, 1.2, 4.1, 'ue5_wall');
  addPortalArchTrim(168, 455, 54, 5, 1.2, 4.1, 'ue5_sign_mid', 'north');

  addPillar(147.5, 514.5, 5.4, 7.0);
  addPillar(242.5, 514.5, 5.4, 7.0);
  addPillar(147.5, 457.5, 5.4, 7.0);
  addPillar(242.5, 457.5, 5.4, 7.0);

  // =========================================================================
  // 2. JALUR BERLIKU KIRI (Turun -> Kelokan S -> Naik ke B Apartments)
  // =========================================================================
  addRamp(102, 466, 43, 38, 'x', 0.4, 1.2, 0xd2c2a3, 'ue5_stone');
  addFloor(62, 466, 40, 38, 0.4, 2.6, 0xd8c8aa, 'ue5_stone');
  addWall(102, 462, 43, 4, true, [], 0xd5c6aa, 6.2, 0.4, 2.95, 'ue5_brick_wall');
  addWall(62, 504, 83, 4, true, [], 0xd5c6aa, 6.2, 0.4, 2.95, 'ue5_brick_wall');
  addPillar(60, 506, 5.4, 7.0);

  addFloor(62, 360, 40, 106, 0.4, 2.6, 0xd8c8aa, 'ue5_stone');
  addWall(58, 322, 4, 186, false, [], 0xd5c6aa, 6.2, 0.4, 2.95, 'ue5_brick_wall');
  addWall(102, 360, 4, 106, false, [], 0xe4d9c4, 5.4, 0.4);
  addPillar(60, 358, 5.4, 6.8);
  addPillar(105, 463, 5.2, 6.6);

  addFloor(62, 322, 74, 38, 0.4, 2.6, 0xd8c8aa, 'ue5_stone');
  addWall(58, 318, 38, 4, true, [], 0xe4d9c4, 5.4, 0.4, 2.95, 'ue5_wall');
  addWall(102, 360, 38, 4, true, [], 0xe4d9c4, 5.4, 0.4);
  addWall(136, 322, 4, 42, false, [], 0xd5c6aa, 5.6, 0.4, 2.95, 'ue5_brick_wall');
  addPillar(139, 363, 5.4, 6.2);
  addPillar(93, 319, 5.4, 6.6);

  addRamp(96, 250, 40, 72, 'z', 2.1, 0.4, 0xcab898, 'ue5_stone');
  addWall(92, 247, 4, 75, false, [], 0xe4d9c4, 6.2, 0.4, 2.95, 'ue5_wall');
  addWall(136, 247, 4, 75, false, [[274, 298, 'w']], 0xe4d9c4, 6.2, 0.4);
  addPillar(139, 320, 5.2, 6.6);

  addFloor(88, 195, 52, 55, 2.1, 4.3, 0xcab898, 'ue5_stone');
  addDecoratedRoof(88, 195, 52, 55, 5.7, 0x8a7558, false);
  addWall(88, 195, 4, 56, false, [], 0xe4d9c4, 3.6, 2.1, 2.95, 'ue5_wall');
  addWall(136, 195, 4, 56, false, [[210, 232, 'w']], 0xe4d9c4, 3.6, 2.1);
  addWall(88, 195, 52, 4, true, [[96, 132, 'd']], 0xe4d9c4, 3.6, 2.1);
  addWall(88, 247, 52, 4, true, [[96, 136, 'd']], 0xe4d9c4, 3.6, 2.1);
  addPillar(89, 196, 4.8, 5.9);
  addPillar(139, 196, 4.8, 5.9);
  addPillar(89, 250, 4.8, 5.9);
  addPillar(139, 250, 4.8, 5.9);

  addRamp(96, 162, 36, 33, 'z', 0.4, 2.1, 0xd2c2a3, 'ue5_stone');
  addWall(92, 163, 4, 34, false, [], 0xe4d9c4, 5.4, 0.4);
  addWall(132, 163, 4, 34, false, [], 0xe4d9c4, 5.4, 0.4);

  // =========================================================================
  // 3. BOMBSITE B (Kiri Atas)
  // =========================================================================
  addFloor(45, 72, 115, 95, 0.4, 2.6, 0xe2d4b7, 'ue5_sand');
  addWall(41, 68, 119, 4, true, [], 0xd5c6aa, 6.0, 0.4, 2.95, 'ue5_brick_wall');
  addWall(41, 68, 4, 99, false, [], 0xd5c6aa, 6.0, 0.4, 2.95, 'ue5_brick_wall');
  addWall(41, 163, 55, 4, true, [], 0xe4d9c4, 5.4, 0.4);
  addWall(132, 163, 24, 4, true, [], 0xe4d9c4, 5.4, 0.4);
  // Single clean East wall divider: north half (CT B Door [88, 114]) aligned to CT Spawn (x=156)
  addWall(156, 68, 4, 57, false, [[88, 114, 'd']], 0xe4d9c4, 5.6, 0.4);
  addPillar(43, 70, 5.4, 6.8);
  addPillar(43, 165, 5.4, 6.4);
  addPillar(158, 70, 5.4, 6.8);
  addPillar(153, 165, 5.0, 6.4);

  addFloor(100, 96, 40, 44, 0.9, 3.1, 0xd4c3a4, 'ue5_stone');
  addRamp(86, 102, 14, 32, 'x', 0.4, 0.9, 0xcab898, 'ue5_stone');
  addRamp(140, 96, 10, 44, 'x', 0.9, 0.4, 0xcab898, 'ue5_stone');
  addRamp(104, 140, 32, 10, 'z', 0.9, 0.4, 0xcab898, 'ue5_stone');
  addBox(74, 128, 14, 14, 3.6, 0xd5c6aa, 'ue5_brick_wall', true, 0.4);
  addBox(54, 84, 16, 14, 1.4, 0xab7f48, 'ue5_crate', true, 0.4);
  addBombZone(120, 118, 0.9, 'B', '#3b9eff');

  // =========================================================================
  // 4. JALUR TENGAH BERLIKU (Mid Lembah Y = -0.3)
  // =========================================================================
  addRamp(168, 385, 54, 70, 'z', -0.3, 1.2, 0xd2c2a3, 'ue5_stone');
  addWall(164, 385, 4, 72, false, [], 0xe4d9c4, 6.6, -0.3);
  addWall(222, 385, 4, 72, false, [], 0xe4d9c4, 6.6, -0.3);

  addFloor(146, 255, 74, 130, -0.3, 1.9, 0xd8c8a8, 'ue5_sand');
  addFloor(214, 246, 8, 54, -0.3, 1.9, 0xd8c8a8, 'ue5_sand');
  addWall(142, 255, 4, 134, false, [], 0xd5c6aa, 6.2, -0.3, 2.95, 'ue5_brick_wall');
  addWall(214, 296, 4, 93, false, [], 0xe4d9c4, 6.2, -0.3);
  addWall(214, 246, 4, 6, false, [], 0xe4d9c4, 6.2, -0.3);
  addWall(142, 385, 26, 4, true, [], 0xe4d9c4, 6.2, -0.3);
  addWall(214, 385, 12, 4, true, [], 0xe4d9c4, 6.2, -0.3);
  addPillar(143.5, 387.5, 5.2, 6.3);
  addPillar(216, 387, 5.2, 6.3);
  addPillar(143.5, 254.5, 5.2, 6.3);
  addPillar(216, 249, 5.0, 6.4);

  addBox(174, 315, 18, 18, 1.4, 0xab7f48, 'ue5_crate', true, -0.3);
  addBox(174, 297, 16, 16, 2.3, 0x976d39, 'ue5_crate', true, -0.3);

  addRamp(155, 215, 36, 40, 'z', 0.4, -0.3, 0xd2c2a3, 'ue5_stone');
  addFloor(155, 195, 36, 20, 0.4, 2.6, 0xd6c6a8, 'ue5_stone');
  addFloor(155, 125, 24, 70, 0.4, 2.6, 0xd6c6a8, 'ue5_stone');
  // Walkable bridge + open lower B doorway [132, 156] connecting Mid Catwalk directly into Bombsite B
  addFloor(150, 130, 12, 28, 0.4, 2.6, 0xd6c6a8, 'ue5_stone');
  addWall(151, 121, 4, 138, false, [[132, 156, 'd']], 0xe4d9c4, 5.6, -0.3, 3.85);
  addWall(191, 195, 4, 62, false, [], 0xe4d9c4, 5.6, -0.3);
  addWall(191, 251, 27, 4, true, [], 0xe4d9c4, 5.8, -0.3);
  addPillar(193, 253, 4.8, 6.2);
  addWall(179, 195, 16, 4, true, [], 0xe4d9c4, 5.2, 0.4);
  addWall(179, 121, 4, 78, false, [], 0xe4d9c4, 5.2, 0.4);
  addPillar(153, 123, 4.8, 6.2);
  addPillar(153, 195, 4.8, 5.8);
  addPillar(193, 197, 4.8, 5.8);
  addPillar(181, 197, 4.8, 5.8);
  addPillar(181, 123, 4.8, 6.2);

  addRamp(218, 252, 38, 42, 'x', -0.3, 0.4, 0xd2c2a3, 'ue5_stone');
  addWall(213, 248, 47, 4, true, [], 0xe4d9c4, 5.8, -0.3);
  addWall(213, 294, 47, 4, true, [], 0xe4d9c4, 5.8, -0.3);
  addPillar(216, 297, 5.0, 6.4);
  addPillar(258, 249, 4.8, 6.4);
  addPillar(258, 297, 4.8, 6.4);

  // =========================================================================
  // 5. JALUR BERLIKU KANAN (Turun -> Kelokan S -> Connector Landing -> Naik ke Bom A)
  // =========================================================================
  addRamp(245, 466, 46, 38, 'x', 1.2, 0.4, 0xd2c2a3, 'ue5_stone');
  addFloor(291, 466, 40, 38, 0.4, 2.6, 0xd8c8aa, 'ue5_stone');
  addWall(245, 462, 46, 4, true, [], 0xd5c6aa, 6.2, 0.4, 2.95, 'ue5_brick_wall');
  addWall(245, 504, 86, 4, true, [], 0xd5c6aa, 6.2, 0.4, 2.95, 'ue5_brick_wall');
  addPillar(333, 506, 5.4, 7.0);

  addFloor(291, 355, 40, 111, 0.4, 2.6, 0xd8c8aa, 'ue5_stone');
  addWall(331, 316, 4, 192, false, [], 0xd5c6aa, 6.2, 0.4, 2.95, 'ue5_brick_wall');
  addWall(287, 355, 4, 111, false, [], 0xe4d9c4, 5.4, 0.4);
  addPillar(333, 353, 5.4, 6.8);
  addPillar(288, 463, 4.8, 6.6);

  addFloor(258, 316, 73, 39, 0.4, 2.6, 0xd8c8aa, 'ue5_stone');
  addWall(295, 312, 40, 4, true, [], 0xe4d9c4, 5.4, 0.4, 2.95, 'ue5_wall');
  addWall(254, 355, 37, 4, true, [], 0xe4d9c4, 5.4, 0.4);
  addWall(254, 316, 4, 43, false, [], 0xd5c6aa, 5.6, 0.4, 2.95, 'ue5_brick_wall');
  addPillar(255.5, 357.5, 4.8, 6.2);
  addPillar(304, 314, 4.8, 6.2);

  // Flush 0.4m landing beside Connector [252,294], then smooth ramp up to Site A (1.8m)
  addFloor(256, 252, 46, 64, 0.4, 2.6, 0xd8c8aa, 'ue5_stone');
  addRamp(260, 230, 42, 26, 'z', 1.8, 0.4, 0xcab898, 'ue5_stone');
  addWall(256, 225, 4, 91, false, [[252, 294, 'd']], 0xe4d9c4, 5.8, 0.4);
  addWall(302, 225, 4, 91, false, [], 0xe4d9c4, 5.8, 0.4, 2.95, 'ue5_wall');
  addPillar(257.5, 228, 4.8, 7.4);
  addPillar(304.5, 228, 4.8, 7.4);

  // =========================================================================
  // 6. BOMBSITE A (Kanan Atas - Dataran Tinggi Y = 1.8)
  // =========================================================================
  addFloor(245, 125, 98, 105, 1.8, 4.0, 0xe3d5b8, 'ue5_sand');
  addWall(245, 125, 4, 105, false, [], 0xe4d9c4, 5.6, 1.8);
  addWall(343, 121, 5, 109, false, [], 0xd5c6aa, 5.8, 1.8, 2.95, 'ue5_brick_wall');
  addWall(245, 226, 15, 4, true, [], 0xe4d9c4, 5.4, 1.8);
  addWall(302, 226, 46, 4, true, [], 0xe4d9c4, 5.4, 1.8);
  addWall(245, 121, 103, 4, true, [[266, 304, 'd']], 0xe4d9c4, 5.6, 1.8, 2.95, 'ue5_wall');
  addPillar(345.5, 123, 5.4, 8.0);
  addPillar(345.5, 228, 5.4, 8.0);
  addPillar(247, 123, 5.2, 7.8);
  addPillar(247, 228, 5.2, 7.6);

  addBox(348, 120, 18, 115, 5.6, 0x7b5540, 'ue5_cliff', true, -0.4);
  addBox(352, 145, 16, 70, 7.0, 0x674431, 'ue5_cliff', true, -0.4);

  addBox(275, 175, 15, 15, 1.4, 0xab7f48, 'ue5_crate', true, 1.8);
  addBox(275, 161, 14, 14, 2.4, 0x976d39, 'ue5_crate', true, 1.8);
  addBombZone(312, 168, 1.8, 'A', '#ff5a4f');

  // =========================================================================
  // 7. CT SPAWN & KORIDOR ROTASI ATAS
  // =========================================================================
  addFloor(156, 72, 154, 53, 0.4, 2.6, 0xdfd0b4, 'ue5_sand');
  addWall(156, 68, 154, 4, true, [], 0xd5c6aa, 6.0, 0.4, 2.95, 'ue5_brick_wall');
  addWall(305, 68, 5, 57, false, [], 0xd5c6aa, 6.0, 0.4, 2.95, 'ue5_brick_wall');
  addWall(179, 121, 66, 4, true, [], 0xe4d9c4, 5.4, 0.4);
  addPillar(158, 70, 5.4, 6.8);
  addPillar(307.5, 70, 5.4, 6.8);
  addPillar(307.5, 123, 5.4, 7.8);

  // CT Spawn (0.4m at z=95) climbing South smoothly into Bombsite A (1.8m at z=125)
  addRamp(266, 95, 38, 30, 'z', 0.4, 1.8, 0xd2c2a3, 'ue5_stone');

  addBox(198, 77, 46, 26, 4.8, 0xe7ddc9, 'ue5_wall', true, 0.4);
  addDecoratedRoof(198, 77, 46, 26, 5.3, 0x7e6a50, true);
  addWallCrown(198, 77, 46, 26, true, 5.85, 'dome');

  // =========================================================================
  // 8. ARSITEKTUR BENTENG GURUN PADAT (Masjid, Menara, Palem & Properti PBR)
  // =========================================================================
  const addPointedMerlons = (
    x: number,
    y: number,
    w: number,
    h: number,
    horizontal: boolean,
    topY: number,
    step = 6.2
  ) => {
    const merlonW = 2.5;
    const merlonD = Math.max(2.0, (horizontal ? h : w) - 0.8);
    const baseH = 0.85;
    const capH = 0.75;
    const col = 0xdccbb0;
    const capGeo = new THREE.ConeGeometry(merlonW * S * 0.68, capH, 4);
    capGeo.rotateY(Math.PI / 4);
    geometries.push(capGeo);
    const capMat = getMat('ue5_stone', 0xd2be9c);

    if (horizontal) {
      for (let px = x + 1.5; px <= x + w - 1.5; px += step) {
        const cy = y + h / 2;
        addBox(px - merlonW / 2, cy - merlonD / 2, merlonW, merlonD, baseH, col, 'ue5_wall', false, topY - 0.1);
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(X(px), topY + baseH + capH / 2 - 0.1, Z(cy));
        cap.castShadow = true;
        group.add(cap);
      }
    } else {
      for (let py = y + 1.5; py <= y + h - 1.5; py += step) {
        const cx = x + w / 2;
        addBox(cx - merlonD / 2, py - merlonW / 2, merlonD, merlonW, baseH, col, 'ue5_wall', false, topY - 0.1);
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(X(cx), topY + baseH + capH / 2 - 0.1, Z(py));
        cap.castShadow = true;
        group.add(cap);
      }
    }
  };

  const addDomeStructure = (
    sx: number,
    sy: number,
    baseY: number,
    radiusUnits: number,
    matIdx = 0
  ) => {
    const r = radiusUnits * S;
    const drumH = r * 0.38;
    const cx = X(sx);
    const cz = Z(sy);

    const drumGeo = new THREE.CylinderGeometry(r * 1.03, r * 1.06, drumH, 24);
    geometries.push(drumGeo);
    const drum = new THREE.Mesh(drumGeo, getMat('ue5_stone', 0xd8c6a6));
    drum.position.set(cx, baseY + drumH / 2, cz);
    drum.castShadow = true;
    drum.receiveShadow = true;
    group.add(drum);

    const ringGeo = new THREE.TorusGeometry(r * 1.04, 0.14, 10, 28);
    geometries.push(ringGeo);
    const ring = new THREE.Mesh(ringGeo, GOLD_MAT);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(cx, baseY + drumH, cz);
    group.add(ring);

    const domeGeo = new THREE.SphereGeometry(r, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54);
    geometries.push(domeGeo);
    const dome = new THREE.Mesh(domeGeo, DOME_MATS[matIdx % DOME_MATS.length]);
    dome.scale.set(1, 1.12, 1);
    dome.position.set(cx, baseY + drumH - r * 0.06, cz);
    dome.castShadow = true;
    dome.receiveShadow = true;
    group.add(dome);

    const finialGeo = new THREE.CylinderGeometry(0.06, 0.18, r * 0.55, 8);
    geometries.push(finialGeo);
    const finial = new THREE.Mesh(finialGeo, GOLD_MAT);
    finial.position.set(cx, baseY + drumH + r * 1.06 + r * 0.25, cz);
    finial.castShadow = true;
    group.add(finial);
  };

  const addMinaretTower = (
    sx: number,
    sy: number,
    baseY: number,
    totalHeight: number,
    sizeUnits = 11
  ) => {
    const shaftH = totalHeight * 0.72;
    const upperH = totalHeight * 0.28;
    addBox(
      sx - sizeUnits / 2,
      sy - sizeUnits / 2,
      sizeUnits,
      sizeUnits,
      shaftH,
      0xdfd0b4,
      'ue5_brick_wall',
      true,
      baseY
    );
    const balcSize = sizeUnits + 3.2;
    addBox(
      sx - balcSize / 2,
      sy - balcSize / 2,
      balcSize,
      balcSize,
      0.55,
      0xc7af84,
      'ue5_stone',
      false,
      baseY + shaftH
    );
    addPointedMerlons(
      sx - balcSize / 2,
      sy - balcSize / 2,
      balcSize,
      1.6,
      true,
      baseY + shaftH + 0.55,
      3.4
    );
    addPointedMerlons(
      sx - balcSize / 2,
      sy + balcSize / 2 - 1.6,
      balcSize,
      1.6,
      true,
      baseY + shaftH + 0.55,
      3.4
    );
    const topSize = sizeUnits * 0.74;
    addBox(
      sx - topSize / 2,
      sy - topSize / 2,
      topSize,
      topSize,
      upperH,
      0xe6d8be,
      'ue5_wall',
      false,
      baseY + shaftH + 0.55
    );
    addDomeStructure(sx, sy, baseY + shaftH + upperH + 0.55, topSize * 0.48, 1);
  };

  const addDesertBuilding = (
    x: number,
    y: number,
    w: number,
    h: number,
    baseY: number,
    height: number,
    col = 0xe2d4b8,
    opts: {
      kind?: UE5MapTextureKind;
      merlons?: boolean;
      dome?: boolean;
      domeMat?: number;
      roofRoom?: boolean;
      smallDome?: boolean;
    } = {}
  ) => {
    const topY = baseY + height;
    addBox(x, y, w, h, topY - BASE_Y, col, opts.kind || 'ue5_wall', true, BASE_Y);

    const pH = 0.75;
    const pT = 1.8;
    addBox(x, y, w, pT, pH, 0xd8c7a8, 'ue5_stone', false, topY);
    addBox(x, y + h - pT, w, pT, pH, 0xd8c7a8, 'ue5_stone', false, topY);
    addBox(x, y + pT, pT, h - pT * 2, pH, 0xd8c7a8, 'ue5_stone', false, topY);
    addBox(x + w - pT, y + pT, pT, h - pT * 2, pH, 0xd8c7a8, 'ue5_stone', false, topY);

    if (opts.merlons !== false) {
      addPointedMerlons(x, y, w, pT, true, topY + pH, 6.4);
      addPointedMerlons(x, y + h - pT, w, pT, true, topY + pH, 6.4);
      addPointedMerlons(x, y, pT, h, false, topY + pH, 6.4);
      addPointedMerlons(x + w - pT, y, pT, h, false, topY + pH, 6.4);
    }

    const beamStep = 8.5;
    for (let bx = x + 5; bx < x + w - 4; bx += beamStep) {
      addBox(bx - 0.5, y - 1.1, 1.0, h + 2.2, 0.28, 0x5c4026, 'ue5_crate', false, topY - 0.55);
    }

    const frameMat = getMat('ue5_stone', 0xc8b28c);
    const frGeoH = new THREE.BoxGeometry(1.15, 1.55, 0.22);
    const wnGeoH = new THREE.BoxGeometry(0.82, 1.25, 0.28);
    const frGeoV = new THREE.BoxGeometry(0.22, 1.55, 1.15);
    const wnGeoV = new THREE.BoxGeometry(0.28, 1.25, 0.82);
    geometries.push(frGeoH, wnGeoH, frGeoV, wnGeoV);

    const rows = height > 7.5 ? 2 : 1;
    for (let r = 0; r < rows; r++) {
      const wy = baseY + 2.2 + r * 3.4;
      if (wy + 1.4 < topY) {
        for (let wx = x + 6; wx <= x + w - 6; wx += 9.5) {
          [y - 0.15, y + h + 0.15].forEach((wz) => {
            const fr = new THREE.Mesh(frGeoH, frameMat);
            fr.position.set(X(wx), wy, Z(wz));
            group.add(fr);
            const wn = new THREE.Mesh(wnGeoH, WIN_MAT);
            wn.position.set(X(wx), wy, Z(wz));
            group.add(wn);
          });
        }
        for (let wz = y + 6; wz <= y + h - 6; wz += 9.5) {
          [x - 0.15, x + w + 0.15].forEach((wx) => {
            const fr = new THREE.Mesh(frGeoV, frameMat);
            fr.position.set(X(wx), wy, Z(wz));
            group.add(fr);
            const wn = new THREE.Mesh(wnGeoV, WIN_MAT);
            wn.position.set(X(wx), wy, Z(wz));
            group.add(wn);
          });
        }
      }
    }

    if (opts.dome) {
      addDomeStructure(x + w / 2, y + h / 2, topY, Math.min(w, h) * 0.34, opts.domeMat || 0);
    } else if (opts.roofRoom) {
      const rw = w * 0.46;
      const rh = h * 0.46;
      addBox(x + w * 0.27, y + h * 0.27, rw, rh, 2.4, 0xd8c8aa, 'ue5_brick_wall', false, topY);
      if (opts.smallDome) {
        addDomeStructure(x + w * 0.5, y + h * 0.5, topY + 2.4, Math.min(rw, rh) * 0.36, 2);
      }
    }
  };

  let palmSeed = 11;
  const addPalmTree = (sx: number, sy: number, baseY: number, height = 11.5) => {
    palmSeed = (palmSeed * 48271) % 2147483647;
    const g = new THREE.Group();
    g.position.set(X(sx), baseY, Z(sy));

    const segs = 7;
    let curX = 0;
    let curY = 0;
    let curZ = 0;
    const leanX = ((palmSeed % 100) / 100 - 0.5) * 0.7;
    const leanZ = (((palmSeed >> 4) % 100) / 100 - 0.5) * 0.7;
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      const rBot = 0.4 * (1 - t * 0.42);
      const rTop = 0.4 * (1 - (t + 1 / segs) * 0.42);
      const sh = height / segs;
      const segGeo = new THREE.CylinderGeometry(rTop, rBot, sh * 1.06, 8);
      geometries.push(segGeo);
      const segMesh = new THREE.Mesh(segGeo, PALM_TRUNK_MAT);
      curX += leanX * (sh / height) * (1 + t);
      curZ += leanZ * (sh / height) * (1 + t);
      segMesh.position.set(curX, curY + sh / 2, curZ);
      segMesh.castShadow = true;
      g.add(segMesh);
      curY += sh;
    }

    const frondCount = 11;
    for (let f = 0; f < frondCount; f++) {
      const ang = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.18;
      const frondLen = 3.6 + (f % 3) * 0.45;
      const fGeo = new THREE.ConeGeometry(0.68, frondLen, 4);
      geometries.push(fGeo);
      const frond = new THREE.Mesh(fGeo, PALM_LEAF_MAT);
      frond.scale.set(1, 1, 0.16);
      frond.position.set(
        curX + Math.cos(ang) * (frondLen * 0.42),
        curY - 0.25 - (f % 2) * 0.25,
        curZ + Math.sin(ang) * (frondLen * 0.42)
      );
      frond.rotation.y = -ang;
      frond.rotation.z = -Math.PI * 0.36 - (f % 2) * 0.14;
      frond.castShadow = true;
      g.add(frond);
    }
    group.add(g);
    if (sx > 44 && sx < 346 && sy > 70 && sy < 520) {
      pushBoxCollider(sx - 1.25, sy - 1.25, 2.5, 2.5, 4.5, baseY, '#6e5237');
    }
  };

  const addMarketCanopy = (
    sx: number,
    sy: number,
    w: number,
    h: number,
    baseY: number,
    colIdx = 0
  ) => {
    const postH = 2.65;
    [
      [sx - w / 2 + 0.8, sy - h / 2 + 0.8],
      [sx + w / 2 - 0.8, sy - h / 2 + 0.8],
      [sx - w / 2 + 0.8, sy + h / 2 - 0.8],
      [sx + w / 2 - 0.8, sy + h / 2 - 0.8],
    ].forEach((pt) => {
      addBox(pt[0] - 0.35, pt[1] - 0.35, 0.7, 0.7, postH, 0x5c4026, 'ue5_crate', true, baseY);
    });
    const clothGeo = new THREE.PlaneGeometry(w * S, h * S, 4, 4);
    geometries.push(clothGeo);
    const cloth = new THREE.Mesh(clothGeo, CLOTH_MATS[colIdx % CLOTH_MATS.length]);
    cloth.rotation.x = -Math.PI / 2;
    cloth.rotation.z = 0.04;
    cloth.position.set(X(sx), baseY + postH, Z(sy));
    cloth.castShadow = true;
    cloth.receiveShadow = true;
    group.add(cloth);
  };

  const addSandbags = (sx: number, sy: number, baseY: number, count = 4, horizontal = true) => {
    for (let i = 0; i < count; i++) {
      const ox = horizontal ? (i - count / 2) * 2.5 : 0;
      const oz = horizontal ? 0 : (i - count / 2) * 2.5;
      addBox(sx + ox - 1.1, sy + oz - 0.8, 2.2, 1.6, 0.55, 0xcab68c, 'ue5_sand', true, baseY);
      if (i < count - 1) {
        addBox(sx + ox + 0.1, sy + oz - 0.7, 2.1, 1.4, 0.5, 0xbfa97e, 'ue5_sand', true, baseY + 0.52);
      }
    }
  };

  const addBarrel = (sx: number, sy: number, baseY: number) => {
    const bGeo = new THREE.CylinderGeometry(0.52, 0.48, 1.25, 14);
    geometries.push(bGeo);
    const b = new THREE.Mesh(bGeo, getMat('ue5_barrel', 0x7d5732));
    b.position.set(X(sx), baseY + 0.625, Z(sy));
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
    pushBoxCollider(sx - 1.6, sy - 1.6, 3.2, 3.2, 1.25, baseY, '#7d5732');
  };

  // Kompleks Masjid Utama Tengah
  addDesertBuilding(196, 130, 44, 58, 0.4, 10.6, 0xe3d4b6, { dome: true, domeMat: 0 });
  addDesertBuilding(196, 192, 44, 48, 0.4, 8.8, 0xd8c7a6, { dome: true, domeMat: 1 });
  addMinaretTower(194, 128, 0.4, 18.5, 10.5);
  addMinaretTower(242, 186, 0.4, 16.8, 9.5);

  // Kompleks Masjid & Bangunan Kiri
  addDesertBuilding(110, 368, 28, 86, 0.4, 8.2, 0xdfd0b2, { roofRoom: true, smallDome: true });
  addDesertBuilding(142, 394, 19, 54, 0.4, 7.0, 0xd6c5a4, { roofRoom: true });
  addDesertBuilding(46, 254, 40, 58, 0.4, 10.4, 0xe2d3b5, { dome: true, domeMat: 2 });
  addDesertBuilding(46, 174, 38, 74, 0.4, 8.4, 0xd7c6a5, { roofRoom: true, smallDome: true });
  addMinaretTower(86, 316, 0.4, 16.5, 9.5);

  // Kompleks Masjid & Bangunan Kanan
  addDesertBuilding(220, 304, 30, 74, 0.4, 8.6, 0xdfd0b2, { dome: true, domeMat: 1 });
  addDesertBuilding(254, 362, 29, 92, 0.4, 8.4, 0xd7c6a5, { roofRoom: true, smallDome: true });
  addDesertBuilding(228, 394, 22, 54, 0.4, 7.2, 0xe3d4b6, { roofRoom: true });
  addMinaretTower(256, 314, 0.4, 16.8, 9.5);

  // Kompleks Masjid Besar Belakang T-Spawn & Perimeter Luar
  addDesertBuilding(62, 514, 76, 32, 0.4, 10.8, 0xd9c8a8, { dome: true, domeMat: 2 });
  addDesertBuilding(252, 514, 78, 32, 0.4, 10.6, 0xe1d2b4, { dome: true, domeMat: 1 });
  addDesertBuilding(152, 522, 86, 32, 0.4, 11.4, 0xd7c6a5, { dome: true, domeMat: 0 });
  addMinaretTower(150, 522, 0.4, 18.8, 10.5);
  addMinaretTower(240, 522, 0.4, 18.8, 10.5);
  addDesertBuilding(314, 68, 36, 48, 0.4, 10.2, 0xdfd0b2, { dome: true, domeMat: 1 });

  // Tebing batu gurun berlapis
  addBox(22, 65, 16, 110, 8.2, 0x875e44, 'ue5_cliff', false, -1.2);
  addBox(16, 85, 14, 70, 10.6, 0x734d36, 'ue5_cliff', false, -1.2);
  addBox(348, 238, 18, 125, 7.6, 0x875e44, 'ue5_cliff', false, -1.2);
  addBox(352, 260, 15, 80, 9.8, 0x734d36, 'ue5_cliff', false, -1.2);
  addBox(105, 36, 135, 26, 7.4, 0x875e44, 'ue5_cliff', false, -1.2);
  addBox(135, 30, 80, 22, 9.6, 0x734d36, 'ue5_cliff', false, -1.2);

  // Pohon Palem Gurun (di sudut aman dengan collider batang solid agar tidak tembus)
  addPalmTree(156, 460, 1.2, 11.2);
  addPalmTree(234, 460, 1.2, 11.8);
  addPalmTree(152, 264, -0.3, 12.4);
  addPalmTree(209, 379, -0.3, 11.5);
  addPalmTree(54, 152, 0.4, 11.6);
  addPalmTree(146, 82, 0.4, 12.0);
  addPalmTree(256, 136, 1.8, 11.4);
  addPalmTree(334, 216, 1.8, 12.2);
  addPalmTree(162, 78, 0.4, 11.8);
  addPalmTree(296, 80, 0.4, 11.2);
  addPalmTree(67, 327, 0.4, 10.8);
  addPalmTree(325, 321, 0.4, 11.0);

  // Properti detail & kanopi pasar (aman di tepi area, solid collider tanpa memblokir jalur bot)
  addMarketCanopy(163, 508, 12, 7, 1.2, 0);
  addMarketCanopy(227, 508, 12, 7, 1.2, 1);
  addMarketCanopy(52, 112, 12, 14, 0.4, 2);
  addMarketCanopy(335, 142, 14, 14, 1.8, 0);
  addMarketCanopy(186, 77, 14, 8, 0.4, 1);

  addSandbags(164, 344, -0.3, 4, true);
  addSandbags(196, 282, -0.3, 3, false);
  addSandbags(56, 128, 0.4, 3, true);
  addSandbags(256, 204, 1.8, 3, true);
  addSandbags(256, 78, 0.4, 3, true);

  addBarrel(154, 376, -0.3);
  addBarrel(156, 374, -0.3);
  addBarrel(208, 376, -0.3);
  addBarrel(52, 78, 0.4);
  addBarrel(55, 78, 0.4);
  addBarrel(336, 132, 1.8);
  addBarrel(336, 135, 1.8);
  addBarrel(164, 114, 0.4);

  // Struktur masjid & menara tinggi di ke-4 sudut luar
  addDesertBuilding(16, 36, 42, 30, 0.4, 11.0, 0xdfd0b2, { dome: true, domeMat: 0 });
  addDesertBuilding(62, 38, 40, 28, 0.4, 8.8, 0xd7c6a5, { roofRoom: true, smallDome: true });
  addMinaretTower(38, 66, 0.4, 18.2, 10.5);
  addPalmTree(26, 72, 0.4, 12.6);

  addDesertBuilding(312, 36, 56, 30, 0.4, 11.2, 0xe3d4b6, { dome: true, domeMat: 1 });
  addDesertBuilding(350, 70, 24, 48, 0.4, 9.2, 0xd8c7a6, { roofRoom: true, smallDome: true });
  addMinaretTower(312, 66, 0.4, 18.6, 10.5);
  addPalmTree(354, 116, 0.4, 12.8);

  addDesertBuilding(20, 464, 36, 44, 0.4, 10.2, 0xd8c7a6, { dome: true, domeMat: 2 });
  addDesertBuilding(20, 512, 40, 36, 0.4, 11.4, 0xe2d3b5, { dome: true, domeMat: 0 });
  addMinaretTower(56, 512, 0.4, 18.0, 10.5);
  addPalmTree(34, 456, 0.4, 12.5);

  addDesertBuilding(336, 464, 36, 44, 0.4, 10.4, 0xdfd0b2, { roofRoom: true, smallDome: true });
  addDesertBuilding(332, 512, 40, 36, 0.4, 11.6, 0xd7c6a5, { dome: true, domeMat: 1 });
  addMinaretTower(336, 512, 0.4, 18.4, 10.5);
  addPalmTree(354, 456, 0.4, 12.6);

  addDesertBuilding(24, 368, 32, 88, 0.4, 8.8, 0xd9c8a8, { roofRoom: true, smallDome: true });
  addDesertBuilding(336, 368, 32, 88, 0.4, 9.0, 0xe1d2b4, { dome: true, domeMat: 2 });

  // =========================================================================
  // SPAWNS, BOMBSITES & COLLISION-VERIFIED NAV GRAPH (51 NODES)
  // =========================================================================
  const pt = (sx: number, sy: number, y: number) => new THREE.Vector3(X(sx), y, Z(sy));

  const tSpawns = [
    pt(195, 488, 1.2),
    pt(182, 488, 1.2),
    pt(208, 488, 1.2),
    pt(188, 474, 1.2),
    pt(202, 474, 1.2),
  ];

  const ctSpawns = [
    pt(222, 112, 0.4),
    pt(208, 112, 0.4),
    pt(236, 112, 0.4),
    pt(258, 98, 0.4),
    pt(180, 106, 0.4),
  ];

  const bombsiteA = {
    id: 'A' as const,
    center: pt(312, 168, 1.8),
    radius: 7.5,
  };
  const bombsiteB = {
    id: 'B' as const,
    center: pt(120, 118, 0.9),
    radius: 7.5,
  };

  const navNodes: NavNode[] = [
    // T Spawn (0..3)
    { id: 0, name: 'T Spawn Center', pos: pt(195, 486, 1.2), neighbors: [1, 2, 3], zone: 'T', isHoldSpot: true },
    { id: 1, name: 'T Spawn West Gate', pos: pt(156, 485, 1.2), neighbors: [0, 3, 4], zone: 'T' },
    { id: 2, name: 'T Spawn East Gate', pos: pt(232, 485, 1.2), neighbors: [0, 3, 34], zone: 'T' },
    { id: 3, name: 'T Spawn Mid Gate', pos: pt(195, 458, 1.2), neighbors: [0, 1, 2, 23], zone: 'T' },

    // Jalur Berliku Kiri / Site B Lane (4..14)
    { id: 4, name: 'B Ramp Start', pos: pt(122, 485, 0.77), neighbors: [1, 5], zone: 'B' },
    { id: 5, name: 'B Lane South Corner', pos: pt(82, 485, 0.4), neighbors: [4, 6], zone: 'B', isHoldSpot: true },
    { id: 6, name: 'Jalur B Corridor S', pos: pt(82, 435, 0.4), neighbors: [5, 7], zone: 'B' },
    { id: 7, name: 'Jalur B Corridor N', pos: pt(82, 385, 0.4), neighbors: [6, 8], zone: 'B', isHoldSpot: true },
    { id: 8, name: 'B Bend West', pos: pt(82, 341, 0.4), neighbors: [7, 9], zone: 'B' },
    { id: 9, name: 'B Bend East', pos: pt(116, 341, 0.4), neighbors: [8, 10], zone: 'B', isHoldSpot: true },
    { id: 10, name: 'B Apps Ramp Base', pos: pt(116, 305, 0.8), neighbors: [9, 11], zone: 'B' },
    { id: 11, name: 'B Apps Ramp Top', pos: pt(116, 260, 1.86), neighbors: [10, 12], zone: 'B' },
    { id: 12, name: 'B Apps South', pos: pt(114, 232, 2.1), neighbors: [11, 13], zone: 'B', isHoldSpot: true },
    { id: 13, name: 'B Apps North', pos: pt(114, 206, 2.1), neighbors: [12, 14], zone: 'B', isHoldSpot: true },
    { id: 14, name: 'B Exit Ramp', pos: pt(114, 178, 1.22), neighbors: [13, 15], zone: 'B' },

    // Bombsite B (15..22)
    { id: 15, name: 'B Entry', pos: pt(114, 152, 0.4), neighbors: [14, 16, 18, 19, 22], zone: 'B' },
    { id: 16, name: 'B West Flank', pos: pt(64, 150, 0.4), neighbors: [15, 17], zone: 'B', isHoldSpot: true },
    { id: 17, name: 'B Back Pocket', pos: pt(72, 108, 0.4), neighbors: [16, 18], zone: 'B', isHoldSpot: true },
    { id: 18, name: 'B Platform Ramp', pos: pt(93, 118, 0.65), neighbors: [15, 17, 19], zone: 'B' },
    { id: 19, name: 'Bombsite B', pos: pt(120, 118, 0.9), neighbors: [15, 18, 20], zone: 'B', isHoldSpot: true },
    { id: 20, name: 'B Platform North', pos: pt(128, 106, 0.9), neighbors: [19, 21, 22], zone: 'B', isHoldSpot: true },
    { id: 21, name: 'B CT Door', pos: pt(148, 101, 0.5), neighbors: [20, 22, 50], zone: 'B', isHoldSpot: true },
    { id: 22, name: 'B Lower Door', pos: pt(147, 144, 0.4), neighbors: [15, 20, 21, 31], zone: 'B', isHoldSpot: true },

    // Mid Valley & Catwalk & Connector (23..33)
    { id: 23, name: 'Top Mid Ramp', pos: pt(195, 420, 0.45), neighbors: [3, 24], zone: 'MID' },
    { id: 24, name: 'Mid South Entrance', pos: pt(190, 368, -0.3), neighbors: [23, 25, 26], zone: 'MID', isHoldSpot: true },
    { id: 25, name: 'Mid West Lane', pos: pt(160, 312, -0.3), neighbors: [24, 27], zone: 'MID', isHoldSpot: true },
    { id: 26, name: 'Mid East Lane', pos: pt(204, 324, -0.3), neighbors: [24, 28], zone: 'MID', isHoldSpot: true },
    { id: 27, name: 'Mid Center North', pos: pt(176, 272, -0.3), neighbors: [25, 28, 29], zone: 'MID', isHoldSpot: true },
    { id: 28, name: 'Mid Connector Mouth', pos: pt(206, 272, -0.3), neighbors: [26, 27, 32], zone: 'MID' },
    { id: 29, name: 'Mid Catwalk Ramp', pos: pt(173, 236, 0.03), neighbors: [27, 30], zone: 'MID' },
    { id: 30, name: 'Mid Catwalk Landing', pos: pt(173, 205, 0.4), neighbors: [29, 31], zone: 'MID', isHoldSpot: true },
    { id: 31, name: 'CT Catwalk Mid-B', pos: pt(167, 144, 0.4), neighbors: [22, 30, 50], zone: 'MID', isHoldSpot: true },
    { id: 32, name: 'Connector West', pos: pt(224, 272, -0.19), neighbors: [28, 33], zone: 'MID', isHoldSpot: true },
    { id: 33, name: 'Connector East', pos: pt(248, 272, 0.25), neighbors: [32, 40], zone: 'MID' },

    // Jalur Berliku Kanan / Site A Lane (34..41)
    { id: 34, name: 'A Ramp Start', pos: pt(268, 485, 0.8), neighbors: [2, 35], zone: 'A' },
    { id: 35, name: 'A Lane South Corner', pos: pt(311, 485, 0.4), neighbors: [34, 36], zone: 'A', isHoldSpot: true },
    { id: 36, name: 'Jalur A Corridor S', pos: pt(311, 435, 0.4), neighbors: [35, 37], zone: 'A' },
    { id: 37, name: 'Jalur A Corridor N', pos: pt(311, 382, 0.4), neighbors: [36, 38], zone: 'A', isHoldSpot: true },
    { id: 38, name: 'A Bend East', pos: pt(311, 336, 0.4), neighbors: [37, 39], zone: 'A' },
    { id: 39, name: 'A Bend West', pos: pt(280, 336, 0.4), neighbors: [38, 40], zone: 'A', isHoldSpot: true },
    { id: 40, name: 'A Lower Landing', pos: pt(280, 274, 0.4), neighbors: [33, 39, 41], zone: 'A', isHoldSpot: true },
    { id: 41, name: 'A Final Ramp', pos: pt(281, 243, 1.1), neighbors: [40, 42], zone: 'A' },

    // Bombsite A (42..46)
    { id: 42, name: 'A Entry South', pos: pt(282, 212, 1.8), neighbors: [41, 43, 44], zone: 'A', isHoldSpot: true },
    { id: 43, name: 'A Site West Flank', pos: pt(258, 160, 1.8), neighbors: [42, 45], zone: 'A', isHoldSpot: true },
    { id: 44, name: 'Bombsite A', pos: pt(314, 170, 1.8), neighbors: [42, 45], zone: 'A', isHoldSpot: true },
    { id: 45, name: 'A Site North Cover', pos: pt(306, 138, 1.8), neighbors: [43, 44, 46], zone: 'A', isHoldSpot: true },
    { id: 46, name: 'A CT Door', pos: pt(285, 123, 1.71), neighbors: [45, 47], zone: 'A', isHoldSpot: true },

    // CT Spawn & Upper Rotation (47..50)
    { id: 47, name: 'CT Ramp A', pos: pt(285, 92, 0.4), neighbors: [46, 48], zone: 'CT', isHoldSpot: true },
    { id: 48, name: 'CT Spawn East', pos: pt(258, 96, 0.4), neighbors: [47, 49], zone: 'CT', isHoldSpot: true },
    { id: 49, name: 'CT Spawn Center', pos: pt(222, 112, 0.4), neighbors: [48, 50], zone: 'CT', isHoldSpot: true },
    { id: 50, name: 'CT Spawn West', pos: pt(174, 108, 0.4), neighbors: [21, 31, 49], zone: 'CT', isHoldSpot: true },
  ];

  // Atmospheric sky & fog (Day desert vs Pitch-Dark Night with zero map lights)
  let skyColor = isNight ? 0x020409 : 0x7cb7e4;
  let fogColor = isNight ? 0x03060e : 0xebd7bc;
  let fogDensity = isNight ? 0.0135 : 0.0024;
  const christmasAtmosphere = applyChristmasDecorations({
    mapId: isNight ? 'dust_line_night' : 'dust_line',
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
      if (x >= r.minX - 0.06 && x <= r.maxX + 0.06 && z >= r.minZ - 0.06 && z <= r.maxZ + 0.06) {
        const t =
          r.axis === 'z'
            ? (z - r.minZ) / Math.max(0.01, r.maxZ - r.minZ)
            : (x - r.minX) / Math.max(0.01, r.maxX - r.minX);
        const h = THREE.MathUtils.lerp(
          r.startHeight,
          r.endHeight,
          THREE.MathUtils.clamp(t, 0, 1)
        );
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
          x + 0.4 > c.minX &&
          x - 0.4 < c.maxX &&
          z + 0.4 > c.minZ &&
          z - 0.4 < c.maxZ
        ) {
          if (c.maxY > bestH) bestH = c.maxY;
        }
      }
    }

    return bestH === -Infinity ? 0 : bestH;
  };

  const getCeilingHeightAt = (x: number, z: number, feetY: number): number => {
    let ceilY = Infinity;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (
        c.minY > feetY + 0.35 &&
        x + 0.34 > c.minX &&
        x - 0.34 < c.maxX &&
        z + 0.34 > c.minZ &&
        z - 0.34 < c.maxZ
      ) {
        if (c.minY < ceilY) ceilY = c.minY;
      }
    }
    return ceilY;
  };

  return {
    group,
    colliders,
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
    getFloorHeightAt,
    getCeilingHeightAt,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
