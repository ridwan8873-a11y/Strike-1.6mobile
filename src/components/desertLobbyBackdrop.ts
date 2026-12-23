import * as THREE from 'three';
import type { TeamId } from '../types/game';

export interface DesertLobbyBackdrop {
  group: THREE.Group;
  accentFlagMat: THREE.MeshStandardMaterial;
  dustPoints: THREE.Points;
  dustGeo: THREE.BufferGeometry;
  update: (elapsedSec: number) => void;
  setTeamAccent: (team: TeamId) => void;
  dispose: () => void;
}

function setupTex(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.max(1, maxAniso);
  return tex;
}

function createDesertSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1e5fa8');
  grad.addColorStop(0.24, '#4b92cf');
  grad.addColorStop(0.46, '#96c9e8');
  grad.addColorStop(0.58, '#f0d8b0');
  grad.addColorStop(0.68, '#e3bf88');
  grad.addColorStop(1.0, '#b58d58');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Warm sun glow in upper-left background (behind right flank / casting dramatic warm shadows)
  const sunX = w * 0.64;
  const sunY = h * 0.36;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 175);
  halo.addColorStop(0.0, 'rgba(255, 252, 232, 0.98)');
  halo.addColorStop(0.12, 'rgba(255, 236, 178, 0.78)');
  halo.addColorStop(0.38, 'rgba(255, 214, 140, 0.28)');
  halo.addColorStop(1.0, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Soft wispy high desert clouds
  for (let i = 0; i < 26; i++) {
    const cx = ((i * 157 + 40) % w);
    const cy = h * (0.14 + ((i * 37) % 30) * 0.011);
    const rw = 65 + (i % 5) * 32;
    const rh = 11 + (i % 4) * 5;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
    cg.addColorStop(0, 'rgba(255, 248, 232, 0.36)');
    cg.addColorStop(0.55, 'rgba(255, 239, 212, 0.14)');
    cg.addColorStop(1, 'rgba(255, 239, 212, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, rh / rw);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rw, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Horizon haze shimmer
  const haze = ctx.createLinearGradient(0, h * 0.48, 0, h * 0.64);
  haze.addColorStop(0, 'rgba(246, 224, 184, 0)');
  haze.addColorStop(0.6, 'rgba(242, 212, 162, 0.38)');
  haze.addColorStop(1, 'rgba(220, 180, 124, 0.68)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, h * 0.48, w, h * 0.16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function createSandstonePBR(maxAniso: number, repeatX = 2, repeatY = 2) {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = '#d7b483';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(132,132,132)';
  bCtx.fillRect(0, 0, size, size);

  // Subtle horizontal ashlar block courses
  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const shade = ((r * 13 + c * 7) & 3) * 5 - 8;
      ctx.fillStyle = `rgb(${215 + shade}, ${179 + shade}, ${130 + shade})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      bCtx.fillStyle = `rgb(${135 + shade}, ${135 + shade}, ${135 + shade})`;
      bCtx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
    }
    ctx.fillStyle = 'rgba(130, 96, 60, 0.34)';
    ctx.fillRect(0, y, size, 3);
    bCtx.fillStyle = 'rgb(88,88,88)';
    bCtx.fillRect(0, y, size, 3);
  }

  // Sun-baked stucco plaster grain & warm dust weathering near base
  for (let i = 0; i < 6500; i++) {
    const px = (i * 73) % size;
    const py = (i * 137) % size;
    const alpha = (i % 7) * 0.015 + 0.02;
    ctx.fillStyle = i % 3 === 0 ? `rgba(255,244,220,${alpha})` : `rgba(128,92,52,${alpha})`;
    ctx.fillRect(px, py, 2 + (i % 3), 2);
    bCtx.fillStyle = i % 2 === 0 ? 'rgb(158,158,158)' : 'rgb(106,106,106)';
    bCtx.fillRect(px, py, 2, 2);
  }

  const baseDust = ctx.createLinearGradient(0, size * 0.72, 0, size);
  baseDust.addColorStop(0, 'rgba(186,144,92,0)');
  baseDust.addColorStop(1, 'rgba(166,124,72,0.38)');
  ctx.fillStyle = baseDust;
  ctx.fillRect(0, size * 0.72, size, size * 0.28);

  return {
    map: setupTex(cColor, maxAniso, true, repeatX, repeatY),
    bumpMap: setupTex(cBump, maxAniso, false, repeatX, repeatY),
  };
}

function createDesertCourtyardPBR(maxAniso: number) {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = '#cca777';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(122,122,122)';
  bCtx.fillRect(0, 0, size, size);

  // Flagstone desert paving with windblown sand seams
  const grid = 4;
  const tile = size / grid;
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const shade = ((r * 19 + c * 11) % 16) - 8;
      ctx.fillStyle = `rgb(${205 + shade}, ${169 + shade}, ${122 + shade})`;
      ctx.fillRect(c * tile + 4, r * tile + 4, tile - 8, tile - 8);
      bCtx.fillStyle = `rgb(${144 + shade}, ${144 + shade}, ${144 + shade})`;
      bCtx.fillRect(c * tile + 4, r * tile + 4, tile - 8, tile - 8);
    }
  }

  for (let i = 0; i < 8000; i++) {
    const px = (i * 97) % size;
    const py = (i * 193) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(248, 228, 192, 0.12)' : 'rgba(138, 102, 58, 0.12)';
    ctx.fillRect(px, py, 3, 2);
    bCtx.fillStyle = i % 2 === 0 ? 'rgb(154,154,154)' : 'rgb(96,96,96)';
    bCtx.fillRect(px, py, 2, 2);
  }

  return {
    map: setupTex(cColor, maxAniso, true, 12, 12),
    bumpMap: setupTex(cBump, maxAniso, false, 12, 12),
  };
}

function createWoodCrateXTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9a6d3e';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(255,232,195,0.08)' : 'rgba(42,24,10,0.12)';
    ctx.fillRect(0, y, size, 30);
    ctx.fillStyle = '#5c3c1d';
    ctx.fillRect(0, y, size, 3);
  }

  // Outer timber frame & diagonal X brace
  ctx.strokeStyle = '#6c4723';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, size - 22, size - 22);

  ctx.strokeStyle = '#7b522a';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(22, 22);
  ctx.lineTo(size - 22, size - 22);
  ctx.moveTo(size - 22, 22);
  ctx.lineTo(22, size - 22);
  ctx.stroke();

  // Tactical stencil
  ctx.fillStyle = 'rgba(25, 22, 18, 0.72)';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('STRIKE-1', 78, 134);

  return setupTex(canvas, maxAniso, true, 1, 1);
}

function createPalmFrondTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Central stem
  ctx.strokeStyle = '#5d6b2d';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(w / 2, h);
  ctx.lineTo(w / 2, 10);
  ctx.stroke();

  // Leaflets fanning outward along both sides
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    const y = h - 18 - t * (h - 32);
    const spread = Math.sin(t * Math.PI) * 56 + 6;
    const droop = 18 + (1 - t) * 16;
    ctx.fillStyle = i % 3 === 0 ? '#5f7d32' : i % 2 === 0 ? '#4d6b26' : '#3d581c';

    // Left blade
    ctx.beginPath();
    ctx.moveTo(w / 2, y);
    ctx.quadraticCurveTo(w / 2 - spread * 0.6, y - 6, w / 2 - spread, y + droop);
    ctx.quadraticCurveTo(w / 2 - spread * 0.5, y + 6, w / 2, y + 7);
    ctx.fill();

    // Right blade
    ctx.beginPath();
    ctx.moveTo(w / 2, y);
    ctx.quadraticCurveTo(w / 2 + spread * 0.6, y - 6, w / 2 + spread, y + droop);
    ctx.quadraticCurveTo(w / 2 + spread * 0.5, y + 6, w / 2, y + 7);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function createGoldenDustTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 240, 198, 0.9)');
  grad.addColorStop(0.5, 'rgba(244, 210, 145, 0.45)');
  grad.addColorStop(1, 'rgba(244, 210, 145, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildDesertLobbyBackdrop(
  team: TeamId,
  maxAniso: number
): DesertLobbyBackdrop {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  // 1. Warm Mediterranean Desert Sky Dome
  const skyTex = trackTex(createDesertSkyTexture());
  const skyGeo = trackGeo(new THREE.SphereGeometry(48, 32, 20));
  const skyMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
    })
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // 2. Courtyard Ground & Surrounding Sand Dunes
  const groundPBR = createDesertCourtyardPBR(maxAniso);
  trackTex(groundPBR.map);
  trackTex(groundPBR.bumpMap);

  const groundGeo = trackGeo(new THREE.CircleGeometry(46, 48));
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: groundPBR.map,
      bumpMap: groundPBR.bumpMap,
      bumpScale: 0.03,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.14;
  ground.receiveShadow = true;
  group.add(ground);

  // Shared PBR Materials
  const sandstone = createSandstonePBR(maxAniso, 2, 2);
  const sandstoneTall = createSandstonePBR(maxAniso, 2, 3);
  trackTex(sandstone.map);
  trackTex(sandstone.bumpMap);
  trackTex(sandstoneTall.map);
  trackTex(sandstoneTall.bumpMap);

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sandstone.map,
      bumpMap: sandstone.bumpMap,
      bumpScale: 0.035,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const towerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sandstoneTall.map,
      bumpMap: sandstoneTall.bumpMap,
      bumpScale: 0.04,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2935c,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const domeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdba94b,
      roughness: 0.56,
      metalness: 0.16,
    })
  );
  const darkArchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2c20,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const woodDoorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6e4a2b,
      roughness: 0.85,
      metalness: 0.04,
    })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x374151,
      roughness: 0.45,
      metalness: 0.68,
    })
  );
  const canopyGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc87d3b,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const canopyOliveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6d7448,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const crateTex = trackTex(createWoodCrateXTexture(maxAniso));
  const crateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: crateTex,
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  const barrelOliveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b5c3b, roughness: 0.55, metalness: 0.35 })
  );
  const barrelRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa63429, roughness: 0.52, metalness: 0.38 })
  );
  const sandbagMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb99d72, roughness: 0.96, metalness: 0.0 })
  );
  const barrierMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8d8476, roughness: 0.9, metalness: 0.04 })
  );
  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe9a91b, roughness: 0.65, metalness: 0.1 })
  );
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7b5636, roughness: 0.95, metalness: 0.0 })
  );
  const frondTex = trackTex(createPalmFrondTexture());
  const frondMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: frondTex,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
    })
  );
  const accentFlagMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: team === 'CT' ? 0x19bceb : 0xffc928,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  // Reusable box helper
  const addBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    ry = 0,
    parent: THREE.Object3D = group,
    castShadow = true
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Helper: Crenelated Mediterranean Parapet
  const addParapet = (
    parent: THREE.Object3D,
    w: number,
    d: number,
    topY: number
  ) => {
    addBox(w + 0.3, 0.26, d + 0.3, trimMat, 0, topY, 0, 0, parent);
    const merlonCount = Math.max(2, Math.floor(w / 1.15));
    for (let i = 0; i < merlonCount; i++) {
      const mx = -w * 0.44 + (i / Math.max(1, merlonCount - 1)) * (w * 0.88);
      addBox(0.56, 0.45, 0.28, trimMat, mx, topY + 0.34, d * 0.46, 0, parent);
      addBox(0.56, 0.45, 0.28, trimMat, mx, topY + 0.34, -d * 0.46, 0, parent);
    }
  };

  // Helper: Composite Mediterranean Sandstone Building
  const addBuilding = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry: number,
    withAwning = false,
    awningMat: THREE.Material = canopyGoldMat
  ) => {
    const b = new THREE.Group();
    b.position.set(x, -0.14, z);
    b.rotation.y = ry;
    group.add(b);

    addBox(w, h, d, wallMat, 0, h / 2, 0, 0, b);
    addBox(w + 0.2, 0.24, d + 0.2, trimMat, 0, h * 0.56, 0, 0, b);
    addParapet(b, w, d, h + 0.1);

    // Recessed arched ground doorway
    addBox(1.55, 2.35, 0.18, darkArchMat, 0, 1.18, d / 2 + 0.02, 0, b, false);
    addBox(1.28, 2.15, 0.22, woodDoorMat, 0, 1.08, d / 2 + 0.03, 0, b, false);
    const archTop = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.77, 0.77, 0.2, 16, 1, false, 0, Math.PI)),
      darkArchMat
    );
    archTop.rotation.set(0, Math.PI / 2, Math.PI / 2);
    archTop.position.set(0, 2.32, d / 2 + 0.02);
    b.add(archTop);

    // Upper shuttered windows
    const winPositions = w >= 6 ? [-1.85, 0, 1.85] : [-1.1, 1.1];
    winPositions.forEach((wx) => {
      addBox(0.86, 1.15, 0.16, darkArchMat, wx, h * 0.74, d / 2 + 0.02, 0, b, false);
      addBox(1.04, 0.14, 0.24, trimMat, wx, h * 0.74 - 0.62, d / 2 + 0.06, 0, b, false);
      addBox(0.18, 1.06, 0.12, woodDoorMat, wx - 0.5, h * 0.74, d / 2 + 0.08, 0, b, false);
      addBox(0.18, 1.06, 0.12, woodDoorMat, wx + 0.5, h * 0.74, d / 2 + 0.08, 0, b, false);
    });

    if (withAwning) {
      const awMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w * 0.72, 2.4)), awningMat);
      awMesh.position.set(0, 2.95, d / 2 + 1.12);
      awMesh.rotation.x = -Math.PI / 2 + 0.28;
      awMesh.castShadow = true;
      b.add(awMesh);
      [-w * 0.34, w * 0.34].forEach((px) => {
        const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 8)), steelMat);
        pole.position.set(px, 1.4, d / 2 + 2.2);
        b.add(pole);
      });
    }
  };

  // Helper: Watchtower with optional golden dome & comms antenna
  const addWatchtower = (
    x: number,
    z: number,
    w: number,
    h: number,
    withDome: boolean,
    withAntenna: boolean
  ) => {
    const t = new THREE.Group();
    t.position.set(x, -0.14, z);
    group.add(t);

    addBox(w, h, w, towerMat, 0, h / 2, 0, 0, t);
    addBox(w + 0.26, 0.28, w + 0.26, trimMat, 0, h * 0.65, 0, 0, t);
    addParapet(t, w, w, h + 0.12);

    // Narrow tactical window slits on all four faces
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((ang) => {
      const slit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 1.15, 0.16)), darkArchMat);
      slit.position.set(Math.sin(ang) * (w / 2 + 0.02), h * 0.8, Math.cos(ang) * (w / 2 + 0.02));
      slit.rotation.y = ang;
      t.add(slit);
    });

    if (withDome) {
      const drum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(w * 0.36, w * 0.38, 0.8, 16)), trimMat);
      drum.position.y = h + 0.55;
      t.add(drum);
      const dome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(w * 0.36, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
        domeMat
      );
      dome.position.y = h + 0.92;
      dome.castShadow = true;
      t.add(dome);
      const finial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.06, 0.95, 8)), steelMat);
      finial.position.y = h + 0.92 + w * 0.36 + 0.42;
      t.add(finial);
    }

    if (withAntenna) {
      const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.09, 4.4, 8)), steelMat);
      mast.position.set(w * 0.2, h + 2.2, -w * 0.15);
      t.add(mast);
      const dish = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.38)),
        trimMat
      );
      dish.position.set(w * 0.2 - 0.1, h + 2.8, -w * 0.15 + 0.22);
      dish.rotation.x = Math.PI * 0.65;
      t.add(dish);
    }
  };

  // 3. Courtyard Architecture (360° framed perimeter leaving center horizon open behind operative)
  addWatchtower(-8.6, -12.6, 3.7, 9.6, true, false);
  addWatchtower(8.8, -12.2, 3.5, 8.8, false, true);

  // Connecting low archway fortress wall behind operative
  addBox(13.6, 4.6, 1.4, wallMat, 0, 2.16, -13.2, 0);
  addBox(14.0, 0.28, 1.7, trimMat, 0, 4.5, -13.2, 0);
  for (let i = -5; i <= 5; i++) {
    addBox(0.65, 0.48, 0.32, trimMat, i * 1.18, 4.86, -12.55, 0);
  }
  // Open-feeling recessed sunlit arch behind center podium
  addBox(3.8, 3.55, 1.5, darkArchMat, 0, 1.63, -13.2, 0, group, false);
  const rearArch = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.9, 1.9, 1.52, 20, 1, false, 0, Math.PI)),
    darkArchMat
  );
  rearArch.rotation.set(0, Math.PI / 2, Math.PI / 2);
  rearArch.position.set(0, 3.38, -13.2);
  group.add(rearArch);

  // Left & Right Mediterranean Flanking Buildings
  addBuilding(-11.4, -4.6, 7.6, 5.4, 4.6, Math.PI * 0.36, true, canopyGoldMat);
  addBuilding(11.6, -4.4, 7.8, 5.8, 4.6, -Math.PI * 0.35, true, canopyOliveMat);
  addBuilding(-11.2, 6.2, 6.4, 4.8, 4.4, Math.PI * 0.56, false);
  addBuilding(11.2, 6.4, 6.8, 5.1, 4.5, -Math.PI * 0.56, false);
  addBuilding(0, 14.5, 9.2, 4.4, 4.2, Math.PI, true, canopyGoldMat);

  // Distant Desert Mesas / Dunes Ring
  const mesaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc99c68, roughness: 0.96, metalness: 0.0 })
  );
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const dist = 29 + (i % 3) * 4.5;
    const radius = 5.5 + (i % 4) * 2.2;
    const mh = 3.2 + (i % 5) * 1.45;
    const mesa = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 0.52, radius, mh, 7)),
      mesaMat
    );
    mesa.position.set(Math.cos(ang) * dist, mh * 0.42 - 0.14, Math.sin(ang) * dist);
    mesa.rotation.y = i * 0.7;
    group.add(mesa);
  }

  // 4. Composite Date Palm Trees with Wind Sway
  const palmCrowns: { node: THREE.Group; phase: number }[] = [];
  const addPalm = (x: number, z: number, height: number, leanX: number, leanZ: number, phase: number) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(x, -0.14, z);
    group.add(pGroup);

    const segs = 7;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const segH = height / segs;
      const rBot = 0.24 - t * 0.08;
      const rTop = 0.22 - t * 0.085;
      const seg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 9)), trunkMat);
      cx += leanX * (t * 0.22);
      cz += leanZ * (t * 0.22);
      seg.position.set(cx, cy + segH * 0.5, cz);
      seg.rotation.z = -leanX * 0.12 * t;
      seg.rotation.x = leanZ * 0.12 * t;
      seg.castShadow = true;
      pGroup.add(seg);
      cy += segH * 0.96;
    }

    const crown = new THREE.Group();
    crown.position.set(cx, cy, cz);
    pGroup.add(crown);

    const frondCount = 11;
    for (let f = 0; f < frondCount; f++) {
      const fAng = (f / frondCount) * Math.PI * 2 + phase * 0.4;
      const pitch = 0.78 + (f % 3) * 0.26;
      const fPivot = new THREE.Group();
      fPivot.rotation.y = fAng;
      const fGeo = trackGeo(new THREE.PlaneGeometry(1.18, 2.75, 1, 4));
      const posAttr = fGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let v = 0; v < posAttr.count; v++) {
        const ly = posAttr.getY(v);
        const norm = (ly + 1.375) / 2.75;
        posAttr.setZ(v, -Math.pow(norm, 1.8) * 0.92);
      }
      fGeo.computeVertexNormals();
      const fMesh = new THREE.Mesh(fGeo, frondMat);
      fMesh.position.set(0, 1.2, 0.2);
      fMesh.rotation.x = pitch;
      fMesh.castShadow = true;
      fPivot.add(fMesh);
      crown.add(fPivot);
    }
    palmCrowns.push({ node: crown, phase });
  };

  addPalm(-5.6, -8.8, 6.6, 0.45, 0.22, 0.2);
  addPalm(5.9, -9.2, 7.2, -0.4, 0.25, 1.4);
  addPalm(-7.8, 1.8, 6.0, 0.35, -0.2, 2.6);
  addPalm(8.2, 2.2, 6.5, -0.35, -0.15, 3.8);
  addPalm(-4.8, 10.6, 6.1, 0.25, -0.3, 4.9);
  addPalm(5.2, 10.8, 6.8, -0.3, -0.25, 0.9);

  // 5. Grounded Military Props around Courtyard Perimeter (never crowding podium!)
  const addCrateStack = (x: number, z: number, ry: number, tall: boolean) => {
    addBox(1.05, 1.05, 1.05, crateMat, x, 0.38, z, ry);
    addBox(0.92, 0.92, 0.92, crateMat, x + 0.98, 0.32, z + 0.16, ry - 0.18);
    if (tall) {
      addBox(0.86, 0.86, 0.86, crateMat, x + 0.38, 1.32, z + 0.08, ry + 0.24);
    }
  };
  addCrateStack(-4.8, -4.2, 0.35, true);
  addCrateStack(4.6, -5.2, -0.42, true);
  addCrateStack(-5.8, 4.8, 0.72, false);
  addCrateStack(5.4, 4.6, -0.6, false);

  // Fuel & Supply Barrels
  const addBarrel = (x: number, z: number, mat: THREE.Material) => {
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.96, 16)), mat);
    barrel.position.set(x, 0.34, z);
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    group.add(barrel);
    [-0.18, 0.18].forEach((ry) => {
      const rib = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.325, 0.02, 6, 16)), mat);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(x, 0.34 + ry, z);
      group.add(rib);
    });
  };
  addBarrel(-3.55, -5.6, barrelRedMat);
  addBarrel(-4.2, -5.95, barrelOliveMat);
  addBarrel(3.75, -3.9, barrelOliveMat);
  addBarrel(4.35, -3.45, barrelRedMat);
  addBarrel(6.3, -1.6, barrelOliveMat);

  // Concrete Jersey Barriers with Yellow Hazard Trim
  const addBarrier = (x: number, z: number, ry: number) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(x, -0.14, z);
    bGroup.rotation.y = ry;
    group.add(bGroup);
    addBox(2.2, 0.85, 0.48, barrierMat, 0, 0.425, 0, 0, bGroup);
    addBox(2.22, 0.14, 0.5, hazardMat, 0, 0.76, 0, 0, bGroup, false);
  };
  addBarrier(-6.1, -1.2, 0.65);
  addBarrier(6.2, -0.8, -0.58);

  // Sandbag Defensive Stack
  const addSandbagWall = (x: number, z: number, ry: number) => {
    const sGroup = new THREE.Group();
    sGroup.position.set(x, -0.14, z);
    sGroup.rotation.y = ry;
    group.add(sGroup);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const bag = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.16, 0.42, 4, 8)), sandbagMat);
        bag.rotation.z = Math.PI / 2;
        bag.position.set((col - 1) * 0.58 + (row % 2) * 0.16, 0.14 + row * 0.22, 0);
        bag.castShadow = true;
        bag.receiveShadow = true;
        sGroup.add(bag);
      }
    }
  };
  addSandbagWall(-3.2, -7.8, 0.25);
  addSandbagWall(3.2, -7.9, -0.25);

  // 6. Animated Waving Tactical Flags
  const flags: { geo: THREE.PlaneGeometry; basePos: Float32Array; phase: number }[] = [];
  const addFlagpole = (x: number, z: number, h: number, mat: THREE.Material, phase: number) => {
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.065, h, 8)), steelMat);
    pole.position.set(x, h / 2 - 0.14, z);
    pole.castShadow = true;
    group.add(pole);

    const fGeo = trackGeo(new THREE.PlaneGeometry(1.75, 0.92, 10, 4));
    const fMesh = new THREE.Mesh(fGeo, mat);
    fMesh.position.set(x + 0.88, h - 0.65, z);
    fMesh.castShadow = true;
    group.add(fMesh);
    flags.push({
      geo: fGeo,
      basePos: new Float32Array((fGeo.getAttribute('position') as THREE.BufferAttribute).array),
      phase,
    });
  };
  addFlagpole(-5.1, -11.4, 8.2, accentFlagMat, 0.0);
  addFlagpole(5.1, -11.4, 8.6, accentFlagMat, 1.8);

  // 7. Distant Circling Birds High in Warm Desert Sky
  const birdMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x3b2f24, side: THREE.DoubleSide })
  );
  const birds: { node: THREE.Group; radius: number; height: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const bird = new THREE.Group();
    const lw = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.45, 0.14)), birdMat);
    lw.position.x = -0.22;
    lw.rotation.z = 0.25;
    const rw = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.45, 0.14)), birdMat);
    rw.position.x = 0.22;
    rw.rotation.z = -0.25;
    bird.add(lw, rw);
    group.add(bird);
    birds.push({
      node: bird,
      radius: 13 + i * 2.2,
      height: 8.5 + (i % 3) * 1.4,
      speed: 0.16 + i * 0.025,
      phase: i * 1.35,
    });
  }

  // 8. Drifting Golden Desert Dust Motes
  const dustCount = 140;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.sin(i * 12.7) * 0.5) * 14;
    dustPositions[i * 3 + 1] = 0.1 + ((i * 0.37) % 3.6);
    dustPositions[i * 3 + 2] = (Math.cos(i * 19.3) * 0.5) * 12 - 1.5;
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustTex = trackTex(createGoldenDustTexture());
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      map: dustTex,
      size: 0.14,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      color: 0xffefc4,
    })
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  const dustAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;

  const update = (elapsedSec: number) => {
    // Gentle palm wind sway
    for (const p of palmCrowns) {
      p.node.rotation.z = Math.sin(elapsedSec * 0.95 + p.phase) * 0.045;
      p.node.rotation.x = Math.cos(elapsedSec * 0.72 + p.phase) * 0.03;
    }

    // Waving tactical flags
    for (const f of flags) {
      const attr = f.geo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const bx = f.basePos[i];
        const by = f.basePos[i + 1];
        const distFromPole = Math.max(0, bx + 0.875);
        arr[i + 2] = Math.sin(distFromPole * 3.8 - elapsedSec * 4.2 + f.phase + by * 0.7) * (distFromPole * 0.11);
      }
      attr.needsUpdate = true;
    }

    // Circling desert birds
    for (const b of birds) {
      const a = elapsedSec * b.speed + b.phase;
      b.node.position.set(
        Math.cos(a) * b.radius,
        b.height + Math.sin(elapsedSec * 0.8 + b.phase) * 0.35,
        Math.sin(a) * b.radius - 6
      );
      b.node.rotation.y = -a;
      const flap = Math.sin(elapsedSec * 5.2 + b.phase * 2) * 0.32;
      b.node.children[0].rotation.z = 0.15 + flap;
      b.node.children[1].rotation.z = -0.15 - flap;
    }

    // Drifting golden desert dust
    const dArr = dustAttr.array as Float32Array;
    for (let i = 0; i < dArr.length; i += 3) {
      dArr[i] += 0.0045;
      dArr[i + 1] += Math.sin(elapsedSec * 0.9 + i) * 0.0012;
      if (dArr[i] > 7.5) dArr[i] = -7.5;
    }
    dustAttr.needsUpdate = true;
  };

  const setTeamAccent = (nextTeam: TeamId) => {
    accentFlagMat.color.setHex(nextTeam === 'CT' ? 0x19bceb : 0xffc928);
  };

  return {
    group,
    accentFlagMat,
    dustPoints,
    dustGeo,
    update,
    setTeamAccent,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
