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
  setHeadlampEnabled: (enabled: boolean) => void;
  dispose: () => void;
}

interface FabricPBRSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function makeHdTex(
  drawFn: (ctx: CanvasRenderingContext2D, bumpCtx: CanvasRenderingContext2D, size: number) => void,
  size = 512
): FabricPBRSet {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bg = b.getContext('2d')!;
  bg.fillStyle = 'rgb(128,128,128)';
  bg.fillRect(0, 0, size, size);

  drawFn(g, bg, size);

  // Add subtle high-frequency tactical fabric weave across both albedo & bump
  g.fillStyle = 'rgba(255,255,255,0.03)';
  bg.fillStyle = 'rgba(180,180,180,0.16)';
  for (let i = 0; i < size; i += 4) {
    g.fillRect(0, i, size, 1);
    bg.fillRect(0, i, size, 1);
    g.fillRect(i, 0, 1, size);
    bg.fillRect(i, 0, 1, size);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function createKnitTexture(): FabricPBRSet {
  return makeHdTex((g, bg, s) => {
    g.fillStyle = '#8b6a52';
    g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 10) {
      g.fillStyle = x % 20 === 0 ? '#694e3b' : '#9c7a60';
      g.fillRect(x, 0, 6, s);
      bg.fillStyle = x % 20 === 0 ? 'rgb(96,96,96)' : 'rgb(168,168,168)';
      bg.fillRect(x, 0, 6, s);
    }
    for (let y = 0; y < s; y += 14) {
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(0, y, s, 4);
      bg.fillStyle = 'rgb(84,84,84)';
      bg.fillRect(0, y, s, 4);
    }
  });
}

function createCamoTexture(cs: [string, string, string]): FabricPBRSet {
  return makeHdTex((g, bg, s) => {
    g.fillStyle = cs[0];
    g.fillRect(0, 0, s, s);
    let seed = 17;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 140; i++) {
      g.fillStyle = cs[1 + (i % 2)];
      const x = rnd() * s;
      const y = rnd() * s;
      const rx = 18 + rnd() * 44;
      const ry = 10 + rnd() * 26;
      g.beginPath();
      g.ellipse(x, y, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // BDU pocket & reinforced knee/seam stitches
    g.strokeStyle = 'rgba(0,0,0,0.22)';
    g.lineWidth = 4;
    bg.strokeStyle = 'rgb(70,70,70)';
    bg.lineWidth = 5;
    for (let y = 64; y < s; y += 128) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(s, y);
      g.stroke();
      bg.beginPath();
      bg.moveTo(0, y);
      bg.lineTo(s, y);
      bg.stroke();
    }
  });
}

function createVestTexture(baseHex: string, pocketHex: string): FabricPBRSet {
  return makeHdTex((g, bg, s) => {
    g.fillStyle = baseHex;
    g.fillRect(0, 0, s, s);
    for (let y = 16; y < s; y += 56) {
      for (let x = 16; x < s; x += 56) {
        g.fillStyle = pocketHex;
        g.fillRect(x, y, 42, 46);
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(x + 2, y + 2, 38, 6);
        g.fillStyle = 'rgba(0,0,0,0.42)';
        g.fillRect(x, y + 14, 42, 5);

        bg.fillStyle = 'rgb(184,184,184)';
        bg.fillRect(x, y, 42, 46);
        bg.fillStyle = 'rgb(64,64,64)';
        bg.fillRect(x, y + 14, 42, 5);
      }
    }
  });
}

function createHeadlampBeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255, 246, 214, 0.92)');
  grad.addColorStop(0.18, 'rgba(255, 238, 194, 0.42)');
  grad.addColorStop(0.62, 'rgba(245, 224, 178, 0.12)');
  grad.addColorStop(1.0, 'rgba(245, 224, 178, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildBotModel(team: TeamId, botId: string): BuiltBotModel {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const isCT = team === 'CT';
  const flareTex = createSoftParticleTexture('flare');
  textures.push(flareTex);

  const flashMat = new THREE.MeshBasicMaterial({
    map: flareTex,
    color: 0xffc83d,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  materials.push(flashMat);

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  geometries.push(boxGeo);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const trackPBR = (set: FabricPBRSet) => {
    textures.push(set.map, set.bumpMap);
    return set;
  };

  const ClothMat = (color: number, opts: THREE.MeshStandardMaterialParameters = {}) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.84,
        metalness: 0.04,
        bumpScale: 0.012,
        ...opts,
      })
    );

  const GearMat = (color: number, roughness = 0.62, metalness = 0.14) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
      })
    );

  const MetalMat = (color: number, roughness = 0.34, metalness = 0.82) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
      })
    );

  const B = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D
  ): THREE.Mesh => {
    const m = new THREE.Mesh(boxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const C = (
    radiusTop: number,
    radiusBot: number,
    height: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D,
    segs = 14
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(radiusTop, radiusBot, height, segs)), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // High-detail smooth character meshes (14-16 radial segments, smooth PBR normals)
  const barrelCylGeo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 12));
  const headSkullGeo = trackGeo(new THREE.SphereGeometry(0.128, 16, 14));
  const helmetDomeGeo = trackGeo(new THREE.SphereGeometry(0.144, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.148, 0.154, 0.044, 18));

  const gunMetalMat = MetalMat(0x282d36, 0.32, 0.84);
  const darkMetalMat = MetalMat(0x1a1d24, 0.42, 0.72);
  const woodMat = GearMat(0x6e3d1e, 0.64, 0.05);
  const bootMat = GearMat(0x1e1a17, 0.56, 0.12);
  const beltMat = GearMat(0x191a1d, 0.52, 0.16);
  const gloveMat = GearMat(0x1e2024, 0.66, 0.08);
  const skinMat = GearMat(0xdca883, 0.68, 0.02);

  let leftLeg: THREE.Object3D;
  let rightLeg: THREE.Object3D;
  let muzzleFlash: THREE.Mesh;
  let headlampBeamGroup: THREE.Group | null = null;

  const attachHeadlamp = (headParent: THREE.Group, isHelmed: boolean) => {
    const strapMat = GearMat(0x181b20, 0.85, 0.08);
    const bezelMat = MetalMat(0x2a313c, 0.34, 0.78);
    const emitterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff5db,
        emissive: 0xffe8b0,
        emissiveIntensity: 3.2,
        roughness: 0.15,
        metalness: 0.1,
      })
    );
    const beamTex = createHeadlampBeamTexture();
    textures.push(beamTex);
    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: beamTex,
        color: 0xfff0c8,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    const mountY = isHelmed ? 0.118 : 0.098;
    const mountZ = isHelmed ? 0.142 : 0.122;

    // Headband strap + headlamp chassis stay on soldier head cleanly
    B(isHelmed ? 0.285 : 0.25, 0.028, isHelmed ? 0.278 : 0.242, strapMat, 0, mountY, -0.005, headParent);
    B(0.088, 0.044, 0.046, bezelMat, 0, mountY, mountZ, headParent);
    B(0.068, 0.032, 0.012, bezelMat, 0, mountY, mountZ + 0.022, headParent);

    // Toggleable lit lens & soft volumetric cone beam (only shown at night while alive)
    const beamRoot = new THREE.Group();
    beamRoot.position.set(0, mountY, mountZ + 0.028);
    beamRoot.visible = false;
    headParent.add(beamRoot);

    const ledMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 12)), emitterMat);
    ledMesh.rotation.x = Math.PI / 2;
    beamRoot.add(ledMesh);

    const coneLen = 4.6;
    const coneGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.92, coneLen, 16, 1, true));
    const coneMesh = new THREE.Mesh(coneGeo, beamMat);
    // Cylinder top (small radius) sits at emitter z=0; bottom (wide radius) projects along +Z and tilts slightly downward
    coneMesh.position.set(0, -0.12, coneLen * 0.5);
    coneMesh.rotation.x = -Math.PI / 2 + 0.055;
    beamRoot.add(coneMesh);

    headlampBeamGroup = beamRoot;
  };

  if (!isCT) {
    const knitTex = trackPBR(createKnitTexture());
    const camoTex = trackPBR(createCamoTexture(['#5d5b3e', '#7b744e', '#3f3e29']));
    const vestTex = trackPBR(createVestTexture('#26282c', '#363a42'));

    const mk = {
      mask: ClothMat(0xffffff, { map: knitTex.map, bumpMap: knitTex.bumpMap, roughness: 0.9 }),
      shirt: ClothMat(0x9f9a74, { roughness: 0.86 }),
      shirtDark: ClothMat(0x7c7857, { roughness: 0.86 }),
      vest: ClothMat(0xffffff, { map: vestTex.map, bumpMap: vestTex.bumpMap, roughness: 0.72 }),
      pouch: GearMat(0x32343a, 0.74, 0.08),
      pants: ClothMat(0xffffff, { map: camoTex.map, bumpMap: camoTex.bumpMap, roughness: 0.88 }),
      buckle: MetalMat(0xa1a7b0, 0.28, 0.86),
      brow: GearMat(0x2a1d15, 0.8, 0.02),
      eyeWhite: GearMat(0xe5dfd5, 0.3, 0.02),
      eyePupil: GearMat(0x161412, 0.2, 0.05),
    };

    const buildTLeg = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.115, 0.88, 0);
      group.add(g);
      C(0.094, 0.084, 0.42, mk.pants, 0, -0.21, 0, g, 14);
      B(0.032, 0.16, 0.12, mk.shirtDark, side * 0.088, -0.22, 0.01, g);
      C(0.082, 0.072, 0.34, mk.pants, 0, -0.58, 0, g, 14);
      B(0.16, 0.15, 0.255, bootMat, 0, -0.805, 0.04, g);
      return g;
    };
    leftLeg = buildTLeg(-1);
    rightLeg = buildTLeg(1);

    B(0.39, 0.16, 0.23, mk.pants, 0, 0.92, 0, group);
    B(0.41, 0.065, 0.25, beltMat, 0, 1.00, 0, group);
    B(0.07, 0.06, 0.025, mk.buckle, 0, 1.00, 0.13, group);

    B(0.42, 0.46, 0.24, mk.shirt, 0, 1.24, 0, group);
    B(0.44, 0.38, 0.265, mk.vest, 0, 1.23, 0, group);
    B(0.08, 0.04, 0.26, beltMat, -0.13, 1.44, 0, group);
    B(0.08, 0.04, 0.26, beltMat, 0.13, 1.44, 0, group);
    ([-1, 0, 1] as const).forEach((i) => {
      B(0.095, 0.13, 0.055, mk.pouch, i * 0.115, 1.15, 0.15, group);
    });
    C(0.068, 0.074, 0.10, mk.mask, 0, 1.49, 0, group, 14);

    const head = new THREE.Group();
    head.position.set(0, 1.64, 0.01);
    group.add(head);

    const skull = new THREE.Mesh(headSkullGeo, mk.mask);
    skull.scale.set(0.95, 1.08, 1.02);
    skull.castShadow = true;
    skull.receiveShadow = true;
    head.add(skull);
    B(0.175, 0.065, 0.045, skinMat, 0, 0.015, 0.102, head);
    ([-1, 1] as const).forEach((s) => {
      B(0.044, 0.022, 0.015, mk.eyeWhite, s * 0.042, 0.014, 0.122, head);
      B(0.022, 0.022, 0.018, mk.eyePupil, s * 0.042, 0.014, 0.124, head);
      const br = B(0.064, 0.018, 0.02, mk.brow, s * 0.044, 0.036, 0.124, head);
      br.rotation.z = s * -0.14;
    });
    attachHeadlamp(head, false);

    const arms = ([-1, 1] as const).map((s) => {
      const g = new THREE.Group();
      g.position.set(s * 0.26, 1.41, 0.02);
      group.add(g);
      C(0.072, 0.064, 0.24, mk.shirt, 0, -0.11, 0, g, 12);
      C(0.058, 0.050, 0.22, skinMat, 0, -0.32, 0, g, 12);
      B(0.11, 0.10, 0.115, gloveMat, 0, -0.46, 0.01, g);
      return g;
    });
    arms[0].rotation.set(-1.14, 0.48, 0.12);
    arms[1].rotation.set(-1.26, -0.14, -0.12);

    const rf = new THREE.Group();
    rf.position.set(0, -0.46, 0.03);
    rf.rotation.set(1.26, 0.14, 0);
    arms[1].add(rf);

    // HD AK-47 world model
    B(0.054, 0.094, 0.34, gunMetalMat, 0, 0.01, 0.09, rf);
    B(0.044, 0.08, 0.22, woodMat, 0, -0.01, -0.18, rf);
    B(0.050, 0.072, 0.19, woodMat, 0, 0.015, 0.33, rf);
    const mag = B(0.038, 0.165, 0.066, darkMetalMat, 0, -0.105, 0.15, rf);
    mag.rotation.x = -0.3;
    const br = new THREE.Mesh(barrelCylGeo, gunMetalMat);
    br.scale.set(0.017, 0.28, 0.017);
    br.rotation.x = Math.PI / 2;
    br.position.set(0, 0.026, 0.52);
    rf.add(br);

    const flashGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.46));
    muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.position.set(0, 0.026, 0.72);
    muzzleFlash.visible = false;
    const sideFlash = new THREE.Mesh(flashGeo, flashMat);
    sideFlash.rotation.y = Math.PI / 2;
    muzzleFlash.add(sideFlash);
    rf.add(muzzleFlash);
  } else {
    const bduTex = trackPBR(createCamoTexture(['#263445', '#1d2836', '#2f4054']));
    const vestTex = trackPBR(createVestTexture('#1d2024', '#2c313a'));

    const mk = {
      uni: ClothMat(0xffffff, { map: bduTex.map, bumpMap: bduTex.bumpMap, roughness: 0.84 }),
      vest: ClothMat(0xffffff, { map: vestTex.map, bumpMap: vestTex.bumpMap, roughness: 0.72 }),
      pouch: GearMat(0x2c3037, 0.74, 0.1),
      helm: GearMat(0x2d353e, 0.52, 0.22),
      hood: ClothMat(0x181b20, { roughness: 0.88 }),
      pad: GearMat(0x16181c, 0.48, 0.18),
      goggles: MetalMat(0x1d3b52, 0.14, 0.65),
      badge: MetalMat(0xb0b8c4, 0.28, 0.84),
    };

    const buildCTLeg = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.115, 0.88, 0);
      group.add(g);
      C(0.096, 0.086, 0.42, mk.uni, 0, -0.21, 0, g, 14);
      B(0.032, 0.15, 0.12, mk.pouch, side * 0.092, -0.20, 0.01, g);
      B(0.14, 0.11, 0.05, mk.pad, 0, -0.41, 0.095, g);
      C(0.084, 0.074, 0.34, mk.uni, 0, -0.58, 0, g, 14);
      B(0.165, 0.15, 0.26, bootMat, 0, -0.805, 0.04, g);
      return g;
    };
    leftLeg = buildCTLeg(-1);
    rightLeg = buildCTLeg(1);

    B(0.40, 0.16, 0.235, mk.uni, 0, 0.92, 0, group);
    B(0.42, 0.065, 0.255, beltMat, 0, 1.00, 0, group);
    B(0.07, 0.055, 0.025, mk.badge, 0, 1.00, 0.135, group);

    B(0.43, 0.47, 0.245, mk.uni, 0, 1.24, 0, group);
    B(0.45, 0.39, 0.275, mk.vest, 0, 1.23, 0, group);
    B(0.18, 0.06, 0.02, mk.badge, 0, 1.36, 0.145, group);
    ([-1, 0, 1] as const).forEach((i) => {
      B(0.095, 0.135, 0.058, mk.pouch, i * 0.115, 1.15, 0.155, group);
    });
    B(0.28, 0.34, 0.13, mk.pouch, 0, 1.26, -0.18, group);
    C(0.008, 0.01, 0.28, darkMetalMat, 0.12, 1.50, -0.20, group, 8);

    C(0.072, 0.078, 0.10, mk.hood, 0, 1.49, 0, group, 14);

    const head = new THREE.Group();
    head.position.set(0, 1.64, 0.01);
    group.add(head);

    const skull = new THREE.Mesh(headSkullGeo, mk.hood);
    skull.scale.set(0.95, 1.08, 1.02);
    skull.castShadow = true;
    skull.receiveShadow = true;
    head.add(skull);

    const helm = new THREE.Mesh(helmetDomeGeo, mk.helm);
    helm.position.set(0, 0.045, -0.01);
    helm.castShadow = true;
    head.add(helm);

    const rim = new THREE.Mesh(rimGeo, mk.helm);
    rim.position.set(0, 0.05, -0.01);
    head.add(rim);

    B(0.245, 0.042, 0.23, beltMat, 0, 0.02, 0, head);
    B(0.19, 0.072, 0.04, beltMat, 0, 0.02, 0.115, head);
    B(0.165, 0.052, 0.046, mk.goggles, 0, 0.02, 0.12, head);
    B(0.14, 0.065, 0.05, mk.pouch, 0, -0.06, 0.105, head);
    attachHeadlamp(head, true);

    const arms = ([-1, 1] as const).map((s) => {
      const g = new THREE.Group();
      g.position.set(s * 0.265, 1.41, 0.02);
      group.add(g);
      C(0.074, 0.066, 0.24, mk.uni, 0, -0.11, 0, g, 12);
      C(0.064, 0.054, 0.22, mk.uni, 0, -0.32, 0, g, 12);
      B(0.115, 0.105, 0.12, gloveMat, 0, -0.46, 0.01, g);
      return g;
    });
    arms[0].rotation.set(-1.14, 0.48, 0.12);
    arms[1].rotation.set(-1.26, -0.14, -0.12);

    const rf = new THREE.Group();
    rf.position.set(0, -0.46, 0.03);
    rf.rotation.set(1.26, 0.14, 0);
    arms[1].add(rf);

    // HD M4A1 world model
    B(0.056, 0.094, 0.34, darkMetalMat, 0, 0.01, 0.08, rf);
    B(0.042, 0.036, 0.20, darkMetalMat, 0, 0.072, 0.07, rf);
    B(0.046, 0.095, 0.22, darkMetalMat, 0, -0.005, -0.19, rf);
    B(0.058, 0.064, 0.20, darkMetalMat, 0, 0.015, 0.34, rf);
    B(0.036, 0.15, 0.064, gunMetalMat, 0, -0.095, 0.14, rf);
    const br = new THREE.Mesh(barrelCylGeo, gunMetalMat);
    br.scale.set(0.022, 0.30, 0.022);
    br.rotation.x = Math.PI / 2;
    br.position.set(0, 0.025, 0.54);
    rf.add(br);

    const flashGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.46));
    muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.position.set(0, 0.025, 0.75);
    muzzleFlash.visible = false;
    const sideFlash = new THREE.Mesh(flashGeo, flashMat);
    sideFlash.rotation.y = Math.PI / 2;
    muzzleFlash.add(sideFlash);
    rf.add(muzzleFlash);
  }

  // Hitboxes aligned cleanly with soldier rig
  const hitboxMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));

  const headHitboxGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.44, 0.42));
  const headHitbox = new THREE.Mesh(headHitboxGeo, hitboxMat);
  headHitbox.position.set(0, 1.63, 0);
  headHitbox.userData = { botId, part: 'head' };
  group.add(headHitbox);

  const bodyHitboxGeo = trackGeo(new THREE.BoxGeometry(0.62, 1.40, 0.44));
  const bodyHitbox = new THREE.Mesh(bodyHitboxGeo, hitboxMat);
  bodyHitbox.position.set(0, 0.70, 0);
  bodyHitbox.userData = { botId, part: 'body' };
  group.add(bodyHitbox);

  return {
    group,
    headHitbox,
    bodyHitbox,
    muzzleFlash,
    leftLeg,
    rightLeg,
    setHeadlampEnabled: (enabled: boolean) => {
      if (headlampBeamGroup) headlampBeamGroup.visible = enabled;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
