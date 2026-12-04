import * as THREE from 'three';
import type { UtilityWeaponId, WeaponId, WeaponSkin } from '../types/game';
import { createSkinTexture } from './proceduralTextures';

export interface BuiltWeaponModel {
  group: THREE.Group;
  muzzleFlash: THREE.Mesh;
  updateEffect?: (elapsedSec: number) => void;
  updateReload?: (progress: number) => void;
  dispose: () => void;
}

function buildGrenadeGeometryParts(
  id: UtilityWeaponId,
  addPart: (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx?: number,
    ry?: number,
    rz?: number
  ) => THREE.Mesh,
  materials: THREE.Material[],
  darkSteelMat: THREE.Material
) {
  if (id === 'hegrenade') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b4d33, roughness: 0.55, metalness: 0.35 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.5 });
    materials.push(bodyMat, bandMat);
    addPart(new THREE.SphereGeometry(0.056, 12, 10), bodyMat, 0, -0.01, -0.02, 0, 0, 0);
    addPart(new THREE.CylinderGeometry(0.058, 0.058, 0.022, 12), bandMat, 0, 0.01, -0.02);
    addPart(new THREE.CylinderGeometry(0.02, 0.024, 0.04, 10), darkSteelMat, 0, 0.058, -0.02);
    addPart(new THREE.BoxGeometry(0.014, 0.085, 0.016), darkSteelMat, 0.032, 0.015, -0.02, 0, 0, -0.18);
    addPart(new THREE.TorusGeometry(0.016, 0.004, 6, 12), bandMat, -0.028, 0.056, -0.02);
  } else if (id === 'flashbang') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.72 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.45 });
    materials.push(bodyMat, stripeMat);
    addPart(new THREE.CylinderGeometry(0.042, 0.042, 0.145, 14), bodyMat, 0, -0.005, -0.02);
    addPart(new THREE.CylinderGeometry(0.044, 0.044, 0.028, 14), stripeMat, 0, 0.015, -0.02);
    addPart(new THREE.CylinderGeometry(0.02, 0.025, 0.035, 10), darkSteelMat, 0, 0.075, -0.02);
    addPart(new THREE.BoxGeometry(0.012, 0.095, 0.016), darkSteelMat, 0.045, 0.025, -0.02);
  } else if (id === 'smoke') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.55 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4, metalness: 0.25 });
    materials.push(bodyMat, stripeMat);
    addPart(new THREE.CylinderGeometry(0.048, 0.048, 0.155, 14), bodyMat, 0, -0.005, -0.02);
    addPart(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 14), stripeMat, 0, 0.025, -0.02);
    addPart(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14), stripeMat, 0, -0.04, -0.02);
    addPart(new THREE.CylinderGeometry(0.022, 0.026, 0.032, 10), darkSteelMat, 0, 0.082, -0.02);
    addPart(new THREE.BoxGeometry(0.012, 0.09, 0.016), darkSteelMat, 0.052, 0.03, -0.02);
  } else {
    // Molotov glass bottle with burning cloth wick
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    });
    const fuelMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 });
    const wickMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf97316,
      emissiveIntensity: 1.4,
      roughness: 0.8,
    });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
    materials.push(glassMat, fuelMat, wickMat, flameMat);
    addPart(new THREE.CylinderGeometry(0.046, 0.048, 0.125, 12), glassMat, 0, -0.02, -0.02, 0.15, 0, 0);
    addPart(new THREE.CylinderGeometry(0.042, 0.044, 0.075, 12), fuelMat, 0, -0.038, -0.02, 0.15, 0, 0);
    addPart(new THREE.CylinderGeometry(0.018, 0.044, 0.055, 12), glassMat, 0, 0.062, -0.008, 0.15, 0, 0);
    addPart(new THREE.CylinderGeometry(0.016, 0.018, 0.045, 10), wickMat, 0, 0.1, 0.002, 0.25, 0, 0.12);
    addPart(new THREE.OctahedronGeometry(0.024, 0), flameMat, 0.004, 0.135, 0.008);
  }
}

export function buildWeaponModel(
  weaponId: WeaponId,
  skin: WeaponSkin,
  maxAnisotropy = 4
): BuiltWeaponModel {
  const group = new THREE.Group();
  const magGroup = new THREE.Group();
  const boltGroup = new THREE.Group();
  group.add(magGroup, boltGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const skinMap = createSkinTexture(skin, maxAnisotropy);
  textures.push(skinMap);

  const isInfernoCore = skin.pattern === 'inferno_core';

  const skinMat = new THREE.MeshStandardMaterial({
    map: skinMap,
    metalness: skin.metalness,
    roughness: skin.roughness,
    ...(isInfernoCore
      ? {
          emissive: new THREE.Color(0xf97316),
          emissiveMap: skinMap,
          emissiveIntensity: 0.9,
        }
      : {}),
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e2124,
    metalness: 0.85,
    roughness: 0.3,
  });

  const brightSteelMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    metalness: 0.9,
    roughness: 0.22,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.secondaryColor),
    metalness: Math.max(0.15, skin.metalness - 0.2),
    roughness: Math.min(0.85, skin.roughness + 0.25),
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.accentColor),
    metalness: 0.7,
    roughness: 0.25,
  });

  materials.push(skinMat, darkSteelMat, brightSteelMat, secondaryMat, accentMat);

  const addTo = (
    target: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = false;
    target.add(mesh);
    return mesh;
  };

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => addTo(group, geo, mat, x, y, z, rx, ry, rz);

  const addMagPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => addTo(magGroup, geo, mat, x, y, z, rx, ry, rz);

  const addBoltPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => addTo(boltGroup, geo, mat, x, y, z, rx, ry, rz);

  let flashZ = -0.7;
  let flashY = 0.04;

  if (weaponId === 'ak47') {
    addPart(new THREE.BoxGeometry(0.068, 0.088, 0.36), skinMat, 0, 0, -0.02);
    addPart(new THREE.BoxGeometry(0.056, 0.032, 0.31), darkSteelMat, 0, 0.052, 0);
    addPart(new THREE.BoxGeometry(0.055, 0.09, 0.24), secondaryMat, 0, -0.025, 0.27, 0.14, 0, 0);
    addPart(new THREE.BoxGeometry(0.062, 0.065, 0.25), secondaryMat, 0, 0.008, -0.32);
    addPart(new THREE.CylinderGeometry(0.014, 0.014, 0.25, 10), darkSteelMat, 0, 0.048, -0.32, Math.PI / 2, 0, 0);
    addPart(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 10), darkSteelMat, 0, 0.02, -0.45, Math.PI / 2, 0, 0);
    addPart(new THREE.BoxGeometry(0.014, 0.042, 0.022), darkSteelMat, 0, 0.045, -0.62);
    // Detachable curved AK magazine
    addMagPart(new THREE.BoxGeometry(0.042, 0.15, 0.075), accentMat, 0, -0.1, -0.11, 0.25, 0, 0);
    addMagPart(new THREE.BoxGeometry(0.04, 0.12, 0.07), accentMat, 0, -0.2, -0.15, 0.48, 0, 0);
    addMagPart(new THREE.BoxGeometry(0.044, 0.016, 0.074), brightSteelMat, 0, -0.255, -0.175, 0.48, 0, 0);
    // Moving steel bolt carrier + right/top charging handle
    addBoltPart(new THREE.BoxGeometry(0.014, 0.022, 0.11), brightSteelMat, 0.035, 0.026, -0.04);
    addBoltPart(new THREE.BoxGeometry(0.03, 0.014, 0.018), brightSteelMat, 0.048, 0.028, 0.01);
    addBoltPart(new THREE.BoxGeometry(0.014, 0.02, 0.09), brightSteelMat, -0.034, 0.026, -0.03);
    addPart(new THREE.BoxGeometry(0.044, 0.11, 0.055), secondaryMat, 0, -0.085, 0.1, -0.28, 0, 0);
    flashZ = -0.7;
    flashY = 0.02;
  } else if (weaponId === 'm4a1') {
    addPart(new THREE.BoxGeometry(0.064, 0.085, 0.34), skinMat, 0, 0, -0.02);
    addPart(new THREE.BoxGeometry(0.036, 0.028, 0.26), darkSteelMat, 0, 0.055, -0.02);
    addPart(new THREE.BoxGeometry(0.022, 0.038, 0.04), darkSteelMat, 0, 0.08, 0.06);
    addPart(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), darkSteelMat, 0, 0.01, 0.24, Math.PI / 2, 0, 0);
    addPart(new THREE.BoxGeometry(0.052, 0.11, 0.11), secondaryMat, 0, -0.01, 0.32);
    addPart(new THREE.BoxGeometry(0.064, 0.066, 0.24), skinMat, 0, 0.01, -0.3);
    addPart(new THREE.CylinderGeometry(0.024, 0.024, 0.26, 14), darkSteelMat, 0, 0.015, -0.56, Math.PI / 2, 0, 0);
    // Detachable STANAG magazine
    addMagPart(new THREE.BoxGeometry(0.04, 0.18, 0.068), accentMat, 0, -0.12, -0.1, 0.12, 0, 0);
    addMagPart(new THREE.BoxGeometry(0.044, 0.016, 0.072), brightSteelMat, 0, -0.205, -0.112, 0.12, 0, 0);
    // Rear T-charging handle & ejection bolt plate
    addBoltPart(new THREE.BoxGeometry(0.052, 0.014, 0.022), brightSteelMat, 0, 0.044, 0.145);
    addBoltPart(new THREE.BoxGeometry(0.02, 0.012, 0.12), brightSteelMat, 0, 0.044, 0.085);
    addBoltPart(new THREE.BoxGeometry(0.01, 0.024, 0.075), brightSteelMat, 0.033, 0.018, -0.02);
    addPart(new THREE.BoxGeometry(0.042, 0.105, 0.05), darkSteelMat, 0, -0.085, 0.09, -0.25, 0, 0);
    flashZ = -0.72;
    flashY = 0.015;
  } else if (weaponId === 'awp') {
    addPart(new THREE.BoxGeometry(0.068, 0.092, 0.56), skinMat, 0, -0.01, -0.05);
    addPart(new THREE.BoxGeometry(0.055, 0.11, 0.24), skinMat, 0, -0.02, 0.31);
    addPart(new THREE.CylinderGeometry(0.015, 0.018, 0.56, 12), darkSteelMat, 0, 0.022, -0.56, Math.PI / 2, 0, 0);
    addPart(new THREE.BoxGeometry(0.036, 0.036, 0.07), accentMat, 0, 0.022, -0.84);
    addPart(new THREE.BoxGeometry(0.022, 0.04, 0.16), darkSteelMat, 0, 0.058, -0.04);
    addPart(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 14), darkSteelMat, 0, 0.092, -0.05, Math.PI / 2, 0, 0);
    addPart(new THREE.CylinderGeometry(0.032, 0.024, 0.09, 14), accentMat, 0, 0.092, -0.21, Math.PI / 2, 0, 0);
    // Detachable AWP box magazine
    addMagPart(new THREE.BoxGeometry(0.044, 0.085, 0.085), darkSteelMat, 0, -0.078, -0.12);
    addMagPart(new THREE.BoxGeometry(0.048, 0.014, 0.088), brightSteelMat, 0, -0.118, -0.12);
    // Moving bolt cylinder + bolt handle
    addBoltPart(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 10), brightSteelMat, 0, 0.03, 0.05, Math.PI / 2, 0, 0);
    addBoltPart(new THREE.CylinderGeometry(0.008, 0.008, 0.065, 8), brightSteelMat, 0.042, 0.03, 0.04, 0, 0, Math.PI / 2);
    addBoltPart(new THREE.SphereGeometry(0.013, 8, 8), darkSteelMat, 0.074, 0.03, 0.04);
    flashZ = -0.9;
    flashY = 0.022;
  } else if (weaponId === 'deagle') {
    addPart(new THREE.BoxGeometry(0.046, 0.045, 0.24), darkSteelMat, 0, -0.01, -0.08);
    // Moving Deagle top slide & sights
    addBoltPart(new THREE.BoxGeometry(0.048, 0.055, 0.26), skinMat, 0, 0.035, -0.09);
    addBoltPart(new THREE.BoxGeometry(0.01, 0.018, 0.015), accentMat, 0, 0.07, -0.2);
    addBoltPart(new THREE.BoxGeometry(0.024, 0.015, 0.014), accentMat, 0, 0.068, 0.025);
    addPart(new THREE.BoxGeometry(0.04, 0.048, 0.06), accentMat, 0, 0.025, -0.23);
    addPart(new THREE.BoxGeometry(0.042, 0.125, 0.062), secondaryMat, 0, -0.075, 0.01, -0.26, 0, 0);
    // Detachable Deagle pistol magazine sliding out from bottom of grip
    addMagPart(new THREE.BoxGeometry(0.03, 0.125, 0.046), brightSteelMat, 0, -0.088, 0.014, -0.26, 0, 0);
    addMagPart(new THREE.BoxGeometry(0.038, 0.018, 0.058), darkSteelMat, 0, -0.145, 0.029, -0.26, 0, 0);
    flashZ = -0.29;
    flashY = 0.03;
  } else if (weaponId === 'c4') {
    const c4PackMat = new THREE.MeshStandardMaterial({ color: 0x4b5338, roughness: 0.78 });
    const lcdMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const wireMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
    materials.push(c4PackMat, lcdMat, ledMat, wireMat);

    addPart(new THREE.BoxGeometry(0.18, 0.075, 0.24), c4PackMat, 0, 0, 0, -0.45, 0, 0);
    addPart(new THREE.BoxGeometry(0.13, 0.02, 0.09), darkSteelMat, 0, 0.038, -0.04, -0.45, 0, 0);
    addPart(new THREE.BoxGeometry(0.09, 0.022, 0.04), lcdMat, 0, 0.042, -0.05, -0.45, 0, 0);
    addPart(new THREE.BoxGeometry(0.09, 0.02, 0.07), darkSteelMat, 0, 0.02, 0.05, -0.45, 0, 0);
    addPart(new THREE.SphereGeometry(0.01, 8, 8), ledMat, 0.055, 0.045, -0.04);
    addPart(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), wireMat, -0.06, 0.04, 0.02, 0.3, 0, 0.2);
  } else if (
    weaponId === 'hegrenade' ||
    weaponId === 'flashbang' ||
    weaponId === 'smoke' ||
    weaponId === 'molotov'
  ) {
    buildGrenadeGeometryParts(weaponId, addPart, materials, darkSteelMat);
  } else {
    // ================= CS 1.6 TACTICAL COMBAT KNIFE / BAYONET =================
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0x16181b,
      roughness: 0.82,
      metalness: 0.15,
    });
    materials.push(handleMat);
    addPart(new THREE.CylinderGeometry(0.019, 0.022, 0.135, 12), handleMat, 0, -0.045, 0.045, 0.52, 0, 0);

    [-0.075, -0.055, -0.035, -0.015].forEach((hy) => {
      addPart(
        new THREE.TorusGeometry(0.021, 0.003, 8, 16),
        darkSteelMat,
        0,
        hy,
        0.045 + (hy + 0.045) * 0.52,
        0.52,
        0,
        0
      );
    });

    addPart(new THREE.CylinderGeometry(0.024, 0.026, 0.024, 6), accentMat, 0, -0.115, 0.082, 0.52, 0, 0);
    addPart(new THREE.TorusGeometry(0.01, 0.0028, 6, 12), darkSteelMat, 0, -0.13, 0.09, 0.52, 0, 0);
    addPart(new THREE.BoxGeometry(0.024, 0.082, 0.022), darkSteelMat, 0, 0.022, 0.012, 0.52, 0, 0);
    addPart(new THREE.BoxGeometry(0.018, 0.016, 0.026), secondaryMat, 0, 0.052, 0.002, 0.35, 0, 0);
    addPart(new THREE.BoxGeometry(0.018, 0.016, 0.024), secondaryMat, 0, -0.012, 0.026, 0.65, 0, 0);

    addPart(new THREE.BoxGeometry(0.009, 0.044, 0.048), darkSteelMat, 0, 0.048, -0.032, -0.42, 0, 0);
    addPart(new THREE.BoxGeometry(0.008, 0.048, 0.185), skinMat, 0, 0.095, -0.135, -0.42, 0, 0);
    addPart(new THREE.BoxGeometry(0.004, 0.018, 0.23), accentMat, 0, 0.08, -0.145, -0.42, 0, 0);
    addPart(new THREE.BoxGeometry(0.006, 0.038, 0.078), skinMat, 0, 0.162, -0.245, -0.18, 0, 0);
    addPart(new THREE.BoxGeometry(0.003, 0.018, 0.04), accentMat, 0, 0.178, -0.275, -0.12, 0, 0);

    [-0.07, -0.095, -0.12, -0.145].forEach((sz) => {
      addPart(
        new THREE.BoxGeometry(0.009, 0.008, 0.014),
        darkSteelMat,
        0,
        0.115 + (sz + 0.11) * 0.42,
        sz,
        -0.42,
        0,
        0.15
      );
    });

    addPart(new THREE.BoxGeometry(0.011, 0.008, 0.13), secondaryMat, 0, 0.098, -0.135, -0.42, 0, 0);

    flashZ = -0.28;
    flashY = 0.16;
  }

  const flashGeo = new THREE.OctahedronGeometry(0.085, 0);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.92,
  });
  geometries.push(flashGeo);
  materials.push(flashMat);
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.position.set(0, flashY, flashZ);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  let updateEffect: ((elapsedSec: number) => void) | undefined;

  if (isInfernoCore) {
    const reactorMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xff5a00,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.35,
    });
    const coreGlowMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.85,
    });
    materials.push(reactorMat, coreGlowMat);

    const reactorRings: THREE.Mesh[] = [];
    if (weaponId === 'ak47') {
      [-0.23, -0.29, -0.35, -0.41].forEach((rz) => {
        const ringGeo = new THREE.TorusGeometry(0.036, 0.0055, 8, 18);
        const ring = addPart(ringGeo, reactorMat, 0, 0.026, rz);
        reactorRings.push(ring);
      });
      addPart(new THREE.BoxGeometry(0.072, 0.012, 0.28), coreGlowMat, 0, 0.015, -0.02);
      addMagPart(new THREE.BoxGeometry(0.046, 0.135, 0.014), reactorMat, 0, -0.105, -0.075, 0.25, 0, 0);
      addMagPart(new THREE.BoxGeometry(0.044, 0.105, 0.014), coreGlowMat, 0, -0.2, -0.115, 0.48, 0, 0);
    }

    const sparkCount = 28;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkSeeds = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      sparkSeeds[i] = (i / sparkCount) * Math.PI * 2;
      sparkPos[i * 3] = ((i % 5) - 2) * 0.035;
      sparkPos[i * 3 + 1] = ((i * 19) % 100) * 0.0022 - 0.04;
      sparkPos[i * 3 + 2] = -0.52 + (i / sparkCount) * 0.68;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xfdba74,
      size: 0.018,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    geometries.push(sparkGeo);
    materials.push(sparkMat);
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    group.add(sparks);

    const posAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
    updateEffect = (elapsedSec: number) => {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2);
      skinMat.emissiveIntensity = 0.55 + pulse * 0.65;
      reactorMat.emissiveIntensity = 1.2 + pulse * 1.4;
      coreGlowMat.opacity = 0.62 + pulse * 0.36;

      for (let i = 0; i < reactorRings.length; i++) {
        const s = 0.95 + 0.09 * Math.sin(elapsedSec * 6.0 - i * 0.9);
        reactorRings[i].scale.set(s, s, 1);
      }

      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < sparkCount; i++) {
        const phase = (elapsedSec * 0.85 + i * 0.13) % 1.0;
        const baseZ = -0.54 + (i / sparkCount) * 0.68;
        arr[i * 3] = Math.sin(elapsedSec * 3.4 + sparkSeeds[i]) * 0.062;
        arr[i * 3 + 1] = -0.04 + phase * 0.23;
        arr[i * 3 + 2] = baseZ + Math.cos(elapsedSec * 2.2 + sparkSeeds[i]) * 0.025;
      }
      posAttr.needsUpdate = true;
    };
  }

  const updateReload = (progress: number) => {
    if (progress <= 0 || progress >= 1) {
      magGroup.visible = true;
      magGroup.position.set(0, 0, 0);
      magGroup.rotation.set(0, 0, 0);
      boltGroup.position.set(0, 0, 0);
      boltGroup.rotation.set(0, 0, 0);
      return;
    }

    // 1. Magazine drop-out (0.10 -> 0.34), off-screen swap (0.34 -> 0.42), fresh mag slap-in (0.42 -> 0.62)
    if (progress < 0.10) {
      magGroup.visible = true;
      magGroup.position.set(0, 0, 0);
      magGroup.rotation.set(0, 0, 0);
    } else if (progress < 0.34) {
      const t = (progress - 0.10) / 0.24;
      const ease = t * t;
      magGroup.visible = true;
      magGroup.position.set(
        0,
        -0.36 * ease,
        weaponId === 'deagle' ? 0.095 * ease : weaponId === 'ak47' ? -0.055 * ease : 0
      );
      magGroup.rotation.set(weaponId === 'ak47' ? 0.45 * t : 0, 0, 0);
    } else if (progress < 0.42) {
      magGroup.visible = false;
    } else if (progress < 0.62) {
      const t = (progress - 0.42) / 0.20;
      const rem = (1 - t) * (1 - t);
      magGroup.visible = true;
      magGroup.position.set(
        0,
        -0.36 * rem,
        weaponId === 'deagle' ? 0.095 * rem : weaponId === 'ak47' ? -0.055 * rem : 0
      );
      magGroup.rotation.set(weaponId === 'ak47' ? 0.40 * rem : 0, 0, 0);
    } else {
      magGroup.visible = true;
      magGroup.position.set(0, 0, 0);
      magGroup.rotation.set(0, 0, 0);
    }

    // 2. Bolt / charging handle / slide pull & release (0.71 -> 0.92)
    let boltPull = 0;
    if (progress >= 0.71 && progress < 0.83) {
      const t = (progress - 0.71) / 0.12;
      boltPull = 1 - (1 - t) * (1 - t);
    } else if (progress >= 0.83 && progress < 0.92) {
      const t = (progress - 0.83) / 0.09;
      boltPull = 1 - t * t;
    }

    boltGroup.position.set(0, 0, boltPull * (weaponId === 'deagle' ? 0.088 : 0.125));
    boltGroup.rotation.set(0, 0, weaponId === 'awp' ? boltPull * 0.68 : 0);
  };

  return {
    group,
    muzzleFlash,
    updateEffect,
    updateReload,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export function buildThrownGrenadeMesh(id: UtilityWeaponId): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e2124,
    metalness: 0.85,
    roughness: 0.3,
  });
  materials.push(darkSteelMat);

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };

  buildGrenadeGeometryParts(id, addPart, materials, darkSteelMat);
  group.scale.setScalar(1.9);

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export function buildPlantedC4Mesh(): {
  group: THREE.Group;
  ledMesh: THREE.Mesh;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const packGeo = new THREE.BoxGeometry(0.32, 0.11, 0.42);
  const packMat = new THREE.MeshStandardMaterial({ color: 0x4b5338, roughness: 0.78 });
  const padGeo = new THREE.BoxGeometry(0.22, 0.03, 0.18);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4 });
  const ledGeo = new THREE.SphereGeometry(0.032, 10, 10);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const pack = new THREE.Mesh(packGeo, packMat);
  pack.position.y = 0.055;
  pack.castShadow = true;

  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.set(0, 0.115, 0);

  const ledMesh = new THREE.Mesh(ledGeo, ledMat);
  ledMesh.position.set(0.08, 0.145, -0.05);

  group.add(pack, pad, ledMesh);

  return {
    group,
    ledMesh,
    dispose: () => {
      packGeo.dispose();
      padGeo.dispose();
      ledGeo.dispose();
      packMat.dispose();
      padMat.dispose();
      ledMat.dispose();
    },
  };
}
