import * as THREE from 'three';
import type { TeamId } from '../types/game';
import { createSoftParticleTexture } from './proceduralTextures';

export interface BuiltBotModel {
  group: THREE.Group;
  headHitbox: THREE.Mesh;
  bodyHitbox: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  dispose: () => void;
}

function createRipstopFabricMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 128;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = 'rgb(120,120,120)';
  bCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(212,212,212)';
  rCtx.fillRect(0, 0, size, size);

  // Ripstop grid + diagonal twill weave
  bCtx.strokeStyle = 'rgb(168,168,168)';
  bCtx.lineWidth = 1;
  rCtx.strokeStyle = 'rgb(185,185,185)';
  rCtx.lineWidth = 1;
  for (let i = 0; i < size; i += 8) {
    [bCtx, rCtx].forEach((ctx) => {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    });
  }

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 6);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 6);

  return { bumpMap, roughnessMap };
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

export function buildBotModel(team: TeamId, botId: string): BuiltBotModel {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const isCT = team === 'CT';
  const fabric = createRipstopFabricMaps();
  const flareTex = createSoftParticleTexture('flare');
  textures.push(fabric.bumpMap, fabric.roughnessMap, flareTex);

  // Authentic CS 1.6 Uniform & Gear Materials (SAS CT & Leet Krew T)
  const clothMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x203144 : 0x6c5d3f, // SAS navy blue vs Leet Krew olive khaki
    bumpMap: fabric.bumpMap,
    bumpScale: 0.006,
    roughnessMap: fabric.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x192534 : 0x584934, // Dark tactical navy vs desert khaki pants
    bumpMap: fabric.bumpMap,
    bumpScale: 0.006,
    roughnessMap: fabric.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x141920 : 0x32271c, // Heavy tactical harness
    bumpMap: fabric.bumpMap,
    bumpScale: 0.01,
    roughness: 0.88,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xca9574,
    roughness: 0.85,
    metalness: 0.0,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x16181b,
    roughness: 0.82,
    metalness: 0.05,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x181b20,
    roughness: 0.85,
    metalness: 0.04,
  });
  const gearMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x1b2532 : 0x7c3822, // Gas mask / visor & grenade pouch
    bumpMap: fabric.bumpMap,
    bumpScale: 0.008,
    roughness: 0.82,
    metalness: 0.06,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x23272d,
    roughness: 0.65,
    metalness: 0.35,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x73391b,
    roughness: 0.72,
    metalness: 0.02,
  });
  const flashMat = new THREE.MeshBasicMaterial({
    map: flareTex,
    color: 0xffca28, // Classic CS 1.6 bright yellow-orange muzzle flash
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  materials.push(
    clothMat,
    pantsMat,
    vestMat,
    skinMat,
    bootMat,
    gloveMat,
    gearMat,
    gunMat,
    woodMat,
    flashMat
  );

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

  // 1. Sculpted Anatomical Legs & Boots (Hip-Pivoted Groups so legs + boots swing cleanly!)
  const buildLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.135, 0.84, 0);
    group.add(legPivot);

    // Thigh
    mkMesh(new THREE.CapsuleGeometry(0.095, 0.25, 6, 12), pantsMat, 0, -0.2, 0.01, 0.04, 0, 0, legPivot);
    // Calf / Shin
    mkMesh(new THREE.CapsuleGeometry(0.08, 0.24, 6, 12), pantsMat, 0, -0.52, -0.01, -0.04, 0, 0, legPivot);
    // Molded Hard-Shell Knee Pad
    mkMesh(new THREE.SphereGeometry(0.075, 10, 8), vestMat, 0, -0.37, 0.08, 0, 0, 0, legPivot).scale.set(1.05, 1.15, 0.55);
    // Sculpted Tactical Combat Boot (collar + toe vamp + lugged sole)
    mkMesh(new THREE.CylinderGeometry(0.078, 0.085, 0.14, 12), bootMat, 0, -0.69, 0.0, 0, 0, 0, legPivot);
    mkMesh(new THREE.CapsuleGeometry(0.072, 0.13, 6, 10), bootMat, 0, -0.78, 0.06, Math.PI / 2, 0, 0, legPivot);
    mkMesh(new THREE.BoxGeometry(0.155, 0.036, 0.29), bootMat, 0, -0.822, 0.055, 0, 0, 0, legPivot);

    return legPivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Drop-leg tactical holster on right thigh
  mkMesh(new THREE.BoxGeometry(0.065, 0.17, 0.12), vestMat, 0.095, -0.19, 0.01, 0, 0, -0.05, rightLeg);

  // Pelvis & Tactical Duty Belt
  mkMesh(new THREE.CapsuleGeometry(0.16, 0.18, 6, 12), pantsMat, 0, 0.85, 0, 0, 0, Math.PI / 2).scale.set(0.85, 1, 0.72);
  mkMesh(new THREE.CylinderGeometry(0.22, 0.23, 0.085, 16), bootMat, 0, 0.89, 0).scale.set(1.12, 1, 0.72);

  // 2. Anatomical Torso & Sculpted JPC Plate-Carrier Armor (0.88 -> 1.48m)
  mkMesh(new THREE.CylinderGeometry(0.235, 0.195, 0.56, 14), clothMat, 0, 1.18, 0).scale.set(1.08, 1, 0.68);
  // Sculpted Front & Back Ballistic Carrier Vest
  mkMesh(makePlateCarrierGeo(0.46, 0.44, 0.27), vestMat, 0, 1.2, 0.005);
  // Shoulder Armor Pads
  [-1, 1].forEach((side) => {
    mkMesh(new THREE.CapsuleGeometry(0.085, 0.08, 6, 10), vestMat, side * 0.25, 1.38, 0.0, Math.PI / 2, 0, side * 0.22).scale.set(1, 1, 0.55);
  });

  // Triple Front Rifle Mag Pouches
  [-0.125, 0, 0.125].forEach((px) => {
    mkMesh(new THREE.BoxGeometry(0.092, 0.155, 0.058), gearMat, px, 1.09, 0.178);
    mkMesh(new THREE.BoxGeometry(0.084, 0.036, 0.062), bootMat, px, 1.15, 0.18);
  });

  // Rear Tactical Hydration / Radio Pack + Antenna
  mkMesh(new THREE.BoxGeometry(0.24, 0.3, 0.095), vestMat, 0, 1.23, -0.175);
  mkMesh(new THREE.CylinderGeometry(0.006, 0.008, 0.26, 6), bootMat, -0.14, 1.45, -0.19);

  // 3. Articulated Cylindrical Arms & Gloved Hands Gripping Rifle (+Z)
  // Left Arm
  mkMesh(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, -0.3, 1.28, 0.05, 0.68, 0, 0.25);
  mkMesh(new THREE.CapsuleGeometry(0.056, 0.21, 6, 10), clothMat, -0.2, 1.15, 0.25, 1.28, 0.42, 0);
  mkMesh(new THREE.SphereGeometry(0.062, 8, 8), vestMat, -0.28, 1.16, 0.12); // elbow pad
  mkMesh(new THREE.SphereGeometry(0.056, 10, 8), gloveMat, -0.04, 1.16, 0.42).scale.set(1.05, 0.88, 1.25);

  // Right Arm
  mkMesh(new THREE.CapsuleGeometry(0.066, 0.22, 6, 10), clothMat, 0.3, 1.28, 0.04, 0.62, 0, -0.24);
  mkMesh(new THREE.CapsuleGeometry(0.056, 0.2, 6, 10), clothMat, 0.22, 1.13, 0.19, 1.18, -0.32, 0);
  mkMesh(new THREE.SphereGeometry(0.062, 8, 8), vestMat, 0.29, 1.14, 0.09); // elbow pad
  mkMesh(new THREE.SphereGeometry(0.056, 10, 8), gloveMat, 0.11, 1.13, 0.28).scale.set(1.05, 0.88, 1.25);

  // 4. Held Realistic Multi-Part Rifle (Pointing +Z)
  const rx = 0.08;
  const ry = 1.17;
  // Receiver + Buttstock + Pistol Grip
  mkMesh(new THREE.BoxGeometry(0.054, 0.076, 0.3), gunMat, rx, ry, 0.35);
  mkMesh(new THREE.BoxGeometry(0.044, 0.088, 0.21), isCT ? gunMat : woodMat, rx, ry - 0.018, 0.12, -0.12, 0, 0);
  mkMesh(new THREE.BoxGeometry(0.036, 0.1, 0.046), bootMat, rx, ry - 0.072, 0.26, 0.24, 0, 0);
  // Handguard + Barrel + Suppressor / Muzzle Brake
  mkMesh(new THREE.CylinderGeometry(0.026, 0.028, 0.24, 10), isCT ? gunMat : woodMat, rx, ry + 0.01, 0.58, Math.PI / 2);
  mkMesh(new THREE.CylinderGeometry(0.012, 0.013, 0.32, 10), gunMat, rx, ry + 0.015, 0.78, Math.PI / 2);
  if (isCT) {
    // Suppressor
    mkMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 12), gunMat, rx, ry + 0.015, 0.88, Math.PI / 2);
  }
  // Curved Magazine + Holographic Sight / Rail
  mkMesh(new THREE.BoxGeometry(0.036, 0.15, 0.066), gearMat, rx, ry - 0.095, 0.43, -0.28, 0, 0);
  mkMesh(new THREE.BoxGeometry(0.032, 0.036, 0.1), bootMat, rx, ry + 0.056, 0.35);

  // Muzzle flash sprite planes at barrel tip (+Z = 0.99)
  const flashGeo = new THREE.PlaneGeometry(0.28, 0.28);
  geometries.push(flashGeo);
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.position.set(rx, ry + 0.015, 0.99);
  muzzleFlash.visible = false;
  const sideFlash = new THREE.Mesh(flashGeo, flashMat);
  sideFlash.rotation.y = Math.PI / 2;
  muzzleFlash.add(sideFlash);
  group.add(muzzleFlash);

  // 5. Sculpted Head, Neck Gaiter, Helmet / Shemagh & Visors (1.46 -> 1.84m)
  mkMesh(new THREE.CylinderGeometry(0.075, 0.088, 0.12, 12), vestMat, 0, 1.49, 0.0); // neck gaiter
  mkMesh(new THREE.SphereGeometry(0.145, 16, 14), skinMat, 0, 1.65, 0.01).scale.set(0.92, 1.06, 0.98);
  // Lower Balaclava jaw wrap
  mkMesh(new THREE.SphereGeometry(0.148, 14, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), vestMat, 0, 1.64, 0.01).scale.set(0.94, 1.06, 1.02);

  if (isCT) {
    // CT: Curved Ballistic FAST Helmet Dome + Rim + Side ARC Rails + NVG Mount
    mkMesh(
      new THREE.SphereGeometry(0.172, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      gearMat,
      0,
      1.69,
      0.0
    ).scale.set(0.98, 0.95, 1.05);
    mkMesh(new THREE.BoxGeometry(0.072, 0.062, 0.025), bootMat, 0, 1.75, 0.172, -0.15, 0, 0); // NVG shroud
    // Side COMTAC Tactical Ear Cups + ARC Rails + Mic
    [-1, 1].forEach((side) => {
      mkMesh(new THREE.CylinderGeometry(0.048, 0.048, 0.045, 12), bootMat, side * 0.155, 1.64, 0.01, 0, 0, Math.PI / 2);
      mkMesh(new THREE.BoxGeometry(0.018, 0.022, 0.14), vestMat, side * 0.168, 1.71, 0.0);
    });
    mkMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), bootMat, -0.09, 1.59, 0.12, Math.PI / 2, 0.5, 0);

    // Curved Polycarbonate Tinted Ballistic Goggles
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      metalness: 0.72,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      emissive: 0x0369a1,
      emissiveIntensity: 0.45,
      envMapIntensity: 1.8,
    });
    materials.push(visorMat);
    mkMesh(
      new THREE.CylinderGeometry(0.152, 0.152, 0.068, 16, 1, false, -0.78, 1.56),
      visorMat,
      0,
      1.66,
      0.01
    );
  } else {
    // T: Sculpted Desert Shemagh Head Wrap + Drape + Tactical Eyewear
    mkMesh(
      new THREE.SphereGeometry(0.168, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      gearMat,
      0,
      1.69,
      0.01
    ).scale.set(0.98, 0.92, 1.05);
    mkMesh(new THREE.TorusGeometry(0.145, 0.032, 8, 18), gearMat, 0, 1.71, 0.01, Math.PI / 2 - 0.18, 0, 0);
    // Drape tail behind neck
    mkMesh(new THREE.CapsuleGeometry(0.08, 0.14, 6, 10), gearMat, 0, 1.54, -0.12, 0.18, 0, 0).scale.set(1.2, 1, 0.45);
    // Polarized Tactical Shades
    const shadesMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.85,
      roughness: 0.1,
      clearcoat: 1.0,
      emissive: 0x1e293b,
      emissiveIntensity: 0.25,
    });
    materials.push(shadesMat);
    mkMesh(
      new THREE.CylinderGeometry(0.148, 0.148, 0.06, 16, 1, false, -0.72, 1.44),
      shadesMat,
      0,
      1.66,
      0.015
    );
  }

  // 6. Accurate Hitboxes for Raycasting (Preserved exact dimensions & offsets)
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
      textures.forEach((t) => t.dispose());
    },
  };
}
