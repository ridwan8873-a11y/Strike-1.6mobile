import * as THREE from 'three';
import type { UtilityWeaponId, WeaponId, WeaponSkin } from '../types/game';
import {
  createGunmetalTextures,
  createSkinPBRTextures,
  createSoftParticleTexture,
} from './proceduralTextures';
import {
  getCachedM4a1Cs16Parts,
  loadM4a1Cs16Parts,
  type M4a1Cs16Parts,
} from './m4a1Cs16Asset';
import {
  getCachedAk47Cs16Parts,
  loadAk47Cs16Parts,
  type Ak47Cs16Parts,
} from './ak47Cs16Asset';
import {
  getCachedDeagleCs16Parts,
  loadDeagleCs16Parts,
  type DeagleCs16Data,
} from './deagleCs16Asset';
import {
  getCachedUspsCyrexParts,
  loadUspsCyrexParts,
  type UspsCyrexData,
} from './uspsAsset';
import { buildViewmodelHands, type ViewmodelHands } from './weaponHands';

export interface BuiltWeaponModel {
  group: THREE.Group;
  muzzleFlash: THREE.Mesh;
  updateEffect?: (elapsedSec: number) => void;
  updateReload?: (progress: number) => void;
  setSilencerVisible?: (visible: boolean) => void;
  onReady?: (cb: () => void) => void;
  dispose: () => void;
}

/**
 * Helper: Extrudes a 2D side-profile Shape where:
 *   x = forward toward muzzle (-Z world)
 *   y = height (+Y world)
 * Centered symmetrically across X=0.
 */
function makeProfileGeo(
  pts: [number, number][],
  thickness: number,
  bevelSize = 0.0018,
  bevelSegments = 2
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
    bevelSegments,
    curveSegments: 10,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeLatheZ(
  profile: [number, number][],
  segments = 18
): THREE.LatheGeometry {
  const vecs = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0004, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeTube(
  points: [number, number, number][],
  radius: number,
  tubularSegments = 14,
  radialSegments = 8
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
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
  darkSteelMat: THREE.Material,
  brightSteelMat: THREE.Material
) {
  if (id === 'hegrenade') {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b4834,
      roughness: 0.56,
      metalness: 0.35,
      clearcoat: 0.14,
    });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xcab038, roughness: 0.45, metalness: 0.45 });
    materials.push(bodyMat, bandMat);

    // True M67 fragmentation grenade (lathed stamped steel sphere + neck fuze + curved spoon + safety pin)
    const hull = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -0.044),
        new THREE.Vector2(0.022, -0.04),
        new THREE.Vector2(0.036, -0.024),
        new THREE.Vector2(0.04, -0.002),
        new THREE.Vector2(0.038, 0.02),
        new THREE.Vector2(0.028, 0.036),
        new THREE.Vector2(0.014, 0.042),
        new THREE.Vector2(0.014, 0.06),
        new THREE.Vector2(0.001, 0.062),
      ],
      20
    );
    addPart(hull, bodyMat, 0, -0.004, -0.02);
    addPart(new THREE.CylinderGeometry(0.0405, 0.0405, 0.009, 20), bandMat, 0, 0.008, -0.02);
    addPart(new THREE.CylinderGeometry(0.015, 0.017, 0.018, 14), darkSteelMat, 0, 0.056, -0.02);
    addPart(
      makeTube(
        [
          [0.006, 0.064, -0.02],
          [0.028, 0.054, -0.02],
          [0.044, 0.016, -0.02],
          [0.04, -0.024, -0.02],
        ],
        0.0042,
        12,
        6
      ),
      darkSteelMat,
      0,
      0,
      0
    );
    addPart(new THREE.TorusGeometry(0.013, 0.0022, 8, 16), brightSteelMat, -0.022, 0.055, -0.02);
  } else if (id === 'flashbang') {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x475569,
      roughness: 0.34,
      metalness: 0.8,
      clearcoat: 0.22,
    });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x2b6cb0, roughness: 0.42, metalness: 0.4 });
    materials.push(bodyMat, stripeMat);

    // M84 hexagonal stun canister with recessed exhaust ports
    const stunProfile = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -0.064),
        new THREE.Vector2(0.027, -0.064),
        new THREE.Vector2(0.031, -0.058),
        new THREE.Vector2(0.031, 0.052),
        new THREE.Vector2(0.026, 0.062),
        new THREE.Vector2(0.014, 0.066),
        new THREE.Vector2(0.014, 0.082),
        new THREE.Vector2(0.001, 0.084),
      ],
      18
    );
    addPart(stunProfile, bodyMat, 0, -0.004, -0.02);
    addPart(new THREE.CylinderGeometry(0.0315, 0.0315, 0.016, 18), stripeMat, 0, 0.014, -0.02);
    addPart(new THREE.CylinderGeometry(0.0315, 0.0315, 0.01, 18), darkSteelMat, 0, -0.032, -0.02);
    addPart(
      makeTube(
        [
          [0.008, 0.078, -0.02],
          [0.033, 0.068, -0.02],
          [0.037, 0.01, -0.02],
          [0.035, -0.04, -0.02],
        ],
        0.0042,
        12,
        6
      ),
      darkSteelMat,
      0,
      0,
      0
    );
    addPart(new THREE.TorusGeometry(0.013, 0.0022, 8, 16), brightSteelMat, -0.021, 0.072, -0.02);
  } else if (id === 'smoke') {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x38433b,
      roughness: 0.48,
      metalness: 0.56,
      clearcoat: 0.16,
    });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x4d7c55, roughness: 0.48, metalness: 0.25 });
    materials.push(bodyMat, stripeMat);

    const smokeCan = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -0.068),
        new THREE.Vector2(0.033, -0.068),
        new THREE.Vector2(0.036, -0.06),
        new THREE.Vector2(0.036, 0.056),
        new THREE.Vector2(0.031, 0.066),
        new THREE.Vector2(0.015, 0.07),
        new THREE.Vector2(0.015, 0.086),
        new THREE.Vector2(0.001, 0.088),
      ],
      18
    );
    addPart(smokeCan, bodyMat, 0, -0.004, -0.02);
    addPart(new THREE.CylinderGeometry(0.0365, 0.0365, 0.022, 18), stripeMat, 0, 0.02, -0.02);
    addPart(new THREE.CylinderGeometry(0.0365, 0.0365, 0.012, 18), stripeMat, 0, -0.036, -0.02);
    addPart(
      makeTube(
        [
          [0.008, 0.082, -0.02],
          [0.036, 0.072, -0.02],
          [0.042, 0.014, -0.02],
          [0.04, -0.04, -0.02],
        ],
        0.0042,
        12,
        6
      ),
      darkSteelMat,
      0,
      0,
      0
    );
    addPart(new THREE.TorusGeometry(0.013, 0.0022, 8, 16), brightSteelMat, -0.022, 0.074, -0.02);
  } else if (id === 'incendiary') {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b424c,
      roughness: 0.42,
      metalness: 0.65,
      clearcoat: 0.2,
    });
    const thermalBandMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      emissive: 0x9a3412,
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.25,
    });
    materials.push(bodyMat, thermalBandMat);

    const incCan = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -0.068),
        new THREE.Vector2(0.031, -0.068),
        new THREE.Vector2(0.034, -0.06),
        new THREE.Vector2(0.034, 0.056),
        new THREE.Vector2(0.029, 0.066),
        new THREE.Vector2(0.014, 0.07),
        new THREE.Vector2(0.014, 0.086),
        new THREE.Vector2(0.001, 0.088),
      ],
      18
    );
    addPart(incCan, bodyMat, 0, -0.004, -0.02);
    addPart(new THREE.CylinderGeometry(0.0346, 0.0346, 0.024, 18), thermalBandMat, 0, 0.016, -0.02);
    addPart(new THREE.CylinderGeometry(0.0346, 0.0346, 0.012, 18), thermalBandMat, 0, -0.036, -0.02);
    addPart(
      makeTube(
        [
          [0.008, 0.082, -0.02],
          [0.034, 0.072, -0.02],
          [0.04, 0.014, -0.02],
          [0.038, -0.04, -0.02],
        ],
        0.0042,
        12,
        6
      ),
      darkSteelMat,
      0,
      0,
      0
    );
    addPart(new THREE.TorusGeometry(0.013, 0.0022, 8, 16), brightSteelMat, -0.021, 0.074, -0.02);
  } else if (id === 'decoy') {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x334155,
      roughness: 0.36,
      metalness: 0.72,
      clearcoat: 0.25,
    });
    const pulseMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    materials.push(bodyMat, pulseMat);

    const decCan = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -0.062),
        new THREE.Vector2(0.025, -0.062),
        new THREE.Vector2(0.029, -0.055),
        new THREE.Vector2(0.029, 0.05),
        new THREE.Vector2(0.024, 0.059),
        new THREE.Vector2(0.013, 0.064),
        new THREE.Vector2(0.013, 0.08),
        new THREE.Vector2(0.001, 0.082),
      ],
      18
    );
    addPart(decCan, bodyMat, 0, -0.004, -0.02);
    addPart(new THREE.CylinderGeometry(0.0295, 0.0295, 0.014, 18), pulseMat, 0, 0.014, -0.02);
    addPart(
      makeTube(
        [
          [0.007, 0.076, -0.02],
          [0.031, 0.066, -0.02],
          [0.035, 0.01, -0.02],
          [0.033, -0.038, -0.02],
        ],
        0.004,
        12,
        6
      ),
      darkSteelMat,
      0,
      0,
      0
    );
    addPart(new THREE.TorusGeometry(0.012, 0.002, 8, 16), brightSteelMat, -0.02, 0.07, -0.02);
  } else {
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x713f12,
      roughness: 0.08,
      metalness: 0.04,
      transmission: 0.45,
      thickness: 0.035,
      ior: 1.52,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    });
    const fuelMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.1 });
    const wickMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf97316,
      emissiveIntensity: 1.4,
      roughness: 0.85,
    });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xfdba74 });
    materials.push(glassMat, fuelMat, wickMat, flameMat);

    const bottleProfile = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -0.082),
        new THREE.Vector2(0.035, -0.082),
        new THREE.Vector2(0.038, -0.072),
        new THREE.Vector2(0.038, 0.014),
        new THREE.Vector2(0.033, 0.036),
        new THREE.Vector2(0.016, 0.062),
        new THREE.Vector2(0.014, 0.098),
        new THREE.Vector2(0.017, 0.103),
      ],
      18
    );
    addPart(bottleProfile, glassMat, 0, -0.005, -0.02, 0.14, 0, 0);
    addPart(new THREE.CylinderGeometry(0.032, 0.034, 0.066, 16), fuelMat, 0, -0.042, -0.025, 0.14, 0, 0);
    addPart(
      makeTube(
        [
          [0, 0.082, -0.006],
          [0.004, 0.114, 0.002],
          [0.016, 0.136, 0.012],
        ],
        0.01,
        10,
        8
      ),
      wickMat,
      0,
      0,
      0
    );
    addPart(new THREE.SphereGeometry(0.016, 10, 8), flameMat, 0.016, 0.142, 0.013);
  }
}

export function buildWeaponModel(
  weaponId: WeaponId,
  skin: WeaponSkin,
  maxAnisotropy = 4,
  options?: { viewmodelTeam?: 'CT' | 'T' | string }
): BuiltWeaponModel {
  const group = new THREE.Group();
  const magGroup = new THREE.Group();
  const boltGroup = new THREE.Group();
  group.add(magGroup, boltGroup);

  let viewmodelHands: ViewmodelHands | null = null;
  if (options?.viewmodelTeam) {
    viewmodelHands = buildViewmodelHands(weaponId, options.viewmodelTeam as any);
    group.add(viewmodelHands.group);
  }

  let disposed = false;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const skinPBR = createSkinPBRTextures(skin, maxAnisotropy);
  textures.push(skinPBR.map, skinPBR.bumpMap, skinPBR.roughnessMap);

  const parkerized = createGunmetalTextures('parkerized', maxAnisotropy);
  const brushed = createGunmetalTextures('brushed_steel', maxAnisotropy);
  const walnut = createGunmetalTextures('walnut_wood', maxAnisotropy);
  const knurledGrip = createGunmetalTextures('polymer_grip', maxAnisotropy);
  [parkerized, brushed, walnut, knurledGrip].forEach((set) => {
    textures.push(set.map, set.bumpMap, set.roughnessMap);
  });

  const isInfernoCore = skin.pattern === 'inferno_core';

  const skinMat = new THREE.MeshPhysicalMaterial({
    map: skinPBR.map,
    bumpMap: skinPBR.bumpMap,
    bumpScale: 0.0022,
    roughnessMap: skinPBR.roughnessMap,
    metalness: skin.metalness,
    roughness: skin.roughness,
    clearcoat: skin.metalness > 0.55 ? 0.35 : 0.14,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.25,
    ...(isInfernoCore
      ? {
          emissive: new THREE.Color(0xf97316),
          emissiveMap: skinPBR.map,
          emissiveIntensity: 1.0,
        }
      : {}),
  });

  const darkSteelMat = new THREE.MeshPhysicalMaterial({
    map: parkerized.map,
    bumpMap: parkerized.bumpMap,
    bumpScale: 0.0018,
    roughnessMap: parkerized.roughnessMap,
    color: 0x22262b,
    metalness: 0.88,
    roughness: 0.34,
    clearcoat: 0.14,
    envMapIntensity: 1.25,
  });

  const brightSteelMat = new THREE.MeshPhysicalMaterial({
    map: brushed.map,
    bumpMap: brushed.bumpMap,
    bumpScale: 0.0016,
    roughnessMap: brushed.roughnessMap,
    color: 0x9aa4b2,
    metalness: 0.94,
    roughness: 0.24,
    clearcoat: 0.22,
    envMapIntensity: 1.35,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    map: knurledGrip.map,
    bumpMap: knurledGrip.bumpMap,
    bumpScale: 0.004,
    roughnessMap: knurledGrip.roughnessMap,
    color: 0x1b1f24,
    metalness: 0.06,
    roughness: 0.86,
  });

  const isDefaultSkin = skin.id === 'default' || skin.pattern === 'classic';
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    ...(weaponId === 'ak47' && isDefaultSkin
      ? {
          map: walnut.map,
          bumpMap: walnut.bumpMap,
          bumpScale: 0.003,
          roughnessMap: walnut.roughnessMap,
          color: 0x8b4a22,
          metalness: 0.04,
          roughness: 0.54,
          clearcoat: 0.24,
        }
      : {
          color: new THREE.Color(skin.secondaryColor),
          bumpMap: knurledGrip.bumpMap,
          bumpScale: 0.002,
          metalness: Math.max(0.1, skin.metalness - 0.18),
          roughness: Math.min(0.84, skin.roughness + 0.22),
          clearcoat: 0.1,
        }),
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(skin.accentColor),
    bumpMap: brushed.bumpMap,
    bumpScale: 0.0014,
    metalness: 0.78,
    roughness: 0.28,
    clearcoat: 0.26,
    envMapIntensity: 1.28,
  });

  const glassOpticMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c4a6e,
    metalness: 0.18,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.96,
    envMapIntensity: 2.1,
  });

  const redDotMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const boreVoidMat = new THREE.MeshBasicMaterial({ color: 0x050608 });

  materials.push(
    skinMat,
    darkSteelMat,
    brightSteelMat,
    gripMat,
    secondaryMat,
    accentMat,
    glassOpticMat,
    redDotMat,
    boreVoidMat
  );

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

  let flashZ = -0.74;
  let flashY = 0.018;

  let readyCallbacks: (() => void)[] = [];
  let isModelReady =
    weaponId !== 'ak47' &&
    weaponId !== 'm4a1' &&
    weaponId !== 'm4a4' &&
    weaponId !== 'deagle' &&
    weaponId !== 'usps';
  const m4SilencerMeshes: THREE.Mesh[] = [];
  let m4SilencerVisible = true;
  const uspsSilencerMeshes: THREE.Mesh[] = [];
  let uspsSilencerVisible = true;
  const markModelReady = () => {
    isModelReady = true;
    const cbs = readyCallbacks;
    readyCallbacks = [];
    cbs.forEach((cb) => cb());
  };

  if (weaponId === 'ak47') {
    // =========================================================================
    // AUTHENTIC CS 1.6 AK-47 (Exact GLB Geometry & Unmodified Original Textures)
    // =========================================================================
    const populateCs16Ak47 = (parts: Ak47Cs16Parts) => {
      if (disposed) return;

      const addExactPart = (
        key: keyof Ak47Cs16Parts,
        target: THREE.Group,
        customMat?: THREE.Material
      ) => {
        const part = parts[key];
        let mat: THREE.Material;
        if (customMat) {
          mat = customMat;
        } else {
          if (part.texture.anisotropy < maxAnisotropy) {
            part.texture.anisotropy = maxAnisotropy;
            part.texture.needsUpdate = true;
          }
          mat = new THREE.MeshStandardMaterial({
            map: part.texture,
            roughness: 0.5,
            metalness: 0.0,
            side: THREE.DoubleSide,
            envMapIntensity: 0.45,
          });
          materials.push(mat);
        }
        const mesh = new THREE.Mesh(part.geometry, mat);
        mesh.castShadow = false;
        target.add(mesh);
      };

      if (isDefaultSkin) {
        addExactPart('wood', group);
        addExactPart('lower_body', group);
        addExactPart('forearm', group);
        addExactPart('barrel', group);
        addExactPart('upper_body', group);
        addExactPart('reticle', group);
        addExactPart('handle', group);
        addExactPart('magazine', magGroup);
      } else {
        const skinDouble = skinMat.clone();
        skinDouble.side = THREE.DoubleSide;
        const secDouble = secondaryMat.clone();
        secDouble.side = THREE.DoubleSide;
        const darkDouble = darkSteelMat.clone();
        darkDouble.side = THREE.DoubleSide;
        const gripDouble = gripMat.clone();
        gripDouble.side = THREE.DoubleSide;
        const accDouble = accentMat.clone();
        accDouble.side = THREE.DoubleSide;
        materials.push(skinDouble, secDouble, darkDouble, gripDouble, accDouble);

        addExactPart('wood', group, secDouble);
        addExactPart('lower_body', group, skinDouble);
        addExactPart('forearm', group, secDouble);
        addExactPart('barrel', group, darkDouble);
        addExactPart('upper_body', group, skinDouble);
        addExactPart('reticle', group, darkDouble);
        addExactPart('handle', group, gripDouble);
        addExactPart('magazine', magGroup, accDouble);
      }

      markModelReady();
    };

    const cachedAk = getCachedAk47Cs16Parts();
    if (cachedAk) {
      populateCs16Ak47(cachedAk);
    } else {
      void loadAk47Cs16Parts(maxAnisotropy).then(populateCs16Ak47).catch((err) => {
        console.error('Failed to load CS 1.6 AK-47 model:', err);
      });
    }

    flashZ = -0.705;
    flashY = 0.012;
  } else if (weaponId === 'm4a1' || weaponId === 'm4a4') {
    // =========================================================================
    // AUTHENTIC CS 1.6 M4A1 / M4A4 (Exact GLB Geometry & Original Textures)
    // =========================================================================
    const showSilencerPart = weaponId === 'm4a1';
    const populateCs16M4a1 = (parts: M4a1Cs16Parts) => {
      if (disposed) return;

      const addExactPart = (
        key: keyof M4a1Cs16Parts,
        target: THREE.Group,
        customMat?: THREE.Material
      ) => {
        const part = parts[key];
        let mat: THREE.Material;
        if (customMat) {
          mat = customMat;
        } else {
          if (part.texture.anisotropy < maxAnisotropy) {
            part.texture.anisotropy = maxAnisotropy;
            part.texture.needsUpdate = true;
          }
          mat = new THREE.MeshStandardMaterial({
            map: part.texture,
            roughness: 0.5,
            metalness: 0.0,
            side: THREE.DoubleSide,
            envMapIntensity: 0.45,
          });
          materials.push(mat);
        }
        const mesh = new THREE.Mesh(part.geometry, mat);
        mesh.castShadow = false;
        if (key === 'silencer') {
          mesh.visible = m4SilencerVisible;
          m4SilencerMeshes.push(mesh);
        }
        target.add(mesh);
      };

      if (isDefaultSkin || weaponId === 'm4a4') {
        addExactPart('handle', group);
        addExactPart('barrel', group);
        addExactPart('receiver', group);
        addExactPart('magazine', magGroup);
        addExactPart('buttstock', group);
        if (showSilencerPart) {
          addExactPart('silencer', group);
        }
      } else {
        const skinDouble = skinMat.clone();
        skinDouble.side = THREE.DoubleSide;
        const secDouble = secondaryMat.clone();
        secDouble.side = THREE.DoubleSide;
        const darkDouble = darkSteelMat.clone();
        darkDouble.side = THREE.DoubleSide;
        const accDouble = accentMat.clone();
        accDouble.side = THREE.DoubleSide;
        materials.push(skinDouble, secDouble, darkDouble, accDouble);

        addExactPart('handle', group, secDouble);
        addExactPart('barrel', group, darkDouble);
        addExactPart('receiver', group, skinDouble);
        addExactPart('magazine', magGroup, accDouble);
        addExactPart('buttstock', group, secDouble);
        if (showSilencerPart) {
          addExactPart('silencer', group, darkDouble);
        }
      }

      markModelReady();
    };

    const cachedM4 = getCachedM4a1Cs16Parts();
    if (cachedM4) {
      populateCs16M4a1(cachedM4);
    } else {
      void loadM4a1Cs16Parts(maxAnisotropy).then(populateCs16M4a1).catch((err) => {
        console.error('Failed to load CS 1.6 M4A1 model:', err);
      });
    }

    flashZ = showSilencerPart ? -0.71 : -0.58;
    flashY = 0.011;
  } else if (weaponId === 'awp') {
    // =========================================================================
    // TRUE-TO-LIFE ACCURACY INTERNATIONAL L96A1 / AWP (.338 LAPUA SNIPER)
    // =========================================================================
    // 1. Iconic Slim Polymer Thumbhole Chassis (36mm wide, clean thumbhole aperture)
    addPart(
      makeProfileGeo(
        [
          [-0.4, -0.095],
          [-0.275, -0.036],
          [-0.205, -0.036],
          [-0.165, -0.112],
          [-0.122, -0.112],
          [-0.088, -0.034],
          [0.32, -0.032],
          [0.34, 0.014],
          [-0.235, 0.018],
          [-0.4, 0.016],
        ],
        0.034,
        0.0024
      ),
      skinMat,
      0,
      0,
      0
    );
    // Adjustable rubberized cheek rest on twin steel posts + thick recoil buttpad
    addPart(new THREE.BoxGeometry(0.036, 0.024, 0.125), gripMat, 0, 0.032, 0.305);
    addPart(new THREE.BoxGeometry(0.042, 0.118, 0.018), gripMat, 0, -0.038, 0.405);

    // 2. Machined flat-bottom steel receiver action + 20-MOA Picatinny rail
    addPart(new THREE.BoxGeometry(0.034, 0.032, 0.25), darkSteelMat, 0, 0.022, -0.045);
    addPart(new THREE.CylinderGeometry(0.017, 0.017, 0.25, 16), darkSteelMat, 0, 0.024, -0.045, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.02, 0.009, 0.22), darkSteelMat, 0, 0.044, -0.045);

    // 3. Free-floated heavy tapered match barrel + authentic AI Dual-Chamber Slotted Muzzle Brake
    addPart(
      makeLatheZ(
        [
          [0.0135, 0.08],
          [0.012, 0.35],
          [0.0105, 0.785],
          [0.013, 0.79],
        ],
        18
      ),
      darkSteelMat,
      0,
      0.024,
      0
    );
    // Rectangular dual-chamber slotted AI muzzle brake with side ports + bore
    addPart(new THREE.BoxGeometry(0.028, 0.026, 0.072), darkSteelMat, 0, 0.024, -0.825);
    [-0.806, -0.836].forEach((pz) => {
      addPart(new THREE.BoxGeometry(0.03, 0.013, 0.014), boreVoidMat, 0, 0.024, pz);
    });
    addPart(new THREE.CircleGeometry(0.0065, 10), boreVoidMat, 0, 0.024, -0.862, 0, Math.PI, 0);

    // 4. Folded Twin Steel Bipod Legs + Rubber Feet tucked under forend
    [-0.021, 0.021].forEach((bx) => {
      addPart(new THREE.CylinderGeometry(0.0055, 0.0055, 0.185, 8), darkSteelMat, bx, -0.026, -0.27, Math.PI / 2 + 0.08);
      addPart(new THREE.CylinderGeometry(0.009, 0.007, 0.022, 8), gripMat, bx, -0.034, -0.175, Math.PI / 2 + 0.08);
    });

    // 5. Authentic Schmidt & Bender 3-12x50 PM II Riflescope (Slim 30mm tube + flared 50mm objective bell)
    addPart(
      makeLatheZ(
        [
          [0.02, -0.115],
          [0.021, -0.055],
          [0.0145, -0.028],
          [0.0145, 0.11],
          [0.026, 0.175],
          [0.027, 0.255],
          [0.023, 0.258],
        ],
        20
      ),
      darkSteelMat,
      0,
      0.082,
      0
    );
    // Double heavy tactical scope rings + Elevation, Windage & Parallax Turrets
    [-0.055, 0.045].forEach((sz) => {
      addPart(new THREE.CylinderGeometry(0.0185, 0.0185, 0.018, 16), accentMat, 0, 0.082, sz, Math.PI / 2);
      addPart(new THREE.BoxGeometry(0.02, 0.028, 0.02), accentMat, 0, 0.06, sz);
    });
    addPart(new THREE.CylinderGeometry(0.01, 0.01, 0.014, 12), accentMat, 0, 0.102, -0.005);
    addPart(new THREE.CylinderGeometry(0.0085, 0.0085, 0.014, 12), accentMat, 0.02, 0.082, -0.005, 0, 0, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 12), accentMat, -0.019, 0.082, -0.005, 0, 0, Math.PI / 2);
    // Coated front & rear sapphire scope lenses
    addPart(new THREE.CircleGeometry(0.024, 18), glassOpticMat, 0, 0.082, -0.259, 0, Math.PI, 0);
    addPart(new THREE.CircleGeometry(0.017, 16), glassOpticMat, 0, 0.082, 0.116);

    // 6. Straight 10-rd .338 Lapua Box Magazine
    addMagPart(new THREE.BoxGeometry(0.025, 0.072, 0.082), darkSteelMat, 0, -0.065, -0.115);
    addMagPart(new THREE.BoxGeometry(0.029, 0.01, 0.086), brightSteelMat, 0, -0.102, -0.115);

    // 7. Fluted Steel Bolt + Swept 60° Tactical Bolt Handle + Teardrop Knob
    addBoltPart(new THREE.CylinderGeometry(0.0095, 0.0095, 0.125, 14), brightSteelMat, 0, 0.024, 0.03, Math.PI / 2);
    addBoltPart(
      makeTube(
        [
          [0.008, 0.024, 0.04],
          [0.036, 0.02, 0.044],
          [0.048, 0.006, 0.048],
        ],
        0.0048,
        8,
        6
      ),
      brightSteelMat,
      0,
      0,
      0
    );
    addBoltPart(new THREE.SphereGeometry(0.0105, 12, 10), gripMat, 0.05, 0.004, 0.048);

    flashZ = -0.88;
    flashY = 0.024;
  } else if (weaponId === 'deagle') {
    // =========================================================================
    // EXACT CSS DESERT EAGLE (Exact GLB Model & Original Texture)
    // =========================================================================
    const deaglePivotGroup = boltGroup;
    const populateDeagleCs = (data: DeagleCs16Data) => {
      if (disposed) return;
      const clone = data.group.clone(true);
      deaglePivotGroup.add(clone);
      markModelReady();
    };

    const cachedDeagle = getCachedDeagleCs16Parts();
    if (cachedDeagle) {
      populateDeagleCs(cachedDeagle);
    } else {
      void loadDeagleCs16Parts(maxAnisotropy).then(populateDeagleCs).catch((err) => {
        console.error('Failed to load CSS Desert Eagle model:', err);
      });
    }

    // Realistic .50 AE steel magazine (shown ONLY during reload so idle Deagle stays 100% pure)
    const magBodyMat = new THREE.MeshStandardMaterial({
      color: 0x3b424d,
      metalness: 0.88,
      roughness: 0.28,
    });
    const brassRoundMat = new THREE.MeshStandardMaterial({
      color: 0xd9a83e,
      metalness: 0.88,
      roughness: 0.22,
    });
    const copperTipMat = new THREE.MeshStandardMaterial({
      color: 0xb86432,
      metalness: 0.8,
      roughness: 0.3,
    });
    materials.push(magBodyMat, brassRoundMat, copperTipMat);

    // Tilted at -0.31 rad to match the exact Desert Eagle grip angle
    const deagleMagPivot = new THREE.Group();
    deagleMagPivot.position.set(0, -0.072, 0.039);
    deagleMagPivot.rotation.set(-0.31, 0, 0);
    magGroup.add(deagleMagPivot);

    const magBodyMesh = addTo(
      deagleMagPivot,
      new THREE.BoxGeometry(0.017, 0.088, 0.036),
      magBodyMat,
      0,
      0,
      0
    );
    void magBodyMesh;
    // Extended tactical basepad
    addTo(
      deagleMagPivot,
      new THREE.BoxGeometry(0.022, 0.013, 0.043),
      gripMat,
      0,
      -0.048,
      0.002
    );
    // Brass .50 AE top cartridge + copper hollow-point nose (revealed on fresh mag insert)
    const freshRoundGroup = new THREE.Group();
    freshRoundGroup.position.set(0, 0.047, -0.002);
    deagleMagPivot.add(freshRoundGroup);
    addTo(
      freshRoundGroup,
      new THREE.CylinderGeometry(0.0052, 0.0052, 0.022, 10),
      brassRoundMat,
      0,
      0,
      0.002,
      Math.PI / 2,
      0,
      0
    );
    addTo(
      freshRoundGroup,
      new THREE.ConeGeometry(0.0049, 0.012, 10),
      copperTipMat,
      0,
      0,
      -0.015,
      -Math.PI / 2,
      0,
      0
    );
    magGroup.visible = false;
    (magGroup as THREE.Group & { userData: { freshRoundGroup?: THREE.Group } }).userData.freshRoundGroup =
      freshRoundGroup;

    flashZ = -0.21;
    flashY = 0.030;
  } else if (weaponId === 'c4') {
    const c4PackMat = new THREE.MeshStandardMaterial({
      map: knurledGrip.map,
      bumpMap: knurledGrip.bumpMap,
      bumpScale: 0.0035,
      color: 0x454d36,
      roughness: 0.76,
    });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.5, metalness: 0.15 });
    const lcdMat = new THREE.MeshStandardMaterial({
      color: 0x061410,
      emissive: 0x10b981,
      emissiveIntensity: 0.55,
      roughness: 0.15,
    });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const wireRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45 });
    const wireYellowMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.45 });
    materials.push(c4PackMat, tapeMat, lcdMat, ledMat, wireRedMat, wireYellowMat);

    addPart(new THREE.BoxGeometry(0.16, 0.064, 0.215), c4PackMat, 0, 0, 0, -0.45, 0, 0);
    addPart(new THREE.BoxGeometry(0.166, 0.068, 0.02), tapeMat, 0, 0.01, -0.055, -0.45, 0, 0);
    addPart(new THREE.BoxGeometry(0.166, 0.068, 0.02), tapeMat, 0, -0.01, 0.055, -0.45, 0, 0);
    addPart(new THREE.BoxGeometry(0.115, 0.02, 0.105), darkSteelMat, 0, 0.034, -0.018, -0.45, 0, 0);
    addPart(new THREE.BoxGeometry(0.082, 0.008, 0.032), lcdMat, 0, 0.043, -0.048, -0.45, 0, 0);
    addPart(new THREE.BoxGeometry(0.082, 0.01, 0.052), gripMat, 0, 0.039, 0.016, -0.45, 0, 0);
    addPart(new THREE.SphereGeometry(0.007, 10, 10), ledMat, 0.045, 0.046, -0.05);
    addPart(
      makeTube(
        [
          [-0.054, 0.028, -0.036],
          [-0.08, 0.054, -0.008],
          [-0.066, 0.036, 0.04],
          [-0.024, 0.026, 0.038],
        ],
        0.004,
        14,
        6
      ),
      wireRedMat,
      0,
      0,
      0
    );
    addPart(
      makeTube(
        [
          [0.054, 0.024, -0.018],
          [0.076, 0.05, 0.008],
          [0.06, 0.032, 0.05],
        ],
        0.0038,
        12,
        6
      ),
      wireYellowMat,
      0,
      0,
      0
    );
  } else if (
    weaponId === 'hegrenade' ||
    weaponId === 'flashbang' ||
    weaponId === 'smoke' ||
    weaponId === 'molotov' ||
    weaponId === 'incendiary' ||
    weaponId === 'decoy'
  ) {
    buildGrenadeGeometryParts(weaponId, addPart, materials, darkSteelMat, brightSteelMat);
  } else if (weaponId === 'zeus') {
    const taserYellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.42,
      metalness: 0.12,
    });
    const arcGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    materials.push(taserYellowMat, arcGlowMat);

    // Compact Polymer Stun Pistol Housing
    addPart(new THREE.BoxGeometry(0.034, 0.044, 0.165), gripMat, 0, 0.02, -0.065);
    addPart(new THREE.BoxGeometry(0.036, 0.014, 0.125), taserYellowMat, 0, 0.039, -0.062);
    // Ergonomic Grip + Safety Switch + Trigger
    addPart(
      makeProfileGeo(
        [
          [-0.034, -0.002],
          [0.014, -0.002],
          [-0.008, -0.102],
          [-0.056, -0.102],
        ],
        0.028,
        0.002
      ),
      gripMat,
      0,
      0,
      0
    );
    addPart(new THREE.BoxGeometry(0.005, 0.016, 0.006), taserYellowMat, 0, -0.018, -0.025, 0.25);
    // Front Cartridge & Dual Electrodes + Plasma Glow
    addPart(new THREE.BoxGeometry(0.032, 0.036, 0.036), taserYellowMat, 0, 0.02, -0.162);
    addPart(new THREE.CylinderGeometry(0.003, 0.003, 0.024, 8), brightSteelMat, -0.008, 0.028, -0.188, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.003, 0.003, 0.024, 8), brightSteelMat, 0.008, 0.014, -0.188, Math.PI / 2);
    addPart(new THREE.SphereGeometry(0.005, 8, 8), arcGlowMat, 0, 0.021, -0.194);
    flashZ = -0.21;
    flashY = 0.021;
  } else if (weaponId === 'usps') {
    // =========================================================================
    // EXACT USP-S CYREX (Exact GLB Model, Unmodified Texture, Detachable Silencer)
    // =========================================================================
    const uspsPivotGroup = boltGroup;
    const populateUspsCyrex = (data: UspsCyrexData) => {
      if (disposed) return;
      const clone = data.group.clone(true);
      clone.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.name === 'usps_cyrex_silencer') {
          mesh.visible = uspsSilencerVisible;
          uspsSilencerMeshes.push(mesh);
        }
      });
      uspsPivotGroup.add(clone);
      markModelReady();
    };

    const cachedUsps = getCachedUspsCyrexParts();
    if (cachedUsps) {
      populateUspsCyrex(cachedUsps);
    } else {
      void loadUspsCyrexParts(maxAnisotropy).then(populateUspsCyrex).catch((err) => {
        console.error('Failed to load USP-S Cyrex model:', err);
      });
    }

    // Realistic .45 ACP steel magazine (shown ONLY during reload so idle USP-S stays 100% pure)
    const uspMagMat = new THREE.MeshStandardMaterial({
      color: 0x2d323b,
      metalness: 0.86,
      roughness: 0.3,
    });
    const uspBrassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a83e,
      metalness: 0.88,
      roughness: 0.22,
    });
    const uspCopperMat = new THREE.MeshStandardMaterial({
      color: 0xb86432,
      metalness: 0.8,
      roughness: 0.3,
    });
    materials.push(uspMagMat, uspBrassMat, uspCopperMat);

    const uspMagPivot = new THREE.Group();
    uspMagPivot.position.set(0, -0.068, 0.016);
    uspMagPivot.rotation.set(-0.24, 0, 0);
    magGroup.add(uspMagPivot);

    addTo(uspMagPivot, new THREE.BoxGeometry(0.016, 0.084, 0.032), uspMagMat, 0, 0, 0);
    addTo(uspMagPivot, new THREE.BoxGeometry(0.021, 0.011, 0.038), gripMat, 0, -0.045, 0.002);

    const freshRoundGroup = new THREE.Group();
    freshRoundGroup.position.set(0, 0.045, -0.002);
    uspMagPivot.add(freshRoundGroup);
    addTo(freshRoundGroup, new THREE.CylinderGeometry(0.0046, 0.0046, 0.019, 10), uspBrassMat, 0, 0, 0.002, Math.PI / 2, 0, 0);
    addTo(freshRoundGroup, new THREE.ConeGeometry(0.0044, 0.01, 10), uspCopperMat, 0, 0, -0.012, -Math.PI / 2, 0, 0);

    magGroup.visible = false;
    (magGroup as THREE.Group & { userData: { freshRoundGroup?: THREE.Group } }).userData.freshRoundGroup =
      freshRoundGroup;

    flashZ = uspsSilencerVisible ? -0.33 : -0.175;
    flashY = 0.026;
  } else if (
    weaponId === 'glock18' ||
    weaponId === 'p250' ||
    weaponId === 'dual_berettas' ||
    weaponId === 'fiveseven' ||
    weaponId === 'tec9' ||
    weaponId === 'cz75' ||
    weaponId === 'r8'
  ) {
    if (weaponId === 'dual_berettas') {
      // Twin Beretta 92FS Pistols (Left & Right Hand View!)
      [-0.22, 0].forEach((ox) => {
        // Frame & Open Slide
        addPart(new THREE.BoxGeometry(0.026, 0.022, 0.19), darkSteelMat, ox, 0.005, -0.075);
        addBoltPart(new THREE.BoxGeometry(0.028, 0.024, 0.185), skinMat, ox, 0.026, -0.075);
        addPart(new THREE.CylinderGeometry(0.007, 0.007, 0.21, 12), brightSteelMat, ox, 0.028, -0.095, Math.PI / 2);
        // Grip
        addPart(
          makeProfileGeo(
            [
              [-0.028, -0.005],
              [0.015, -0.005],
              [-0.006, -0.098],
              [-0.048, -0.098],
            ],
            0.024,
            0.002
          ),
          gripMat,
          ox,
          0,
          0
        );
        addMagPart(new THREE.BoxGeometry(0.018, 0.078, 0.032), brightSteelMat, ox, -0.056, 0.012, -0.22);
        addBoltPart(new THREE.BoxGeometry(0.004, 0.008, 0.01), brightSteelMat, ox, 0.042, -0.155);
      });
      flashZ = -0.21;
      flashY = 0.028;
    } else if (weaponId === 'r8') {
      // Heavy Brushed-Steel R8 Revolver + Fluted 8-Shot Cylinder + Walnut Grip
      const woodGripMat = new THREE.MeshStandardMaterial({ color: 0x5c341a, roughness: 0.56, metalness: 0.06 });
      materials.push(woodGripMat);

      addPart(new THREE.BoxGeometry(0.024, 0.036, 0.12), skinMat, 0, 0.018, -0.025);
      // Heavy ventilated-rib barrel
      addPart(new THREE.BoxGeometry(0.022, 0.032, 0.175), skinMat, 0, 0.032, -0.165);
      addPart(new THREE.BoxGeometry(0.016, 0.008, 0.16), darkSteelMat, 0, 0.05, -0.16);
      addPart(new THREE.CircleGeometry(0.0055, 10), boreVoidMat, 0, 0.035, -0.254, 0, Math.PI, 0);
      // Swinging 8-shot cylinder
      addMagPart(new THREE.CylinderGeometry(0.022, 0.022, 0.048, 14), brightSteelMat, 0, 0.024, -0.055, Math.PI / 2);
      // Exposed hammer + trigger guard + contoured wood grip
      addBoltPart(new THREE.BoxGeometry(0.006, 0.016, 0.018), darkSteelMat, 0, 0.038, 0.035, -0.45);
      addPart(
        makeProfileGeo(
          [
            [-0.022, -0.002],
            [0.012, -0.002],
            [-0.018, -0.105],
            [-0.055, -0.095],
          ],
          0.024,
          0.0025
        ),
        woodGripMat,
        0,
        0,
        0
      );
      addPart(new THREE.TorusGeometry(0.014, 0.0028, 8, 14), darkSteelMat, 0, -0.015, -0.035);
      flashZ = -0.27;
      flashY = 0.035;
    } else if (weaponId === 'tec9') {
      // Tec-9 Tubular Upper + Perforated Barrel Shroud + Forward Stick Mag
      addPart(new THREE.CylinderGeometry(0.018, 0.018, 0.19, 14), skinMat, 0, 0.024, -0.045, Math.PI / 2);
      addPart(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 14), darkSteelMat, 0, 0.024, -0.195, Math.PI / 2);
      addPart(new THREE.BoxGeometry(0.026, 0.022, 0.165), gripMat, 0, 0.004, -0.055);
      addPart(new THREE.CircleGeometry(0.005, 10), boreVoidMat, 0, 0.024, -0.266, 0, Math.PI, 0);
      // Forward 18-rd magazine ahead of trigger
      addMagPart(new THREE.BoxGeometry(0.02, 0.135, 0.032), darkSteelMat, 0, -0.072, -0.105, -0.08);
      addPart(
        makeProfileGeo(
          [
            [-0.026, -0.006],
            [0.018, -0.006],
            [0.0, -0.102],
            [-0.046, -0.102],
          ],
          0.026,
          0.002
        ),
        gripMat,
        0,
        0,
        0
      );
      addBoltPart(new THREE.CylinderGeometry(0.004, 0.004, 0.022, 8), brightSteelMat, -0.02, 0.026, -0.02, 0, 0, Math.PI / 2);
      flashZ = -0.28;
      flashY = 0.024;
    } else {
      // Glock-18 / P250 / Five-SeveN / CZ75-Auto
      const hasFrontSpareMag = weaponId === 'cz75';
      const slideLen = weaponId === 'fiveseven' ? 0.21 : 0.19;
      addPart(new THREE.BoxGeometry(0.027, 0.022, slideLen), gripMat, 0, 0.004, -0.072);
      addBoltPart(new THREE.BoxGeometry(0.028, 0.025, slideLen + 0.006), skinMat, 0, 0.027, -0.074);
      // Tall tactical sights
      addBoltPart(new THREE.BoxGeometry(0.018, 0.008, 0.008), darkSteelMat, 0, 0.042, 0.012);
      addBoltPart(new THREE.BoxGeometry(0.004, 0.008, 0.008), brightSteelMat, 0, 0.042, -0.158);
      // Grip + Trigger Guard
      addPart(
        makeProfileGeo(
          [
            [-0.028, -0.005],
            [0.016, -0.005],
            [-0.006, -0.106],
            [-0.052, -0.106],
          ],
          0.026,
          0.002
        ),
        gripMat,
        0,
        0,
        0
      );
      addPart(
        makeTube(
          [
            [0, -0.006, -0.01],
            [0, -0.032, -0.022],
            [0, -0.032, -0.058],
            [0, -0.006, -0.062],
          ],
          0.0028,
          8,
          6
        ),
        gripMat,
        0,
        0,
        0
      );
      addMagPart(new THREE.BoxGeometry(0.019, 0.09, 0.034), darkSteelMat, 0, -0.064, 0.012, -0.22);
      if (hasFrontSpareMag) {
        addMagPart(new THREE.BoxGeometry(0.018, 0.085, 0.028), accentMat, 0, -0.05, -0.132, 0.14);
      }
      addPart(new THREE.CircleGeometry(0.0048, 10), boreVoidMat, 0, 0.027, -0.174, 0, Math.PI, 0);
      flashZ = -0.19;
      flashY = 0.027;
    }
  } else if (
    weaponId === 'ump45' ||
    weaponId === 'mp9' ||
    weaponId === 'mac10' ||
    weaponId === 'ppbizon' ||
    weaponId === 'mp7' ||
    weaponId === 'mp5sd' ||
    weaponId === 'p90'
  ) {
    if (weaponId === 'p90') {
      // FN P90 Bullpup + Top Horizontal 50-rd Magazine + Reflex Bridge
      addPart(
        makeProfileGeo(
          [
            [-0.22, -0.038],
            [0.24, -0.032],
            [0.27, 0.012],
            [0.18, 0.036],
            [-0.22, 0.028],
          ],
          0.038,
          0.0025
        ),
        skinMat,
        0,
        0,
        0
      );
      // Top horizontal translucent-tint 50-rd magazine
      addMagPart(new THREE.BoxGeometry(0.032, 0.022, 0.24), accentMat, 0, 0.044, -0.06);
      // Elevated reflex sight bridge + red dot
      addPart(new THREE.BoxGeometry(0.024, 0.028, 0.075), darkSteelMat, 0, 0.068, -0.18);
      addPart(new THREE.BoxGeometry(0.018, 0.018, 0.003), glassOpticMat, 0, 0.072, -0.18);
      addPart(new THREE.SphereGeometry(0.0018, 6, 6), redDotMat, 0, 0.072, -0.178);
      // Compact front barrel + muzzle brake
      addPart(new THREE.CylinderGeometry(0.0095, 0.0095, 0.1, 12), darkSteelMat, 0, 0.01, -0.31, Math.PI / 2);
      addPart(new THREE.CircleGeometry(0.0055, 10), boreVoidMat, 0, 0.01, -0.361, 0, Math.PI, 0);
      addBoltPart(new THREE.BoxGeometry(0.016, 0.01, 0.022), brightSteelMat, 0.022, 0.022, -0.15);
      flashZ = -0.38;
      flashY = 0.01;
    } else if (weaponId === 'ppbizon') {
      // PP-Bizon: Compact AK Receiver + Helical 64-rd Under-Barrel Drum!
      addPart(new THREE.BoxGeometry(0.032, 0.046, 0.26), skinMat, 0, 0.004, -0.02);
      addPart(new THREE.BoxGeometry(0.028, 0.018, 0.22), darkSteelMat, 0, 0.028, -0.22);
      // Signature Helical Cylinder Drum Magazine
      addMagPart(new THREE.CylinderGeometry(0.027, 0.027, 0.25, 16), accentMat, 0, -0.024, -0.22, Math.PI / 2);
      addPart(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 12), darkSteelMat, 0, 0.012, -0.38, Math.PI / 2);
      addPart(new THREE.CircleGeometry(0.005, 10), boreVoidMat, 0, 0.012, -0.461, 0, Math.PI, 0);
      // Skeleton Stock + Grip
      addPart(new THREE.BoxGeometry(0.012, 0.012, 0.21), darkSteelMat, 0, 0.01, 0.2);
      addPart(new THREE.BoxGeometry(0.012, 0.075, 0.016), darkSteelMat, 0, -0.024, 0.305);
      addPart(new THREE.BoxGeometry(0.024, 0.088, 0.032), gripMat, 0, -0.054, 0.06, 0.25);
      addBoltPart(new THREE.BoxGeometry(0.012, 0.01, 0.04), brightSteelMat, 0.02, 0.018, -0.04);
      flashZ = -0.48;
      flashY = 0.012;
    } else if (weaponId === 'mp5sd') {
      // MP5-SD: Iconic Integral Ribbed Suppressor + Curved 30-rd Mag + HK Drum Sights
      addPart(new THREE.BoxGeometry(0.032, 0.048, 0.25), skinMat, 0, 0.004, -0.02);
      addPart(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 14), darkSteelMat, 0, 0.028, -0.14, Math.PI / 2);
      // Ribbed integral suppressor
      addPart(new THREE.CylinderGeometry(0.021, 0.021, 0.27, 18), gripMat, 0, 0.006, -0.29, Math.PI / 2);
      addPart(new THREE.CircleGeometry(0.0055, 10), boreVoidMat, 0, 0.006, -0.426, 0, Math.PI, 0);
      // Curved MP5 magazine
      addMagPart(
        makeProfileGeo(
          [
            [0.05, -0.02],
            [0.095, -0.02],
            [0.125, -0.175],
            [0.08, -0.185],
          ],
          0.022,
          0.0015
        ),
        darkSteelMat,
        0,
        0,
        0
      );
      addPart(new THREE.BoxGeometry(0.026, 0.088, 0.032), gripMat, 0, -0.052, 0.05, 0.25);
      addPart(new THREE.BoxGeometry(0.028, 0.055, 0.18), darkSteelMat, 0, 0.0, 0.19);
      addBoltPart(new THREE.CylinderGeometry(0.005, 0.005, 0.028, 8), brightSteelMat, -0.022, 0.028, -0.22, 0, 0, Math.PI / 2);
      flashZ = -0.44;
      flashY = 0.006;
    } else {
      // UMP-45 / MP9 / MAC-10 / MP7
      const isCompactGripMag = weaponId === 'mp9' || weaponId === 'mac10' || weaponId === 'mp7';
      const bodyLen = weaponId === 'ump45' ? 0.29 : weaponId === 'mac10' ? 0.18 : 0.23;
      addPart(new THREE.BoxGeometry(0.034, 0.054, bodyLen), skinMat, 0, 0.008, -0.05);
      addPart(new THREE.BoxGeometry(0.02, 0.008, bodyLen + 0.02), darkSteelMat, 0, 0.038, -0.05);
      // Barrel & muzzle
      const barrelLen = weaponId === 'ump45' ? 0.16 : 0.11;
      addPart(new THREE.CylinderGeometry(0.009, 0.009, barrelLen, 12), darkSteelMat, 0, 0.012, -0.05 - bodyLen * 0.5 - barrelLen * 0.5, Math.PI / 2);
      const muzzleZ = -0.05 - bodyLen * 0.5 - barrelLen;
      addPart(new THREE.CircleGeometry(0.005, 10), boreVoidMat, 0, 0.012, muzzleZ - 0.002, 0, Math.PI, 0);
      // Stock
      if (weaponId !== 'mac10') {
        addPart(new THREE.BoxGeometry(0.018, 0.052, 0.19), gripMat, 0, 0.002, 0.18);
      } else {
        addPart(new THREE.BoxGeometry(0.022, 0.012, 0.11), brightSteelMat, 0, 0.012, 0.09);
      }
      // Magazine + Grip
      if (isCompactGripMag) {
        addPart(new THREE.BoxGeometry(0.026, 0.09, 0.036), gripMat, 0, -0.052, -0.02, 0.15);
        addMagPart(new THREE.BoxGeometry(0.02, 0.12, 0.03), accentMat, 0, -0.1, -0.03, 0.15);
        if (weaponId === 'mp9' || weaponId === 'mp7') {
          addPart(new THREE.CylinderGeometry(0.011, 0.012, 0.065, 10), gripMat, 0, -0.048, -0.14);
        }
      } else {
        addPart(new THREE.BoxGeometry(0.026, 0.088, 0.034), gripMat, 0, -0.052, 0.04, 0.25);
        addMagPart(new THREE.BoxGeometry(0.022, 0.165, 0.032), darkSteelMat, 0, -0.095, -0.11, -0.1);
      }
      addBoltPart(new THREE.BoxGeometry(0.014, 0.01, 0.045), brightSteelMat, 0.018, 0.018, -0.06);
      flashZ = muzzleZ - 0.02;
      flashY = 0.012;
    }
  } else if (
    weaponId === 'nova' ||
    weaponId === 'mag7' ||
    weaponId === 'sawedoff' ||
    weaponId === 'xm1014'
  ) {
    // Shotguns (Nova, MAG-7, Sawed-Off, XM1014)
    const isWood = weaponId === 'sawedoff';
    const isMagFed = weaponId === 'mag7';
    const barrelLen = weaponId === 'sawedoff' ? 0.32 : weaponId === 'mag7' ? 0.28 : 0.46;
    const stockMat = isWood ? secondaryMat : gripMat;

    // Receiver
    addPart(new THREE.BoxGeometry(0.036, 0.054, 0.23), skinMat, 0, 0.008, -0.02);
    // Top barrel & under-barrel magazine tube
    addPart(new THREE.CylinderGeometry(0.0115, 0.0115, barrelLen, 14), darkSteelMat, 0, 0.02, -0.135 - barrelLen * 0.5, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.0105, 0.0105, barrelLen * 0.88, 14), darkSteelMat, 0, -0.004, -0.135 - barrelLen * 0.44, Math.PI / 2);
    addPart(new THREE.CircleGeometry(0.008, 10), boreVoidMat, 0, 0.02, -0.135 - barrelLen - 0.002, 0, Math.PI, 0);

    // Pump / Handguard (slides on boltGroup for pumps!)
    if (weaponId === 'xm1014') {
      addPart(new THREE.CylinderGeometry(0.021, 0.021, 0.22, 12), gripMat, 0, 0.006, -0.25, Math.PI / 2);
      addPart(new THREE.BoxGeometry(0.02, 0.008, 0.22), darkSteelMat, 0, 0.038, -0.04);
      addPart(new THREE.BoxGeometry(0.03, 0.088, 0.038), gripMat, 0, -0.045, 0.06, 0.25);
    } else if (isMagFed) {
      addBoltPart(new THREE.BoxGeometry(0.038, 0.038, 0.16), accentMat, 0, -0.006, -0.26);
      addPart(new THREE.BoxGeometry(0.028, 0.095, 0.044), gripMat, 0, -0.052, 0.02, 0.18);
      addMagPart(new THREE.BoxGeometry(0.022, 0.1, 0.038), darkSteelMat, 0, -0.082, 0.025, 0.18);
    } else {
      addBoltPart(new THREE.CylinderGeometry(0.021, 0.021, 0.19, 12), stockMat, 0, -0.004, -0.27, Math.PI / 2);
      addMagPart(new THREE.CylinderGeometry(0.008, 0.008, 0.055, 10), accentMat, 0, -0.032, -0.04, Math.PI / 2);
    }

    // Stock
    if (weaponId !== 'mag7') {
      addPart(
        makeProfileGeo(
          [
            [-0.32, isWood ? -0.11 : -0.075],
            [-0.12, -0.018],
            [-0.12, 0.022],
            [-0.32, isWood ? -0.045 : 0.004],
          ],
          0.03,
          0.0025
        ),
        stockMat,
        0,
        0,
        0
      );
    }
    flashZ = -0.15 - barrelLen;
    flashY = 0.02;
  } else if (weaponId === 'negev' || weaponId === 'm249') {
    // Squad Automatic LMGs (Negev & M249) + Box Mag + Brass Ammo Belt + Bipod
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a024, metalness: 0.85, roughness: 0.24 });
    materials.push(brassMat);

    // Chunky LMG Receiver + Top Feed Tray Cover
    addPart(new THREE.BoxGeometry(0.048, 0.074, 0.34), skinMat, 0, 0.012, -0.04);
    addPart(new THREE.BoxGeometry(0.044, 0.016, 0.22), darkSteelMat, 0, 0.056, -0.01);
    // Ventilated Heat Shield Barrel Shroud + Heavy Fluted Barrel + Carry Handle
    addPart(new THREE.BoxGeometry(0.042, 0.044, 0.26), darkSteelMat, 0, 0.012, -0.34);
    addPart(new THREE.CylinderGeometry(0.011, 0.012, 0.24, 14), darkSteelMat, 0, 0.018, -0.56, Math.PI / 2);
    addPart(new THREE.CircleGeometry(0.006, 10), boreVoidMat, 0, 0.018, -0.682, 0, Math.PI, 0);
    // Folded Twin Bipod Legs
    [-0.026, 0.026].forEach((bx) => {
      addPart(new THREE.CylinderGeometry(0.006, 0.006, 0.19, 8), darkSteelMat, bx, -0.028, -0.36, Math.PI / 2 + 0.08);
    });
    // Stock & Grip
    addPart(new THREE.BoxGeometry(0.036, 0.078, 0.22), gripMat, 0, -0.005, 0.23);
    addPart(new THREE.BoxGeometry(0.028, 0.095, 0.036), gripMat, 0, -0.06, 0.05, 0.25);
    // Massive 100/150-rd Ammo Box + Visible Brass Belt Feeding into Receiver!
    addMagPart(new THREE.BoxGeometry(0.092, 0.115, 0.125), accentMat, -0.03, -0.082, -0.095);
    for (let bi = 0; bi < 6; bi++) {
      addMagPart(
        new THREE.CylinderGeometry(0.0042, 0.0042, 0.032, 8),
        brassMat,
        -0.042 + bi * 0.004,
        -0.02 + bi * 0.009,
        -0.095,
        Math.PI / 2
      );
    }
    addBoltPart(new THREE.CylinderGeometry(0.006, 0.006, 0.036, 8), brightSteelMat, 0.032, 0.024, -0.05, 0, 0, Math.PI / 2);
    flashZ = -0.7;
    flashY = 0.018;
  } else if (
    weaponId === 'ssg08' ||
    weaponId === 'scar20' ||
    weaponId === 'g3sg1' ||
    weaponId === 'aug' ||
    weaponId === 'sg553' ||
    weaponId === 'famas' ||
    weaponId === 'galil'
  ) {
    // New Rifles & Scoped Snipers
    const hasOptic = weaponId === 'ssg08' || weaponId === 'scar20' || weaponId === 'g3sg1' || weaponId === 'aug' || weaponId === 'sg553';
    const isLongSniper = weaponId === 'ssg08' || weaponId === 'scar20' || weaponId === 'g3sg1';
    const isBullpup = weaponId === 'famas' || weaponId === 'aug';

    // Receiver
    addPart(new THREE.BoxGeometry(0.034, 0.052, isBullpup ? 0.44 : 0.29), skinMat, 0, 0.006, isBullpup ? 0.02 : -0.02);
    // Handguard & Barrel
    const handLen = isLongSniper ? 0.28 : 0.21;
    addPart(new THREE.BoxGeometry(0.036, 0.038, handLen), secondaryMat, 0, 0.01, -0.25);
    const barLen = isLongSniper ? 0.42 : 0.25;
    const barZ = -0.25 - handLen * 0.5 - barLen * 0.5;
    addPart(new THREE.CylinderGeometry(0.01, 0.011, barLen, 14), darkSteelMat, 0, 0.014, barZ, Math.PI / 2);
    const muzZ = -0.25 - handLen * 0.5 - barLen;
    addPart(new THREE.CylinderGeometry(0.013, 0.013, 0.036, 12), darkSteelMat, 0, 0.014, muzZ + 0.015, Math.PI / 2);
    addPart(new THREE.CircleGeometry(0.006, 10), boreVoidMat, 0, 0.014, muzZ - 0.004, 0, Math.PI, 0);

    // Stock (for non-bullpups)
    if (!isBullpup) {
      addPart(new THREE.BoxGeometry(0.032, 0.072, 0.22), secondaryMat, 0, -0.008, 0.23);
    }

    // Iconic FAMAS Carry Handle OR Top Optic OR Iron Sights
    if (weaponId === 'famas') {
      addPart(new THREE.BoxGeometry(0.024, 0.032, 0.29), darkSteelMat, 0, 0.052, -0.03);
      addPart(new THREE.BoxGeometry(0.02, 0.016, 0.25), boreVoidMat, 0, 0.044, -0.03);
    } else if (hasOptic) {
      const scopeLen = isLongSniper ? 0.27 : 0.16;
      addPart(new THREE.CylinderGeometry(0.018, 0.021, scopeLen, 16), darkSteelMat, 0, 0.068, -0.03, Math.PI / 2);
      addPart(new THREE.CircleGeometry(0.016, 14), glassOpticMat, 0, 0.068, -0.03 + scopeLen * 0.5 + 0.001);
      addPart(new THREE.CircleGeometry(0.018, 14), glassOpticMat, 0, 0.068, -0.03 - scopeLen * 0.5 - 0.001, 0, Math.PI, 0);
      addPart(new THREE.BoxGeometry(0.02, 0.026, 0.06), darkSteelMat, 0, 0.044, -0.03);
    }

    // Pistol Grip
    addPart(new THREE.BoxGeometry(0.025, 0.092, 0.034), gripMat, 0, -0.05, isBullpup ? -0.1 : 0.06, 0.25);

    // Magazine
    const magZ = isBullpup ? 0.14 : -0.11;
    addMagPart(
      new THREE.BoxGeometry(0.023, isLongSniper ? 0.095 : 0.155, 0.056),
      accentMat,
      0,
      -0.085,
      magZ,
      weaponId === 'galil' || weaponId === 'sg553' ? 0.24 : 0.08
    );

    // Bolt / Charging Handle
    addBoltPart(new THREE.BoxGeometry(0.012, 0.012, 0.08), brightSteelMat, 0.02, 0.018, -0.03);

    flashZ = muzZ - 0.02;
    flashY = 0.014;
  } else {
    // =========================================================================
    // TRUE-TO-LIFE M9 COMBAT BAYONET (Slim 3.5mm Bowie Blade + Fuller + Sawback)
    // =========================================================================
    addPart(
      makeLatheZ(
        [
          [0.013, -0.062],
          [0.0165, -0.036],
          [0.0155, 0.0],
          [0.0165, 0.036],
          [0.013, 0.062],
        ],
        14
      ),
      gripMat,
      0,
      -0.045,
      0.045,
      Math.PI / 2 + 0.52,
      0,
      0
    );
    [-0.068, -0.052, -0.036, -0.02].forEach((hy) => {
      addPart(
        new THREE.TorusGeometry(0.016, 0.0022, 8, 16),
        darkSteelMat,
        0,
        hy,
        0.045 + (hy + 0.045) * 0.52,
        0.52,
        0,
        0
      );
    });
    // Crossguard with rifle barrel muzzle ring + heavy steel pommel cap
    addPart(
      makeProfileGeo(
        [
          [-0.007, -0.036],
          [0.008, -0.036],
          [0.01, 0.038],
          [-0.006, 0.038],
        ],
        0.016,
        0.0018
      ),
      darkSteelMat,
      0,
      0.02,
      0.012,
      0.52,
      0,
      0
    );
    addPart(new THREE.TorusGeometry(0.009, 0.0022, 8, 14), darkSteelMat, 0, -0.118, 0.084, 0.52, 0, 0);
    // Razor-slim clip-point Bowie blade (3.6mm spine)
    addPart(
      makeProfileGeo(
        [
          [0.0, -0.015],
          [0.185, -0.015],
          [0.242, 0.001],
          [0.205, 0.018],
          [0.16, 0.012],
          [0.0, 0.016],
        ],
        0.0036,
        0.0012
      ),
      skinMat,
      0,
      0.034,
      -0.015,
      -0.42,
      0,
      0
    );
    // Honed edge highlight + machined fuller groove + serrated sawback teeth
    addPart(new THREE.BoxGeometry(0.0016, 0.005, 0.195), brightSteelMat, 0, 0.068, -0.132, -0.42, 0, 0);
    addPart(new THREE.BoxGeometry(0.0055, 0.0045, 0.125), darkSteelMat, 0, 0.086, -0.12, -0.42, 0, 0);

    flashZ = -0.26;
    flashY = 0.15;
  }

  // Multi-layered Cinematic Muzzle Flash
  const flareTex = createSoftParticleTexture('flare');
  textures.push(flareTex);
  const flashMat = new THREE.MeshBasicMaterial({
    map: flareTex,
    color: 0xffd166,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  materials.push(flashMat);

  const flashCoreGeo = new THREE.PlaneGeometry(0.22, 0.22);
  geometries.push(flashCoreGeo);
  const muzzleFlash = new THREE.Mesh(flashCoreGeo, flashMat);
  muzzleFlash.position.set(0, flashY, flashZ);
  muzzleFlash.visible = false;

  const sideFlameGeo = new THREE.PlaneGeometry(0.2, 0.1);
  geometries.push(sideFlameGeo);
  const sideFlameA = new THREE.Mesh(sideFlameGeo, flashMat);
  sideFlameA.rotation.y = Math.PI / 2;
  sideFlameA.position.z = -0.06;
  const sideFlameB = new THREE.Mesh(sideFlameGeo, flashMat);
  sideFlameB.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  sideFlameB.position.z = -0.06;
  muzzleFlash.add(sideFlameA, sideFlameB);
  group.add(muzzleFlash);

  let updateEffect: ((elapsedSec: number) => void) | undefined;

  if (isInfernoCore) {
    const reactorMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xff5a00,
      emissiveIntensity: 1.8,
      roughness: 0.22,
      metalness: 0.35,
    });
    const coreGlowMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.82,
    });
    materials.push(reactorMat, coreGlowMat);

    const reactorRings: THREE.Mesh[] = [];
    if (weaponId === 'ak47') {
      [-0.21, -0.27, -0.33].forEach((rz) => {
        const ringGeo = new THREE.TorusGeometry(0.024, 0.004, 8, 18);
        const ring = addPart(ringGeo, reactorMat, 0, 0.012, rz);
        reactorRings.push(ring);
      });
      addPart(new THREE.BoxGeometry(0.038, 0.008, 0.24), coreGlowMat, 0, 0.008, -0.02);
    }

    const sparkCount = 22;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkSeeds = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      sparkSeeds[i] = (i / sparkCount) * Math.PI * 2;
      sparkPos[i * 3] = ((i % 5) - 2) * 0.025;
      sparkPos[i * 3 + 1] = ((i * 19) % 100) * 0.0018 - 0.03;
      sparkPos[i * 3 + 2] = -0.5 + (i / sparkCount) * 0.65;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xfdba74,
      size: 0.014,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    geometries.push(sparkGeo);
    materials.push(sparkMat);
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    group.add(sparks);

    const posAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
    updateEffect = (elapsedSec: number) => {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2);
      skinMat.emissiveIntensity = 0.65 + pulse * 0.7;
      reactorMat.emissiveIntensity = 1.3 + pulse * 1.4;
      coreGlowMat.opacity = 0.6 + pulse * 0.35;

      for (let i = 0; i < reactorRings.length; i++) {
        const s = 0.95 + 0.08 * Math.sin(elapsedSec * 6.0 - i * 0.9);
        reactorRings[i].scale.set(s, s, 1);
      }

      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < sparkCount; i++) {
        const phase = (elapsedSec * 0.85 + i * 0.13) % 1.0;
        const baseZ = -0.5 + (i / sparkCount) * 0.65;
        arr[i * 3] = Math.sin(elapsedSec * 3.4 + sparkSeeds[i]) * 0.045;
        arr[i * 3 + 1] = -0.03 + phase * 0.18;
        arr[i * 3 + 2] = baseZ + Math.cos(elapsedSec * 2.2 + sparkSeeds[i]) * 0.02;
      }
      posAttr.needsUpdate = true;
    };
  }

  const updateReload = (progress: number) => {
    const isExactPistol = weaponId === 'deagle' || weaponId === 'usps';

    if (progress <= 0 || progress >= 1) {
      magGroup.visible = !isExactPistol;
      magGroup.position.set(0, 0, 0);
      magGroup.rotation.set(0, 0, 0);
      boltGroup.position.set(0, 0, 0);
      boltGroup.rotation.set(0, 0, 0);
      if (viewmodelHands) {
        viewmodelHands.updateReload(0);
      }
      return;
    }

    if (isExactPistol) {
      // Realistic Desert Eagle reload synced with audio (0.08 drop, 0.48 mag slam, 0.74-0.84 rack & snap)
      const freshRound = (
        magGroup as THREE.Group & { userData: { freshRoundGroup?: THREE.Group } }
      ).userData.freshRoundGroup;

      if (progress < 0.07) {
        magGroup.visible = false;
        magGroup.position.set(0, 0, 0);
        magGroup.rotation.set(0, 0, 0);
      } else if (progress < 0.34) {
        // Old mag releases and slides cleanly out along the -0.31 rad grip angle
        const t = (progress - 0.07) / 0.27;
        const drop = t * t;
        magGroup.visible = true;
        if (freshRound) freshRound.visible = false;
        magGroup.position.set(0, -0.32 * drop, 0.102 * drop);
        magGroup.rotation.set(0.08 * t, 0, -0.05 * t);
      } else if (progress < 0.40) {
        magGroup.visible = false;
      } else if (progress < 0.50) {
        // Left hand inserts fresh .50 AE magazine (with brass round) up into the grip well
        const t = (progress - 0.40) / 0.10;
        const rem = 1 - t;
        const easeRem = rem * rem;
        magGroup.visible = true;
        if (freshRound) freshRound.visible = true;
        magGroup.position.set(-0.014 * easeRem, -0.26 * easeRem, 0.082 * easeRem);
        magGroup.rotation.set(0.06 * easeRem, 0.08 * easeRem, 0);
      } else {
        // Seated flush inside grip after slap at 0.48-0.50 -> hide internal mag so GLB remains pure
        magGroup.visible = false;
        magGroup.position.set(0, 0, 0);
        magGroup.rotation.set(0, 0, 0);
      }

      // Pistol frame recoil/impulse responses on deaglePivotGroup (boltGroup):
      // - Mag release micro-drop at 0.08
      // - Firm mag slap kick-up at 0.48
      // - Heavy .50 AE slide rack pull-back & crisp chamber snap (0.72 - 0.87)
      const releaseJolt = Math.exp(-Math.pow((progress - 0.085) / 0.025, 2));
      const slapJolt = Math.exp(-Math.pow((progress - 0.485) / 0.028, 2));

      let rackCycle = 0;
      if (progress >= 0.72 && progress < 0.82) {
        const t = (progress - 0.72) / 0.10;
        rackCycle = 1 - (1 - t) * (1 - t);
      } else if (progress >= 0.82 && progress < 0.88) {
        const t = (progress - 0.82) / 0.06;
        rackCycle = 1 - t * t;
      }
      const snapJolt = Math.exp(-Math.pow((progress - 0.845) / 0.024, 2));

      boltGroup.position.set(
        -0.004 * rackCycle,
        -0.005 * releaseJolt + 0.011 * slapJolt + 0.005 * rackCycle - 0.006 * snapJolt,
        0.026 * rackCycle - 0.008 * snapJolt
      );
      boltGroup.rotation.set(
        -0.04 * releaseJolt + 0.075 * slapJolt + 0.09 * rackCycle - 0.065 * snapJolt,
        0.03 * rackCycle,
        -0.05 * releaseJolt + 0.06 * rackCycle
      );

      if (viewmodelHands) {
        viewmodelHands.updateReload(progress);
      }
      return;
    }

    const isPistolSlide =
      weaponId === 'glock18' ||
      weaponId === 'p250' ||
      weaponId === 'dual_berettas' ||
      weaponId === 'fiveseven' ||
      weaponId === 'tec9' ||
      weaponId === 'cz75';
    const isBoltSniper = weaponId === 'awp' || weaponId === 'ssg08';
    const isSwingCylinder = weaponId === 'r8';
    const isRockOutMag = weaponId === 'ak47' || weaponId === 'galil' || weaponId === 'sg553';

    if (progress < 0.1) {
      magGroup.visible = true;
      magGroup.position.set(0, 0, 0);
      magGroup.rotation.set(0, 0, 0);
    } else if (progress < 0.34) {
      const t = (progress - 0.1) / 0.24;
      const ease = t * t;
      magGroup.visible = true;
      if (isSwingCylinder) {
        magGroup.position.set(-0.045 * ease, 0, 0);
        magGroup.rotation.set(0, 0, -0.85 * ease);
      } else {
        magGroup.position.set(
          0,
          -0.34 * ease,
          isPistolSlide ? 0.085 * ease : isRockOutMag ? -0.05 * ease : 0
        );
        magGroup.rotation.set(isRockOutMag ? 0.42 * t : 0, 0, 0);
      }
    } else if (progress < 0.42) {
      magGroup.visible = isSwingCylinder;
    } else if (progress < 0.62) {
      const t = (progress - 0.42) / 0.2;
      const rem = (1 - t) * (1 - t);
      magGroup.visible = true;
      if (isSwingCylinder) {
        magGroup.position.set(-0.045 * rem, 0, 0);
        magGroup.rotation.set(0, 0, -0.85 * rem);
      } else {
        magGroup.position.set(
          0,
          -0.34 * rem,
          isPistolSlide ? 0.085 * rem : isRockOutMag ? -0.05 * rem : 0
        );
        magGroup.rotation.set(isRockOutMag ? 0.38 * rem : 0, 0, 0);
      }
    } else {
      magGroup.visible = true;
      magGroup.position.set(0, 0, 0);
      magGroup.rotation.set(0, 0, 0);
    }

    let boltPull = 0;
    if (progress >= 0.71 && progress < 0.83) {
      const t = (progress - 0.71) / 0.12;
      boltPull = 1 - (1 - t) * (1 - t);
    } else if (progress >= 0.83 && progress < 0.92) {
      const t = (progress - 0.83) / 0.09;
      boltPull = 1 - t * t;
    }

    boltGroup.position.set(0, 0, boltPull * (isPistolSlide ? 0.068 : 0.105));
    boltGroup.rotation.set(0, 0, isBoltSniper ? boltPull * 0.65 : 0);

    if (viewmodelHands) {
      viewmodelHands.updateReload(progress);
    }
  };

  return {
    group,
    muzzleFlash,
    updateEffect,
    updateReload,
    setSilencerVisible:
      weaponId === 'm4a1'
        ? (visible: boolean) => {
            m4SilencerVisible = visible;
            m4SilencerMeshes.forEach((m) => {
              m.visible = visible;
            });
            muzzleFlash.position.z = visible ? -0.71 : -0.58;
          }
        : weaponId === 'usps'
          ? (visible: boolean) => {
              uspsSilencerVisible = visible;
              uspsSilencerMeshes.forEach((m) => {
                m.visible = visible;
              });
              muzzleFlash.position.z = visible ? -0.33 : -0.175;
            }
          : undefined,
    onReady: (cb: () => void) => {
      if (isModelReady) {
        cb();
      } else {
        readyCallbacks.push(cb);
      }
    },
    dispose: () => {
      disposed = true;
      readyCallbacks = [];
      if (viewmodelHands) {
        viewmodelHands.dispose();
        viewmodelHands = null;
      }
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
  const brightSteelMat = new THREE.MeshStandardMaterial({
    color: 0xb4bcc8,
    metalness: 0.9,
    roughness: 0.22,
  });
  materials.push(darkSteelMat, brightSteelMat);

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

  buildGrenadeGeometryParts(id, addPart, materials, darkSteelMat, brightSteelMat);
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
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const packMat = new THREE.MeshStandardMaterial({ color: 0x454d36, roughness: 0.78 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.45 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.4 });
  const lcdMat = new THREE.MeshStandardMaterial({
    color: 0x061410,
    emissive: 0x10b981,
    emissiveIntensity: 0.55,
    roughness: 0.18,
  });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42 });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  mats.push(packMat, tapeMat, padMat, lcdMat, wireMat, ledMat);

  const addC4 = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    group.add(m);
    return m;
  };

  addC4(new THREE.BoxGeometry(0.32, 0.105, 0.42), packMat, 0, 0.052, 0);
  addC4(new THREE.BoxGeometry(0.33, 0.11, 0.04), tapeMat, 0, 0.054, -0.11);
  addC4(new THREE.BoxGeometry(0.33, 0.11, 0.04), tapeMat, 0, 0.054, 0.11);
  addC4(new THREE.BoxGeometry(0.22, 0.032, 0.18), padMat, 0, 0.116, 0);
  addC4(new THREE.BoxGeometry(0.15, 0.014, 0.055), lcdMat, 0, 0.135, -0.045);
  addC4(
    makeTube(
      [
        [-0.09, 0.11, -0.05],
        [-0.14, 0.16, 0.02],
        [-0.09, 0.1, 0.11],
      ],
      0.008,
      10,
      6
    ),
    wireMat,
    0,
    0,
    0
  );
  const ledMesh = addC4(new THREE.SphereGeometry(0.032, 10, 10), ledMat, 0.08, 0.145, -0.05);

  return {
    group,
    ledMesh,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
