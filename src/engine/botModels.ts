import * as THREE from 'three';
import type { TeamId } from '../types/game';

export interface BuiltBotModel {
  group: THREE.Group;
  headHitbox: THREE.Mesh;
  bodyHitbox: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  dispose: () => void;
}

export function buildBotModel(team: TeamId, botId: string): BuiltBotModel {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const isCT = team === 'CT';

  // Uniform Materials
  const clothMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x24354a : 0x5a4f38,
    roughness: 0.82,
    metalness: 0.1,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x1b2838 : 0x433a29,
    roughness: 0.88,
    metalness: 0.08,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x131d27 : 0x2a281f,
    roughness: 0.55,
    metalness: 0.28,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc8997a,
    roughness: 0.75,
    metalness: 0.05,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x14171a,
    roughness: 0.65,
    metalness: 0.22,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x181c20,
    roughness: 0.6,
    metalness: 0.18,
  });
  const gearMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x1c2734 : 0x8e3524,
    roughness: 0.48,
    metalness: 0.35,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    roughness: 0.32,
    metalness: 0.82,
  });
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
  });

  materials.push(clothMat, pantsMat, vestMat, skinMat, bootMat, gloveMat, gearMat, gunMat, flashMat);

  const mkMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    parent: THREE.Object3D = group
  ) => {
    geometries.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // 1. Legs (Pivot at y=0, height ~0.84m)
  const leftLeg = mkMesh(new THREE.BoxGeometry(0.22, 0.78, 0.22), pantsMat, -0.14, 0.45, 0);
  const rightLeg = mkMesh(new THREE.BoxGeometry(0.22, 0.78, 0.22), pantsMat, 0.14, 0.45, 0);

  // Knee pads
  mkMesh(new THREE.BoxGeometry(0.23, 0.14, 0.08), vestMat, -0.14, 0.44, 0.12, 0, 0, 0, leftLeg);
  mkMesh(new THREE.BoxGeometry(0.23, 0.14, 0.08), vestMat, 0.14, 0.44, 0.12, 0, 0, 0, rightLeg);

  // Boots (Pointing forward +Z)
  mkMesh(new THREE.BoxGeometry(0.23, 0.18, 0.32), bootMat, -0.14, 0.09, 0.04);
  mkMesh(new THREE.BoxGeometry(0.23, 0.18, 0.32), bootMat, 0.14, 0.09, 0.04);

  // Tactical Belt + Holster
  mkMesh(new THREE.BoxGeometry(0.5, 0.1, 0.32), bootMat, 0, 0.86, 0);
  mkMesh(new THREE.BoxGeometry(0.12, 0.18, 0.14), vestMat, 0.26, 0.68, 0.02);

  // 2. Torso + Tactical Body Armor Vest (0.85 -> 1.48m)
  mkMesh(new THREE.BoxGeometry(0.5, 0.58, 0.28), clothMat, 0, 1.15, 0);
  mkMesh(new THREE.BoxGeometry(0.54, 0.48, 0.34), vestMat, 0, 1.18, 0.01);

  // Front Mag Pouches on Vest (+Z front)
  [-0.14, 0, 0.14].forEach((px) => {
    mkMesh(new THREE.BoxGeometry(0.1, 0.16, 0.07), gearMat, px, 1.08, 0.19);
  });

  // Radio pack with tactical antenna on rear back (-Z back)
  mkMesh(new THREE.BoxGeometry(0.16, 0.22, 0.09), vestMat, -0.12, 1.25, -0.2);
  mkMesh(new THREE.CylinderGeometry(0.006, 0.008, 0.24, 6), bootMat, -0.16, 1.44, -0.2);

  // 3. Arms & Hands holding rifle (+Z forward)
  // Left Arm (bent holding handguard)
  mkMesh(new THREE.BoxGeometry(0.15, 0.34, 0.15), clothMat, -0.32, 1.25, 0.02, 0.45, 0, 0.2);
  mkMesh(new THREE.BoxGeometry(0.13, 0.3, 0.13), clothMat, -0.22, 1.14, 0.22, 1.15, 0.4, 0);
  mkMesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), gloveMat, -0.08, 1.16, 0.34, 0, 0.3, 0);

  // Right Arm (bent holding pistol grip / trigger)
  mkMesh(new THREE.BoxGeometry(0.15, 0.34, 0.15), clothMat, 0.32, 1.25, 0.02, 0.5, 0, -0.2);
  mkMesh(new THREE.BoxGeometry(0.13, 0.28, 0.13), clothMat, 0.24, 1.12, 0.18, 1.1, -0.3, 0);
  mkMesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), gloveMat, 0.14, 1.14, 0.26, 0, -0.2, 0);

  // Held Tactical Weapon (pointing forward +Z)
  const rifleBody = mkMesh(new THREE.BoxGeometry(0.065, 0.09, 0.58), gunMat, 0.1, 1.16, 0.38);
  // Barrel & Handguard
  mkMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 10), gunMat, 0.1, 1.18, 0.72, Math.PI / 2, 0, 0);
  // Magazine
  mkMesh(new THREE.BoxGeometry(0.045, 0.16, 0.075), gearMat, 0.1, 1.04, 0.42, -0.25, 0, 0);
  // Scope / Iron Sights
  mkMesh(new THREE.BoxGeometry(0.04, 0.035, 0.14), bootMat, 0.1, 1.22, 0.34);

  // Muzzle flash at barrel tip (+Z = 0.94)
  const muzzleFlash = mkMesh(new THREE.OctahedronGeometry(0.11, 0), flashMat, 0.1, 1.18, 0.94, 0, 0, 0, group);
  muzzleFlash.visible = false;

  // 4. Head & Face (1.48 -> 1.84m)
  // Base head (skin showing in eye/nose area)
  const head = mkMesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), skinMat, 0, 1.63, 0.01);

  // Balaclava mask covering chin, neck & head
  mkMesh(new THREE.BoxGeometry(0.29, 0.14, 0.29), vestMat, 0, 1.54, 0.01); // neck/jaw
  mkMesh(new THREE.BoxGeometry(0.29, 0.11, 0.29), vestMat, 0, 1.72, 0.01); // forehead

  if (isCT) {
    // CT: Modern Ballistic FAST Helmet
    mkMesh(new THREE.BoxGeometry(0.33, 0.18, 0.33), gearMat, 0, 1.74, 0.01);
    // Helmet NVG mount plate on front (+Z)
    mkMesh(new THREE.BoxGeometry(0.08, 0.07, 0.03), bootMat, 0, 1.76, 0.18);
    // Blue-tinted High-Tech Ballistic Visor / Goggles on front (+Z)
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.9,
      roughness: 0.12,
      emissive: 0x0369a1,
      emissiveIntensity: 0.45,
    });
    materials.push(visorMat);
    mkMesh(new THREE.BoxGeometry(0.27, 0.085, 0.06), visorMat, 0, 1.65, 0.155);
    // Headset / Comms Ear Cups & Boom Mic
    mkMesh(new THREE.BoxGeometry(0.05, 0.11, 0.09), bootMat, -0.16, 1.64, 0.02);
    mkMesh(new THREE.BoxGeometry(0.05, 0.11, 0.09), bootMat, 0.16, 1.64, 0.02);
    mkMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 6), bootMat, -0.1, 1.58, 0.14, 0, 0.4, 0);
  } else {
    // T: Desert Shemagh/Keffiyeh Wrap & Tactical Goggles on front (+Z)
    mkMesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), gearMat, 0, 1.74, 0.01);
    // Dark Tactical Sun Goggles on front (+Z)
    const shadesMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.9,
      roughness: 0.15,
      emissive: 0x1e293b,
      emissiveIntensity: 0.3,
    });
    materials.push(shadesMat);
    mkMesh(new THREE.BoxGeometry(0.26, 0.08, 0.06), shadesMat, 0, 1.65, 0.155);
    // Cloth wrap tails on back of neck (-Z)
    mkMesh(new THREE.BoxGeometry(0.16, 0.22, 0.05), gearMat, 0, 1.52, -0.16);
  }

  // 5. Accurate Hitboxes for Raycasting
  const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
  materials.push(hitboxMat);

  const headHitboxGeo = new THREE.BoxGeometry(0.38, 0.38, 0.38);
  geometries.push(headHitboxGeo);
  const headHitbox = new THREE.Mesh(headHitboxGeo, hitboxMat);
  headHitbox.position.set(0, 1.66, 0);
  headHitbox.userData = { botId, part: 'head' };
  group.add(headHitbox);

  const bodyHitboxGeo = new THREE.BoxGeometry(0.68, 1.38, 0.5);
  geometries.push(bodyHitboxGeo);
  const bodyHitbox = new THREE.Mesh(bodyHitboxGeo, hitboxMat);
  bodyHitbox.position.set(0, 0.74, 0);
  bodyHitbox.userData = { botId, part: 'body' };
  group.add(bodyHitbox);

  return {
    group,
    headHitbox,
    bodyHitbox,
    muzzleFlash,
    leftLeg,
    rightLeg,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
