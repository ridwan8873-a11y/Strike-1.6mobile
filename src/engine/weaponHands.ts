import * as THREE from 'three';
import type { TeamId, WeaponId } from '../types/game';

export interface ViewmodelHands {
  group: THREE.Group;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  updateReload: (progress: number) => void;
  dispose: () => void;
}

type GripType = 'rifle' | 'pistol' | 'dual' | 'knife' | 'grenade' | 'c4';

function getGripType(weaponId: WeaponId): GripType {
  if (weaponId === 'knife') return 'knife';
  if (weaponId === 'c4') return 'c4';
  if (weaponId === 'dual_berettas') return 'dual';
  if (
    weaponId === 'hegrenade' ||
    weaponId === 'flashbang' ||
    weaponId === 'smoke' ||
    weaponId === 'molotov' ||
    weaponId === 'incendiary' ||
    weaponId === 'decoy'
  ) {
    return 'grenade';
  }
  if (
    weaponId === 'usps' ||
    weaponId === 'glock18' ||
    weaponId === 'p250' ||
    weaponId === 'fiveseven' ||
    weaponId === 'tec9' ||
    weaponId === 'cz75' ||
    weaponId === 'deagle' ||
    weaponId === 'r8' ||
    weaponId === 'zeus'
  ) {
    return 'pistol';
  }
  return 'rifle';
}

interface GripOffset {
  rightHandPos: [number, number, number];
  rightHandRot: [number, number, number];
  leftHandPos: [number, number, number];
  leftHandRot: [number, number, number];
}

function getWeaponGripOffset(weaponId: WeaponId): GripOffset {
  switch (weaponId) {
    case 'ak47':
      return {
        rightHandPos: [0, -0.062, 0.09],
        rightHandRot: [0.18, 0.02, -0.05],
        leftHandPos: [-0.015, -0.008, -0.23],
        leftHandRot: [-0.15, 0.35, 0.55],
      };
    case 'm4a1':
    case 'm4a4':
      return {
        rightHandPos: [0, -0.058, 0.085],
        rightHandRot: [0.2, 0.02, -0.05],
        leftHandPos: [-0.012, -0.004, -0.21],
        leftHandRot: [-0.12, 0.32, 0.52],
      };
    case 'awp':
      return {
        rightHandPos: [0, -0.055, 0.11],
        rightHandRot: [0.22, 0.02, -0.06],
        leftHandPos: [-0.018, -0.01, -0.26],
        leftHandRot: [-0.15, 0.36, 0.58],
      };
    case 'ssg08':
      return {
        rightHandPos: [0, -0.055, 0.10],
        rightHandRot: [0.22, 0.02, -0.06],
        leftHandPos: [-0.018, -0.01, -0.23],
        leftHandRot: [-0.15, 0.36, 0.58],
      };
    case 'galil':
    case 'sg553':
      return {
        rightHandPos: [0, -0.06, 0.088],
        rightHandRot: [0.2, 0.02, -0.05],
        leftHandPos: [-0.014, -0.008, -0.21],
        leftHandRot: [-0.12, 0.32, 0.52],
      };
    case 'famas':
      return {
        rightHandPos: [0, -0.06, 0.07],
        rightHandRot: [0.2, 0.02, -0.05],
        leftHandPos: [-0.012, -0.012, -0.17],
        leftHandRot: [-0.1, 0.3, 0.5],
      };
    case 'aug':
      return {
        rightHandPos: [0, -0.058, 0.08],
        rightHandRot: [0.2, 0.02, -0.05],
        leftHandPos: [0, -0.068, -0.18],
        leftHandRot: [-0.2, 0.1, 0.1],
      };
    case 'p90':
      return {
        rightHandPos: [0, -0.042, 0.065],
        rightHandRot: [0.22, 0.02, -0.04],
        leftHandPos: [0, -0.042, -0.15],
        leftHandRot: [-0.18, 0.15, 0.15],
      };
    case 'mac10':
    case 'mp9':
    case 'mp7':
    case 'mp5sd':
    case 'ump45':
    case 'ppbizon':
      return {
        rightHandPos: [0, -0.056, 0.06],
        rightHandRot: [0.2, 0.02, -0.05],
        leftHandPos: [-0.012, -0.015, -0.15],
        leftHandRot: [-0.12, 0.3, 0.5],
      };
    case 'nova':
    case 'xm1014':
    case 'mag7':
    case 'sawedoff':
      return {
        rightHandPos: [0, -0.058, 0.08],
        rightHandRot: [0.22, 0.02, -0.06],
        leftHandPos: [0, -0.028, -0.25],
        leftHandRot: [-0.1, 0.32, 0.55],
      };
    case 'm249':
    case 'negev':
      return {
        rightHandPos: [0, -0.06, 0.10],
        rightHandRot: [0.2, 0.02, -0.05],
        leftHandPos: [-0.025, -0.02, -0.22],
        leftHandRot: [-0.15, 0.35, 0.55],
      };
    case 'g3sg1':
    case 'scar20':
      return {
        rightHandPos: [0, -0.058, 0.10],
        rightHandRot: [0.22, 0.02, -0.06],
        leftHandPos: [-0.016, -0.01, -0.24],
        leftHandRot: [-0.14, 0.34, 0.54],
      };
    case 'knife':
      return {
        rightHandPos: [0, 0, 0.04],
        rightHandRot: [0.1, -0.05, 0.02],
        leftHandPos: [-0.16, -0.12, 0.04],
        leftHandRot: [-0.3, 0.45, 0.2],
      };
    case 'c4':
      return {
        rightHandPos: [0.11, 0.075, 0.02],
        rightHandRot: [0.15, -0.2, -0.3],
        leftHandPos: [-0.11, 0.015, 0.07],
        leftHandRot: [0.1, 0.3, 0.45],
      };
    case 'dual_berettas':
      return {
        rightHandPos: [0.085, -0.052, 0.04],
        rightHandRot: [0.22, 0.02, -0.04],
        leftHandPos: [-0.085, -0.052, 0.04],
        leftHandRot: [0.22, -0.02, 0.04],
      };
    case 'deagle':
      return {
        rightHandPos: [0, -0.056, 0.044],
        rightHandRot: [0.26, 0.02, -0.04],
        leftHandPos: [-0.024, -0.066, 0.036],
        leftHandRot: [0.16, 0.30, 0.42],
      };
    default:
      // pistols and grenades
      if (getGripType(weaponId) === 'grenade') {
        return {
          rightHandPos: [0, -0.02, 0.01],
          rightHandRot: [0.15, 0.05, -0.05],
          leftHandPos: [-0.038, 0.055, 0.01],
          leftHandRot: [-0.2, 0.3, 0.4],
        };
      }
      return {
        rightHandPos: [0, -0.052, 0.04],
        rightHandRot: [0.24, 0.02, -0.04],
        leftHandPos: [-0.032, -0.062, 0.032],
        leftHandRot: [0.15, 0.28, 0.38],
      };
  }
}

export function buildViewmodelHands(
  weaponId: WeaponId,
  team: TeamId | 'CT' | 'T' = 'CT'
): ViewmodelHands {
  const isCT = String(team).toUpperCase() === 'CT';
  const gripType = getGripType(weaponId);
  const grip = getWeaponGripOffset(weaponId);

  const group = new THREE.Group();
  group.name = 'viewmodel_hands';

  const leftArmGroup = new THREE.Group();
  leftArmGroup.name = 'vm_left_arm';
  const rightArmGroup = new THREE.Group();
  rightArmGroup.name = 'vm_right_arm';

  group.add(leftArmGroup);
  group.add(rightArmGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const makeMicroTex = (
    baseHex: string,
    altHex: string,
    mode: 'weave' | 'leather' | 'skin',
    repeat = 3
  ): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    if (mode === 'weave') {
      for (let y = 0; y < 256; y += 4) {
        for (let x = 0; x < 256; x += 4) {
          ctx.fillStyle = ((x >> 2) + (y >> 2)) & 1 ? altHex : baseHex;
          ctx.fillRect(x, y, 2, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.12)';
          ctx.fillRect(x + 2, y + 2, 2, 2);
        }
      }
    } else if (mode === 'leather') {
      for (let y = 0; y < 256; y += 4) {
        for (let x = 0; x < 256; x += 4) {
          const v = ((x * 37 + y * 91) % 24) - 12;
          ctx.fillStyle = v > 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.1)';
          ctx.fillRect(x, y, 3, 3);
        }
      }
    } else {
      for (let y = 0; y < 256; y += 3) {
        for (let x = 0; x < 256; x += 3) {
          const v = (x * 53 + y * 107) % 19;
          ctx.fillStyle = v < 6 ? 'rgba(255,235,220,0.06)' : 'rgba(120,65,40,0.05)';
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    textures.push(tex);
    return tex;
  };

  const sleeveTex = makeMicroTex(
    isCT ? '#233245' : '#857757',
    isCT ? '#2d3f57' : '#968764',
    'weave',
    4
  );
  const gloveTex = makeMicroTex(
    isCT ? '#1c2026' : '#222428',
    '#2a2f38',
    'leather',
    4
  );
  const skinTex = makeMicroTex('#d49c79', '#c88d68', 'skin', 3);

  const sleeveMat = new THREE.MeshStandardMaterial({
    map: sleeveTex,
    bumpMap: sleeveTex,
    bumpScale: 0.0035,
    roughness: 0.84,
    metalness: 0.04,
  });

  const sleeveCuffMat = new THREE.MeshStandardMaterial({
    map: sleeveTex,
    color: isCT ? 0x192330 : 0x6b5d43,
    roughness: 0.8,
    metalness: 0.06,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    bumpMap: skinTex,
    bumpScale: 0.0018,
    roughness: 0.62,
    metalness: 0.02,
  });

  const gloveMat = new THREE.MeshStandardMaterial({
    map: gloveTex,
    bumpMap: gloveTex,
    bumpScale: 0.004,
    roughness: 0.64,
    metalness: 0.1,
  });

  const knuckleMat = new THREE.MeshStandardMaterial({
    color: isCT ? 0x14181f : 0x2f343b,
    bumpMap: gloveTex,
    bumpScale: 0.003,
    roughness: 0.42,
    metalness: 0.35,
  });

  const watchMat = new THREE.MeshStandardMaterial({
    color: 0x20262e,
    roughness: 0.3,
    metalness: 0.82,
    envMapIntensity: 1.35,
  });

  const watchScreenMat = new THREE.MeshStandardMaterial({
    color: 0x07150c,
    emissive: 0x10b981,
    emissiveIntensity: 0.75,
    roughness: 0.18,
    metalness: 0.15,
  });

  materials.push(
    sleeveMat,
    sleeveCuffMat,
    skinMat,
    gloveMat,
    knuckleMat,
    watchMat,
    watchScreenMat
  );

  const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  /**
   * Helper to build a complete hand model (palm + thumb + 4 fingers + wrist)
   */
  function buildHand(isLeft: boolean, isHoldingForend = false, isGrippingPistol = false) {
    const hand = new THREE.Group();
    const sign = isLeft ? -1 : 1;

    // Palm base
    const palmGeo = registerGeo(new THREE.BoxGeometry(0.046, 0.026, 0.052));
    const palm = new THREE.Mesh(palmGeo, gloveMat);
    palm.castShadow = true;
    hand.add(palm);

    // Knuckle reinforcement plate
    const knuckleGeo = registerGeo(new THREE.BoxGeometry(0.048, 0.012, 0.024));
    const knuckleMesh = new THREE.Mesh(knuckleGeo, isCT ? knuckleMat : gloveMat);
    knuckleMesh.position.set(0, 0.012, -0.006);
    knuckleMesh.castShadow = true;
    hand.add(knuckleMesh);

    // Wrist strap / seam
    const wristStrapGeo = registerGeo(new THREE.BoxGeometry(0.044, 0.028, 0.016));
    const wristStrap = new THREE.Mesh(wristStrapGeo, knuckleMat);
    wristStrap.position.set(0, 0, 0.026);
    hand.add(wristStrap);

    // Fingers
    const fingerDefs = [
      { x: -0.016 * sign, len: 0.034, r: 0.0055 }, // Index
      { x: -0.005 * sign, len: 0.036, r: 0.0056 }, // Middle
      { x: 0.006 * sign, len: 0.033, r: 0.0054 },  // Ring
      { x: 0.016 * sign, len: 0.028, r: 0.005 },   // Pinky
    ];

    fingerDefs.forEach((f, idx) => {
      const fingerGroup = new THREE.Group();
      fingerGroup.position.set(f.x, 0, -0.026);

      // Proximal phalanx (glove)
      const proxGeo = registerGeo(new THREE.CylinderGeometry(f.r, f.r * 1.05, f.len * 0.58, 12));
      proxGeo.rotateX(-Math.PI / 2);
      const proxMesh = new THREE.Mesh(proxGeo, gloveMat);
      proxMesh.position.set(0, 0, -f.len * 0.28);
      proxMesh.castShadow = true;
      fingerGroup.add(proxMesh);

      // Distal phalanx (curled in grip)
      // For T: fingertips are bare skin! For CT: full tactical glove.
      const distGeo = registerGeo(new THREE.CylinderGeometry(f.r * 0.85, f.r, f.len * 0.48, 12));
      distGeo.rotateX(-Math.PI / 2);
      const distMesh = new THREE.Mesh(distGeo, !isCT ? skinMat : gloveMat);
      distMesh.position.set(0, -0.005, -f.len * 0.72);
      distMesh.castShadow = true;
      fingerGroup.add(distMesh);

      // Grip curl rotation
      if (isHoldingForend) {
        // C-clamp or cupped grip around barrel
        fingerGroup.rotation.x = Math.PI * 0.42 + idx * 0.04;
        fingerGroup.rotation.z = sign * (0.15 + idx * 0.06);
      } else if (isGrippingPistol) {
        // Finger wrapped tight around handle
        fingerGroup.rotation.x = Math.PI * 0.5 + idx * 0.05;
        fingerGroup.rotation.y = sign * 0.08;
      } else {
        fingerGroup.rotation.x = Math.PI * 0.46 + idx * 0.04;
      }

      hand.add(fingerGroup);
    });

    // Thumb
    const thumbGroup = new THREE.Group();
    thumbGroup.position.set(-0.025 * sign, -0.004, 0.006);
    thumbGroup.rotation.set(-0.3, sign * 0.6, sign * 0.4);

    const thumbProxGeo = registerGeo(new THREE.CylinderGeometry(0.0065, 0.0075, 0.024, 12));
    thumbProxGeo.rotateX(-Math.PI / 2);
    const thumbProx = new THREE.Mesh(thumbProxGeo, gloveMat);
    thumbProx.position.set(0, 0, -0.012);
    thumbGroup.add(thumbProx);

    const thumbDistGeo = registerGeo(new THREE.CylinderGeometry(0.0055, 0.0065, 0.022, 12));
    thumbDistGeo.rotateX(-Math.PI / 2);
    const thumbDist = new THREE.Mesh(thumbDistGeo, !isCT ? skinMat : gloveMat);
    thumbDist.position.set(0, -0.004, -0.03);
    thumbGroup.add(thumbDist);

    hand.add(thumbGroup);
    return hand;
  }

  /**
   * Helper to build arm forearm + sleeve tube extending from offscreen up into wrist
   */
  function buildArm(
    wristPos: [number, number, number],
    originPos: [number, number, number],
    isLeft: boolean
  ) {
    const armGroup = new THREE.Group();

    // Vector from origin (near viewport corner) to wrist
    const p1 = new THREE.Vector3(...originPos);
    const p2 = new THREE.Vector3(...wristPos);
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const totalDist = dir.length();
    const midPoint = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);

    // Orientation of the forearm
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );

    // Forearm main mesh container
    const forearm = new THREE.Group();
    forearm.position.copy(midPoint);
    forearm.quaternion.copy(quat);

    if (isCT) {
      // CT has full sleeve down to wrist
      const sleeveGeo = registerGeo(
        new THREE.CylinderGeometry(0.046, 0.062, totalDist * 0.72, 16)
      );
      const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
      sleeveMesh.position.set(0, -totalDist * 0.14, 0);
      sleeveMesh.castShadow = true;
      forearm.add(sleeveMesh);

      // Sleeve cuff
      const cuffGeo = registerGeo(new THREE.CylinderGeometry(0.048, 0.049, totalDist * 0.16, 16));
      const cuffMesh = new THREE.Mesh(cuffGeo, sleeveCuffMat);
      cuffMesh.position.set(0, totalDist * 0.22, 0);
      forearm.add(cuffMesh);

      // Glove gauntlet / wrist
      const wristGeo = registerGeo(new THREE.CylinderGeometry(0.041, 0.044, totalDist * 0.2, 16));
      const wristMesh = new THREE.Mesh(wristGeo, gloveMat);
      wristMesh.position.set(0, totalDist * 0.38, 0);
      forearm.add(wristMesh);
    } else {
      // T has rolled-up khaki sleeve + bare forearm + fingerless glove!
      // Upper sleeve
      const sleeveGeo = registerGeo(
        new THREE.CylinderGeometry(0.052, 0.065, totalDist * 0.45, 16)
      );
      const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
      sleeveMesh.position.set(0, -totalDist * 0.26, 0);
      sleeveMesh.castShadow = true;
      forearm.add(sleeveMesh);

      // Folded sleeve roll
      const rollGeo = registerGeo(new THREE.CylinderGeometry(0.056, 0.054, totalDist * 0.12, 16));
      const rollMesh = new THREE.Mesh(rollGeo, sleeveCuffMat);
      rollMesh.position.set(0, -totalDist * 0.03, 0);
      forearm.add(rollMesh);

      // Bare skin forearm
      const skinGeo = registerGeo(new THREE.CylinderGeometry(0.043, 0.049, totalDist * 0.38, 16));
      const skinMesh = new THREE.Mesh(skinGeo, skinMat);
      skinMesh.position.set(0, totalDist * 0.16, 0);
      skinMesh.castShadow = true;
      forearm.add(skinMesh);

      // Glove cuff
      const gloveCuffGeo = registerGeo(
        new THREE.CylinderGeometry(0.041, 0.043, totalDist * 0.18, 16)
      );
      const gloveCuffMesh = new THREE.Mesh(gloveCuffGeo, gloveMat);
      gloveCuffMesh.position.set(0, totalDist * 0.38, 0);
      forearm.add(gloveCuffMesh);
    }

    // Classic tactical wrist watch on left arm
    if (isLeft) {
      const watchRingGeo = registerGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.022, 16));
      const watchRing = new THREE.Mesh(watchRingGeo, watchMat);
      watchRing.position.set(0, totalDist * 0.32, 0);
      forearm.add(watchRing);

      const watchBodyGeo = registerGeo(new THREE.BoxGeometry(0.024, 0.016, 0.02));
      const watchBody = new THREE.Mesh(watchBodyGeo, watchMat);
      watchBody.position.set(0.045, totalDist * 0.32, 0);
      forearm.add(watchBody);

      const watchDisplayGeo = registerGeo(new THREE.PlaneGeometry(0.014, 0.01));
      watchDisplayGeo.rotateY(Math.PI / 2);
      const watchDisplay = new THREE.Mesh(watchDisplayGeo, watchScreenMat);
      watchDisplay.position.set(0.056, totalDist * 0.32, 0);
      forearm.add(watchDisplay);
    }

    armGroup.add(forearm);
    return armGroup;
  }

  // Build Right Arm & Hand
  const rightHand = buildHand(false, false, true);
  rightHand.position.set(...grip.rightHandPos);
  rightHand.rotation.set(...grip.rightHandRot);
  rightArmGroup.add(rightHand);

  // Position origin for right arm (lower right viewport corner)
  const rightOrigin: [number, number, number] = [
    grip.rightHandPos[0] + 0.14,
    grip.rightHandPos[1] - 0.28,
    grip.rightHandPos[2] + 0.28,
  ];
  const rightArm = buildArm(grip.rightHandPos, rightOrigin, false);
  rightArmGroup.add(rightArm);

  // Build Left Arm & Hand
  const isForend = gripType === 'rifle';
  const leftHand = buildHand(true, isForend, false);
  leftHand.position.set(...grip.leftHandPos);
  leftHand.rotation.set(...grip.leftHandRot);
  leftArmGroup.add(leftHand);

  // Position origin for left arm (lower left viewport corner)
  const leftOrigin: [number, number, number] = [
    grip.leftHandPos[0] - 0.16,
    grip.leftHandPos[1] - 0.28,
    grip.leftHandPos[2] + 0.26,
  ];
  const leftArm = buildArm(grip.leftHandPos, leftOrigin, true);
  leftArmGroup.add(leftArm);

  // Store base transform for arm reload animation
  const baseLeftPos = new THREE.Vector3().copy(leftArmGroup.position);
  const baseLeftRot = new THREE.Euler().copy(leftArmGroup.rotation);
  const baseRightPos = new THREE.Vector3().copy(rightArmGroup.position);
  const baseRightRot = new THREE.Euler().copy(rightArmGroup.rotation);

  const updateReload = (progress: number) => {
    if (gripType === 'knife' || gripType === 'grenade' || gripType === 'c4') {
      return;
    }

    const isPump = weaponId === 'nova';
    const isDeagle = weaponId === 'deagle';
    const isPistol = gripType === 'pistol';
    const isSniperBolt = weaponId === 'awp' || weaponId === 'ssg08';

    if (progress <= 0 || progress >= 1) {
      leftArmGroup.position.copy(baseLeftPos);
      leftArmGroup.rotation.copy(baseLeftRot);
      rightArmGroup.position.copy(baseRightPos);
      rightArmGroup.rotation.copy(baseRightRot);
      return;
    }

    if (isDeagle) {
      // Right hand stays locked on Deagle grip and reacts subtly to mag release (0.08), mag slap (0.48), and slide rack (0.72-0.86)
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
      rightArmGroup.position.set(
        -0.004 * rackCycle,
        -0.005 * releaseJolt + 0.011 * slapJolt + 0.005 * rackCycle,
        0.024 * rackCycle
      );
      rightArmGroup.rotation.set(
        -0.04 * releaseJolt + 0.075 * slapJolt + 0.09 * rackCycle,
        0.03 * rackCycle,
        -0.05 * releaseJolt + 0.06 * rackCycle
      );

      // Left hand choreography:
      // 0.00 - 0.09: Releases support grip as thumb hits mag catch
      // 0.09 - 0.34: Drops to tactical belt pouch to draw fresh .50 AE magazine
      // 0.34 - 0.48: Lifts fresh mag directly under Deagle grip well & slams home
      // 0.48 - 0.56: Firm palm-slap follow-through under basepad
      // 0.56 - 0.72: Sweeps up and grasps top rear slide serrations
      // 0.72 - 0.84: Racks heavy .50 AE slide sharply back and releases
      // 0.84 - 1.00: Returns smoothly to classic two-hand support grip
      if (progress < 0.09) {
        const t = progress / 0.09;
        const e = t * t;
        leftArmGroup.position.set(-0.02 * e, -0.05 * e, 0.03 * e);
        leftArmGroup.rotation.set(-0.14 * e, 0.08 * e, 0.18 * e);
      } else if (progress < 0.34) {
        const t = (progress - 0.09) / 0.25;
        const e = Math.sin((t * Math.PI) / 2);
        leftArmGroup.position.set(-0.02 - 0.04 * e, -0.05 - 0.22 * e, 0.03 + 0.06 * e);
        leftArmGroup.rotation.set(-0.14 - 0.28 * e, 0.08 + 0.14 * e, 0.18 + 0.24 * e);
      } else if (progress < 0.48) {
        const t = (progress - 0.34) / 0.14;
        const rem = 1 - t;
        const easeRem = rem * rem;
        leftArmGroup.position.set(-0.055 * easeRem - 0.005, -0.25 * easeRem - 0.015, 0.085 * easeRem + 0.012);
        leftArmGroup.rotation.set(-0.4 * easeRem - 0.04, 0.22 * easeRem + 0.04, 0.4 * easeRem + 0.06);
      } else if (progress < 0.56) {
        const t = (progress - 0.48) / 0.08;
        const bounce = Math.sin(t * Math.PI);
        leftArmGroup.position.set(-0.005, -0.015 + 0.014 * bounce, 0.012 - 0.006 * bounce);
        leftArmGroup.rotation.set(-0.04 + 0.06 * bounce, 0.04, 0.06);
      } else if (progress < 0.72) {
        const t = (progress - 0.56) / 0.16;
        const e = t * t * (3 - 2 * t);
        leftArmGroup.position.set(
          -0.005 + 0.026 * e,
          -0.015 + 0.105 * e,
          0.012 - 0.042 * e
        );
        leftArmGroup.rotation.set(
          -0.04 + 0.26 * e,
          0.04 - 0.18 * e,
          0.06 - 0.36 * e
        );
      } else if (progress < 0.84) {
        const t = (progress - 0.72) / 0.12;
        const pull = t < 0.75 ? t / 0.75 : 1 - (t - 0.75) / 0.25;
        const smoothPull = Math.sin((pull * Math.PI) / 2);
        leftArmGroup.position.set(
          0.021 - 0.01 * smoothPull,
          0.09 + 0.014 * smoothPull,
          -0.03 + 0.072 * smoothPull
        );
        leftArmGroup.rotation.set(
          0.22 + 0.16 * smoothPull,
          -0.14 + 0.08 * smoothPull,
          -0.3 - 0.1 * smoothPull
        );
      } else {
        const t = (progress - 0.84) / 0.16;
        const inv = 1 - t;
        const easeInv = inv * inv;
        leftArmGroup.position.set(0.021 * easeInv, 0.09 * easeInv, -0.03 * easeInv);
        leftArmGroup.rotation.set(0.22 * easeInv, -0.14 * easeInv, -0.3 * easeInv);
      }
      return;
    }

    if (isPump) {
      // Pump shotgun: pump action slide back and forward
      if (progress >= 0.35 && progress < 0.65) {
        const t = (progress - 0.35) / 0.3;
        const slide = Math.sin(t * Math.PI) * 0.11;
        leftArmGroup.position.set(0, 0, slide);
      } else {
        leftArmGroup.position.set(0, 0, 0);
      }
      return;
    }

    // Standard magazine-fed reload sequence:
    // 0.00 - 0.12: Hand leaves grip and moves to mag release
    // 0.12 - 0.36: Pulls old mag down and away
    // 0.36 - 0.48: Reaches to belt/pouch for fresh magazine
    // 0.48 - 0.68: Inserts fresh magazine up into well with firm slap
    // 0.68 - 0.86: Racks bolt / slide release / bolt handle pull
    // 0.86 - 1.00: Smoothly returns to original grip
    if (progress < 0.12) {
      const t = progress / 0.12;
      leftArmGroup.position.set(-0.02 * t, -0.06 * t, 0.05 * t);
      leftArmGroup.rotation.set(-0.15 * t, 0.1 * t, 0.2 * t);
    } else if (progress < 0.36) {
      const t = (progress - 0.12) / 0.24;
      const ease = t * t;
      leftArmGroup.position.set(-0.03 * ease, -0.22 * ease, 0.08 * ease);
      leftArmGroup.rotation.set(-0.35 * ease, 0.2 * ease, 0.35 * ease);
    } else if (progress < 0.48) {
      const t = (progress - 0.36) / 0.12;
      leftArmGroup.position.set(-0.06 - 0.02 * t, -0.25 - 0.05 * t, 0.1);
      leftArmGroup.rotation.set(-0.4, 0.25, 0.4);
    } else if (progress < 0.68) {
      const t = (progress - 0.48) / 0.2;
      const inv = 1 - t;
      leftArmGroup.position.set(-0.02 * inv, -0.16 * inv * inv, 0.04 * inv);
      leftArmGroup.rotation.set(-0.2 * inv, 0.1 * inv, 0.2 * inv);
    } else if (progress < 0.86) {
      // Bolt pull / slide rack
      const t = (progress - 0.68) / 0.18;
      const boltCycle = Math.sin(t * Math.PI);
      if (isSniperBolt) {
        leftArmGroup.position.set(0.03 * boltCycle, 0.02 * boltCycle, 0.08 * boltCycle);
        leftArmGroup.rotation.set(0.25 * boltCycle, -0.15 * boltCycle, -0.2 * boltCycle);
      } else if (isPistol) {
        // Left hand grips top slide and racks back
        leftArmGroup.position.set(0.01 * boltCycle, 0.03 * boltCycle, 0.05 * boltCycle);
        leftArmGroup.rotation.set(0.2 * boltCycle, 0.1 * boltCycle, -0.15 * boltCycle);
      } else {
        // Rifle charging handle / AK bolt pull
        leftArmGroup.position.set(0.02 * boltCycle, 0.02 * boltCycle, 0.06 * boltCycle);
        leftArmGroup.rotation.set(0.18 * boltCycle, -0.1 * boltCycle, -0.15 * boltCycle);
      }
    } else {
      const t = (progress - 0.86) / 0.14;
      const inv = 1 - t;
      leftArmGroup.position.set(0, -0.04 * inv, 0.02 * inv);
      leftArmGroup.rotation.set(-0.08 * inv, 0.04 * inv, 0.08 * inv);
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    leftArmGroup,
    rightArmGroup,
    updateReload,
    dispose,
  };
}
