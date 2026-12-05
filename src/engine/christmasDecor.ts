import * as THREE from 'three';
import type { MapId } from '../types/game';

interface ChristmasDecorParams {
  mapId: MapId;
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  maxAnisotropy: number;
}

export interface ChristmasAtmosphereOverride {
  skyColor?: number;
  fogColor?: number;
  fogDensity?: number;
}

/**
 * Adds purely visual, zero-collision tactical winter & supply props
 * tailored to each map's environment, optimized via InstancedMesh
 * for smooth mobile performance.
 */
export function applyChristmasDecorations({
  mapId,
  group,
  geometries,
  materials,
  textures,
}: ChristmasDecorParams): ChristmasAtmosphereOverride {
  if (mapId === 'hangar_nexus') {
    return {};
  }

  const dummy = new THREE.Object3D();

  // Shared realistic materials (muted natural & military tones — no bright toy colors)
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e3a29, roughness: 0.88, metalness: 0.02 });
  const pineSnowMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.78, metalness: 0.02 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3221, roughness: 0.94 });

  // Military Pelican case & ordnance crate materials
  const oliveCaseMat = new THREE.MeshStandardMaterial({ color: 0x3b4432, roughness: 0.68, metalness: 0.14 });
  const tanCaseMat = new THREE.MeshStandardMaterial({ color: 0x6e624b, roughness: 0.7, metalness: 0.12 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.44, metalness: 0.76 });
  const warmLanternMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
  const cordMat = new THREE.MeshBasicMaterial({ color: 0x1c1917 });

  materials.push(
    pineMat,
    pineSnowMat,
    trunkMat,
    oliveCaseMat,
    tanCaseMat,
    darkMetalMat,
    warmLanternMat,
    cordMat
  );

  const treeSpots: [number, number, number, number][] = [];
  const supplySpots: [number, number, number, number, number][] = []; // x, y, z, rotY, scale
  const bulbPositions: [number, number, number][] = [];
  const cordSegments: { x: number; y: number; z: number; len: number; axis: 'x' | 'z' }[] = [];

  const addCampLightString = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    count = 8
  ) => {
    const dx = Math.abs(x2 - x1);
    const dz = Math.abs(z2 - z1);
    const axis: 'x' | 'z' = dx >= dz ? 'x' : 'z';
    const len = Math.max(0.5, Math.hypot(x2 - x1, z2 - z1));
    cordSegments.push({
      x: (x1 + x2) / 2,
      y: (y1 + y2) / 2,
      z: (z1 + z2) / 2,
      len,
      axis,
    });
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const sag = Math.sin(t * Math.PI) * 0.22;
      bulbPositions.push([
        THREE.MathUtils.lerp(x1, x2, t),
        THREE.MathUtils.lerp(y1, y2, t) - sag,
        THREE.MathUtils.lerp(z1, z2, t),
      ]);
    }
  };

  let atmosphere: ChristmasAtmosphereOverride = {};

  if (mapId === 'sandstorm') {
    atmosphere = {
      skyColor: 0x6eaee2,
      fogColor: 0xdfd3be,
      fogDensity: 0.0038,
    };

    // Subtle perimeter pines away from spawns & combat sightlines
    treeSpots.push(
      [-29, 1.8, 49, 1.05],
      [29, 1.8, 49, 1.05],
      [-21, 0, -49, 1.0],
      [12, 0, -50, 0.95]
    );

    // Warm tungsten camp string lights across sandstone colonnades
    addCampLightString(-18, 5.4, 50.2, 18, 5.4, 50.2, 10);
    addCampLightString(-16, 4.8, -35.0, 9, 4.8, -35.0, 9);

    // Tactical military equipment & ordnance cases near spawns and bombsites
    supplySpots.push(
      [-27.5, 1.8, 48.2, 0.3, 1.0],
      [-29.4, 1.8, 47.4, -0.4, 0.85],
      [27.8, 1.8, 48.2, -0.25, 1.0],
      [-20.0, 0, -47.8, 0.2, 1.0],
      [11.2, 0, -48.6, -0.45, 0.9],
      [34.5, 1.5, -35.2, 0.35, 1.0],
      [33.3, 1.5, -36.5, -0.2, 0.82],
      [-35.0, 0.8, -26.8, 0.4, 1.0],
      [-36.5, 0.8, -25.6, -0.15, 0.82]
    );

    const ctWarm = new THREE.PointLight(0xffb85c, 2.0, 22, 1.6);
    ctWarm.position.set(-4, 4.0, -44);
    const tWarm = new THREE.PointLight(0xffb85c, 1.8, 22, 1.6);
    tWarm.position.set(0, 5.2, 46);
    group.add(ctWarm, tWarm);
  } else if (mapId === 'kasbah') {
    atmosphere = {
      skyColor: 0x1b2d4e,
      fogColor: 0x2c344d,
      fogDensity: 0.0041,
    };

    treeSpots.push(
      [-20, 0, 46, 0.95],
      [20, 0, -42, 0.95]
    );

    addCampLightString(-10, 5.2, -14, 10, 5.2, -14, 9);
    addCampLightString(-6, 5.4, -60, 14, 5.4, -60, 9);
    addCampLightString(-6, 5.4, 60, 14, 5.4, 60, 9);

    supplySpots.push(
      [-4, 0, -48, 0.2, 1.0],
      [8, 0, -48, -0.25, 0.9],
      [-4, 0, 48, 0.3, 1.0],
      [8, 0, 48, -0.2, 0.9],
      [-44, 0.85, 5.4, 0.15, 0.85],
      [-44, 0.85, -1.4, -0.2, 0.85],
      [2.0, 0, -2.0, 0.3, 0.95],
      [44, 0, -2.5, -0.3, 1.0],
      [41.5, 0, 4.2, 0.25, 0.85],
      [-36, 1.8, 2.0, 0.3, 0.9]
    );

    const midWarm = new THREE.PointLight(0xffb454, 2.4, 34, 1.4);
    midWarm.position.set(0, 6.8, 0);
    const siteAWarm = new THREE.PointLight(0xffa94d, 2.2, 30, 1.4);
    siteAWarm.position.set(-44, 6.8, 2);
    const siteBWarm = new THREE.PointLight(0xffa94d, 2.2, 30, 1.4);
    siteBWarm.position.set(44, 6.8, 2);
    group.add(midWarm, siteAWarm, siteBWarm);
  } else if (mapId === 'jade_ruins') {
    atmosphere = {
      skyColor: 0x3b5b66,
      fogColor: 0x456b6e,
      fogDensity: 0.0072,
    };

    addCampLightString(4, 4.6, 12.9, 22, 4.6, 12.9, 8);

    supplySpots.push(
      [-27.5, 0, 38.2, 0.3, 0.95],
      [14.8, 0, 21.0, -0.2, 0.9],
      [33.8, 0, -24.2, 0.35, 1.0],
      [36.5, 0, -37.2, -0.3, 0.85],
      [-32.8, 0.8, -37.8, 0.25, 0.95],
      [-18.8, 0, -44.2, -0.4, 0.95]
    );

    const bridgeWarm = new THREE.PointLight(0xffb454, 2.0, 22, 1.6);
    bridgeWarm.position.set(-13, 3.2, 0);
    group.add(bridgeWarm);
  } else {
    // frostbite — Arctic Outpost snow-covered pines & military ordnance cases (no neon/gift boxes)
    atmosphere = {
      skyColor: 0x26486b,
      fogColor: 0x9abbe0,
      fogDensity: 0.0052,
    };

    treeSpots.push(
      [-20, 0, -20.5, 0.92],
      [20, 0, -20.5, 0.92],
      [-20, 0, 20.5, 0.92],
      [20, 0, 20.5, 0.92]
    );

    supplySpots.push(
      [-18.8, 0, -19.5, 0.3, 0.9],
      [18.8, 0, -19.5, -0.3, 0.9],
      [-18.8, 0, 19.5, -0.25, 0.9],
      [18.8, 0, 19.5, 0.25, 0.9]
    );

    const centerAmbient = new THREE.PointLight(0xdceeff, 1.8, 24, 1.5);
    centerAmbient.position.set(0, 5.2, 0);
    group.add(centerAmbient);
  }

  // 1. Snow-dusted tactical pines (natural muted dark green + frost caps, zero neon ornaments)
  if (treeSpots.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.9, 6);
    const tier1Geo = new THREE.ConeGeometry(1.45, 1.45, 7);
    const tier2Geo = new THREE.ConeGeometry(1.12, 1.35, 7);
    const tier3Geo = new THREE.ConeGeometry(0.75, 1.2, 7);
    const snowCapGeo = new THREE.ConeGeometry(0.42, 0.55, 7);
    geometries.push(trunkGeo, tier1Geo, tier2Geo, tier3Geo, snowCapGeo);

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    const tier1Inst = new THREE.InstancedMesh(tier1Geo, pineMat, treeSpots.length);
    const tier2Inst = new THREE.InstancedMesh(tier2Geo, pineMat, treeSpots.length);
    const tier3Inst = new THREE.InstancedMesh(tier3Geo, pineMat, treeSpots.length);
    const snowCapInst = new THREE.InstancedMesh(snowCapGeo, pineSnowMat, treeSpots.length);

    treeSpots.forEach(([tx, ty, tz, s], idx) => {
      dummy.position.set(tx, ty + 0.45 * s, tz);
      dummy.rotation.set(0, idx * 0.6, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, ty + 1.45 * s, tz);
      dummy.updateMatrix();
      tier1Inst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, ty + 2.35 * s, tz);
      dummy.rotation.set(0, idx * 0.6 + 0.45, 0);
      dummy.updateMatrix();
      tier2Inst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, ty + 3.2 * s, tz);
      dummy.rotation.set(0, idx * 0.6 + 0.9, 0);
      dummy.updateMatrix();
      tier3Inst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, ty + 3.56 * s, tz);
      dummy.updateMatrix();
      snowCapInst.setMatrixAt(idx, dummy.matrix);
    });

    [trunkInst, tier1Inst, tier2Inst, tier3Inst, snowCapInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    });
  }

  // 2. Realistic Multi-Part Military Pelican Cases & Ordnance Crates (olive + desert tan + steel latches)
  if (supplySpots.length > 0) {
    const bodyGeo = new THREE.BoxGeometry(0.92, 0.42, 0.56);
    const lidGeo = new THREE.BoxGeometry(0.95, 0.1, 0.59);
    const latchGeo = new THREE.BoxGeometry(0.1, 0.12, 0.62);
    geometries.push(bodyGeo, lidGeo, latchGeo);

    const oliveCases = supplySpots.filter((_, i) => i % 2 === 0);
    const tanCases = supplySpots.filter((_, i) => i % 2 === 1);

    const buildCaseBatch = (spots: [number, number, number, number, number][], mat: THREE.Material) => {
      if (spots.length === 0) return;
      const bodyInst = new THREE.InstancedMesh(bodyGeo, mat, spots.length);
      const lidInst = new THREE.InstancedMesh(lidGeo, mat, spots.length);
      const latchInstL = new THREE.InstancedMesh(latchGeo, darkMetalMat, spots.length);
      const latchInstR = new THREE.InstancedMesh(latchGeo, darkMetalMat, spots.length);

      spots.forEach(([sx, sy, sz, ry, s], idx) => {
        dummy.position.set(sx, sy + 0.21 * s, sz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(sx, sy + 0.46 * s, sz);
        dummy.updateMatrix();
        lidInst.setMatrixAt(idx, dummy.matrix);

        const offX = Math.cos(ry) * 0.26 * s;
        const offZ = -Math.sin(ry) * 0.26 * s;
        dummy.position.set(sx - offX, sy + 0.39 * s, sz - offZ);
        dummy.updateMatrix();
        latchInstL.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(sx + offX, sy + 0.39 * s, sz + offZ);
        dummy.updateMatrix();
        latchInstR.setMatrixAt(idx, dummy.matrix);
      });

      [bodyInst, lidInst, latchInstL, latchInstR].forEach((inst) => {
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        group.add(inst);
      });
    };

    buildCaseBatch(oliveCases, oliveCaseMat);
    buildCaseBatch(tanCases, tanCaseMat);
  }

  // 3. Subtle Warm Tungsten Camp Light Strings (single natural warm filament color, zero rainbow bulbs)
  if (cordSegments.length > 0) {
    const cordGeo = new THREE.BoxGeometry(1, 0.035, 0.035);
    geometries.push(cordGeo);
    const cordInst = new THREE.InstancedMesh(cordGeo, cordMat, cordSegments.length);
    cordSegments.forEach((seg, idx) => {
      dummy.position.set(seg.x, seg.y, seg.z);
      dummy.rotation.set(0, seg.axis === 'z' ? Math.PI / 2 : 0, 0);
      dummy.scale.set(seg.len, 1, 1);
      dummy.updateMatrix();
      cordInst.setMatrixAt(idx, dummy.matrix);
    });
    cordInst.instanceMatrix.needsUpdate = true;
    cordInst.computeBoundingSphere();
    group.add(cordInst);
  }

  if (bulbPositions.length > 0) {
    const bulbGeo = new THREE.SphereGeometry(0.085, 6, 4);
    geometries.push(bulbGeo);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, warmLanternMat, bulbPositions.length);
    bulbPositions.forEach(([bx, by, bz], idx) => {
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(idx, dummy.matrix);
    });
    bulbInst.instanceMatrix.needsUpdate = true;
    bulbInst.computeBoundingSphere();
    group.add(bulbInst);
  }

  // 4. Bleachers Collaboration Posters ("Merry Christmas Please Don't Call") on map walls
  const posterCanvas = document.createElement('canvas');
  posterCanvas.width = 512;
  posterCanvas.height = 768;
  const pCtx = posterCanvas.getContext('2d');
  if (pCtx) {
    pCtx.fillStyle = '#0a0d14';
    pCtx.fillRect(0, 0, 512, 768);
    pCtx.strokeStyle = '#f59e0b';
    pCtx.lineWidth = 14;
    pCtx.strokeRect(14, 14, 484, 740);

    pCtx.fillStyle = '#38bdf8';
    pCtx.font = '900 32px sans-serif';
    pCtx.textAlign = 'center';
    pCtx.fillText('STRIKE 1.6 MOBILE × BLEACHERS', 256, 95);

    pCtx.fillStyle = '#ffffff';
    pCtx.font = 'bold 22px sans-serif';
    pCtx.fillText('OFFICIAL SOUNDTRACK COLLAB', 256, 140);

    pCtx.fillStyle = '#1e1b4b';
    pCtx.fillRect(40, 170, 432, 380);
    pCtx.strokeStyle = '#facc15';
    pCtx.lineWidth = 4;
    pCtx.strokeRect(40, 170, 432, 380);

    pCtx.fillStyle = '#ef4444';
    pCtx.font = '900 38px sans-serif';
    pCtx.fillText('MERRY CHRISTMAS', 256, 280);
    pCtx.fillStyle = '#facc15';
    pCtx.font = '900 32px sans-serif';
    pCtx.fillText('PLEASE DON\'T CALL', 256, 335);

    pCtx.fillStyle = '#94a3b8';
    pCtx.font = 'bold 20px sans-serif';
    pCtx.fillText('JACK ANTONOFF / BLEACHERS', 256, 420);
    pCtx.fillText('OUT NOW ON ALL STREAMING', 256, 460);

    pCtx.fillStyle = '#22c55e';
    pCtx.font = '900 24px sans-serif';
    pCtx.fillText('CLAIM EXCLUSIVE SKINS IN LOBBY', 256, 610);
    pCtx.fillStyle = '#f59e0b';
    pCtx.font = 'bold 20px sans-serif';
    pCtx.fillText('EVENT DEADLINE: 20 DESEMBER 2026', 256, 660);
  }

  const posterTex = new THREE.CanvasTexture(posterCanvas);
  posterTex.colorSpace = THREE.SRGBColorSpace;
  textures.push(posterTex);

  const posterMat = new THREE.MeshBasicMaterial({
    map: posterTex,
    side: THREE.DoubleSide,
  });
  materials.push(posterMat);

  // Load the official high-resolution generated key visual poster
  const loader = new THREE.TextureLoader();
  const posterPath = '/src/assets/images/bleachers_collab_poster_1796468456681.jpg';
  loader.load(
    posterPath,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      posterMat.map = tex;
      posterMat.needsUpdate = true;
      textures.push(tex);
    },
    undefined,
    () => {
      loader.load('/assets/images/bleachers_collab_poster.jpg', (fallbackTex) => {
        fallbackTex.colorSpace = THREE.SRGBColorSpace;
        posterMat.map = fallbackTex;
        posterMat.needsUpdate = true;
        textures.push(fallbackTex);
      });
    }
  );

  const posterGeo = new THREE.PlaneGeometry(1.8, 2.4);
  const frameGeo = new THREE.PlaneGeometry(1.92, 2.52);
  geometries.push(posterGeo, frameGeo);

  const frameMat = new THREE.MeshBasicMaterial({
    color: 0x090d16,
    side: THREE.DoubleSide,
  });
  materials.push(frameMat);

  // Posters distributed across perimeter, corridor corners, bombsites, and walls
  const baseSpots: [number, number, number, number][] = [
    [0, 3.2, -49.2, 0],
    [-24, 3.2, 0, Math.PI / 2],
    [24, 3.2, 0, -Math.PI / 2],
    [0, 3.2, 49.2, Math.PI],
    [-42, 3.2, 12, Math.PI / 2],
    [42, 3.2, -12, -Math.PI / 2],
    [-18, 3.2, -32, 0],
    [18, 3.2, 32, Math.PI],
    [-32, 3.2, -18, Math.PI / 2],
    [32, 3.2, 18, -Math.PI / 2],
    [-10, 3.2, 25, 0],
    [10, 3.2, -25, Math.PI],
    [-28, 3.2, 28, Math.PI / 4],
    [28, 3.2, -28, -3 * Math.PI / 4],
  ];

  baseSpots.forEach(([px, py, pz, protY]) => {
    // Backing dark frame
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.set(px, py, pz);
    frameMesh.rotation.y = protY;
    group.add(frameMesh);

    // Front poster image (offset slightly forward along rotation angle to prevent z-fighting)
    const forwardX = Math.sin(protY) * 0.04;
    const forwardZ = Math.cos(protY) * 0.04;
    const posterMesh = new THREE.Mesh(posterGeo, posterMat);
    posterMesh.position.set(px + forwardX, py, pz + forwardZ);
    posterMesh.rotation.y = protY;
    group.add(posterMesh);
  });

  return atmosphere;
}
