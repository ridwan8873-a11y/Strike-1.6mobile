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

function createKnitTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#bbb';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#8a8a8a';
  for (let x = 0; x < 128; x += 4) {
    g.fillRect(x, 0, 2, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createCamoTexture(cs: [string, string, string]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = cs[0];
  g.fillRect(0, 0, 128, 128);
  let s = 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 46; i++) {
    g.fillStyle = cs[1 + (i % 2)];
    g.beginPath();
    g.ellipse(rnd() * 128, rnd() * 128, 6 + rnd() * 14, 4 + rnd() * 9, rnd() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
    color: 0xffca28,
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

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D
  ): THREE.Mesh => {
    const o = new THREE.Mesh(geo, mat);
    o.scale.set(sx, sy, sz);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };

  let leftLeg: THREE.Object3D;
  let rightLeg: THREE.Object3D;
  let muzzleFlash: THREE.Mesh;

  if (!isCT) {
    // =========================================================================
    // CHIBI T (CS 1.6 style): knitted brown balaclava, fierce cute eyes,
    // black vest + khaki tee + camo shorts, scaled to ~1.84m world height.
    // =========================================================================
    const visualRoot = new THREE.Group();
    visualRoot.scale.setScalar(1.84 / 4.13);
    group.add(visualRoot);

    const sphereGeo = trackGeo(new THREE.SphereGeometry(1, 14, 10));
    const cylGeo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 10));
    const knit = createKnitTexture();
    const camo = createCamoTexture(['#6b6a45', '#8c8559', '#4b4a30']);
    textures.push(knit, camo);

    const TMat = (c: number, opts: THREE.MeshStandardMaterialParameters = {}) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.86,
          metalness: 0.03,
          flatShading: true,
          ...opts,
        })
      );

    const mk = {
      mask: TMat(0x8a6a55, { map: knit }),
      skin: TMat(0xf2b68e, { roughness: 0.78 }),
      shirt: TMat(0xb5b58f),
      vest: TMat(0x2b2b2e),
      pouch: TMat(0x38383d),
      camo: TMat(0xffffff, { map: camo }),
      blk: TMat(0x151515),
      boot: TMat(0x24201c),
      white: TMat(0xffffff, { roughness: 0.35 }),
      buckle: TMat(0xc8c8cc, { metalness: 0.5, roughness: 0.4 }),
      blush: TMat(0xff8f9a, { roughness: 0.7 }),
      wood: TMat(0x824420, { roughness: 0.72 }),
      gun: TMat(0x25282e, { metalness: 0.38, roughness: 0.52 }),
    };

    const B = (
      w: number,
      h: number,
      d: number,
      m: THREE.Material,
      x: number,
      y: number,
      z: number,
      par: THREE.Object3D
    ) => addPart(boxGeo, m, w, h, d, x, y, z, par);

    const E = (
      a: number,
      b: number,
      c: number,
      m: THREE.Material,
      x: number,
      y: number,
      z: number,
      par: THREE.Object3D
    ) => addPart(sphereGeo, m, a, b, c, x, y, z, par);

    const body = new THREE.Group();
    body.scale.set(1.35, 1.2, 1.3);
    visualRoot.add(body);

    // Legs + boots (hip-pivoted for walk cycle)
    const buildTLeg = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.3, 0.85, 0);
      body.add(g);
      B(0.44, 0.55, 0.5, mk.camo, 0, -0.2, 0, g);
      B(0.46, 0.34, 0.72, mk.boot, 0, -0.68, 0.12, g);
      B(0.44, 0.12, 0.54, mk.blk, 0, -0.46, 0.02, g);
      return g;
    };
    leftLeg = buildTLeg(-1);
    rightLeg = buildTLeg(1);

    // Hips + belt + buckle
    B(1.1, 0.4, 0.6, mk.camo, 0, 1.0, 0, body);
    B(1.14, 0.13, 0.64, mk.blk, 0, 1.22, 0, body);
    B(0.2, 0.12, 0.05, mk.buckle, 0, 1.22, 0.33, body);

    // Torso: khaki shirt + black tactical vest + pouches
    B(1.0, 0.8, 0.56, mk.shirt, 0, 1.6, 0, body);
    B(1.0, 0.62, 0.64, mk.vest, 0, 1.55, 0, body);
    ([-1, 1] as const).forEach((s) => {
      [1.42, 1.64].forEach((py) => B(0.3, 0.2, 0.1, mk.pouch, s * 0.25, py, 0.36, body));
    });
    B(0.12, 0.62, 0.66, mk.pouch, -0.35, 1.55, 0, body);
    B(0.12, 0.62, 0.66, mk.pouch, 0.35, 1.55, 0, body);

    // Arms + cute stylized AK-47 held forward (+Z)
    const arms = ([-1, 1] as const).map((s) => {
      const g = new THREE.Group();
      g.position.set(s * 0.66, 1.85, 0);
      body.add(g);
      B(0.32, 0.42, 0.32, mk.shirt, 0, -0.18, 0, g);
      B(0.26, 0.3, 0.26, mk.skin, 0, -0.5, 0, g);
      B(0.3, 0.26, 0.3, mk.blk, 0, -0.74, 0.02, g);
      return g;
    });
    arms[0].rotation.set(-1.18, 0.56, 0.12); // Left support hand reaching across to wooden handguard
    arms[1].rotation.set(-1.26, -0.18, -0.14); // Right trigger hand holding rifle

    const rf = new THREE.Group();
    rf.position.set(0, -0.74, 0.06);
    rf.rotation.set(1.26, 0.16, 0); // Counter-rotate arm pitch/yaw so rifle aims straight along +Z
    arms[1].add(rf);
    B(0.14, 0.22, 0.72, mk.gun, 0, 0.04, 0.18, rf);
    B(0.12, 0.16, 0.36, mk.wood, 0, 0.0, -0.28, rf);
    B(0.13, 0.14, 0.34, mk.wood, 0, 0.04, 0.56, rf);
    const mag = B(0.1, 0.32, 0.14, mk.pouch, 0, -0.2, 0.26, rf);
    mag.rotation.x = -0.28;
    const br = new THREE.Mesh(cylGeo, mk.gun);
    br.scale.set(0.042, 0.52, 0.042);
    br.rotation.x = Math.PI / 2;
    br.position.set(0, 0.07, 0.84);
    rf.add(br);

    const flashGeo = trackGeo(new THREE.PlaneGeometry(0.68, 0.68));
    muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.position.set(0, 0.07, 1.18);
    muzzleFlash.visible = false;
    const sideFlash = new THREE.Mesh(flashGeo, flashMat);
    sideFlash.rotation.y = Math.PI / 2;
    muzzleFlash.add(sideFlash);
    rf.add(muzzleFlash);

    // Big cute Chibi T Head
    const head = new THREE.Group();
    head.position.y = 3.15;
    head.scale.setScalar(0.98);
    visualRoot.add(head);

    E(1.05, 1, 1, mk.mask, 0, 0, 0, head);
    E(0.8, 0.34, 0.3, mk.skin, 0, -0.12, 0.8, head);
    ([-1, 1] as const).forEach((s) => {
      E(0.11, 0.06, 0.03, mk.blush, s * 0.6, -0.33, 0.93, head);
      E(0.26, 0.21, 0.08, mk.white, s * 0.36, -0.17, 1.05, head);
      E(0.16, 0.19, 0.05, mk.blk, s * 0.33, -0.17, 1.12, head);
      E(0.055, 0.06, 0.03, mk.white, s * 0.33 + 0.04, -0.1, 1.17, head);
      const b = B(0.42, 0.1, 0.07, mk.blk, s * 0.36, 0.07, 1.1, head);
      b.rotation.z = s * 0.35;
      E(0.12, 0.1, 0.2, mk.skin, s * 0.98, -0.2, 0.1, head);
    });
  } else {
    // =========================================================================
    // CHIBI CT: tactical helmet + goggles + dual NVG, big anime eyes, scarf,
    // vest + pouches + backpack + cute rifle, scaled to ~1.84m world height.
    // =========================================================================
    const visualRoot = new THREE.Group();
    visualRoot.scale.setScalar(1.84 / 4.48);
    group.add(visualRoot);

    const sphereGeo = trackGeo(new THREE.SphereGeometry(1, 22, 16));
    const M = (c: number, opts: THREE.MeshStandardMaterialParameters = {}) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.72,
          metalness: 0.06,
          ...opts,
        })
      );

    const mk = {
      uni: M(0x24262f, { roughness: 0.84 }),
      vest: M(0x3a3c33, { roughness: 0.84 }),
      pouch: M(0x45473b, { roughness: 0.82 }),
      helm: M(0x2c2e30, { roughness: 0.56, metalness: 0.14, side: THREE.DoubleSide }),
      blk: M(0x14151a, { roughness: 0.65, metalness: 0.12 }),
      bal: M(0x17181e, { roughness: 0.9 }),
      skin: M(0xffd9c4, { roughness: 0.68 }),
      nose: M(0xffc7ad, { roughness: 0.72 }),
      blush: M(0xff9aa8, { roughness: 0.72 }),
      iris: M(0x6b4a2a, { roughness: 0.3 }),
      pupil: M(0x120c08, { roughness: 0.2 }),
      white: M(0xffffff, { roughness: 0.2 }),
      brow: M(0x3a2418, { roughness: 0.8 }),
      glove: M(0x23241f, { roughness: 0.85 }),
      boot: M(0x2b261f, { roughness: 0.78 }),
      gold: M(0xc9a23a, { roughness: 0.42, metalness: 0.35 }),
      lens: M(0x1d2a33, {
        roughness: 0.18,
        metalness: 0.4,
        transparent: true,
        opacity: 0.85,
      }),
      grn: M(0x2fe38a, {
        emissive: 0x14a060,
        emissiveIntensity: 0.85,
        roughness: 0.3,
      }),
      scarf: M(0x3b3b30, { roughness: 0.9 }),
      pad: M(0x1e1f22, { roughness: 0.52, metalness: 0.15 }),
    };

    const B = (
      w: number,
      h: number,
      d: number,
      m: THREE.Material,
      x: number,
      y: number,
      z: number,
      par: THREE.Object3D = visualRoot
    ) => addPart(boxGeo, m, w, h, d, x, y, z, par);

    const E = (
      a: number,
      b: number,
      c: number,
      m: THREE.Material,
      x: number,
      y: number,
      z: number,
      par: THREE.Object3D = visualRoot
    ) => addPart(sphereGeo, m, a, b, c, x, y, z, par);

    // Legs + knee pads + gold-trimmed boots
    const buildCTLeg = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.32, 0.75, 0);
      visualRoot.add(g);
      B(0.5, 0.75, 0.55, mk.uni, 0, -0.05, 0, g);
      E(0.3, 0.24, 0.18, mk.pad, 0, 0.0, 0.3, g);
      B(0.54, 0.36, 0.82, mk.boot, 0, -0.5, 0.1, g);
      B(0.56, 0.1, 0.86, mk.gold, 0, -0.7, 0.1, g);
      return g;
    };
    leftLeg = buildCTLeg(-1);
    rightLeg = buildCTLeg(1);

    // Hips, belt, torso, vest, gold patch, triple pouches, backpack & antenna, scarf
    B(1.2, 0.45, 0.8, mk.uni, 0, 1.0, 0);
    B(1.26, 0.14, 0.88, mk.blk, 0, 1.22, 0);
    B(0.22, 0.12, 0.06, mk.blk, 0, 1.22, 0.45);
    B(1.2, 0.95, 0.8, mk.uni, 0, 1.7, 0);
    B(1.24, 0.78, 0.86, mk.vest, 0, 1.7, 0);
    B(0.42, 0.2, 0.06, mk.gold, 0, 1.98, 0.45);
    ([-1, 0, 1] as const).forEach((i) => B(0.32, 0.3, 0.14, mk.pouch, i * 0.37, 1.48, 0.5));
    B(0.9, 0.9, 0.4, mk.vest, 0, 1.75, -0.62);
    B(0.05, 0.7, 0.05, mk.blk, 0.4, 2.45, -0.65);
    E(0.95, 0.26, 0.7, mk.scarf, 0, 2.12, 0.05);

    // Big cute Chibi CT Head + anime eyes + headset + FAST helmet + goggles + NVG
    const head = new THREE.Group();
    head.position.y = 3.0;
    visualRoot.add(head);

    E(1.02, 1, 1, mk.bal, 0, 0, 0, head);
    E(0.78, 0.5, 0.3, mk.skin, 0, -0.08, 0.78, head);
    E(0.8, 0.28, 0.32, mk.bal, 0, -0.55, 0.78, head);
    E(0.06, 0.06, 0.06, mk.nose, 0, -0.17, 1.08, head);

    const earCupGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 16));
    const nvgBodyGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.18, 0.5, 12));
    const nvgLensGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 12));

    ([-1, 1] as const).forEach((s) => {
      E(0.25, 0.29, 0.08, mk.iris, s * 0.34, -0.02, 1.03, head);
      E(0.15, 0.18, 0.05, mk.pupil, s * 0.34, -0.03, 1.09, head);
      E(0.07, 0.075, 0.03, mk.white, s * 0.34 + 0.07, 0.07, 1.13, head);
      E(0.035, 0.04, 0.02, mk.white, s * 0.34 - 0.07, -0.1, 1.13, head);
      E(0.3, 0.045, 0.04, mk.blk, s * 0.34, 0.27, 1.0, head).rotation.z = s * 0.1;
      E(0.22, 0.035, 0.04, mk.brow, s * 0.36, 0.34, 0.95, head).rotation.z = s * 0.12;
      E(0.14, 0.07, 0.03, mk.blush, s * 0.55, -0.2, 1.0, head);

      const cup = new THREE.Mesh(earCupGeo, mk.vest);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(s * 1.06, 0.05, 0.05);
      cup.castShadow = true;
      head.add(cup);

      const nvg = new THREE.Group();
      nvg.position.set(s * 0.2, 1.78, 0.6);
      nvg.rotation.x = Math.PI / 2 - 0.4;
      head.add(nvg);
      const nvgBody = new THREE.Mesh(nvgBodyGeo, mk.blk);
      nvgBody.castShadow = true;
      nvg.add(nvgBody);
      const nvgLens = new THREE.Mesh(nvgLensGeo, mk.grn);
      nvgLens.position.y = 0.26;
      nvg.add(nvgLens);
    });

    const hmGeo = trackGeo(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2));
    const hm = new THREE.Mesh(hmGeo, mk.helm);
    hm.scale.set(1.08, 0.98, 1.12);
    hm.position.set(0, 0.5, -0.04);
    hm.castShadow = true;
    head.add(hm);

    const rimGeo = trackGeo(new THREE.TorusGeometry(1, 0.07, 8, 28));
    const rim = new THREE.Mesh(rimGeo, mk.helm);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.08, 1.12, 1);
    rim.position.set(0, 0.5, -0.04);
    head.add(rim);

    const gg = new THREE.Group();
    gg.position.set(0, 0.95, 0.96);
    gg.rotation.x = -0.35;
    head.add(gg);
    B(1.3, 0.46, 0.22, mk.blk, 0, 0, 0, gg);
    B(1.1, 0.32, 0.26, mk.lens, 0, 0, 0.01, gg);
    B(0.22, 0.26, 0.3, mk.blk, 0, 1.58, 0.45, head);
    B(0.5, 0.1, 0.14, mk.blk, 0, 1.78, 0.55, head);

    // Arms + cute toy rifle aimed forward (+Z)
    const arms = ([-1, 1] as const).map((s) => {
      const g = new THREE.Group();
      g.position.set(s * 0.8, 2.12, 0);
      visualRoot.add(g);
      E(0.24, 0.24, 0.24, mk.uni, 0, 0, 0, g);
      B(0.38, 0.5, 0.4, mk.uni, 0, -0.22, 0, g);
      B(0.34, 0.42, 0.36, mk.uni, 0, -0.62, 0, g);
      B(0.4, 0.3, 0.4, mk.glove, 0, -0.92, 0.02, g);
      return g;
    });
    arms[0].rotation.set(-1.22, 0.48, 0.1);
    arms[1].rotation.set(-1.28, -0.26, -0.12);

    const rf = new THREE.Group();
    rf.position.set(0, -0.92, 0.05);
    rf.rotation.set(1.28, 0.24, 0);
    arms[1].add(rf);
    B(0.18, 0.3, 1.0, mk.blk, 0, 0.05, 0.05, rf);
    B(0.12, 0.07, 0.7, mk.blk, 0, 0.22, 0.1, rf);
    B(0.12, 0.34, 0.18, mk.pad, 0, -0.28, 0.12, rf);
    B(0.16, 0.2, 0.5, mk.blk, 0, 0, -0.55, rf);
    B(0.14, 0.04, 0.14, mk.gold, 0, -0.1, 0.75, rf);

    const brGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.55, 10));
    const br = new THREE.Mesh(brGeo, mk.blk);
    br.rotation.x = Math.PI / 2;
    br.position.set(0, 0.08, 0.85);
    rf.add(br);

    const flashGeo = trackGeo(new THREE.PlaneGeometry(0.72, 0.72));
    muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.position.set(0, 0.08, 1.2);
    muzzleFlash.visible = false;
    const sideFlash = new THREE.Mesh(flashGeo, flashMat);
    sideFlash.rotation.y = Math.PI / 2;
    muzzleFlash.add(sideFlash);
    rf.add(muzzleFlash);
  }

  // Accurate Hitboxes aligned with the cute Chibi silhouette (~1.84m total height)
  const hitboxMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));

  const headHitboxGeo = trackGeo(new THREE.BoxGeometry(0.86, isCT ? 0.88 : 0.84, 0.86));
  const headHitbox = new THREE.Mesh(headHitboxGeo, hitboxMat);
  headHitbox.position.set(0, isCT ? 1.36 : 1.4, 0);
  headHitbox.userData = { botId, part: 'head' };
  group.add(headHitbox);

  const bodyHitboxGeo = trackGeo(new THREE.BoxGeometry(0.84, isCT ? 0.92 : 0.98, 0.62));
  const bodyHitbox = new THREE.Mesh(bodyHitboxGeo, hitboxMat);
  bodyHitbox.position.set(0, isCT ? 0.46 : 0.49, 0);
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
