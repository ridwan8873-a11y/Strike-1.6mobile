import * as THREE from 'three';

export interface UspsCyrexData {
  group: THREE.Group;
  gunMesh: THREE.Mesh;
  silencerMesh: THREE.Mesh;
  texture: THREE.Texture | null;
  setSilencerVisible: (visible: boolean) => void;
}

let cachedData: UspsCyrexData | null = null;

function makeCyrexTexture(maxAnisotropy: number): {
  slideMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  // Crisp 512x512 Cyrex slide finish (matte black carbon, arctic white diagonal trim, crimson pinstripe)
  const slideCanvas = document.createElement('canvas');
  slideCanvas.width = 512;
  slideCanvas.height = 512;
  const sctx = slideCanvas.getContext('2d')!;
  sctx.fillStyle = '#181b20';
  sctx.fillRect(0, 0, 512, 512);

  // Subtle brushed anodized streaks
  for (let y = 0; y < 512; y += 2) {
    const shade = 22 + ((Math.sin(y * 1.7) * 0.5 + 0.5) * 10) | 0;
    sctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
    sctx.fillRect(0, y, 512, 1);
  }

  // Cyrex arctic white & crimson geometric racing blocks
  sctx.fillStyle = '#edf2f7';
  sctx.beginPath();
  sctx.moveTo(0, 0);
  sctx.lineTo(240, 0);
  sctx.lineTo(155, 220);
  sctx.lineTo(0, 220);
  sctx.closePath();
  sctx.fill();

  sctx.fillStyle = '#dc2626';
  sctx.beginPath();
  sctx.moveTo(240, 0);
  sctx.lineTo(276, 0);
  sctx.lineTo(191, 220);
  sctx.lineTo(155, 220);
  sctx.closePath();
  sctx.fill();

  sctx.fillStyle = '#ef4444';
  sctx.fillRect(0, 396, 512, 18);

  const slideMap = new THREE.CanvasTexture(slideCanvas);
  slideMap.colorSpace = THREE.SRGBColorSpace;
  slideMap.magFilter = THREE.LinearFilter;
  slideMap.minFilter = THREE.LinearMipmapLinearFilter;
  slideMap.anisotropy = Math.max(4, maxAnisotropy);
  slideMap.needsUpdate = true;

  // Crisp stippled polymer / carbon weave texture
  const carbCanvas = document.createElement('canvas');
  carbCanvas.width = 256;
  carbCanvas.height = 256;
  const cctx = carbCanvas.getContext('2d')!;
  cctx.fillStyle = '#1c2026';
  cctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const check = ((x >> 2) + (y >> 2)) & 1;
      cctx.fillStyle = check ? '#252a32' : '#14171c';
      cctx.fillRect(x, y, 3, 3);
    }
  }
  const carbonMap = new THREE.CanvasTexture(carbCanvas);
  carbonMap.wrapS = THREE.RepeatWrapping;
  carbonMap.wrapT = THREE.RepeatWrapping;
  carbonMap.repeat.set(3, 3);
  carbonMap.colorSpace = THREE.SRGBColorSpace;
  carbonMap.magFilter = THREE.LinearFilter;
  carbonMap.minFilter = THREE.LinearMipmapLinearFilter;
  carbonMap.anisotropy = Math.max(4, maxAnisotropy);
  carbonMap.needsUpdate = true;

  // Micro-grain bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const n = ((x * 73 + y * 139) % 36) + 110;
      bctx.fillStyle = `rgb(${n},${n},${n})`;
      bctx.fillRect(x, y, 2, 2);
    }
  }
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.anisotropy = Math.max(4, maxAnisotropy);
  bumpMap.needsUpdate = true;

  return { slideMap, carbonMap, bumpMap };
}

function makeExtrudedProfile(
  pts: [number, number][],
  thickness: number,
  bevelSize = 0.0018
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildHdUspsCyrexData(maxAnisotropy = 8): UspsCyrexData {
  if (cachedData) return cachedData;

  const { slideMap, carbonMap, bumpMap } = makeCyrexTexture(maxAnisotropy);

  const slideMat = new THREE.MeshStandardMaterial({
    map: slideMap,
    bumpMap,
    bumpScale: 0.0025,
    roughness: 0.34,
    metalness: 0.62,
    envMapIntensity: 1.35,
  });

  const frameMat = new THREE.MeshStandardMaterial({
    map: carbonMap,
    bumpMap,
    bumpScale: 0.004,
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.14,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b424c,
    bumpMap,
    bumpScale: 0.002,
    roughness: 0.32,
    metalness: 0.85,
    envMapIntensity: 1.4,
  });

  const brightSteelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.92,
    envMapIntensity: 1.5,
  });

  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.38,
    metalness: 0.35,
  });

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.36,
    metalness: 0.25,
  });

  const silencerMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    bumpMap,
    bumpScale: 0.003,
    roughness: 0.42,
    metalness: 0.72,
    envMapIntensity: 1.25,
  });

  const boreVoidMat = new THREE.MeshBasicMaterial({ color: 0x050608 });
  const tritiumDotMat = new THREE.MeshStandardMaterial({
    color: 0x86efac,
    emissive: 0x22c55e,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const root = new THREE.Group();
  root.name = 'usps_cyrex_hd_root';

  const gunGroup = new THREE.Group();
  gunGroup.name = 'usps_cyrex_gun_group';
  root.add(gunGroup);

  const add = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    name?: string
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = false;
    if (name) m.name = name;
    parent.add(m);
    return m;
  };

  // 1. Polymer USP-45 Lower Frame & Dust Cover Rail
  const gunMesh = add(
    gunGroup,
    new THREE.BoxGeometry(0.027, 0.019, 0.194),
    frameMat,
    0,
    0.004,
    -0.072,
    0,
    0,
    0,
    'usps_cyrex_gun'
  );
  // Under-barrel Picatinny tactical rail with machined cross-slots
  add(gunGroup, new THREE.BoxGeometry(0.021, 0.006, 0.068), steelMat, 0, -0.008, -0.132);
  for (let i = 0; i < 4; i++) {
    add(gunGroup, new THREE.BoxGeometry(0.022, 0.0025, 0.0045), frameMat, 0, -0.0105, -0.106 - i * 0.014);
  }

  // Ergonomic Contoured Grip (angled to align with viewmodelHands rightHandPos/Rot)
  add(
    gunGroup,
    makeExtrudedProfile(
      [
        [-0.027, -0.003],
        [0.016, -0.003],
        [-0.005, -0.106],
        [-0.05, -0.106],
      ],
      0.025,
      0.0022
    ),
    frameMat,
    0,
    0,
    0
  );
  // Arctic white & crimson Cyrex heel accent trim
  add(gunGroup, new THREE.BoxGeometry(0.0285, 0.01, 0.044), whiteMat, 0, -0.102, 0.027, -0.22);
  add(gunGroup, new THREE.BoxGeometry(0.029, 0.005, 0.045), crimsonMat, 0, -0.094, 0.025, -0.22);

  // Squared USP-45 Trigger Guard & Curved Match Trigger
  add(gunGroup, new THREE.BoxGeometry(0.012, 0.004, 0.056), frameMat, 0, -0.032, -0.042);
  add(gunGroup, new THREE.BoxGeometry(0.012, 0.029, 0.005), frameMat, 0, -0.018, -0.068);
  add(gunGroup, new THREE.BoxGeometry(0.005, 0.018, 0.006), steelMat, 0, -0.016, -0.028, 0.28);

  // Slide Stop, Safety Lever & Bobbed Hammer
  add(gunGroup, new THREE.BoxGeometry(0.004, 0.007, 0.032), steelMat, -0.0155, 0.011, -0.012);
  add(gunGroup, new THREE.BoxGeometry(0.004, 0.008, 0.02), crimsonMat, -0.0155, 0.012, 0.018, 0.18);
  add(gunGroup, new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 12), steelMat, 0, 0.018, 0.028, 0, 0, Math.PI / 2);

  // 2. Machined Beveled Slide (Cyrex white/crimson/black livery)
  add(gunGroup, new THREE.BoxGeometry(0.0285, 0.023, 0.198), slideMat, 0, 0.0255, -0.072);
  // Chamfered top slide bevel
  add(gunGroup, new THREE.BoxGeometry(0.022, 0.005, 0.196), slideMat, 0, 0.0385, -0.072);
  // Crimson side racing accent stripe & white top stripe
  add(gunGroup, new THREE.BoxGeometry(0.0292, 0.0035, 0.145), crimsonMat, 0, 0.021, -0.095);
  add(gunGroup, new THREE.BoxGeometry(0.014, 0.0018, 0.088), whiteMat, 0, 0.0412, -0.118);

  // Ejection Port & Exposed Brushed-Steel Chamber Hood
  add(gunGroup, new THREE.BoxGeometry(0.0292, 0.013, 0.038), brightSteelMat, 0.001, 0.029, -0.068);

  // Rear & Front Slide Cocking Serrations
  for (let i = 0; i < 6; i++) {
    add(gunGroup, new THREE.BoxGeometry(0.0296, 0.015, 0.0022), steelMat, 0, 0.025, 0.015 - i * 0.0052);
  }

  // Tall Suppressor-Height Iron Sights + 3 Glowing Green Tritium Dots
  add(gunGroup, new THREE.BoxGeometry(0.017, 0.0085, 0.009), steelMat, 0, 0.0435, 0.014);
  add(gunGroup, new THREE.BoxGeometry(0.005, 0.005, 0.0095), boreVoidMat, 0, 0.0465, 0.014);
  add(gunGroup, new THREE.SphereGeometry(0.0011, 8, 8), tritiumDotMat, -0.0052, 0.045, 0.019);
  add(gunGroup, new THREE.SphereGeometry(0.0011, 8, 8), tritiumDotMat, 0.0052, 0.045, 0.019);

  add(gunGroup, new THREE.BoxGeometry(0.0036, 0.009, 0.01), steelMat, 0, 0.044, -0.158);
  add(gunGroup, new THREE.SphereGeometry(0.0012, 8, 8), tritiumDotMat, 0, 0.046, -0.153);

  // 3. Threaded Match Barrel Tip (always attached to pistol)
  add(gunGroup, new THREE.CylinderGeometry(0.0074, 0.0074, 0.03, 18), brightSteelMat, 0, 0.026, -0.172, Math.PI / 2);
  add(gunGroup, new THREE.CircleGeometry(0.0052, 14), boreVoidMat, 0, 0.026, -0.188, 0, Math.PI, 0);

  // 4. Detachable Tactical USP-S Suppressor (toggleable via setSilencerVisible)
  const silencerMesh = add(
    root,
    new THREE.CylinderGeometry(0.0155, 0.0155, 0.145, 22),
    silencerMat,
    0,
    0.026,
    -0.252,
    Math.PI / 2,
    0,
    0,
    'usps_cyrex_silencer'
  );
  // Knurled mounting collar + crimson Cyrex ring + white muzzle ring + suppressor bore
  add(silencerMesh, new THREE.CylinderGeometry(0.0168, 0.0165, 0.022, 22), steelMat, 0, -0.062, 0);
  add(silencerMesh, new THREE.CylinderGeometry(0.0158, 0.0158, 0.01, 22), crimsonMat, 0, -0.026, 0);
  add(silencerMesh, new THREE.CylinderGeometry(0.0158, 0.0158, 0.008, 22), whiteMat, 0, 0.048, 0);
  add(silencerMesh, new THREE.CircleGeometry(0.0058, 16), boreVoidMat, 0, 0.073, 0, -Math.PI / 2, 0, 0);

  const setSilencerVisible = (visible: boolean) => {
    silencerMesh.visible = visible;
  };

  cachedData = {
    group: root,
    gunMesh,
    silencerMesh,
    texture: slideMap,
    setSilencerVisible,
  };
  return cachedData;
}

export function getCachedUspsCyrexParts(): UspsCyrexData | null {
  return cachedData || (typeof document !== 'undefined' ? buildHdUspsCyrexData(8) : null);
}

export function loadUspsCyrexParts(maxAnisotropy = 8): Promise<UspsCyrexData> {
  return Promise.resolve(buildHdUspsCyrexData(maxAnisotropy));
}
