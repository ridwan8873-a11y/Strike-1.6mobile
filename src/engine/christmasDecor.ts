import * as THREE from 'three';
import type { MapId } from '../types/game';
import { createMapTexture } from './proceduralTextures';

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
 * Adds purely visual, zero-collision Winter Ops 2026 Christmas decorations
 * tailored to each map's architecture and identity, optimized via InstancedMesh
 * for smooth Android performance.
 */
export function applyChristmasDecorations({
  mapId,
  group,
  geometries,
  materials,
  textures,
  maxAnisotropy,
}: ChristmasDecorParams): ChristmasAtmosphereOverride {
  const dummy = new THREE.Object3D();

  // Shared lightweight materials
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85, metalness: 0.04 });
  const pineSnowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72, metalness: 0.02 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const goldStarMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
    metalness: 0.85,
    roughness: 0.22,
  });
  const redBowMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cordMat = new THREE.MeshBasicMaterial({ color: 0x1c1917 });

  const redGiftTex = createMapTexture('christmas_gift_red', 1, 1, maxAnisotropy);
  const greenGiftTex = createMapTexture('christmas_gift_green', 1, 1, maxAnisotropy);
  textures.push(redGiftTex, greenGiftTex);
  const redGiftMat = new THREE.MeshStandardMaterial({ map: redGiftTex, roughness: 0.58, metalness: 0.08 });
  const greenGiftMat = new THREE.MeshStandardMaterial({ map: greenGiftTex, roughness: 0.58, metalness: 0.08 });

  materials.push(
    pineMat,
    pineSnowMat,
    trunkMat,
    goldStarMat,
    redBowMat,
    bulbMat,
    cordMat,
    redGiftMat,
    greenGiftMat
  );

  const treeSpots: [number, number, number, number][] = [];
  const giftSpots: [number, number, number, number, number][] = []; // x, y, z, rotY, scale
  const wreathSpots: [number, number, number, number][] = []; // x, y, z, rotY (0=facing +-Z, Math.PI/2=facing +-X)
  const bulbPositions: [number, number, number][] = [];
  const cordSegments: { x: number; y: number; z: number; len: number; axis: 'x' | 'z' }[] = [];

  const addLightString = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    count = 9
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
      const sag = Math.sin(t * Math.PI) * 0.24;
      bulbPositions.push([
        THREE.MathUtils.lerp(x1, x2, t),
        THREE.MathUtils.lerp(y1, y2, t) - sag,
        THREE.MathUtils.lerp(z1, z2, t),
      ]);
    }
  };

  let atmosphere: ChristmasAtmosphereOverride = {};

  if (mapId === 'sandstorm') {
    // =========================================================================
    // 1. DUST2 — DESERT CHRISTMAS
    // =========================================================================
    atmosphere = {
      skyColor: 0x6eaee2,
      fogColor: 0xdfd3be,
      fogDensity: 0.0038,
    };

    // Christmas trees tucked cleanly at T Spawn & CT Spawn edges (away from spawn spots & lanes)
    treeSpots.push(
      [-29, 1.8, 49, 1.05],
      [29, 1.8, 49, 1.05],
      [-21, 0, -49, 1.0],
      [12, 0, -50, 0.95]
    );

    // Wreaths & garlands on Mid Doors, A Long Doors, B Doors & CT Archway
    wreathSpots.push(
      [-2.7, 4.9, -6.7, 0],
      [-2.7, 4.9, -9.3, 0],
      [29, 4.8, 25.1, 0],
      [29, 4.8, 12.9, 0],
      [-20.8, 5.4, -19.5, Math.PI / 2],
      [-37.5, 5.4, -2.8, 0]
    );

    // Festive Christmas lights strung across Sandstone walls & arches
    addLightString(-18, 5.4, 50.2, 18, 5.4, 50.2, 14); // T Spawn colonnade
    addLightString(-16, 4.8, -35.0, 9, 4.8, -35.0, 11); // CT Overpass Arch
    addLightString(6.3, 2.7, -25, 6.3, 2.7, -3, 10); // Short A Catwalk wall
    addLightString(14.8, 4.6, -22, 14.8, 4.6, 20, 14); // Long A spine wall
    addLightString(-20.8, 5.2, -36, -20.8, 5.2, -10, 10); // Site B wall facing CT Mid
    addLightString(-51, 3.6, -34, -26, 3.6, -34, 9); // Bombsite B wall

    // Gift box clusters tucked cleanly next to crates & corners
    giftSpots.push(
      [-27.5, 1.8, 48.2, 0.3, 1.0],
      [-29.8, 1.8, 47.4, -0.4, 0.85],
      [27.8, 1.8, 48.2, -0.25, 1.0],
      [-20.0, 0, -47.8, 0.2, 1.0],
      [11.2, 0, -48.6, -0.45, 0.9],
      [34.5, 1.5, -35.2, 0.35, 1.0],
      [33.3, 1.5, -36.5, -0.2, 0.82],
      [-35.0, 0.8, -26.8, 0.4, 1.0],
      [-36.5, 0.8, -25.6, -0.15, 0.82]
    );

    const ctWarm = new THREE.PointLight(0xffb85c, 2.2, 22, 1.6);
    ctWarm.position.set(-4, 4.0, -44);
    const tWarm = new THREE.PointLight(0xffb85c, 2.0, 22, 1.6);
    tWarm.position.set(0, 5.2, 46);
    group.add(ctWarm, tWarm);
  } else if (mapId === 'kasbah') {
    // =========================================================================
    // 2. MIRAGE — ARABIAN WINTER (Canonical East-West Layout)
    // =========================================================================
    atmosphere = {
      skyColor: 0x1b2d4e, // Warm Arabian winter twilight sky
      fogColor: 0x2c344d,
      fogDensity: 0.0041,
    };

    // Christmas trees at CT Spawn (North), T Spawn (South), Mid, Site A & Site B
    treeSpots.push(
      [0, 0, -48, 1.05], // CT Spawn Plaza
      [0, 0, 48, 1.05], // T Spawn Plaza
      [-36, 0, 10, 1.0], // Site A Fountain Courtyard
      [44, 0, -8, 1.0], // Site B Courtyard
      [10, 0, -2, 0.95], // Middle near Mid Box
      [-20, 0, 46, 0.95], // T-Ramp Approach
      [20, 0, -42, 0.95] // CT-Arcade Entrance
    );

    // Wreaths on Mid Doors arch, CT-Bee arch, Lanes 2, Apartments & Courtyard arches
    wreathSpots.push(
      [0, 4.4, -14.1, 0], // Mid Doors Arch
      [42, 4.4, -15.1, 0], // CT-Bee Arch
      [14.1, 4.4, 0, Math.PI / 2], // Lanes 2 Entrance Arch
      [-39.1, 3.8, 0, Math.PI / 2], // Apartments Exit Balcony Arch
      [0, 4.4, 14.1, 0], // Lower Mid Entrance Arch
      [-42, 4.4, 24.1, 0], // Site A South Entrance Arch
      [42, 4.4, 18.1, 0] // Site B South Entrance Arch
    );

    // Festive Christmas lights across Mid Doors, Catwalk, Apartments, Fountain & Spawns
    addLightString(-10, 5.2, -14, 10, 5.2, -14, 12); // Mid Doors wall
    addLightString(-9.8, 2.6, -14, -9.8, 2.6, 2, 9); // Catwalk parapet facing Mid
    addLightString(-39.2, 2.8, -4, -39.2, 2.8, 4, 7); // Apartments Balcony overlooking Site A
    addLightString(-48, 4.2, 8, -40, 4.2, 14, 8); // Site A Market stalls
    addLightString(36, 5.2, 2, 52, 5.2, 2, 10); // Site B Fortress battlements
    addLightString(-6, 5.4, -60, 14, 5.4, -60, 12); // CT Spawn North wall
    addLightString(-6, 5.4, 60, 14, 5.4, 60, 12); // T Spawn South wall
    addLightString(24, 5.2, -34, 40, 5.2, -34, 10); // CT Arcade colonnade

    // Gift boxes across Site A Fountain, Site B Pillar, Mid Box & Spawns
    giftSpots.push(
      [-4, 0, -48, 0.2, 1.0], // CT Spawn
      [8, 0, -48, -0.25, 0.9],
      [-4, 0, 48, 0.3, 1.0], // T Spawn
      [8, 0, 48, -0.2, 0.9],
      [-44, 0.85, 5.4, 0.15, 0.9], // Site A Fountain Rim
      [-44, 0.85, -1.4, -0.2, 0.9],
      [2.0, 0, -2.0, 0.3, 1.0], // Mid Box
      [44, 0, -2.5, -0.3, 1.0], // Site B Center Pillar
      [41.5, 0, 4.2, 0.25, 0.85],
      [-36, 1.8, 2.0, 0.3, 0.9] // Inside Apartments
    );

    // Warm festive Arabian Winter night lighting (low count for Android FPS)
    const midWarm = new THREE.PointLight(0xffb454, 2.6, 34, 1.4);
    midWarm.position.set(0, 6.8, 0);
    const siteAWarm = new THREE.PointLight(0xffa94d, 2.4, 30, 1.4);
    siteAWarm.position.set(-44, 6.8, 2);
    const siteBWarm = new THREE.PointLight(0xffa94d, 2.4, 30, 1.4);
    siteBWarm.position.set(44, 6.8, 2);
    group.add(midWarm, siteAWarm, siteBWarm);
  } else if (mapId === 'jade_ruins') {
    // =========================================================================
    // 3. AZTEC — TROPICAL CHRISTMAS
    // =========================================================================
    atmosphere = {
      skyColor: 0x3b5b66, // Atmospheric misty tropical twilight
      fogColor: 0x456b6e,
      fogDensity: 0.0072,
    };

    // Decorated Christmas trees around Ruins, T Spawn & CT Spawn
    treeSpots.push(
      [-28, 0, 40, 1.0], // Near Ruins
      [-45, 0, 44, 1.05],
      [21, 0, 45, 1.0], // T Spawn East
      [-20, 0, -45, 1.0], // CT Spawn West
      [11, 0, -46, 0.95] // CT Spawn East
    );

    // Wreaths on Double Doors, Temple arches & Bombsite B pillars
    wreathSpots.push(
      [14.7, 5.2, -27, Math.PI / 2],
      [17.3, 5.2, -27, Math.PI / 2],
      [13, 4.6, 33.1, 0],
      [0.9, 4.6, 23, Math.PI / 2],
      [25.1, 4.6, 23, Math.PI / 2],
      [0, 5.8, -46.6, 0],
      [0, 5.8, 46.6, 0]
    );

    // Christmas lights along Wooden Suspension Bridge, Long Bridge, Temple & CT Ruins
    addLightString(-15.8, 2.15, -9.4, -15.8, 2.15, 9.4, 11); // Bridge west cable
    addLightString(-10.2, 2.15, -9.4, -10.2, 2.15, 9.4, 11); // Bridge east cable
    addLightString(38.4, 1.25, -9.5, 38.4, 1.25, 9.5, 10); // Long Bridge west parapet
    addLightString(45.6, 1.25, -9.5, 45.6, 1.25, 9.5, 10); // Long Bridge east parapet
    addLightString(4, 4.6, 12.9, 22, 4.6, 12.9, 10); // Temple north facade overlooking river
    addLightString(-42, 3.6, -29, -30, 3.6, -29, 7); // Bombsite B Altar

    // Gift boxes at Temple, Ruins, Site A & Site B
    giftSpots.push(
      [-27.5, 0, 38.2, 0.3, 0.95],
      [14.8, 0, 21.0, -0.2, 0.9], // Inside Temple
      [33.8, 0, -24.2, 0.35, 1.0], // Site A
      [36.5, 0, -37.2, -0.3, 0.85],
      [-32.8, 0.8, -37.8, 0.25, 0.95], // Site B Altar
      [-18.8, 0, -44.2, -0.4, 0.95]
    );

    const bridgeWarm = new THREE.PointLight(0xffb454, 2.2, 22, 1.6);
    bridgeWarm.position.set(-13, 3.2, 0);
    group.add(bridgeWarm);
  } else {
    // =========================================================================
    // 4. FY_ICEWORLD — ARCTIC WONDERLAND CHRISTMAS
    // =========================================================================
    atmosphere = {
      skyColor: 0x1d3b5c,
      fogColor: 0x8fbce0,
      fogDensity: 0.0056,
    };

    // Hero Christmas tree perched safely atop center pedestal (y = 1.7m) + corner spawn trees
    treeSpots.push(
      [0, 1.7, 0, 0.95],
      [-20, 0, -20.5, 0.95],
      [20, 0, -20.5, 0.95],
      [-20, 0, 20.5, 0.95],
      [20, 0, 20.5, 0.95]
    );

    // Wreaths on CT/T spawn hazard barriers
    wreathSpots.push(
      [0, 1.0, -14.3, 0],
      [0, 1.0, 14.3, 0]
    );

    // Festive lights along the 4 iconic H-pillars & arena perimeter
    [
      [-10, -10],
      [10, -10],
      [-10, 10],
      [10, 10],
    ].forEach(([hx, hz]) => {
      addLightString(hx - 3.6, 5.05, hz - 2.1, hx + 3.6, 5.05, hz - 2.1, 6);
      addLightString(hx - 3.6, 5.05, hz + 2.1, hx + 3.6, 5.05, hz + 2.1, 6);
    });
    addLightString(-20, 6.4, -22.8, 20, 6.4, -22.8, 15);
    addLightString(-20, 6.4, 22.8, 20, 6.4, 22.8, 15);

    giftSpots.push(
      [-18.8, 0, -19.5, 0.3, 0.9],
      [18.8, 0, -19.5, -0.3, 0.9],
      [-18.8, 0, 19.5, -0.25, 0.9],
      [18.8, 0, 19.5, 0.25, 0.9]
    );

    const centerFestive = new THREE.PointLight(0xffd27d, 2.2, 24, 1.5);
    centerFestive.position.set(0, 5.2, 0);
    group.add(centerFestive);
  }

  // =========================================================================
  // BUILD INSTANCED CHRISTMAS MESHES (Minimal Draw Calls for Android)
  // =========================================================================

  // 1. Trees (trunk + 3 pine tiers + snow caps + golden topper star + tree bulbs)
  if (treeSpots.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.9, 6);
    const tier1Geo = new THREE.ConeGeometry(1.45, 1.45, 7);
    const tier2Geo = new THREE.ConeGeometry(1.12, 1.35, 7);
    const tier3Geo = new THREE.ConeGeometry(0.75, 1.2, 7);
    const snowCapGeo = new THREE.ConeGeometry(0.42, 0.55, 7);
    const starGeo = new THREE.OctahedronGeometry(0.28, 0);
    geometries.push(trunkGeo, tier1Geo, tier2Geo, tier3Geo, snowCapGeo, starGeo);

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    const tier1Inst = new THREE.InstancedMesh(tier1Geo, pineMat, treeSpots.length);
    const tier2Inst = new THREE.InstancedMesh(tier2Geo, pineMat, treeSpots.length);
    const tier3Inst = new THREE.InstancedMesh(tier3Geo, pineMat, treeSpots.length);
    const snowCapInst = new THREE.InstancedMesh(snowCapGeo, pineSnowMat, treeSpots.length);
    const starInst = new THREE.InstancedMesh(starGeo, goldStarMat, treeSpots.length);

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

      dummy.position.set(tx, ty + 4.0 * s, tz);
      dummy.rotation.set(0, idx * 0.5, 0);
      dummy.updateMatrix();
      starInst.setMatrixAt(idx, dummy.matrix);

      // Ring of ornament bulbs on each tree
      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2 + idx * 0.5;
        const rad = (b % 2 === 0 ? 1.1 : 0.72) * s;
        const by = ty + (b % 2 === 0 ? 1.35 : 2.3) * s;
        bulbPositions.push([tx + Math.cos(ang) * rad, by, tz + Math.sin(ang) * rad]);
      }
    });

    [trunkInst, tier1Inst, tier2Inst, tier3Inst, snowCapInst, starInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    });
  }

  // 2. Wreaths (evergreen torus + crimson bow)
  if (wreathSpots.length > 0) {
    const wreathGeo = new THREE.TorusGeometry(0.58, 0.14, 5, 10);
    const bowGeo = new THREE.BoxGeometry(0.38, 0.22, 0.18);
    geometries.push(wreathGeo, bowGeo);

    const wreathInst = new THREE.InstancedMesh(wreathGeo, pineMat, wreathSpots.length);
    const bowInst = new THREE.InstancedMesh(bowGeo, redBowMat, wreathSpots.length);

    wreathSpots.forEach(([wx, wy, wz, ry], idx) => {
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      wreathInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(wx, wy - 0.55, wz);
      dummy.updateMatrix();
      bowInst.setMatrixAt(idx, dummy.matrix);
    });

    wreathInst.instanceMatrix.needsUpdate = true;
    bowInst.instanceMatrix.needsUpdate = true;
    wreathInst.computeBoundingSphere();
    bowInst.computeBoundingSphere();
    group.add(wreathInst, bowInst);
  }

  // 3. Gift Boxes (half red-wrapped, half emerald-wrapped with gold satin ribbon)
  if (giftSpots.length > 0) {
    const giftGeo = new THREE.BoxGeometry(0.76, 0.56, 0.76);
    geometries.push(giftGeo);

    const redGifts = giftSpots.filter((_, i) => i % 2 === 0);
    const greenGifts = giftSpots.filter((_, i) => i % 2 === 1);

    if (redGifts.length > 0) {
      const redGiftInst = new THREE.InstancedMesh(giftGeo, redGiftMat, redGifts.length);
      redGifts.forEach(([gx, gy, gz, ry, s], idx) => {
        dummy.position.set(gx, gy + 0.28 * s, gz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        redGiftInst.setMatrixAt(idx, dummy.matrix);
      });
      redGiftInst.instanceMatrix.needsUpdate = true;
      redGiftInst.computeBoundingSphere();
      group.add(redGiftInst);
    }

    if (greenGifts.length > 0) {
      const greenGiftInst = new THREE.InstancedMesh(giftGeo, greenGiftMat, greenGifts.length);
      greenGifts.forEach(([gx, gy, gz, ry, s], idx) => {
        dummy.position.set(gx, gy + 0.28 * s, gz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        greenGiftInst.setMatrixAt(idx, dummy.matrix);
      });
      greenGiftInst.instanceMatrix.needsUpdate = true;
      greenGiftInst.computeBoundingSphere();
      group.add(greenGiftInst);
    }
  }

  // 4. String-Light Cords & Glowing Multi-Color Christmas Bulbs (2 draw calls total)
  if (cordSegments.length > 0) {
    const cordGeo = new THREE.BoxGeometry(1, 0.04, 0.04);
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
    const bulbGeo = new THREE.SphereGeometry(0.11, 5, 4);
    geometries.push(bulbGeo);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPositions.length);
    const palette = [
      new THREE.Color(0xff3b3b), // Christmas Red
      new THREE.Color(0x22c55e), // Pine Green
      new THREE.Color(0xfbbf24), // Warm Gold
      new THREE.Color(0xf8fafc), // Snow White
    ];
    bulbPositions.forEach(([bx, by, bz], idx) => {
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(idx, dummy.matrix);
      bulbInst.setColorAt(idx, palette[idx % palette.length]);
    });
    bulbInst.instanceMatrix.needsUpdate = true;
    if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
    bulbInst.computeBoundingSphere();
    group.add(bulbInst);
  }

  return atmosphere;
}
