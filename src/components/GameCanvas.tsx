import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  ArrowDown,
  ArrowUp,
  Crosshair,
  Eye,
  EyeOff,
  Flashlight,
  Gauge,
  LogOut,
  MessageSquare,
  Mic,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Shield,
  ShoppingBag,
  Sparkles,
  Square,
  Trophy,
  Users,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  formatVoiceDuration,
  isVoiceNoteSupported,
  playVoiceNoteAudio,
  startVoiceNoteRecording,
  stopVoiceNotePlayback,
  type RecordedVoiceNote,
  type VoiceRecorderSession,
} from '../audio/voiceNote';
import {
  CONTROL_LAYOUT_PRESETS,
  getSkinById,
  isNightMapId,
  MAPS,
  resolveMapId,
  WEAPONS,
} from '../data/gameData';
import { buildBotModel, type BuiltBotModel } from '../engine/botModels';
import { buildMapAsync, type AABB, type BuiltMap, type NavNode } from '../engine/mapBuilder';
import { createSoftParticleTexture } from '../engine/proceduralTextures';
import {
  buildPlantedC4Mesh,
  buildThrownGrenadeMesh,
  buildWeaponModel,
  type BuiltWeaponModel,
} from '../engine/weaponModels';
import { mpClient } from '../network/multiplayerClient';
import type {
  BombState,
  ChristmasAvatarId,
  ControlPresetId,
  EquippedSkins,
  GameSettings,
  HudSnapshot,
  KillBannerInfo,
  KillFeedItem,
  MatchConfig,
  ScoreboardEntry,
  SkinWeaponId,
  TeamId,
  UtilityWeaponId,
  WeaponId,
} from '../types/game';
import type { MpChatMessage, RemoteBotState, RoomStateSnapshot } from '../types/multiplayer';
import { BuyMenuModal, type BuyRequest } from './BuyMenuModal';
import { MultiplayerChatPanel } from './MultiplayerChatPanel';
import { TeamProfileAvatar } from './TeamProfileAvatar';
import { WeaponIcon } from './WeaponIcon';

interface GameCanvasProps {
  matchConfig: MatchConfig;
  multiplayerRoom?: RoomStateSnapshot | null;
  initialSpectatorMode?: boolean;
  equippedSkins: EquippedSkins;
  equippedAvatarId?: ChristmasAvatarId;
  settings: GameSettings;
  onChangeSettings?: (s: GameSettings) => void;
  onWinterOpsProgress?: (delta: {
    kills?: number;
    deaths?: number;
    headshots?: number;
    c4Actions?: number;
    matchesWon?: number;
    mapsPlayed?: number;
  }) => void;
  onRestartSinglePlayer?: () => boolean;
  onExitToLobby: () => void;
}

type BotRole = 'entry' | 'support' | 'lurker' | 'anchor';
type BotState =
  | 'advance'
  | 'hold_angle'
  | 'engage'
  | 'take_cover'
  | 'investigate'
  | 'plant_c4'
  | 'guard_bomb'
  | 'retake'
  | 'defuse_c4';

interface BotActor {
  id: string;
  name: string;
  team: TeamId;
  role: BotRole;
  weaponId: WeaponId;
  state: BotState;
  hp: number;
  alive: boolean;
  respawnTimer: number;
  pos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  pathQueue: number[];
  targetSiteChoice: 'A' | 'B';
  laneChoice: number;
  routeSeed: number;
  holdTimer: number;
  strafeDir: number;
  strafeTimer: number;
  crouching: boolean;
  ammoInMag: number;
  reloadTimer: number;
  burstShotsLeft: number;
  fireCooldown: number;
  flashTimer: number;
  walkPhase: number;
  lastKnownEnemyPos: THREE.Vector3;
  enemyMemoryTimer: number;
  calloutCooldown: number;
  kills: number;
  deaths: number;
  hasC4: boolean;
  plantTimer: number;
  defuseTimer: number;
  blindTimer: number;
  utilityUsed: boolean;
  model: BuiltBotModel;
}

interface RemotePlayerActor {
  id: string;
  name: string;
  team: TeamId;
  hp: number;
  armor: number;
  alive: boolean;
  kills: number;
  deaths: number;
  weaponId: WeaponId;
  hasC4: boolean;
  crouching: boolean;
  pos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  walkPhase: number;
  flashTimer: number;
  model: BuiltBotModel;
}

interface TracerEffect {
  line: THREE.Line;
  life: number;
}

interface ThrownGrenade {
  id: UtilityWeaponId;
  throwerName: string;
  throwerTeam: TeamId;
  throwerIsPlayer: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  mesh: { group: THREE.Group; dispose: () => void };
}

interface SmokeCloud {
  pos: THREE.Vector3;
  radius: number;
  life: number;
  maxLife: number;
  group: THREE.Group;
  dispose: () => void;
}

interface MolotovZone {
  pos: THREE.Vector3;
  radius: number;
  life: number;
  maxLife: number;
  weaponId: 'molotov' | 'incendiary';
  ownerName: string;
  ownerTeam: TeamId;
  ownerIsPlayer: boolean;
  group: THREE.Group;
  flames: THREE.Object3D[];
  fireLight?: THREE.PointLight;
  dispose: () => void;
}

interface DecoyZone {
  pos: THREE.Vector3;
  life: number;
  pulseTimer: number;
  fakeWeaponId: WeaponId;
  mesh: { group: THREE.Group; dispose: () => void };
}

interface FlashBurst {
  mesh: THREE.Mesh;
  sprite?: THREE.Sprite;
  light?: THREE.PointLight;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface DroppedMagazine {
  group: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  bounced: boolean;
  dispose: () => void;
}

// Reusable module-scope math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _segAB = new THREE.Vector3();
const _segAC = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function segmentIntersectsSphere(
  a: THREE.Vector3,
  b: THREE.Vector3,
  center: THREE.Vector3,
  radius: number
): boolean {
  _segAB.copy(b).sub(a);
  const abLenSq = _segAB.lengthSq();
  if (abLenSq < 0.0001) return a.distanceToSquared(center) <= radius * radius;
  _segAC.copy(center).sub(a);
  const t = Math.max(0, Math.min(1, _segAC.dot(_segAB) / abLenSq));
  const cx = a.x + _segAB.x * t - center.x;
  const cy = a.y + _segAB.y * t - center.y;
  const cz = a.z + _segAB.z * t - center.z;
  return cx * cx + cy * cy + cz * cz <= radius * radius;
}

function isSkinWeaponId(id: WeaponId): id is SkinWeaponId {
  return id === 'ak47' || id === 'm4a1' || id === 'awp' || id === 'deagle' || id === 'knife';
}

const BOT_NAMES_CT = ['SEAL_Vance', 'SAS_Kestrel', 'GSG9_Wolf', 'GIGN_Lucas', 'SWAT_Rico'];
const BOT_NAMES_T = ['Phoenix_Kobra', 'Leet_Viper', 'Balkan_Zed', 'Arctic_Mako', 'Guerilla_Jax'];

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function collidesWithMap(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  colliders: AABB[],
  stepHeight = 0.24
): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ &&
      y + height - 0.04 > c.minY + stepHeight &&
      y < c.maxY - 0.04
    ) {
      return true;
    }
  }
  return false;
}

function resolveAABBCollision(
  startX: number,
  y: number,
  startZ: number,
  radius: number,
  height: number,
  colliders: AABB[],
  stepHeight = 0.24
): { x: number; z: number; collided: boolean } {
  let x = startX;
  let z = startZ;
  let collided = false;
  for (let iter = 0; iter < 4; iter++) {
    let pushed = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (y + height - 0.04 <= c.minY + stepHeight || y >= c.maxY - 0.04) continue;
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        collided = true;
        const pushLeft = x + radius - c.minX;
        const pushRight = c.maxX - (x - radius);
        const pushBack = z + radius - c.minZ;
        const pushFront = c.maxZ - (z - radius);
        const minPush = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (minPush === pushLeft) x = c.minX - radius - 0.001;
        else if (minPush === pushRight) x = c.maxX + radius + 0.001;
        else if (minPush === pushBack) z = c.minZ - radius - 0.001;
        else z = c.maxZ + radius + 0.001;
        pushed = true;
      }
    }
    if (!pushed) break;
  }
  return { x, z, collided };
}

function collidesWithLevel(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  builtMap: BuiltMap,
  stepHeight = 0.72
): boolean {
  if (builtMap.meshCollision) {
    if (builtMap.meshCollision.collidesCylinder(x, y, z, radius, height, stepHeight)) {
      return true;
    }
  }
  if (builtMap.colliders.length > 0) {
    return collidesWithMap(x, y, z, radius, height, builtMap.colliders, Math.min(stepHeight, 0.24));
  }
  return false;
}

function moveActorWithCollision(
  pos: THREE.Vector3,
  moveX: number,
  moveZ: number,
  radius: number,
  height: number,
  builtMap: BuiltMap,
  maxStepUp = 0.72
): boolean {
  const totalDist = Math.hypot(moveX, moveZ);
  if (totalDist < 1e-6) return false;

  const maxSubStep = 0.16;
  const steps = Math.max(1, Math.ceil(totalDist / maxSubStep));
  const dx = moveX / steps;
  const dz = moveZ / steps;
  let blockedAny = false;

  const tryStep = (tx: number, tz: number): boolean => {
    const prevX = pos.x;
    const prevZ = pos.z;
    const fh = builtMap.getFloorHeightAt(tx, tz, pos.y);
    if (fh - pos.y > maxStepUp) return false;

    const testY = fh > pos.y ? fh : pos.y;
    if (builtMap.getCeilingHeightAt) {
      const ceil = builtMap.getCeilingHeightAt(tx, tz, testY);
      if (ceil - testY < height - 0.08) return false;
    }

    if (builtMap.meshCollision) {
      const mc = builtMap.meshCollision;
      const meshStepUp = Math.min(maxStepUp, 0.72);
      const res = mc.resolveCylinder(tx, testY, tz, radius, height, meshStepUp, 8, prevX, prevZ);
      const fhRes = builtMap.getFloorHeightAt(res.x, res.z, pos.y);
      if (fhRes - pos.y > maxStepUp) return false;

      const finalY = fhRes > pos.y ? fhRes : pos.y;
      if (builtMap.getCeilingHeightAt) {
        const ceilRes = builtMap.getCeilingHeightAt(res.x, res.z, finalY);
        if (ceilRes - finalY < height - 0.08) return false;
      }

      const waistOffset = Math.min(Math.max(meshStepUp + 0.12, 0.8), height * 0.68);
      const chestOffset = Math.min(1.22, height - 0.14);
      if (
        mc.isSegmentBlocked(prevX, finalY + waistOffset, prevZ, res.x, finalY + waistOffset, res.z) ||
        mc.isSegmentBlocked(prevX, finalY + chestOffset, prevZ, res.x, finalY + chestOffset, res.z)
      ) {
        return false;
      }
      if (mc.collidesCylinder(res.x, finalY, res.z, radius * 0.82, height, meshStepUp)) {
        return false;
      }
      pos.x = res.x;
      pos.z = res.z;
      return true;
    }

    const res = resolveAABBCollision(tx, testY, tz, radius, height, builtMap.colliders, 0.24);
    const fhRes = builtMap.getFloorHeightAt(res.x, res.z, pos.y);
    if (fhRes - pos.y > maxStepUp) return false;
    const finalY = fhRes > pos.y ? fhRes : pos.y;
    if (collidesWithMap(res.x, finalY, res.z, radius * 0.94, height, builtMap.colliders, 0.24)) {
      return false;
    }
    pos.x = res.x;
    pos.z = res.z;
    return true;
  };

  for (let s = 0; s < steps; s++) {
    const startX = pos.x;
    const startZ = pos.z;
    if (!tryStep(startX + dx, startZ + dz)) {
      let slid = false;
      if (Math.abs(dx) > 1e-6 && tryStep(startX + dx, startZ)) slid = true;
      if (Math.abs(dz) > 1e-6 && tryStep(pos.x, startZ + dz)) slid = true;
      if (!slid) {
        // Diagonal tangential slide fallback so angled walls/corners never lock movement
        const cosA = 0.61566; // ~52 deg
        const sinA = 0.78801;
        const rx1 = dx * cosA - dz * sinA;
        const rz1 = dx * sinA + dz * cosA;
        const rx2 = dx * cosA + dz * sinA;
        const rz2 = -dx * sinA + dz * cosA;
        if (tryStep(startX + rx1, startZ + rz1) || tryStep(startX + rx2, startZ + rz2)) {
          slid = true;
        }
      }
      if (!slid) {
        blockedAny = true;
        break;
      }
    }
  }

  return blockedAny;
}

function findNearestNodeId(pos: THREE.Vector3, navNodes: NavNode[]): number {
  let bestId = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < navNodes.length; i++) {
    const dx = navNodes[i].pos.x - pos.x;
    const dy = (navNodes[i].pos.y - pos.y) * 2.8;
    const dz = navNodes[i].pos.z - pos.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestId = navNodes[i].id;
    }
  }
  return bestId;
}

interface NavPathOptions {
  jitterSeed?: number;
  avoidNodeIds?: Set<number>;
  preferLaneNames?: string[];
  avoidLaneNames?: string[];
}

function findNavPath(
  startPos: THREE.Vector3,
  goalNodeId: number,
  navNodes: NavNode[],
  options?: NavPathOptions
): number[] {
  if (navNodes.length === 0) return [];
  const startId = findNearestNodeId(startPos, navNodes);
  if (startId === goalNodeId) return [goalNodeId];

  const jitterSeed = options?.jitterSeed ?? 0;
  const avoidNodeIds = options?.avoidNodeIds;
  const preferSet = options?.preferLaneNames ? new Set(options.preferLaneNames) : null;
  const avoidSet = options?.avoidLaneNames ? new Set(options.avoidLaneNames) : null;

  const dist = new Map<number, number>();
  const parent = new Map<number, number>();
  const visited = new Set<number>();

  dist.set(startId, 0);
  const frontier: number[] = [startId];

  while (frontier.length > 0) {
    let bestIdx = 0;
    let bestDist = dist.get(frontier[0]) ?? Infinity;
    for (let i = 1; i < frontier.length; i++) {
      const d = dist.get(frontier[i]) ?? Infinity;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const curr = frontier.splice(bestIdx, 1)[0];
    if (curr === goalNodeId) break;
    visited.add(curr);

    const currNode = navNodes[curr];
    if (!currNode) continue;
    const currDist = dist.get(curr)!;

    for (let i = 0; i < currNode.neighbors.length; i++) {
      const nextId = currNode.neighbors[i];
      if (visited.has(nextId)) continue;
      const nextNode = navNodes[nextId];
      if (!nextNode) continue;

      let edgeCost = currNode.pos.distanceTo(nextNode.pos);
      if (jitterSeed !== 0) {
        const h = (((nextId * 2654435761) ^ (jitterSeed * 40503)) >>> 0) % 100;
        edgeCost *= 0.84 + (h / 100) * 0.44;
      }
      if (preferSet && preferSet.has(nextNode.name)) {
        edgeCost *= 0.56;
      } else if (avoidSet && avoidSet.has(nextNode.name)) {
        edgeCost *= 1.85;
      }
      if (avoidNodeIds && avoidNodeIds.has(nextId)) {
        edgeCost *= 6.0;
      }

      const newDist = currDist + edgeCost;
      const oldDist = dist.get(nextId) ?? Infinity;

      if (newDist < oldDist) {
        dist.set(nextId, newDist);
        parent.set(nextId, curr);
        if (!frontier.includes(nextId)) {
          frontier.push(nextId);
        }
      }
    }
  }

  if (!parent.has(goalNodeId) && startId !== goalNodeId) return [goalNodeId];
  const path: number[] = [];
  let trace: number | undefined = goalNodeId;
  while (trace !== undefined && trace !== startId) {
    path.unshift(trace);
    trace = parent.get(trace);
  }
  if (path.length === 0) path.push(goalNodeId);
  return path;
}

function lerpAngle(current: number, target: number, maxStep: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  matchConfig,
  multiplayerRoom = null,
  initialSpectatorMode = false,
  equippedSkins,
  equippedAvatarId = 'santa_tac',
  settings,
  onChangeSettings,
  onWinterOpsProgress,
  onRestartSinglePlayer,
  onExitToLobby,
}) => {
  const normalizedMapId = resolveMapId(matchConfig.mapId);
  const isNightMap = isNightMapId(normalizedMapId);
  const currentMapMeta = MAPS.find((m) => m.id === normalizedMapId);
  const currentMapDisplayName = isNightMap
    ? 'Dust Line · Malam'
    : currentMapMeta?.name || normalizedMapId;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const initialMpRoomRef = useRef<RoomStateSnapshot | null>(multiplayerRoom);
  initialMpRoomRef.current = multiplayerRoom;
  const winterOpsProgressRef = useRef(onWinterOpsProgress);
  winterOpsProgressRef.current = onWinterOpsProgress;
  const restartSinglePlayerRef = useRef(onRestartSinglePlayer);
  restartSinglePlayerRef.current = onRestartSinglePlayer;

  const [isTouchUI, setIsTouchUI] = useState(() =>
    typeof window !== 'undefined'
      ? navigator.maxTouchPoints > 0 || 'ontouchstart' in window || window.innerWidth < 1024
      : false
  );
  const [touchCrouch, setTouchCrouch] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [showBuyMenu, setShowBuyMenu] = useState(() => !initialSpectatorMode);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showPauseMenu, setShowPauseMenu] = useState(false);
  const [buyFeedback, setBuyFeedback] = useState<string | null>(null);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapLoadError, setMapLoadError] = useState<string | null>(null);

  const isMpMatch = Boolean(multiplayerRoom);
  const [showMpChat, setShowMpChat] = useState(false);
  const [mpChatMessages, setMpChatMessages] = useState<MpChatMessage[]>(
    () => multiplayerRoom?.recentChat || []
  );
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [autoPlayVoice, setAutoPlayVoice] = useState(true);
  const [quickVoiceRecording, setQuickVoiceRecording] = useState(false);
  const [quickVoiceElapsedMs, setQuickVoiceElapsedMs] = useState(0);
  const [quickVoiceError, setQuickVoiceError] = useState<string | null>(null);
  const [liveFeedCutoffTs, setLiveFeedCutoffTs] = useState(0);
  const mpChatInputFocusedRef = useRef(false);
  const showMpChatRef = useRef(false);
  showMpChatRef.current = showMpChat;
  const quickRecorderRef = useRef<VoiceRecorderSession | null>(null);
  const autoPlayVoiceRef = useRef(true);
  autoPlayVoiceRef.current = autoPlayVoice;

  const initialPrimary: WeaponId = matchConfig.team === 'T' ? 'ak47' : 'm4a1';
  const initialSecondary: WeaponId = matchConfig.team === 'CT' ? 'usps' : 'glock18';
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    gameMode: matchConfig.gameMode,
    roundNumber: 1,
    freezeTimeSec: 8,
    hp: 100,
    armor: 100,
    hasHelmet: false,
    hasDefuseKit: false,
    hasZeus: false,
    cash: 3600,
    weaponId: initialPrimary,
    primaryId: initialPrimary,
    secondaryId: initialSecondary,
    hasC4: matchConfig.gameMode === 'bomb' && matchConfig.team === 'T',
    skinName: getSkinById(initialPrimary, equippedSkins[initialPrimary as keyof EquippedSkins]).name,
    ammoInMag: WEAPONS[initialPrimary].magSize,
    ammoReserve: WEAPONS[initialPrimary].reserveAmmo,
    utilityCounts: {
      hegrenade: 0,
      flashbang: 0,
      smoke: 0,
      molotov: 0,
      incendiary: 0,
      decoy: 0,
    },
    isReloading: false,
    isScoped: false,
    m4a1Suppressed: true,
    uspsSuppressed: true,
    ctScore: 0,
    tScore: 0,
    timeRemainingSec: matchConfig.gameMode === 'bomb' ? 115 : 180,
    bombState: 'carried',
    bombSite: null,
    bombTimerSec: 35,
    bombCarrierName: null,
    nearBombSite: null,
    canPlant: false,
    canDefuse: false,
    plantProgress: 0,
    defuseProgress: 0,
    botDefuseProgress: 0,
    defusingBotName: null,
    roundBanner: null,
    radioCallout: null,
    lastKill: null,
    killFeed: [],
    scoreboard: [],
    hitMarkerAt: 0,
    headshotAt: 0,
    damageFlashAt: 0,
    damageDirectionRad: null,
    flashBlindAlpha: 0,
    isDead: false,
    isCrouching: false,
    crosshairGapPx: 12,
    isSpectating: Boolean(initialSpectatorMode),
    spectatorFast: false,
    respawnInSec: 0,
    flashlightOn: isNightMap,
    matchWinner: null,
  }));

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const pauseRef = useRef(false);
  pauseRef.current = showPauseMenu;

  const overlayOpenRef = useRef(false);
  overlayOpenRef.current = showPauseMenu || showBuyMenu || showMpChat;

  const inputRef = useRef({
    keys: {} as Record<string, boolean>,
    joyX: 0,
    joyY: 0,
    firing: false,
    crouching: false,
    interactHold: false,
    jumpQueued: false,
    reloadQueued: false,
    inspectQueued: false,
    scopeToggleQueued: false,
    switchSlotQueued: null as
      | 'primary'
      | 'secondary'
      | 'melee'
      | 'zeus'
      | 'bomb'
      | UtilityWeaponId
      | null,
    buyRequest: null as BuyRequest | null,
    skipFreezeQueued: false,
    restartMatchQueued: false,
    toggleSpectatorQueued: false,
    specFastToggleQueued: false,
    flashlightToggleQueued: false,
    specUp: false,
    specDown: false,
    yawDelta: 0,
    pitchDelta: 0,
  });

  // Multi-touch refs
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0, active: false });
  const joyTouchIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef({ x: 0, y: 0 });
  const lookTouchIdRef = useRef<number | null>(null);
  const lookLastRef = useRef({ x: 0, y: 0 });
  const fireTouchIdRef = useRef<number | null>(null);
  const fireLastRef = useRef({ x: 0, y: 0 });
  const mouseDragLastRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    soundEngine.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    if ((showBuyMenu || showPauseMenu || showMpChat) && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    if (showMpChat) {
      setUnreadChatCount(0);
    }
  }, [showBuyMenu, showPauseMenu, showMpChat]);

  const handleSendChatMessage = (msg: MpChatMessage) => {
    soundEngine.playRadioChirp();
    setMpChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg].slice(-40);
    });
    setLiveFeedCutoffTs(Date.now());

    if (isMpMatch && mpClient.connected) {
      if (msg.kind === 'voice' && msg.audioBase64) {
        mpClient.send({
          type: 'mp:chat_send',
          clientMsgId: msg.id,
          kind: 'voice',
          audioBase64: msg.audioBase64,
          mimeType: msg.mimeType,
          durationMs: msg.durationMs,
          scope: msg.scope,
        });
      } else if (msg.kind === 'text' && msg.text) {
        mpClient.send({
          type: 'mp:chat_send',
          clientMsgId: msg.id,
          kind: 'text',
          text: msg.text,
          scope: msg.scope,
        });
      }
    } else {
      // Offline / bot match simulated tactical radio reply
      const botCallouts = [
        'Roger that, covering your flank!',
        'Affirmative, moving to support!',
        'Sector clear, holding position!',
        'Copy! Keep your eyes on the site!',
        'Got your back, commander!',
      ];
      const botNames =
        matchConfig.team === 'CT'
          ? ['SAS Ghost', 'GIGN Viper', 'SEAL Alpha']
          : ['Phoenix Rex', 'Elite Cobra', 'Anarchist Fox'];
      const randomBot = botNames[Math.floor(Math.random() * botNames.length)];
      const randomReply = botCallouts[Math.floor(Math.random() * botCallouts.length)];

      window.setTimeout(() => {
        soundEngine.playRadioChirp();
        const replyId = `bot_reply_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const botReplyMsg: MpChatMessage = {
          id: replyId,
          clientMsgId: replyId,
          senderId: `bot_${randomBot}`,
          senderName: randomBot,
          senderTeam: matchConfig.team,
          scope: 'team',
          kind: 'text',
          text: randomReply,
          timestamp: Date.now(),
        };
        setMpChatMessages((prev) => [...prev, botReplyMsg].slice(-40));
        setLiveFeedCutoffTs(Date.now());
        if (!showMpChatRef.current) {
          setUnreadChatCount((c) => c + 1);
        }
      }, 900 + Math.random() * 800);
    }
  };

  useEffect(() => {
    const offChat = isMpMatch
      ? mpClient.onMessage((msg) => {
          if (msg.type === 'mp:chat_message') {
            setMpChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.message.id)) return prev;
              return [...prev, msg.message].slice(-40);
            });
            setLiveFeedCutoffTs(Date.now());
            if (!showMpChatRef.current && msg.message.senderId !== mpClient.clientId) {
              setUnreadChatCount((c) => c + 1);
            }
            if (
              autoPlayVoiceRef.current &&
              msg.message.kind === 'voice' &&
              msg.message.audioBase64 &&
              msg.message.senderId !== mpClient.clientId
            ) {
              playVoiceNoteAudio(
                msg.message.id,
                msg.message.audioBase64,
                msg.message.mimeType,
                settingsRef.current.volume
              );
            }
          } else if (msg.type === 'room:joined' && msg.room.recentChat) {
            setMpChatMessages(msg.room.recentChat);
          }
        })
      : () => {};

    const timer = window.setInterval(() => {
      setLiveFeedCutoffTs(Date.now());
    }, 1500);

    return () => {
      offChat();
      window.clearInterval(timer);
      quickRecorderRef.current?.cancel();
      stopVoiceNotePlayback();
    };
  }, [isMpMatch]);

  const prevWinnerRef = useRef<TeamId | null>(null);
  useEffect(() => {
    if (hud.matchWinner && prevWinnerRef.current === null) {
      winterOpsProgressRef.current?.({
        mapsPlayed: 1,
        matchesWon: hud.matchWinner === matchConfig.team ? 1 : 0,
      });
    }
    prevWinnerRef.current = hud.matchWinner;
  }, [hud.matchWinner, matchConfig.team]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let cleanupInner: (() => void) | null = null;
    let earlyBuiltMap: BuiltMap | null = null;
    let earlyRenderer: THREE.WebGLRenderer | null = null;

    setMapLoadError(null);
    setMapLoading(false);

    const initScene = async () => {
      try {
        const isSoftwareGl = detectSoftwareGl();
        const width = container.clientWidth || window.innerWidth;
        const height = container.clientHeight || window.innerHeight;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(72, width / height, 0.02, 600);
        scene.add(camera);

        const renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
        earlyRenderer = renderer;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.06;
        const gQuality = settingsRef.current.graphicsQuality || 'auto';
        const useShadows = !isSoftwareGl && gQuality !== 'low';
        const useBloom = !isSoftwareGl && gQuality !== 'low';
        const targetPr =
          isSoftwareGl
            ? 1.0
            : gQuality === 'low'
              ? 1.0
              : gQuality === 'medium'
                ? 1.5
                : Math.min(window.devicePixelRatio, 2);
        renderer.setPixelRatio(targetPr);
        renderer.setSize(width, height);
        renderer.shadowMap.enabled = useShadows;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(renderer.domElement);

        const maxAniso =
          isSoftwareGl || gQuality === 'low'
            ? 1
            : Math.min(16, renderer.capabilities.getMaxAnisotropy());

        const builtMap: BuiltMap = await buildMapAsync(normalizedMapId, maxAniso);
        earlyBuiltMap = builtMap;
        if (disposed) {
          builtMap.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
          return;
        }
        setMapLoading(false);

        const pmremGen = new THREE.PMREMGenerator(renderer);
        pmremGen.compileEquirectangularShader();
        const envRT = builtMap.envMap
          ? pmremGen.fromEquirectangular(builtMap.envMap)
          : pmremGen.fromScene(new THREE.Scene(), 0.04);
        pmremGen.dispose();
        scene.environment = envRT.texture;

        scene.add(builtMap.group);
        scene.background = new THREE.Color(builtMap.skyColor);
        scene.fog = new THREE.FogExp2(builtMap.fogColor, builtMap.fogDensity);

        // Lighting setup: bright UE5 golden-hour desert OR dark moonless night lit strictly by head-mounted flashlights
        const hemiLight = new THREE.HemisphereLight(
          isNightMap ? 0x16223b : 0xa4d2ff,
          isNightMap ? 0x04060b : 0xc79f68,
          isNightMap ? 0.11 : 0.78
        );
        hemiLight.position.set(0, 85, 0);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(
          isNightMap ? 0x5d7bb0 : 0xfff0cc,
          isNightMap ? 0.12 : 2.15
        );
        sunLight.position.set(58, 92, 34);
        sunLight.target.position.set(0, 0, 12);
        scene.add(sunLight.target);
        sunLight.castShadow = useShadows && !isNightMap;
        if (sunLight.castShadow) {
          const shadowSize = gQuality === 'medium' ? 1024 : 2048;
          sunLight.shadow.mapSize.set(shadowSize, shadowSize);
          sunLight.shadow.camera.near = 6;
          sunLight.shadow.camera.far = 260;
          const d = 92;
          sunLight.shadow.camera.left = -d;
          sunLight.shadow.camera.right = d;
          sunLight.shadow.camera.top = d;
          sunLight.shadow.camera.bottom = -d;
          sunLight.shadow.bias = -0.00035;
          sunLight.shadow.normalBias = 0.025;
        }
        scene.add(sunLight);

        const skyFillLight = new THREE.DirectionalLight(
          isNightMap ? 0x1d3154 : 0x9bc4f0,
          isNightMap ? 0.04 : 0.38
        );
        skyFillLight.position.set(-50, 42, -32);
        scene.add(skyFillLight);

        const sandBounceLight = new THREE.DirectionalLight(
          isNightMap ? 0x263044 : 0xffdda8,
          isNightMap ? 0.02 : 0.24
        );
        sandBounceLight.position.set(-15, 18, 48);
        scene.add(sandBounceLight);

        // Head-mounted tactical flashlight rig attached above player's eye level on camera
        let playerFlashlightOn = isNightMap;
        const headlampSpot = new THREE.SpotLight(0xfff3d8, 0, 62, Math.PI / 5.1, 0.56, 1.45);
        headlampSpot.position.set(0, 0.22, -0.04);
        const headlampTarget = new THREE.Object3D();
        headlampTarget.position.set(0, -0.09, -18);
        camera.add(headlampSpot);
        camera.add(headlampTarget);
        headlampSpot.target = headlampTarget;
        headlampSpot.castShadow = useShadows && isNightMap;
        if (useShadows) {
          const hlShadowSize = gQuality === 'medium' ? 768 : 1024;
          headlampSpot.shadow.mapSize.set(hlShadowSize, hlShadowSize);
          headlampSpot.shadow.camera.near = 0.28;
          headlampSpot.shadow.camera.far = 56;
          headlampSpot.shadow.bias = -0.00025;
          headlampSpot.shadow.normalBias = 0.02;
        }

        // Subtle close-range headlamp rim bounce so weapon viewmodel & nearby cover look crisp at night
        const headlampSpill = new THREE.PointLight(0xffe7c2, 0, 3.2, 2.0);
        headlampSpill.position.set(0.05, 0.20, -0.03);
        camera.add(headlampSpill);

        // Pooled dynamic SpotLight for closest nearby soldier headlamp beam on night maps
        const pooledSoldierHeadlamp =
          isNightMap && !isSoftwareGl && gQuality !== 'low'
            ? new THREE.SpotLight(0xfff0cc, 0, 26, Math.PI / 5.4, 0.55, 1.65)
            : null;
        if (pooledSoldierHeadlamp) {
          pooledSoldierHeadlamp.castShadow = false;
          scene.add(pooledSoldierHeadlamp);
          scene.add(pooledSoldierHeadlamp.target);
        }

        let composer: EffectComposer | null = null;
        let composerTarget: THREE.WebGLRenderTarget | null = null;
        let bloomPass: UnrealBloomPass | null = null;
        if (useBloom) {
          const pr = renderer.getPixelRatio();
          composerTarget = new THREE.WebGLRenderTarget(
            Math.max(1, Math.floor(width * pr)),
            Math.max(1, Math.floor(height * pr)),
            { type: THREE.HalfFloatType }
          );
          composer = new EffectComposer(renderer, composerTarget);
          composer.setPixelRatio(pr);
          composer.setSize(width, height);
          composer.addPass(new RenderPass(scene, camera));
          bloomPass = new UnrealBloomPass(
            new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
            0.08,
            0.22,
            0.96
          );
          composer.addPass(bloomPass);
          composer.addPass(new OutputPass());
        }

    // Shared procedural HD textures for smoke, fire, and muzzle flares
    const vfxSmokeTex = createSoftParticleTexture('smoke');
    const vfxFireTex = createSoftParticleTexture('fire');
    const vfxFlareTex = createSoftParticleTexture('flare');

    // Planted & Dropped C4 3D meshes
    const plantedC4 = buildPlantedC4Mesh();
    plantedC4.group.visible = false;
    scene.add(plantedC4.group);

    const droppedC4 = buildPlantedC4Mesh();
    droppedC4.group.visible = false;
    scene.add(droppedC4.group);

    // Weapon viewmodel container attached to camera + pooled dynamic muzzle light
    const weaponAnchor = new THREE.Group();
    camera.add(weaponAnchor);
    const muzzleLight = new THREE.PointLight(0xffb454, 0, 11, 2);
    muzzleLight.position.set(0.14, -0.06, -0.88);
    weaponAnchor.add(muzzleLight);
    let currentWeaponModel: BuiltWeaponModel | null = null;

    const defaultPrimary: WeaponId = matchConfig.team === 'T' ? 'ak47' : 'm4a1';
    const defaultSecondary: WeaponId = matchConfig.team === 'CT' ? 'usps' : 'glock18';
    const initialAmmoMag = {} as Record<WeaponId, number>;
    const initialAmmoRes = {} as Record<WeaponId, number>;
    (Object.keys(WEAPONS) as WeaponId[]).forEach((wId) => {
      initialAmmoMag[wId] = WEAPONS[wId].magSize;
      initialAmmoRes[wId] = WEAPONS[wId].reserveAmmo;
    });

    const playerState = {
      pos: new THREE.Vector3(),
      velY: 0,
      onGround: true,
      yaw: 0,
      pitch: 0,
      hp: 100,
      armor: 100,
      hasHelmet: false,
      hasDefuseKit: false,
      hasZeus: false,
      cash: 3600,
      alive: true,
      respawnTimer: 0,
      kills: 0,
      deaths: 0,
      hasC4: false,
      primaryId: defaultPrimary as WeaponId,
      secondaryId: defaultSecondary as WeaponId,
      activeWeaponId: defaultPrimary as WeaponId,
      ammoMag: initialAmmoMag,
      ammoRes: initialAmmoRes,
      utilityCounts: {
        hegrenade: 0,
        flashbang: 0,
        smoke: 0,
        molotov: 0,
        incendiary: 0,
        decoy: 0,
      } as Record<UtilityWeaponId, number>,
      previousBuys: {
        primary: undefined as WeaponId | undefined,
        secondary: undefined as WeaponId | undefined,
        hadHelmet: false,
        hadVest: false,
        hadKit: false,
        hadZeus: false,
      },
      fireCooldown: 0,
      reloading: false,
      reloadTimer: 0,
      reloadMagDropped: false,
      scoped: false,
      m4a1Suppressed: true,
      uspsSuppressed: true,
      recoilKick: 0,
      sprayHeat: 0,
      isCrouching: false,
      moveSpeedRatio: 0,
      weaponFlashTimer: 0,
      walkBob: 0,
      stepTimer: 0,
      hitMarkerAt: 0,
      headshotAt: 0,
      damageFlashAt: 0,
      damageSourcePos: null as THREE.Vector3 | null,
      flashBlindAlpha: 0,
      inspectTimer: 0,
      plantProgress: 0,
      defuseProgress: 0,
      lastKill: null as KillBannerInfo | null,
      killStreak: 0,
    };

    let spectatorActive = Boolean(initialSpectatorMode);
    let spectatorFast = false;
    const spectatorPos = new THREE.Vector3();
    const preSpectatorPos = new THREE.Vector3();
    let hasPreSpectatorPos = false;

    const equipWeaponModel = (weaponId: WeaponId) => {
      if (currentWeaponModel) {
        weaponAnchor.remove(currentWeaponModel.group);
        currentWeaponModel.dispose();
        currentWeaponModel = null;
      }
      const skin = getSkinById(
        weaponId,
        isSkinWeaponId(weaponId) ? equippedSkins[weaponId] : undefined
      );
      playerState.inspectTimer = 0;
      const built = buildWeaponModel(weaponId, skin, maxAniso, {
        viewmodelTeam: matchConfig.team,
      });
      const wSlot = WEAPONS[weaponId].slot;
      if (weaponId === 'knife') {
        built.group.position.set(0.22, -0.22, -0.34);
        built.group.rotation.set(0.1, -0.25, 0.15);
        built.group.scale.setScalar(1.1);
      } else if (wSlot === 'secondary' || weaponId === 'zeus') {
        built.group.position.set(0.22, -0.2, -0.36);
        built.group.scale.setScalar(1.12);
      } else if (weaponId === 'c4') {
        built.group.position.set(0.16, -0.25, -0.38);
      } else if (wSlot === 'utility') {
        built.group.position.set(0.22, -0.23, -0.36);
        built.group.rotation.set(0.1, -0.15, 0.08);
        built.group.scale.setScalar(1.08);
      } else {
        built.group.position.set(0.24, -0.21, -0.43);
        built.group.scale.setScalar(1.06);
      }
      weaponAnchor.add(built.group);
      currentWeaponModel = built;
      if (weaponId === 'm4a1') {
        built.setSilencerVisible?.(playerState.m4a1Suppressed);
      } else if (weaponId === 'usps') {
        built.setSilencerVisible?.(playerState.uspsSuppressed);
      }
    };

    const spawnPlayer = () => {
      const spawns = matchConfig.team === 'CT' ? builtMap.ctSpawns : builtMap.tSpawns;
      const sp = spawns[Math.floor(Math.random() * spawns.length)];
      const fh = builtMap.getFloorHeightAt(sp.x, sp.z, sp.y + 0.25);
      playerState.pos.set(sp.x, fh, sp.z);
      playerState.velY = 0;
      playerState.onGround = true;
      playerState.yaw =
        matchConfig.team === 'CT' ? (builtMap.ctSpawnYaw ?? Math.PI) : (builtMap.tSpawnYaw ?? 0);
      playerState.pitch = 0;
      playerState.hp = 100;
      playerState.alive = true;
      playerState.scoped = false;
      playerState.m4a1Suppressed = true;
      playerState.uspsSuppressed = true;
      currentWeaponModel?.setSilencerVisible?.(true);
      playerState.reloading = false;
      playerState.reloadMagDropped = false;
      soundEngine.stopReloadAudio();
      playerState.sprayHeat = 0;
      playerState.isCrouching = false;
      playerState.moveSpeedRatio = 0;
      playerState.plantProgress = 0;
      playerState.defuseProgress = 0;
    };

    // Spawn Tactical Competitive Bots
    const bots: BotActor[] = [];
    const botStuckMap = new Map<
      string,
      {
        lastX: number;
        lastZ: number;
        timer: number;
        sidestepDir: number;
        sidestepTimer: number;
        avoidNodeIds: Set<number>;
      }
    >();
    const ctCount =
      matchConfig.team === 'CT' ? Math.max(0, matchConfig.botsPerTeam - 1) : matchConfig.botsPerTeam;
    const tCount =
      matchConfig.team === 'T' ? Math.max(0, matchConfig.botsPerTeam - 1) : matchConfig.botsPerTeam;

    let radioCallout: string | null = null;
    let radioCalloutTimer = 0;

    const triggerRadio = (msg: string) => {
      radioCallout = msg;
      radioCalloutTimer = 3.2;
    };

    const pickSiteNodeId = (site: 'A' | 'B'): number => {
      const target = site === 'A' ? builtMap.bombsiteA.center : builtMap.bombsiteB.center;
      return findNearestNodeId(target, builtMap.navNodes);
    };

    const pickNodeByNames = (names: string[], seed: number): number | null => {
      const nameSet = new Set(names);
      const matches = builtMap.navNodes.filter((n) => nameSet.has(n.name));
      if (matches.length === 0) return null;
      return matches[Math.abs(seed) % matches.length].id;
    };

    const buildMultiStagePath = (
      startPos: THREE.Vector3,
      anchorNames: string[],
      finalNodeId: number,
      seed: number,
      avoidNodeIds?: Set<number>,
      preferLaneNames?: string[]
    ): number[] => {
      const anchorId = pickNodeByNames(anchorNames, seed);
      if (anchorId !== null && anchorId !== finalNodeId) {
        const leg1 = findNavPath(startPos, anchorId, builtMap.navNodes, {
          jitterSeed: seed,
          avoidNodeIds,
          preferLaneNames,
        });
        const anchorNode = builtMap.navNodes[anchorId];
        if (anchorNode) {
          const leg2 = findNavPath(anchorNode.pos, finalNodeId, builtMap.navNodes, {
            jitterSeed: seed + 17,
            avoidNodeIds,
            preferLaneNames,
          });
          if (leg1.length > 0 && leg2.length > 0) {
            return [...leg1, ...leg2];
          }
        }
      }
      return findNavPath(startPos, finalNodeId, builtMap.navNodes, {
        jitterSeed: seed,
        avoidNodeIds,
        preferLaneNames,
      });
    };

    const pickHoldNodeId = (
      team: TeamId,
      role: BotRole,
      site: 'A' | 'B',
      laneChoice = 0,
      seed = 0
    ): number => {
      const desiredNames =
        team === 'CT'
          ? site === 'A'
            ? [
                ['Bombsite A', 'A Site North Cover', 'A Site West Flank'],
                ['A Entry South', 'A Lower Landing', 'A Bend West'],
                ['CT Ramp A', 'Connector East', 'Mid Connector Mouth'],
              ][Math.abs(laneChoice) % 3]
            : [
                ['Bombsite B', 'B Platform North', 'B Back Pocket'],
                ['B CT Door', 'B Lower Door', 'CT Catwalk Mid-B'],
                ['B Apps North', 'B Apps South', 'Mid Center North'],
              ][Math.abs(laneChoice) % 3]
          : site === 'A'
            ? ['A Entry South', 'A Bend West', 'Connector East']
            : ['B Apps North', 'B Lower Door', 'B Bend East'];

      const lanePick = pickNodeByNames(desiredNames, seed);
      if (lanePick !== null) return lanePick;

      const candidates = builtMap.navNodes.filter((n) => {
        if (role === 'anchor') return n.zone === site;
        if (role === 'lurker') return n.zone === 'MID' || n.isHoldSpot;
        return team === 'CT' ? n.zone === site || n.zone === 'MID' : n.zone === site;
      });
      if (candidates.length === 0) return Math.floor(Math.random() * builtMap.navNodes.length);
      return candidates[Math.abs(seed) % candidates.length].id;
    };

    const computeBotTacticalPath = (
      pos: THREE.Vector3,
      team: TeamId,
      role: BotRole,
      site: 'A' | 'B',
      laneChoice: number,
      routeSeed: number,
      avoidNodeIds?: Set<number>
    ): number[] => {
      if (matchConfig.gameMode !== 'bomb') {
        const randIdx = Math.floor(Math.random() * builtMap.navNodes.length);
        return findNavPath(pos, randIdx, builtMap.navNodes, {
          jitterSeed: routeSeed,
          avoidNodeIds,
        });
      }

      if (team === 'T') {
        const siteNodeId = pickSiteNodeId(site);
        const lane = Math.abs(laneChoice) % 3;
        if (site === 'A') {
          if (lane === 0) {
            return buildMultiStagePath(
              pos,
              ['A Lane South Corner', 'A Bend West'],
              siteNodeId,
              routeSeed,
              avoidNodeIds,
              [
                'T Spawn East Gate',
                'A Ramp Start',
                'A Lane South Corner',
                'Jalur A Corridor S',
                'Jalur A Corridor N',
                'A Bend East',
                'A Bend West',
                'A Lower Landing',
                'A Final Ramp',
                'A Entry South',
              ]
            );
          }
          if (lane === 1) {
            return buildMultiStagePath(
              pos,
              ['Mid South Entrance', 'Connector East'],
              siteNodeId,
              routeSeed,
              avoidNodeIds,
              [
                'T Spawn Mid Gate',
                'Top Mid Ramp',
                'Mid South Entrance',
                'Mid East Lane',
                'Mid Connector Mouth',
                'Connector West',
                'Connector East',
                'A Lower Landing',
                'A Final Ramp',
                'A Entry South',
              ]
            );
          }
          return buildMultiStagePath(
            pos,
            ['Mid Catwalk Landing', 'CT Spawn Center'],
            siteNodeId,
            routeSeed,
            avoidNodeIds,
            [
              'T Spawn Mid Gate',
              'Top Mid Ramp',
              'Mid South Entrance',
              'Mid West Lane',
              'Mid Center North',
              'Mid Catwalk Ramp',
              'Mid Catwalk Landing',
              'CT Catwalk Corridor',
              'CT Catwalk Mid-B',
              'CT Spawn West',
              'CT Spawn Center',
              'CT Spawn East',
              'CT Ramp A',
              'A CT Door',
            ]
          );
        } else {
          if (lane === 0) {
            return buildMultiStagePath(
              pos,
              ['B Lane South Corner', 'B Apps South'],
              siteNodeId,
              routeSeed,
              avoidNodeIds,
              [
                'T Spawn West Gate',
                'B Ramp Start',
                'B Lane South Corner',
                'Jalur B Corridor S',
                'Jalur B Corridor N',
                'B Bend West',
                'B Bend East',
                'B Apps Ramp Base',
                'B Apps Ramp Top',
                'B Apps South',
                'B Apps North',
                'B Exit Ramp',
                'B Entry',
              ]
            );
          }
          if (lane === 1) {
            return buildMultiStagePath(
              pos,
              ['Mid Center North', 'CT Catwalk Mid-B'],
              siteNodeId,
              routeSeed,
              avoidNodeIds,
              [
                'T Spawn Mid Gate',
                'Top Mid Ramp',
                'Mid South Entrance',
                'Mid West Lane',
                'Mid Center North',
                'Mid Catwalk Ramp',
                'Mid Catwalk Landing',
                'CT Catwalk Corridor',
                'CT Catwalk Mid-B',
                'B Lower Door',
              ]
            );
          }
          return buildMultiStagePath(
            pos,
            ['Mid Catwalk Landing', 'CT Spawn West'],
            siteNodeId,
            routeSeed,
            avoidNodeIds,
            [
              'T Spawn Mid Gate',
              'Top Mid Ramp',
              'Mid South Entrance',
              'Mid West Lane',
              'Mid Center North',
              'Mid Catwalk Ramp',
              'Mid Catwalk Landing',
              'CT Catwalk Corridor',
              'CT Catwalk Mid-B',
              'CT Spawn West',
              'B CT Door',
            ]
          );
        }
      }

      // CT balanced site anchor, forward S-bend control, and Mid/Connector rotation
      const holdGoal = pickHoldNodeId(team, role, site, laneChoice, routeSeed);
      const preferCtNames =
        site === 'A'
          ? ['CT Spawn East', 'CT Ramp A', 'A CT Door', 'A Site North Cover', 'Connector East']
          : ['CT Spawn West', 'B CT Door', 'CT Catwalk Mid-B', 'B Lower Door', 'B Platform North'];
      return findNavPath(pos, holdGoal, builtMap.navNodes, {
        jitterSeed: routeSeed,
        avoidNodeIds,
        preferLaneNames: preferCtNames,
      });
    };

    const createBot = (team: TeamId, idx: number) => {
      const id = `${team}_bot_${idx}`;
      const names = team === 'CT' ? BOT_NAMES_CT : BOT_NAMES_T;
      const name = names[idx % names.length];
      const model = buildBotModel(team, id);
      const spawns = team === 'CT' ? builtMap.ctSpawns : builtMap.tSpawns;
      const sp = spawns[idx % spawns.length];
      const jx = sp.x + (Math.random() - 0.5) * 1.4;
      const jz = sp.z + (Math.random() - 0.5) * 1.4;
      const jFh = builtMap.getFloorHeightAt(jx, jz, sp.y + 0.25);
      const useExact = collidesWithLevel(jx, jFh, jz, 0.36, 1.72, builtMap);
      const spawnX = useExact ? sp.x : jx;
      const spawnZ = useExact ? sp.z : jz;
      const pos = new THREE.Vector3(
        spawnX,
        builtMap.getFloorHeightAt(spawnX, spawnZ, sp.y + 0.25),
        spawnZ
      );
      model.group.position.copy(pos);
      model.setHeadlampEnabled(isNightMap);
      scene.add(model.group);

      const roles: BotRole[] =
        team === 'CT'
          ? ['anchor', 'anchor', 'support', 'lurker', 'entry']
          : ['entry', 'support', 'lurker', 'entry', 'support'];
      const role = roles[idx % roles.length];
      const ctPool: WeaponId[] = ['m4a4', 'm4a1', 'famas', 'aug', 'mp9'];
      const tPool: WeaponId[] = ['ak47', 'ak47', 'galil', 'sg553', 'mac10'];
      const weaponId: WeaponId =
        role === 'lurker' && matchConfig.difficulty !== 'easy' && idx === 2
          ? 'awp'
          : team === 'CT'
            ? ctPool[idx % ctPool.length]
            : tPool[idx % tPool.length];
      const targetSiteChoice: 'A' | 'B' = idx % 2 === 0 ? 'A' : 'B';
      const laneChoice = idx % 3;
      const routeSeed = (idx + 1) * 137 + Math.floor(Math.random() * 1000);
      const initPath = computeBotTacticalPath(
        pos,
        team,
        role,
        targetSiteChoice,
        laneChoice,
        routeSeed
      );

      bots.push({
        id,
        name,
        team,
        role,
        weaponId,
        state: 'advance',
        hp: 100,
        alive: true,
        respawnTimer: 0,
        pos,
        yaw: (team === 'CT' ? (builtMap.ctSpawnYaw ?? Math.PI) : (builtMap.tSpawnYaw ?? 0)) + Math.PI,
        targetYaw: (team === 'CT' ? (builtMap.ctSpawnYaw ?? Math.PI) : (builtMap.tSpawnYaw ?? 0)) + Math.PI,
        pathQueue: initPath,
        targetSiteChoice,
        laneChoice,
        routeSeed,
        holdTimer: 0,
        strafeDir: idx % 2 === 0 ? 1 : -1,
        strafeTimer: 0.5 + Math.random() * 0.4,
        crouching: false,
        ammoInMag: WEAPONS[weaponId].magSize,
        reloadTimer: 0,
        burstShotsLeft: 3,
        fireCooldown: 0.4 + Math.random() * 0.6,
        flashTimer: 0,
        walkPhase: Math.random() * Math.PI * 2,
        lastKnownEnemyPos: new THREE.Vector3(),
        enemyMemoryTimer: 0,
        calloutCooldown: 0,
        kills: 0,
        deaths: 0,
        hasC4: false,
        plantTimer: 0,
        defuseTimer: 0,
        blindTimer: 0,
        utilityUsed: false,
        model,
      });
    };

    const mpRoomCode = multiplayerRoom?.code || null;
    const isMp = Boolean(mpRoomCode);
    let myMpId = mpClient.clientId || 'local';
    let isMpHost = isMp ? initialMpRoomRef.current?.hostId === myMpId : true;

    for (let i = 0; i < ctCount; i++) createBot('CT', i);
    for (let i = 0; i < tCount; i++) createBot('T', i);

    const remotePlayers = new Map<string, RemotePlayerActor>();

    const syncRemoteMembersFromRoom = (room: RoomStateSnapshot, syncVitals = false) => {
      isMpHost = room.hostId === myMpId;
      const activeIds = new Set<string>();
      room.members.forEach((m, idx) => {
        if (m.id === myMpId) {
          playerState.kills = m.kills;
          playerState.deaths = m.deaths;
          playerState.hasC4 = m.hasC4;
          if (syncVitals) {
            playerState.hp = m.hp;
            playerState.armor = m.armor;
            playerState.alive = m.alive;
          }
          return;
        }
        activeIds.add(m.id);
        let rp = remotePlayers.get(m.id);
        if (!rp || rp.team !== m.team) {
          if (rp) {
            scene.remove(rp.model.group);
            rp.model.dispose();
          }
          const spawns = m.team === 'CT' ? builtMap.ctSpawns : builtMap.tSpawns;
          const sp = spawns[idx % spawns.length];
          const initPos = new THREE.Vector3(
            m.x || sp.x,
            m.y || builtMap.getFloorHeightAt(sp.x, sp.z, sp.y + 0.25),
            m.z || sp.z
          );
          const model = buildBotModel(m.team, m.id);
          model.headHitbox.userData = { remotePlayerId: m.id, part: 'head' };
          model.bodyHitbox.userData = { remotePlayerId: m.id, part: 'body' };
          model.group.position.copy(initPos);
          model.group.rotation.y = (m.yaw ?? 0) + Math.PI;
          model.setHeadlampEnabled(isNightMap && m.alive);
          scene.add(model.group);
          rp = {
            id: m.id,
            name: m.name,
            team: m.team,
            hp: m.hp,
            armor: m.armor,
            alive: m.alive,
            kills: m.kills,
            deaths: m.deaths,
            weaponId: m.weaponId,
            hasC4: m.hasC4,
            crouching: m.crouching,
            pos: initPos.clone(),
            targetPos: initPos.clone(),
            yaw: m.yaw,
            targetYaw: m.yaw,
            walkPhase: 0,
            flashTimer: 0,
            model,
          };
          remotePlayers.set(m.id, rp);
        } else {
          rp.name = m.name;
          rp.hp = m.hp;
          rp.armor = m.armor;
          rp.alive = m.alive;
          rp.kills = m.kills;
          rp.deaths = m.deaths;
          rp.hasC4 = m.hasC4;
          rp.weaponId = m.weaponId;
          if (syncVitals && (m.x !== 0 || m.z !== 0)) {
            rp.targetPos.set(m.x, m.y, m.z);
            rp.targetYaw = m.yaw;
          }
        }
        rp.model.group.visible = rp.alive;
      });

      for (const [id, rp] of remotePlayers.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(rp.model.group);
          rp.model.dispose();
          remotePlayers.delete(id);
        }
      }
    };

    if (isMp && initialMpRoomRef.current) {
      syncRemoteMembersFromRoom(initialMpRoomRef.current);
    }

    let ctScore = initialMpRoomRef.current?.ctScore || 0;
    let tScore = initialMpRoomRef.current?.tScore || 0;
    let roundNumber = initialMpRoomRef.current?.roundNumber || 1;
    let freezeTimeSec = initialMpRoomRef.current?.freezeTimeSec ?? 8.0;
    let timeRemainingSec =
      initialMpRoomRef.current?.timeRemainingSec ?? (matchConfig.gameMode === 'bomb' ? 115 : 180);
    let bombState: BombState = initialMpRoomRef.current?.bombState || 'carried';
    let bombSite: 'A' | 'B' | null = initialMpRoomRef.current?.bombSite || null;
    let bombTimerSec = initialMpRoomRef.current?.bombTimerSec ?? 35;
    let bombCarrierName: string | null = null;
    let bombBeepAccum = 0;
    const bombPos = new THREE.Vector3();
    if (initialMpRoomRef.current?.bombPos) {
      bombPos.set(
        initialMpRoomRef.current.bombPos.x,
        initialMpRoomRef.current.bombPos.y,
        initialMpRoomRef.current.bombPos.z
      );
    }
    let roundEndDelay = 0;
    let roundBanner: string | null = null;
    let matchWinner: TeamId | null = initialMpRoomRef.current?.matchWinner || null;
    let activeDefusingBotId: string | null = null;
    let botDefuseProgress = 0;
    let defusingBotName: string | null = null;
    let mpStateSendAccum = 0;
    let mpBotsSendAccum = 0;
    let mpDefuseBroadcastState = false;
    const killFeed: KillFeedItem[] = [];
    const tracers: TracerEffect[] = [];
    const thrownGrenades: ThrownGrenade[] = [];
    const smokeClouds: SmokeCloud[] = [];
    const molotovZones: MolotovZone[] = [];
    const decoyZones: DecoyZone[] = [];
    const flashBursts: FlashBurst[] = [];
    const droppedMags: DroppedMagazine[] = [];

    const spawnDroppedMagazine = (weaponId: WeaponId) => {
      if (spectatorActive || !playerState.alive) return;
      if (weaponId === 'r8' || weaponId === 'nova' || weaponId === 'xm1014') return;

      const isDeagle = weaponId === 'deagle';
      const magGroup3d = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: isDeagle ? 0x3b424d : 0x26292e,
        roughness: 0.36,
        metalness: 0.78,
      });
      const padMat = new THREE.MeshStandardMaterial({
        color: 0x15171b,
        roughness: 0.68,
        metalness: 0.12,
      });
      const bodyGeo = isDeagle
        ? new THREE.BoxGeometry(0.024, 0.115, 0.044)
        : new THREE.BoxGeometry(0.024, 0.125, 0.052);
      const padGeo = isDeagle
        ? new THREE.BoxGeometry(0.03, 0.018, 0.052)
        : new THREE.BoxGeometry(0.028, 0.015, 0.058);

      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      const padMesh = new THREE.Mesh(padGeo, padMat);
      padMesh.position.set(0, isDeagle ? -0.062 : -0.066, 0.002);
      magGroup3d.add(bodyMesh, padMesh);

      // Spawn directly below the viewmodel pistol/rifle grip in world space
      _v1.set(0.18, -0.27, -0.31);
      camera.updateMatrixWorld();
      _v1.applyMatrix4(camera.matrixWorld);

      const vel = new THREE.Vector3(-0.35 + (Math.random() - 0.5) * 0.25, -1.35, 0.18);
      vel.applyQuaternion(camera.quaternion);
      vel.x += playerState.moveSpeedRatio * 0.4 * (Math.random() - 0.5);

      magGroup3d.position.copy(_v1);
      magGroup3d.quaternion.copy(camera.quaternion);
      magGroup3d.rotateX(-0.31);
      scene.add(magGroup3d);

      droppedMags.push({
        group: magGroup3d,
        pos: _v1.clone(),
        vel,
        rotVel: new THREE.Vector3(
          4.5 + Math.random() * 4,
          (Math.random() - 0.5) * 6,
          -3.5 - Math.random() * 4
        ),
        life: 3.0,
        bounced: false,
        dispose: () => {
          bodyGeo.dispose();
          padGeo.dispose();
          bodyMat.dispose();
          padMat.dispose();
        },
      });
    };

    const clearUtilities = () => {
      thrownGrenades.forEach((g) => {
        scene.remove(g.mesh.group);
        g.mesh.dispose();
      });
      thrownGrenades.length = 0;
      smokeClouds.forEach((s) => {
        scene.remove(s.group);
        s.dispose();
      });
      smokeClouds.length = 0;
      molotovZones.forEach((m) => {
        scene.remove(m.group);
        m.dispose();
      });
      molotovZones.length = 0;
      decoyZones.forEach((d) => {
        scene.remove(d.mesh.group);
        d.mesh.dispose();
      });
      decoyZones.length = 0;
      flashBursts.forEach((f) => {
        scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        (f.mesh.material as THREE.Material).dispose();
        if (f.sprite) {
          scene.remove(f.sprite);
          (f.sprite.material as THREE.Material).dispose();
        }
        if (f.light) {
          scene.remove(f.light);
        }
      });
      flashBursts.length = 0;
      droppedMags.forEach((m) => {
        scene.remove(m.group);
        m.dispose();
      });
      droppedMags.length = 0;
    };

    const assignRandomSinglePlayerBomb = () => {
      playerState.hasC4 = false;
      bots.forEach((b) => {
        b.hasC4 = false;
      });
      bombCarrierName = null;
      if (matchConfig.gameMode !== 'bomb') return;

      const tPool: Array<{ kind: 'player' } | { kind: 'bot'; bot: BotActor }> = [];
      if (matchConfig.team === 'T') tPool.push({ kind: 'player' });
      bots.forEach((b) => {
        if (b.team === 'T') tPool.push({ kind: 'bot', bot: b });
      });
      if (tPool.length === 0) return;

      const chosen = tPool[Math.floor(Math.random() * tPool.length)];
      if (chosen.kind === 'player') {
        playerState.hasC4 = true;
        bombCarrierName = matchConfig.playerName;
      } else {
        chosen.bot.hasC4 = true;
        bombCarrierName = chosen.bot.name;
      }
    };

    const syncMpBombCarrierFromRoom = (room: RoomStateSnapshot) => {
      const carrierId = room.bombCarrierId;
      playerState.hasC4 = carrierId === myMpId;
      bots.forEach((b) => {
        b.hasC4 = b.id === carrierId;
      });
      if (!carrierId) {
        bombCarrierName = null;
      } else {
        const mem = room.members.find((m) => m.id === carrierId);
        const bot = bots.find((b) => b.id === carrierId);
        bombCarrierName = mem?.name || bot?.name || 'Terrorist';
      }
    };

    const startNewRound = (mpRoomOverride?: RoomStateSnapshot, tSiteOverride?: 'A' | 'B') => {
      clearUtilities();
      freezeTimeSec = mpRoomOverride?.freezeTimeSec ?? 8.0;
      timeRemainingSec =
        mpRoomOverride?.timeRemainingSec ?? (matchConfig.gameMode === 'bomb' ? 115 : 180);
      bombState = 'carried';
      bombSite = null;
      bombTimerSec = 35;
      bombBeepAccum = 0;
      plantedC4.group.visible = false;
      droppedC4.group.visible = false;
      roundEndDelay = 0;
      roundBanner = null;
      activeDefusingBotId = null;
      botDefuseProgress = 0;
      defusingBotName = null;
      mpDefuseBroadcastState = false;
      playerState.flashBlindAlpha = 0;
      playerState.lastKill = null;
      playerState.killStreak = 0;

      if (playerState.activeWeaponId === 'c4') {
        playerState.activeWeaponId = playerState.primaryId;
        equipWeaponModel(playerState.activeWeaponId);
      }
      playerState.ammoMag[playerState.primaryId] = WEAPONS[playerState.primaryId].magSize;
      playerState.ammoMag[playerState.secondaryId] = WEAPONS[playerState.secondaryId].magSize;
      if (playerState.hasZeus) playerState.ammoMag.zeus = 1;
      spawnPlayer();
      preSpectatorPos.copy(playerState.pos);
      hasPreSpectatorPos = true;

      const tRoundSite: 'A' | 'B' = tSiteOverride || (Math.random() < 0.55 ? 'A' : 'B');

      bots.forEach((b, idx) => {
        const spawns = b.team === 'CT' ? builtMap.ctSpawns : builtMap.tSpawns;
        const sp = spawns[idx % spawns.length];
        const jx = sp.x + (Math.random() - 0.5) * 1.4;
        const jz = sp.z + (Math.random() - 0.5) * 1.4;
        const jFh = builtMap.getFloorHeightAt(jx, jz, sp.y + 0.25);
        const useExact = collidesWithLevel(jx, jFh, jz, 0.36, 1.72, builtMap);
        const spawnX = useExact ? sp.x : jx;
        const spawnZ = useExact ? sp.z : jz;
        b.pos.set(spawnX, builtMap.getFloorHeightAt(spawnX, spawnZ, sp.y + 0.25), spawnZ);
        botStuckMap.delete(b.id);
        b.hp = 100;
        b.alive = true;
        b.state = 'advance';
        b.crouching = false;
        b.ammoInMag = WEAPONS[b.weaponId].magSize;
        b.reloadTimer = 0;
        b.burstShotsLeft = 3;
        b.holdTimer = 0;
        b.enemyMemoryTimer = 0;
        b.plantTimer = 0;
        b.defuseTimer = 0;
        b.blindTimer = 0;
        b.utilityUsed = false;
        b.targetSiteChoice =
          b.team === 'T'
            ? idx % 3 === 0
              ? tRoundSite
              : Math.random() < 0.5
                ? tRoundSite
                : tRoundSite === 'A'
                  ? 'B'
                  : 'A'
            : (idx + roundNumber) % 2 === 0
              ? 'A'
              : 'B';
        b.laneChoice = (idx + roundNumber + Math.floor(Math.random() * 3)) % 3;
        b.routeSeed = Math.floor(Math.random() * 10000);
        b.pathQueue = computeBotTacticalPath(
          b.pos,
          b.team,
          b.role,
          b.targetSiteChoice,
          b.laneChoice,
          b.routeSeed
        );
        b.hasC4 = false;
        const roundYaw =
          (b.team === 'CT' ? (builtMap.ctSpawnYaw ?? Math.PI) : (builtMap.tSpawnYaw ?? 0)) + Math.PI;
        b.yaw = roundYaw;
        b.targetYaw = roundYaw;
        b.model.group.visible = true;
        b.model.setHeadlampEnabled(isNightMap);
        b.model.group.position.copy(b.pos);
        b.model.group.rotation.y = roundYaw;
        b.model.group.scale.y = 1;
      });

      if (mpRoomOverride) {
        syncRemoteMembersFromRoom(mpRoomOverride);
        syncMpBombCarrierFromRoom(mpRoomOverride);
      } else {
        assignRandomSinglePlayerBomb();
      }

      if (matchConfig.gameMode === 'bomb' && matchConfig.team === 'T' && bombCarrierName) {
        triggerRadio(
          playerState.hasC4
            ? 'FASE BELI: Kamu membawa C4! Tanam di Site A atau B.'
            : `FASE BELI: C4 dibawa secara acak oleh ${bombCarrierName}!`
        );
      } else {
        triggerRadio('FASE BELI: Pilih senjata & granat sebelum ronde dimulai!');
      }
      setBuyFeedback(null);
      if (!spectatorActive) {
        setShowBuyMenu(true);
      }
      soundEngine.playFreezeStart();
    };

    const endRound = (winner: TeamId, reason: string) => {
      if (roundEndDelay > 0 || matchWinner) return;
      if (winner === 'CT') ctScore += 1;
      else tScore += 1;
      roundBanner = `${winner === 'CT' ? 'Counter-Terrorists' : 'Terrorists'} Menang! (${reason})`;
      playerState.cash = Math.min(16000, playerState.cash + (winner === matchConfig.team ? 2600 : 1600));
      soundEngine.playRoundWin(winner === matchConfig.team, winner);

      if (ctScore >= matchConfig.targetRounds) {
        matchWinner = 'CT';
      } else if (tScore >= matchConfig.targetRounds) {
        matchWinner = 'T';
      } else {
        roundEndDelay = 2.8;
      }
    };

    const resetFullMatch = () => {
      ctScore = 0;
      tScore = 0;
      roundNumber = 1;
      matchWinner = null;
      killFeed.length = 0;
      playerState.kills = 0;
      playerState.deaths = 0;
      playerState.cash = 3600;
      playerState.armor = 100;
      playerState.hasHelmet = false;
      playerState.hasDefuseKit = false;
      playerState.hasZeus = false;
      playerState.primaryId = defaultPrimary;
      playerState.secondaryId = defaultSecondary;
      playerState.activeWeaponId = defaultPrimary;
      equipWeaponModel(defaultPrimary);
      playerState.utilityCounts = {
        hegrenade: 0,
        flashbang: 0,
        smoke: 0,
        molotov: 0,
        incendiary: 0,
        decoy: 0,
      };
      playerState.ammoRes[playerState.primaryId] = WEAPONS[playerState.primaryId].reserveAmmo;
      playerState.ammoRes[playerState.secondaryId] = WEAPONS[playerState.secondaryId].reserveAmmo;
      bots.forEach((b) => {
        b.kills = 0;
        b.deaths = 0;
      });
      startNewRound();
    };

    spawnPlayer();
    preSpectatorPos.copy(playerState.pos);
    hasPreSpectatorPos = true;
    if (spectatorActive) {
      spectatorPos.set(playerState.pos.x, playerState.pos.y + 4.2, playerState.pos.z);
      playerState.pitch = -0.14;
      camera.position.copy(spectatorPos);
    }
    equipWeaponModel(playerState.activeWeaponId);
    if (isMp && initialMpRoomRef.current) {
      syncMpBombCarrierFromRoom(initialMpRoomRef.current);
    } else {
      assignRandomSinglePlayerBomb();
    }
    if (spectatorActive) {
      triggerRadio('Mode Spectator Aktif — Terbang & Tembus Tembok (V keluar)');
    } else if (isNightMap) {
      triggerRadio(
        matchConfig.gameMode === 'bomb' && matchConfig.team === 'T' && bombCarrierName
          ? playerState.hasC4
            ? 'DUST LINE MALAM: Senter kepala aktif (L) · Kamu membawa C4!'
            : `DUST LINE MALAM: Senter kepala aktif (L) · C4 dibawa ${bombCarrierName}`
          : 'DUST LINE MALAM: Tanpa lampu peta — gunakan senter kepala (L)!'
      );
    } else if (matchConfig.gameMode === 'bomb' && matchConfig.team === 'T' && bombCarrierName) {
      triggerRadio(
        playerState.hasC4
          ? 'FASE BELI: Kamu membawa C4! Tanam di Site A atau B.'
          : `FASE BELI: C4 dibawa secara acak oleh ${bombCarrierName}!`
      );
    } else {
      triggerRadio('FASE BELI: Pilih senjata & granat sebelum ronde dimulai!');
    }
    soundEngine.playFreezeStart();

    const addTracer = (start: THREE.Vector3, end: THREE.Vector3, colorHex: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
      const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      tracers.push({ line, life: 0.068 });
    };

    const pushKillFeed = (
      killer: string,
      killerTeam: TeamId,
      victim: string,
      victimTeam: TeamId,
      weaponId: WeaponId,
      weaponName: string,
      headshot: boolean
    ) => {
      killFeed.unshift({
        id: `${Date.now()}_${Math.random()}`,
        killer,
        killerTeam,
        victim,
        victimTeam,
        weaponId,
        weaponName,
        headshot,
        timestamp: performance.now(),
      });
      if (killFeed.length > 5) killFeed.length = 5;
    };

    const spawnThrownGrenade = (
      id: UtilityWeaponId,
      origin: THREE.Vector3,
      dir: THREE.Vector3,
      throwerName: string,
      throwerTeam: TeamId,
      throwerIsPlayer: boolean
    ) => {
      const mesh = buildThrownGrenadeMesh(id);
      mesh.group.position.copy(origin);
      scene.add(mesh.group);
      const isFire = id === 'molotov' || id === 'incendiary';
      const speed = isFire ? 18.5 : 19.5;
      const vel = dir.clone().multiplyScalar(speed);
      vel.y += 3.8;
      thrownGrenades.push({
        id,
        throwerName,
        throwerTeam,
        throwerIsPlayer,
        pos: origin.clone(),
        vel,
        fuse: isFire
          ? 2.4
          : id === 'flashbang'
            ? 1.15
            : id === 'smoke'
              ? 1.25
              : id === 'decoy'
                ? 1.65
                : 1.4,
        mesh,
      });
    };

    const dropBombAt = (pos: THREE.Vector3) => {
      if (matchConfig.gameMode !== 'bomb' || bombState !== 'carried') return;
      bombState = 'dropped';
      bombCarrierName = null;
      const fh = builtMap.getFloorHeightAt(pos.x, pos.z, pos.y + 0.25);
      bombPos.set(pos.x, fh, pos.z);
      droppedC4.group.position.set(pos.x, fh + 0.08, pos.z);
      droppedC4.group.visible = true;
      playerState.hasC4 = false;
      bots.forEach((b) => {
        b.hasC4 = false;
      });
      if (playerState.activeWeaponId === 'c4') {
        playerState.activeWeaponId = playerState.primaryId;
        equipWeaponModel(playerState.activeWeaponId);
      }
      if (matchConfig.team === 'T') {
        triggerRadio('C4 JATUH! Ambil kembali C4 sebelum waktu habis!');
      }
    };

    const applyDamageToBot = (
      bot: BotActor,
      dmg: number,
      attackerName: string,
      attackerTeam: TeamId,
      attackerIsPlayer: boolean,
      weaponId: WeaponId,
      isHeadshot: boolean,
      attackerId = 'player'
    ) => {
      if (!bot.alive) return;
      bot.hp -= dmg;
      if (attackerIsPlayer) {
        playerState.hitMarkerAt = performance.now();
        if (isHeadshot) playerState.headshotAt = performance.now();
        soundEngine.playHitmarker(isHeadshot);
      }
      if (bot.hp <= 0) {
        bot.alive = false;
        bot.respawnTimer = 3.2;
        bot.deaths += 1;
        bot.model.group.visible = false;
        bot.model.setHeadlampEnabled(false);
        if (activeDefusingBotId === bot.id) {
          activeDefusingBotId = null;
          botDefuseProgress = 0;
          defusingBotName = null;
          if (isMp && isMpHost && mpDefuseBroadcastState) {
            mpDefuseBroadcastState = false;
            mpClient.send({ type: 'mp:bomb_defuse_state', defusing: false, actorName: '', progress: 0 });
          }
        }
        if (bot.hasC4 && bombState === 'carried') {
          if (isMp && isMpHost) {
            mpClient.send({ type: 'mp:bomb_dropped', pos: [bot.pos.x, bot.pos.y, bot.pos.z] });
          } else if (!isMp) {
            dropBombAt(bot.pos);
          }
          bot.hasC4 = false;
        }
        if (attackerIsPlayer) {
          const nowTs = performance.now();
          playerState.kills += 1;
          playerState.killStreak =
            playerState.lastKill && nowTs - playerState.lastKill.timestamp < 5000
              ? playerState.killStreak + 1
              : 1;
          playerState.lastKill = {
            victimName: bot.name,
            weaponName: WEAPONS[weaponId].shortName,
            headshot: isHeadshot,
            streak: playerState.killStreak,
            timestamp: nowTs,
          };
          playerState.cash = Math.min(16000, playerState.cash + (isHeadshot ? 450 : 300));
          soundEngine.playKillConfirm();
          winterOpsProgressRef.current?.({ kills: 1, headshots: isHeadshot ? 1 : 0 });
        } else {
          const killerBot = bots.find((b) => b.name === attackerName);
          if (killerBot) killerBot.kills += 1;
        }
        if (isMp && isMpHost) {
          mpClient.send({
            type: 'mp:bot_killed',
            killerId: attackerIsPlayer ? myMpId : attackerId,
            killerName: attackerName,
            killerTeam: attackerTeam,
            victimId: bot.id,
            victimName: bot.name,
            victimTeam: bot.team,
            weaponId,
            headshot: isHeadshot,
          });
        } else {
          if (matchConfig.gameMode !== 'bomb') {
            if (attackerTeam === 'CT') ctScore += 1;
            else tScore += 1;
          }
          pushKillFeed(
            attackerName,
            attackerTeam,
            bot.name,
            bot.team,
            weaponId,
            WEAPONS[weaponId].shortName,
            isHeadshot
          );
        }
      }
    };

    const applyDamageToPlayer = (
      dmg: number,
      attackerName: string,
      attackerTeam: TeamId,
      weaponId: WeaponId,
      isHeadshot: boolean,
      attackerId = 'bot'
    ) => {
      if (!playerState.alive || spectatorActive) return;
      const attackerEntity =
        bots.find((b) => b.id === attackerId || b.name === attackerName) ||
        remotePlayers.get(attackerId);
      if (attackerEntity) {
        playerState.damageSourcePos = attackerEntity.pos.clone();
      }
      if (isMp) {
        playerState.damageFlashAt = performance.now();
        mpClient.send({
          type: 'mp:take_damage',
          dmg,
          attackerId,
          attackerName,
          attackerTeam,
          weaponId,
          headshot: isHeadshot,
        });
        return;
      }
      const absorbed =
        isHeadshot && !playerState.hasHelmet
          ? 0
          : Math.min(playerState.armor, Math.round(dmg * 0.35));
      playerState.armor -= absorbed;
      playerState.hp -= dmg - absorbed;
      playerState.damageFlashAt = performance.now();
      if (playerState.hp <= 0) {
        playerState.hp = 0;
        playerState.alive = false;
        playerState.respawnTimer = 3.2;
        playerState.deaths += 1;
        winterOpsProgressRef.current?.({ deaths: 1 });
        if (playerState.hasC4 && bombState === 'carried') {
          dropBombAt(playerState.pos);
        }
        const killerBot = bots.find((b) => b.name === attackerName);
        if (killerBot) killerBot.kills += 1;
        if (matchConfig.gameMode !== 'bomb') {
          if (attackerTeam === 'CT') ctScore += 1;
          else tScore += 1;
        }
        pushKillFeed(
          attackerName,
          attackerTeam,
          matchConfig.playerName,
          matchConfig.team,
          weaponId,
          WEAPONS[weaponId].shortName,
          isHeadshot
        );
      }
    };

    const raycaster = new THREE.Raycaster();

    const hasLineOfSight = (from: THREE.Vector3, to: THREE.Vector3, ignoreSmoke = false): boolean => {
      if (!ignoreSmoke) {
        for (let i = 0; i < smokeClouds.length; i++) {
          if (segmentIntersectsSphere(from, to, smokeClouds[i].pos, smokeClouds[i].radius * 0.92)) {
            return false;
          }
        }
      }
      _dir.copy(to).sub(from);
      const dist = _dir.length();
      if (dist < 0.1) return true;
      _dir.divideScalar(dist);
      if (builtMap.raycastWall) {
        const wallDist = builtMap.raycastWall(from, _dir, dist);
        return wallDist >= dist;
      }
      raycaster.set(from, _dir);
      raycaster.far = dist;
      const hits = raycaster.intersectObjects(builtMap.occluders, false);
      return hits.length === 0;
    };

    const detonateGrenade = (g: ThrownGrenade) => {
      const distToPlayer = g.pos.distanceTo(playerState.pos);
      const distScale = Math.max(0.12, 1 - distToPlayer / 45);

      if (g.id === 'hegrenade') {
        soundEngine.playHeExplosion(distScale);
        const burstGeo = new THREE.SphereGeometry(0.55, 16, 12);
        const burstMat = new THREE.MeshBasicMaterial({
          color: 0xff8a2b,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const burst = new THREE.Mesh(burstGeo, burstMat);
        burst.position.copy(g.pos);
        scene.add(burst);

        const flareMat = new THREE.SpriteMaterial({
          map: vfxFireTex,
          color: 0xffb347,
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const flareSprite = new THREE.Sprite(flareMat);
        flareSprite.position.copy(g.pos).add(new THREE.Vector3(0, 0.35, 0));
        flareSprite.scale.set(2.4, 2.4, 1);
        scene.add(flareSprite);

        let blastLight: THREE.PointLight | undefined;
        if (!isSoftwareGl) {
          blastLight = new THREE.PointLight(0xff8c24, 9.5, 18, 2);
          blastLight.position.copy(g.pos).add(new THREE.Vector3(0, 0.6, 0));
          scene.add(blastLight);
        }

        flashBursts.push({
          mesh: burst,
          sprite: flareSprite,
          light: blastLight,
          life: 0.36,
          maxLife: 0.36,
          maxScale: 9.2,
        });

        const maxRadius = 8.5;
        if (playerState.alive && !spectatorActive && distToPlayer <= maxRadius) {
          const dmg = Math.max(10, Math.round(92 * (1 - distToPlayer / maxRadius)));
          applyDamageToPlayer(dmg, g.throwerName, g.throwerTeam, 'hegrenade', false);
        }
        bots.forEach((b) => {
          if (!b.alive) return;
          const d = b.pos.distanceTo(g.pos);
          if (d <= maxRadius && (b.team !== g.throwerTeam || g.throwerIsPlayer)) {
            const dmg = Math.max(12, Math.round(96 * (1 - d / maxRadius)));
            applyDamageToBot(b, dmg, g.throwerName, g.throwerTeam, g.throwerIsPlayer, 'hegrenade', false);
          }
        });
      } else if (g.id === 'flashbang') {
        const flashGeo = new THREE.SphereGeometry(0.45, 12, 10);
        const flashMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const burst = new THREE.Mesh(flashGeo, flashMat);
        burst.position.copy(g.pos);
        scene.add(burst);

        const flareMat = new THREE.SpriteMaterial({
          map: vfxFlareTex,
          color: 0xe0f2fe,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const flareSprite = new THREE.Sprite(flareMat);
        flareSprite.position.copy(g.pos);
        flareSprite.scale.set(2.2, 2.2, 1);
        scene.add(flareSprite);

        let flashLight: THREE.PointLight | undefined;
        if (!isSoftwareGl) {
          flashLight = new THREE.PointLight(0xf0f9ff, 12, 20, 2);
          flashLight.position.copy(g.pos);
          scene.add(flashLight);
        }

        flashBursts.push({
          mesh: burst,
          sprite: flareSprite,
          light: flashLight,
          life: 0.24,
          maxLife: 0.24,
          maxScale: 6.5,
        });

        let playerBlind = 0;
        if (playerState.alive && !spectatorActive && distToPlayer < 26) {
          _v1.set(playerState.pos.x, playerState.pos.y + 1.5, playerState.pos.z);
          if (hasLineOfSight(g.pos, _v1, true)) {
            camera.getWorldDirection(_v2);
            _v3.copy(g.pos).sub(_v1).normalize();
            const facing = Math.max(0.25, (_v2.dot(_v3) + 1) * 0.5);
            const falloff = Math.max(0.2, 1 - distToPlayer / 26);
            playerBlind = Math.min(1, facing * falloff * 1.15);
            playerState.flashBlindAlpha = Math.max(playerState.flashBlindAlpha, playerBlind);
          }
        }
        soundEngine.playFlashbang(playerBlind);

        bots.forEach((b) => {
          if (!b.alive) return;
          const d = b.pos.distanceTo(g.pos);
          if (d < 22) {
            _v1.set(b.pos.x, b.pos.y + 1.4, b.pos.z);
            if (hasLineOfSight(g.pos, _v1, true)) {
              b.blindTimer = Math.max(b.blindTimer, 3.0 * (1 - d / 28));
            }
          }
        });
      } else if (g.id === 'smoke') {
        soundEngine.playSmoke(distScale);
        const group = new THREE.Group();
        const fh = builtMap.getFloorHeightAt(g.pos.x, g.pos.z, g.pos.y + 0.25);
        group.position.set(g.pos.x, fh + 1.15, g.pos.z);
        const mats: THREE.Material[] = [];
        const smokeConfigs: Array<[number, number, number, number, number]> = [
          [0, 0.25, 0, 5.2, 0xdbe2ea],
          [1.35, -0.1, 0.75, 4.4, 0xcbd5e1],
          [-1.3, 0.15, -0.85, 4.5, 0xe2e8f0],
          [0.85, 0.35, -1.25, 4.3, 0xc3cdd9],
          [-0.95, -0.05, 1.3, 4.4, 0xd4dde7],
          [0, 1.25, 0, 4.1, 0xe8eef5],
          [1.75, 0.3, -0.25, 3.8, 0xbec9d6],
          [-1.7, 0.25, 0.35, 3.8, 0xc8d3df],
          [0.25, 0.45, 1.75, 3.9, 0xdce4ed],
          [-0.3, 0.55, -1.75, 3.9, 0xd2dbe6],
          [0.8, 1.35, 0.85, 3.6, 0xe2e8f0],
          [-0.85, 1.2, -0.8, 3.7, 0xd0dae5],
        ];
        smokeConfigs.forEach(([ox, oy, oz, size, hex], idx) => {
          const sMat = new THREE.SpriteMaterial({
            map: vfxSmokeTex,
            color: hex,
            transparent: true,
            opacity: 0.84,
            depthWrite: false,
            rotation: idx * 0.7,
          });
          mats.push(sMat);
          const sp = new THREE.Sprite(sMat);
          sp.position.set(ox, oy, oz);
          sp.scale.set(size, size * 0.88, 1);
          group.add(sp);
        });
        group.scale.setScalar(0.15);
        scene.add(group);
        smokeClouds.push({
          pos: new THREE.Vector3(g.pos.x, fh + 1.1, g.pos.z),
          radius: 3.9,
          life: 12.5,
          maxLife: 12.5,
          group,
          dispose: () => {
            mats.forEach((mat) => mat.dispose());
          },
        });
      } else if (g.id === 'molotov' || g.id === 'incendiary') {
        soundEngine.playMolotov(distScale);
        const group = new THREE.Group();
        const fh = builtMap.getFloorHeightAt(g.pos.x, g.pos.z, g.pos.y + 0.25);
        group.position.set(g.pos.x, fh + 0.04, g.pos.z);
        const geos: THREE.BufferGeometry[] = [];
        const mats: THREE.Material[] = [];
        const flames: THREE.Object3D[] = [];

        const scorchGeo = new THREE.CircleGeometry(4.1, 24);
        const scorchMat = new THREE.MeshBasicMaterial({
          map: vfxSmokeTex,
          color: 0x1a0c05,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        geos.push(scorchGeo);
        mats.push(scorchMat);
        const scorch = new THREE.Mesh(scorchGeo, scorchMat);
        scorch.rotation.x = -Math.PI / 2;
        group.add(scorch);

        const poolGeo = new THREE.CircleGeometry(3.85, 24);
        const poolMat = new THREE.MeshBasicMaterial({
          map: vfxFireTex,
          color: g.id === 'incendiary' ? 0xf97316 : 0xff6b1a,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        geos.push(poolGeo);
        mats.push(poolMat);
        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.02;
        group.add(pool);

        for (let k = 0; k < 14; k++) {
          const ang = (k / 14) * Math.PI * 2 + (k % 2) * 0.25;
          const r = k < 2 ? 0.35 * k : 1.05 + (k % 3) * 0.92;
          const fMat = new THREE.SpriteMaterial({
            map: vfxFireTex,
            color: k % 2 === 0 ? 0xffb347 : 0xff6b1a,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          mats.push(fMat);
          const flame = new THREE.Sprite(fMat);
          const baseScale = k < 2 ? 2.1 : 1.55 + (k % 3) * 0.28;
          flame.position.set(Math.cos(ang) * r, baseScale * 0.42, Math.sin(ang) * r);
          flame.scale.set(baseScale * 0.85, baseScale * 1.25, 1);
          flame.userData.baseW = baseScale * 0.85;
          flame.userData.baseH = baseScale * 1.25;
          group.add(flame);
          flames.push(flame);
        }

        let fireLight: THREE.PointLight | undefined;
        if (!isSoftwareGl) {
          fireLight = new THREE.PointLight(0xff7722, 3.2, 13, 2);
          fireLight.position.set(0, 1.1, 0);
          group.add(fireLight);
        }

        scene.add(group);
        molotovZones.push({
          pos: new THREE.Vector3(g.pos.x, fh, g.pos.z),
          radius: 4.2,
          life: 6.5,
          maxLife: 6.5,
          weaponId: g.id,
          ownerName: g.throwerName,
          ownerTeam: g.throwerTeam,
          ownerIsPlayer: g.throwerIsPlayer,
          group,
          flames,
          fireLight,
          dispose: () => {
            geos.forEach((geo) => geo.dispose());
            mats.forEach((mat) => mat.dispose());
          },
        });
      } else if (g.id === 'decoy') {
        const fh = builtMap.getFloorHeightAt(g.pos.x, g.pos.z, g.pos.y + 0.25);
        const decoyPos = new THREE.Vector3(g.pos.x, fh + 0.08, g.pos.z);
        const decoyMesh = buildThrownGrenadeMesh('decoy');
        decoyMesh.group.position.copy(decoyPos);
        scene.add(decoyMesh.group);
        soundEngine.playGrenadeBounce(distScale);
        decoyZones.push({
          pos: decoyPos,
          life: 9.5,
          pulseTimer: 0.25,
          fakeWeaponId:
            WEAPONS[playerState.primaryId]?.slot === 'primary'
              ? playerState.primaryId
              : playerState.secondaryId,
          mesh: decoyMesh,
        });
      }
    };

    // Desktop mouse & keyboard listeners (PointerLock + fallback Drag-to-Aim!)
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const isTyping =
        mpChatInputFocusedRef.current ||
        (targetEl &&
          (targetEl.tagName === 'INPUT' ||
            targetEl.tagName === 'TEXTAREA' ||
            targetEl.isContentEditable));
      if (isTyping) {
        if (e.code === 'Escape') {
          setShowMpChat(false);
          mpChatInputFocusedRef.current = false;
          targetEl?.blur();
        }
        return;
      }

      if (isMp && (e.code === 'KeyY' || e.code === 'Enter')) {
        e.preventDefault();
        setShowMpChat((prev) => !prev);
        return;
      }

      inputRef.current.keys[e.code] = true;
      if (e.code === 'KeyR') inputRef.current.reloadQueued = true;
      if (e.code === 'KeyT') inputRef.current.inspectQueued = true;
      if (e.code === 'Space') inputRef.current.jumpQueued = true;
      if (e.code === 'KeyE') inputRef.current.interactHold = true;
      if (e.code === 'Digit1') inputRef.current.switchSlotQueued = 'primary';
      if (e.code === 'Digit2') inputRef.current.switchSlotQueued = 'secondary';
      if (e.code === 'Digit3') inputRef.current.switchSlotQueued = 'melee';
      if (e.code === 'Digit4') inputRef.current.switchSlotQueued = 'hegrenade';
      if (e.code === 'Digit5') inputRef.current.switchSlotQueued = 'flashbang';
      if (e.code === 'Digit6') inputRef.current.switchSlotQueued = 'smoke';
      if (e.code === 'Digit7') inputRef.current.switchSlotQueued = 'molotov';
      if (e.code === 'Digit8') inputRef.current.switchSlotQueued = 'incendiary';
      if (e.code === 'Digit9') inputRef.current.switchSlotQueued = 'decoy';
      if (e.code === 'Digit0' || e.code === 'KeyF') inputRef.current.switchSlotQueued = 'bomb';
      if (e.code === 'KeyV') {
        inputRef.current.toggleSpectatorQueued = true;
      }
      if (e.code === 'KeyL') {
        inputRef.current.flashlightToggleQueued = true;
      }
      if (e.code === 'KeyB') setShowBuyMenu((prev) => !prev);
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(true);
      }
      if (e.code === 'Escape') {
        if (showMpChatRef.current) {
          setShowMpChat(false);
        } else {
          setShowPauseMenu((prev) => !prev);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      inputRef.current.keys[e.code] = false;
      if (e.code === 'KeyE') inputRef.current.interactHold = false;
      if (e.code === 'Tab') setShowScoreboard(false);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (overlayOpenRef.current) return;
      const sens = 0.0024 * settingsRef.current.sensitivity;

      if (document.pointerLockElement === renderer.domElement) {
        inputRef.current.yawDelta -= e.movementX * sens;
        inputRef.current.pitchDelta -= e.movementY * sens;
      } else if ((e.buttons & 1 || e.buttons & 2) && mouseDragLastRef.current) {
        const dx = e.clientX - mouseDragLastRef.current.x;
        const dy = e.clientY - mouseDragLastRef.current.y;
        mouseDragLastRef.current = { x: e.clientX, y: e.clientY };
        inputRef.current.yawDelta -= dx * sens * 1.4;
        inputRef.current.pitchDelta -= dy * sens * 1.4;
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (overlayOpenRef.current) return;
      if (e.target === renderer.domElement) {
        mouseDragLastRef.current = { x: e.clientX, y: e.clientY };
        if (document.pointerLockElement !== renderer.domElement && !isTouchUI) {
          try {
            renderer.domElement.requestPointerLock?.();
          } catch {
            // fallback drag-to-aim remains active
          }
        }
        if (e.button === 0) inputRef.current.firing = true;
        if (e.button === 2) inputRef.current.scopeToggleQueued = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) inputRef.current.firing = false;
      if ((e.buttons & 1) === 0 && (e.buttons & 2) === 0) {
        mouseDragLastRef.current = null;
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === renderer.domElement);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let hudSyncTimer = 0;

    const plantBombAt = (site: 'A' | 'B', pos: THREE.Vector3, planterName: string, planterId = myMpId) => {
      bombState = 'planted';
      bombSite = site;
      bombTimerSec = 35;
      bombBeepAccum = 0;
      bombCarrierName = null;
      bombPos.set(pos.x, builtMap.getFloorHeightAt(pos.x, pos.z, pos.y + 0.25), pos.z);
      plantedC4.group.position.copy(bombPos);
      plantedC4.group.visible = true;
      droppedC4.group.visible = false;
      playerState.hasC4 = false;
      playerState.plantProgress = 0;
      bots.forEach((b) => {
        b.hasC4 = false;
        if (b.team === 'CT' && b.alive) {
          b.state = 'retake';
          b.holdTimer = 0;
          b.routeSeed = Math.floor(Math.random() * 10000);
          const gNode = findNearestNodeId(bombPos, builtMap.navNodes);
          b.pathQueue = findNavPath(b.pos, gNode, builtMap.navNodes, {
            jitterSeed: b.routeSeed,
          });
        } else if (b.team === 'T' && b.alive) {
          b.state = 'guard_bomb';
          b.holdTimer = 0;
        }
      });
      if (playerState.activeWeaponId === 'c4') {
        playerState.activeWeaponId = playerState.primaryId;
        equipWeaponModel(playerState.activeWeaponId);
      }
      if (isMp) {
        mpClient.send({
          type: 'mp:bomb_plant',
          site,
          pos: [bombPos.x, bombPos.y, bombPos.z],
          planterId,
          planterName,
        });
      }
      soundEngine.playBombPlant();
      roundBanner = `BOM C4 DITANAM DI SITE ${site}! (${planterName})`;
      window.setTimeout(() => {
        if (!disposed && roundEndDelay === 0 && bombState === 'planted') {
          roundBanner = null;
        }
      }, 2200);
    };

    const offMpMessage = isMp
      ? mpClient.onMessage((msg) => {
          if (disposed) return;
          if (msg.type === 'room:joined') {
            myMpId = msg.clientId;
            syncRemoteMembersFromRoom(msg.room, true);
            syncMpBombCarrierFromRoom(msg.room);
          } else if (msg.type === 'room:state') {
            syncRemoteMembersFromRoom(msg.room);
            syncMpBombCarrierFromRoom(msg.room);
          } else if (msg.type === 'mp:match_started') {
            ctScore = msg.room.ctScore;
            tScore = msg.room.tScore;
            roundNumber = msg.room.roundNumber;
            matchWinner = null;
            killFeed.length = 0;
            startNewRound(msg.room);
          } else if (msg.type === 'mp:round_start') {
            ctScore = msg.room.ctScore;
            tScore = msg.room.tScore;
            roundNumber = msg.room.roundNumber;
            matchWinner = msg.room.matchWinner;
            startNewRound(msg.room, msg.tRoundSite);
          } else if (msg.type === 'mp:round_go') {
            if (freezeTimeSec > 0) {
              freezeTimeSec = 0;
              setShowBuyMenu(false);
              soundEngine.playRoundGo();
              triggerRadio(
                matchConfig.gameMode === 'bomb'
                  ? matchConfig.team === 'T'
                    ? 'RONDE DIMULAI! Serang Site A atau B!'
                    : 'RONDE DIMULAI! Pertahankan Site A & B!'
                  : 'RONDE DIMULAI! Siap bertempur!'
              );
            }
          } else if (msg.type === 'mp:clock') {
            freezeTimeSec = msg.freezeTimeSec;
            timeRemainingSec = msg.timeRemainingSec;
            bombTimerSec = msg.bombTimerSec;
          } else if (msg.type === 'mp:player_moved') {
            const rp = remotePlayers.get(msg.playerId);
            if (rp) {
              rp.targetPos.set(msg.x, msg.y, msg.z);
              rp.targetYaw = msg.yaw;
              rp.crouching = msg.crouching;
              rp.weaponId = msg.weaponId;
            }
          } else if (msg.type === 'mp:fired') {
            const rp = remotePlayers.get(msg.event.shooterId);
            if (rp && rp.alive) {
              rp.flashTimer = 0.06;
              const d = rp.pos.distanceTo(playerState.pos);
              soundEngine.playGunshot(msg.event.weaponId, Math.max(0.08, 1 - d / 52));
              addTracer(
                new THREE.Vector3(...msg.event.origin),
                new THREE.Vector3(...msg.event.endPoint),
                rp.team === 'CT' ? 0x7dd3fc : 0xfb923c
              );
            }
          } else if (msg.type === 'mp:player_damaged') {
            if (msg.targetId === myMpId) {
              playerState.hp = msg.hp;
              playerState.armor = msg.armor;
              playerState.damageFlashAt = performance.now();
              if (msg.hp <= 0) {
                playerState.alive = false;
                playerState.respawnTimer = 3.2;
                winterOpsProgressRef.current?.({ deaths: 1 });
              }
            } else {
              const rp = remotePlayers.get(msg.targetId);
              if (rp) {
                rp.hp = msg.hp;
                rp.armor = msg.armor;
                if (msg.hp <= 0) {
                  rp.alive = false;
                  rp.model.group.visible = false;
                }
              }
            }
          } else if (msg.type === 'mp:player_respawned') {
            if (msg.playerId === myMpId) {
              spawnPlayer();
            } else {
              const rp = remotePlayers.get(msg.playerId);
              if (rp) {
                rp.hp = msg.hp;
                rp.armor = msg.armor;
                rp.alive = true;
                rp.model.group.visible = true;
              }
            }
          } else if (msg.type === 'mp:kill') {
            ctScore = msg.ctScore;
            tScore = msg.tScore;
            matchWinner = msg.matchWinner;
            if (msg.event.killerId === myMpId) {
              const nowTs = performance.now();
              playerState.kills += 1;
              playerState.killStreak =
                playerState.lastKill && nowTs - playerState.lastKill.timestamp < 5000
                  ? playerState.killStreak + 1
                  : 1;
              playerState.lastKill = {
                victimName: msg.event.victimName,
                weaponName: WEAPONS[msg.event.weaponId].shortName,
                headshot: msg.event.headshot,
                streak: playerState.killStreak,
                timestamp: nowTs,
              };
              playerState.cash = Math.min(16000, playerState.cash + (msg.event.headshot ? 450 : 300));
              soundEngine.playKillConfirm();
              winterOpsProgressRef.current?.({
                kills: 1,
                headshots: msg.event.headshot ? 1 : 0,
              });
            }
            if (msg.event.victimId === myMpId) {
              playerState.deaths += 1;
            }
            pushKillFeed(
              msg.event.killerName,
              msg.event.killerTeam,
              msg.event.victimName,
              msg.event.victimTeam,
              msg.event.weaponId,
              WEAPONS[msg.event.weaponId].shortName,
              msg.event.headshot
            );
          } else if (msg.type === 'mp:grenade_thrown') {
            const ev = msg.event;
            spawnThrownGrenade(
              ev.grenadeId,
              new THREE.Vector3(...ev.origin),
              new THREE.Vector3(...ev.dir),
              ev.throwerName,
              ev.throwerTeam,
              false
            );
            const isAlly = ev.throwerTeam === matchConfig.team;
            soundEngine.playGrenadeThrow(ev.grenadeId, isAlly);
            if (isAlly) {
              triggerRadio(
                ev.grenadeId === 'hegrenade'
                  ? `${ev.throwerName}: Fire in the hole!`
                  : ev.grenadeId === 'flashbang'
                    ? `${ev.throwerName}: Flashbang out!`
                    : ev.grenadeId === 'smoke'
                      ? `${ev.throwerName}: Throwing smoke!`
                      : ev.grenadeId === 'decoy'
                        ? `${ev.throwerName}: Decoy out!`
                        : ev.grenadeId === 'incendiary'
                          ? `${ev.throwerName}: Throwing Incendiary!`
                          : `${ev.throwerName}: Throwing Molotov!`
              );
            }
          } else if (msg.type === 'mp:bomb_dropped') {
            bombState = 'dropped';
            bombCarrierName = null;
            const fh = builtMap.getFloorHeightAt(msg.pos[0], msg.pos[2], msg.pos[1] + 0.25);
            bombPos.set(msg.pos[0], fh, msg.pos[2]);
            droppedC4.group.position.set(msg.pos[0], fh + 0.08, msg.pos[2]);
            droppedC4.group.visible = true;
            playerState.hasC4 = false;
            bots.forEach((b) => {
              b.hasC4 = false;
            });
            remotePlayers.forEach((rp) => {
              rp.hasC4 = false;
            });
            if (matchConfig.team === 'T') triggerRadio('C4 JATUH! Ambil kembali C4!');
          } else if (msg.type === 'mp:bomb_picked_up') {
            bombState = 'carried';
            droppedC4.group.visible = false;
            bombCarrierName = msg.carrierName;
            playerState.hasC4 = msg.carrierId === myMpId;
            bots.forEach((b) => {
              b.hasC4 = b.id === msg.carrierId;
            });
            remotePlayers.forEach((rp) => {
              rp.hasC4 = rp.id === msg.carrierId;
            });
            if (matchConfig.team === 'T') {
              triggerRadio(`C4 diambil oleh ${msg.carrierName}!`);
            }
          } else if (msg.type === 'mp:bomb_planted') {
            bombState = 'planted';
            bombSite = msg.site;
            bombTimerSec = msg.bombTimerSec;
            bombBeepAccum = 0;
            bombCarrierName = null;
            bombPos.set(msg.pos[0], msg.pos[1], msg.pos[2]);
            plantedC4.group.position.copy(bombPos);
            plantedC4.group.visible = true;
            droppedC4.group.visible = false;
            playerState.hasC4 = false;
            playerState.plantProgress = 0;
            bots.forEach((b) => {
              b.hasC4 = false;
              if (b.team === 'CT' && b.alive) {
                b.pathQueue = [];
                b.holdTimer = 0;
              }
            });
            soundEngine.playBombPlant();
            roundBanner = `BOM C4 DITANAM DI SITE ${msg.site}! (${msg.planterName})`;
            window.setTimeout(() => {
              if (!disposed && roundEndDelay === 0 && bombState === 'planted') {
                roundBanner = null;
              }
            }, 2200);
          } else if (msg.type === 'mp:bomb_defuse_state') {
            if (msg.defusing) {
              if (botDefuseProgress === 0) soundEngine.playBombDefuseStart();
              botDefuseProgress = msg.progress;
              defusingBotName = msg.actorName;
            } else {
              botDefuseProgress = 0;
              defusingBotName = null;
            }
          } else if (msg.type === 'mp:bomb_defused') {
            bombState = 'defused';
            botDefuseProgress = 0;
            defusingBotName = null;
            plantedC4.group.visible = false;
            soundEngine.playBombDefuse();
          } else if (msg.type === 'mp:bomb_exploded') {
            bombState = 'exploded';
            botDefuseProgress = 0;
            defusingBotName = null;
            plantedC4.group.visible = false;
            soundEngine.playBombExplosion();
          } else if (msg.type === 'mp:round_end') {
            ctScore = msg.ctScore;
            tScore = msg.tScore;
            matchWinner = msg.matchWinner;
            roundBanner = `${msg.winner === 'CT' ? 'Counter-Terrorists' : 'Terrorists'} Menang! (${msg.reason})`;
            playerState.cash = Math.min(16000, playerState.cash + (msg.winner === matchConfig.team ? 2600 : 1600));
            soundEngine.playRoundWin(msg.winner === matchConfig.team, msg.winner);
          } else if (msg.type === 'mp:bots_snapshot' && !isMpHost) {
            msg.bots.forEach((sb) => {
              const localBot = bots.find((b) => b.id === sb.id);
              if (!localBot) return;
              localBot.alive = sb.alive;
              localBot.hp = sb.hp;
              localBot.crouching = sb.crouching;
              localBot.hasC4 = sb.hasC4;
              localBot.pos.lerp(_v3.set(sb.x, sb.y, sb.z), 0.55);
              localBot.yaw = sb.yaw;
              localBot.model.group.visible = sb.alive;
              localBot.model.group.position.copy(localBot.pos);
              localBot.model.group.rotation.y = sb.yaw;
              localBot.model.group.scale.y = sb.crouching ? 0.74 : 1.0;
            });
          } else if (msg.type === 'mp:bot_fire' && !isMpHost) {
            const b = bots.find((x) => x.id === msg.event.botId);
            if (b) b.flashTimer = 0.06;
            const d = new THREE.Vector3(...msg.event.origin).distanceTo(playerState.pos);
            soundEngine.playGunshot(msg.event.weaponId, Math.max(0.08, 1 - d / 48));
            addTracer(
              new THREE.Vector3(...msg.event.origin),
              new THREE.Vector3(...msg.event.endPoint),
              b?.team === 'CT' ? 0x7dd3fc : 0xfb923c
            );
          } else if (msg.type === 'mp:hit_bot' && isMpHost) {
            const targetBot = bots.find((b) => b.id === msg.event.botId);
            if (targetBot && targetBot.alive) {
              applyDamageToBot(
                targetBot,
                msg.event.dmg,
                msg.event.attackerName,
                msg.event.attackerTeam,
                false,
                msg.event.weaponId,
                msg.event.headshot,
                msg.event.attackerId
              );
              const attackerRp = remotePlayers.get(msg.event.attackerId);
              if (attackerRp && targetBot.alive) {
                targetBot.lastKnownEnemyPos.copy(attackerRp.pos);
                targetBot.enemyMemoryTimer = 4.2;
              }
            }
          }
        })
      : null;

    const firePlayerWeapon = () => {
      if (spectatorActive || freezeTimeSec > 0) return;
      const weapon = WEAPONS[playerState.activeWeaponId];
      if (weapon.slot === 'bomb') return; // C4 is planted via Plant button / E
      if (playerState.reloading || playerState.fireCooldown > 0 || !playerState.alive) return;

      if (weapon.slot === 'utility') {
        const uId = weapon.id as UtilityWeaponId;
        if (playerState.utilityCounts[uId] <= 0) return;
        playerState.utilityCounts[uId] -= 1;
        playerState.fireCooldown = 0.45;
        camera.getWorldPosition(_v1);
        camera.getWorldDirection(_dir);
        _v1.addScaledVector(_dir, 0.55);
        spawnThrownGrenade(
          uId,
          _v1,
          _dir,
          matchConfig.playerName,
          matchConfig.team,
          true
        );
        if (isMp) {
          mpClient.send({
            type: 'mp:grenade',
            grenadeId: uId,
            origin: [_v1.x, _v1.y, _v1.z],
            dir: [_dir.x, _dir.y, _dir.z],
          });
        }
        soundEngine.playGrenadeThrow(uId, true);
        triggerRadio(
          uId === 'hegrenade'
            ? `${matchConfig.playerName}: Fire in the hole!`
            : uId === 'flashbang'
              ? `${matchConfig.playerName}: Flashbang out!`
              : uId === 'smoke'
                ? `${matchConfig.playerName}: Throwing smoke!`
                : uId === 'decoy'
                  ? `${matchConfig.playerName}: Decoy out!`
                  : uId === 'incendiary'
                    ? `${matchConfig.playerName}: Throwing Incendiary!`
                    : `${matchConfig.playerName}: Throwing Molotov!`
        );
        playerState.activeWeaponId = playerState.primaryId;
        equipWeaponModel(playerState.activeWeaponId);
        return;
      }

      const isZeus = weapon.id === 'zeus';
      if (weapon.slot !== 'melee' && !isZeus) {
        if (playerState.ammoMag[weapon.id] <= 0) {
          soundEngine.playEmptyClick();
          playerState.fireCooldown = 0.22;
          inputRef.current.reloadQueued = true;
          return;
        }
        playerState.ammoMag[weapon.id] -= 1;
      }

      playerState.fireCooldown = weapon.fireRateMs / 1000;
      const isGun = weapon.slot !== 'melee';
      const crouch = playerState.isCrouching;
      const heat = playerState.sprayHeat;
      const airPenalty = !playerState.onGround ? (crouch ? 0.035 : 0.085) : 0;

      if (isGun) {
        if (crouch) {
          const pitchKick = weapon.recoil * (0.26 + heat * 0.14);
          const yawKick = (Math.random() - 0.5) * weapon.recoil * 0.08;
          playerState.recoilKick = Math.min(0.12, playerState.recoilKick + weapon.recoil * 0.55);
          playerState.pitch = Math.min(Math.PI / 2 - 0.05, playerState.pitch + pitchKick);
          playerState.yaw += yawKick;
          playerState.sprayHeat = Math.min(1.4, heat + (weapon.automatic ? 0.12 : 0.16));
        } else {
          const pitchKick = weapon.recoil * (1.05 + heat * 1.35);
          const yawKick = (Math.random() - 0.5) * weapon.recoil * (0.75 + heat * 1.65);
          playerState.recoilKick = Math.min(0.22, playerState.recoilKick + weapon.recoil * 1.65);
          playerState.pitch = Math.min(Math.PI / 2 - 0.05, playerState.pitch + pitchKick);
          playerState.yaw += yawKick;
          playerState.sprayHeat = Math.min(2.2, heat + (weapon.automatic ? 0.28 : 0.38));
        }
      } else {
        playerState.recoilKick = Math.min(0.14, playerState.recoilKick + weapon.recoil);
      }

      playerState.inspectTimer = 0;
      playerState.weaponFlashTimer = 0.055;
      soundEngine.playGunshot(
        weapon.id,
        1,
        weapon.id === 'm4a1'
          ? playerState.m4a1Suppressed
          : weapon.id === 'usps'
            ? playerState.uspsSuppressed
            : undefined
      );

      let spreadAmount = 0;
      if (isGun) {
        if (crouch) {
          const baseCrouchSpread = playerState.scoped ? weapon.spread * 0.04 : weapon.spread * 0.2;
          const moveSpread = playerState.moveSpeedRatio * 0.004;
          const sprayBloom = heat * weapon.spread * 0.35;
          spreadAmount = baseCrouchSpread + moveSpread + sprayBloom + airPenalty;
        } else {
          const baseStandSpread = playerState.scoped ? weapon.spread * 0.48 : weapon.spread * 2.45;
          const moveSpread = playerState.moveSpeedRatio * 0.052;
          const sprayBloom = heat * weapon.spread * 2.9;
          spreadAmount = baseStandSpread + moveSpread + sprayBloom + airPenalty;
        }
      }

      const enemyBotHitboxes = bots
        .filter((b) => b.alive && b.team !== matchConfig.team)
        .flatMap((b) => [b.model.headHitbox, b.model.bodyHitbox]);

      const enemyRemoteHitboxes: THREE.Object3D[] = [];
      remotePlayers.forEach((rp) => {
        if (rp.alive && rp.team !== matchConfig.team) {
          enemyRemoteHitboxes.push(rp.model.headHitbox, rp.model.bodyHitbox);
        }
      });
      const allEnemyHitboxes = [...enemyBotHitboxes, ...enemyRemoteHitboxes];

      const pellets = weapon.pellets ?? 1;
      const botDmgMap = new Map<string, { bot: BotActor; dmg: number; headshot: boolean }>();
      const remoteDmgMap = new Map<string, { pellets: number; headshot: boolean }>();
      let meleeWallHit = false;
      let meleeHitEnemy = false;

      camera.getWorldPosition(_v1);
      const baseCamDir = new THREE.Vector3();
      camera.getWorldDirection(baseCamDir);

      for (let p = 0; p < pellets; p++) {
        const sx = (Math.random() - 0.5) * spreadAmount;
        const sy = (Math.random() - 0.5) * spreadAmount;
        _dir.copy(baseCamDir);
        _dir.x += sx;
        _dir.y += sy;
        _dir.normalize();

        raycaster.set(_v1, _dir);
        raycaster.far = weapon.range;

        let wallDist = weapon.range;
        let hitAnyWall = false;
        if (builtMap.raycastWall) {
          const hitD = builtMap.raycastWall(_v1, _dir, weapon.range);
          if (hitD < weapon.range) {
            wallDist = hitD;
            hitAnyWall = true;
          }
        } else {
          const wallHits = raycaster.intersectObjects(builtMap.occluders, false);
          if (wallHits.length > 0) {
            wallDist = wallHits[0].distance;
            hitAnyWall = true;
          }
        }
        const enemyHits = raycaster.intersectObjects(allEnemyHitboxes, false);

        let endPoint = _v2.copy(_v1).addScaledVector(_dir, wallDist);

        if (enemyHits.length > 0 && enemyHits[0].distance < wallDist) {
          const hit = enemyHits[0];
          endPoint = hit.point;
          meleeHitEnemy = true;
          const ud = hit.object.userData as {
            botId?: string;
            remotePlayerId?: string;
            part: 'head' | 'body';
          };
          const isHeadshot = ud.part === 'head';

          if (ud.remotePlayerId) {
            const prev = remoteDmgMap.get(ud.remotePlayerId);
            remoteDmgMap.set(ud.remotePlayerId, {
              pellets: (prev?.pellets || 0) + 1,
              headshot: Boolean(prev?.headshot || isHeadshot),
            });
          } else if (ud.botId) {
            const bot = bots.find((b) => b.id === ud.botId);
            if (bot && bot.alive) {
              const pelletDmg = Math.round(weapon.damage * (isHeadshot ? weapon.headshotMultiplier : 1));
              const prev = botDmgMap.get(bot.id);
              botDmgMap.set(bot.id, {
                bot,
                dmg: (prev?.dmg || 0) + pelletDmg,
                headshot: Boolean(prev?.headshot || isHeadshot),
              });
            }
          }
        } else if (hitAnyWall) {
          meleeWallHit = true;
        }

        if (weapon.slot !== 'melee' || isZeus) {
          _v3.copy(_v1).addScaledVector(_dir, 0.5);
          _v3.y -= 0.14;
          addTracer(_v3, endPoint, isZeus ? 0x38bdf8 : 0xfde047);
          if (isMp && p === 0) {
            mpClient.send({
              type: 'mp:fire',
              weaponId: weapon.id,
              origin: [_v3.x, _v3.y, _v3.z],
              endPoint: [endPoint.x, endPoint.y, endPoint.z],
            });
          }
        }
      }

      if (weapon.slot === 'melee' && !isZeus) {
        if (meleeHitEnemy) soundEngine.playKnifeHit(true);
        else if (meleeWallHit) soundEngine.playKnifeHit(false);
      }

      remoteDmgMap.forEach((info, targetId) => {
        playerState.hitMarkerAt = performance.now();
        if (info.headshot) playerState.headshotAt = performance.now();
        soundEngine.playHitmarker(info.headshot);
        mpClient.send({
          type: 'mp:hit_player',
          targetId,
          weaponId: weapon.id,
          part: info.headshot ? 'head' : 'body',
          pelletCount: info.pellets,
        });
      });

      botDmgMap.forEach(({ bot, dmg, headshot }) => {
        if (!bot.alive) return;
        if (isMp && !isMpHost) {
          playerState.hitMarkerAt = performance.now();
          if (headshot) playerState.headshotAt = performance.now();
          soundEngine.playHitmarker(headshot);
          mpClient.send({
            type: 'mp:hit_bot',
            botId: bot.id,
            weaponId: weapon.id,
            dmg,
            headshot,
          });
        } else {
          applyDamageToBot(
            bot,
            dmg,
            matchConfig.playerName,
            matchConfig.team,
            true,
            weapon.id,
            headshot,
            myMpId
          );
          if (bot.alive) {
            bot.lastKnownEnemyPos.copy(playerState.pos);
            bot.enemyMemoryTimer = 4.2;
          }
          bots.forEach((ally) => {
            if (ally.alive && ally.team === bot.team && ally.id !== bot.id) {
              if (ally.pos.distanceTo(bot.pos) < 28) {
                ally.lastKnownEnemyPos.copy(playerState.pos);
                ally.enemyMemoryTimer = 4.0;
              }
            }
          });
        }
      });

      if (isZeus) {
        playerState.hasZeus = false;
        playerState.ammoMag.zeus = 0;
        playerState.activeWeaponId = playerState.primaryId;
        equipWeaponModel(playerState.activeWeaponId);
      }
    };

    const drawRadar = () => {
      const canvas = radarCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const size = canvas.width;
      const half = size / 2;
      const scale = 0.76;

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = 'rgba(16, 22, 18, 0.88)';
      ctx.beginPath();
      ctx.arc(half, half, half - 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(half, half, half - 3, 0, Math.PI * 2);
      ctx.clip();

      ctx.translate(half, half);
      ctx.rotate(playerState.yaw);

      const radarPos = spectatorActive ? spectatorPos : playerState.pos;

      builtMap.minimapWalls.forEach((w) => {
        const dx = (w.x - radarPos.x) * scale;
        const dz = (w.z - radarPos.z) * scale;
        ctx.fillStyle = 'rgba(180, 175, 160, 0.44)';
        ctx.fillRect(dx - (w.w * scale) / 2, dz - (w.d * scale) / 2, w.w * scale, w.d * scale);
      });

      // Bombsite A & B Markers on Radar
      if (matchConfig.gameMode === 'bomb') {
        [builtMap.bombsiteA, builtMap.bombsiteB].forEach((site) => {
          const sx = (site.center.x - radarPos.x) * scale;
          const sz = (site.center.z - radarPos.z) * scale;
          ctx.fillStyle =
            bombState === 'planted' && bombSite === site.id
              ? '#ef4444'
              : 'rgba(245, 158, 11, 0.9)';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(site.id, sx, sz);
        });
      }

      bots.forEach((b) => {
        if (!b.alive) return;
        const isAlly = b.team === matchConfig.team;
        if (!spectatorActive && !isAlly) return;
        const dx = (b.pos.x - radarPos.x) * scale;
        const dz = (b.pos.z - radarPos.z) * scale;
        if (spectatorActive) {
          ctx.fillStyle = b.team === 'CT' ? '#38bdf8' : '#fbbf24';
        } else {
          ctx.fillStyle = '#38bdf8';
        }
        ctx.beginPath();
        ctx.arc(dx, dz, 3.2, 0, Math.PI * 2);
        ctx.fill();
        if (b.hasC4 && (spectatorActive || matchConfig.team === 'T') && bombState === 'carried') {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(dx - 2.5, dz - 2.5, 5, 5);
        }
      });

      remotePlayers.forEach((rp) => {
        if (!rp.alive) return;
        const isAlly = rp.team === matchConfig.team;
        if (!spectatorActive && !isAlly) return;
        const dx = (rp.pos.x - radarPos.x) * scale;
        const dz = (rp.pos.z - radarPos.z) * scale;
        if (spectatorActive) {
          ctx.fillStyle = rp.team === 'CT' ? '#38bdf8' : '#fbbf24';
        } else {
          ctx.fillStyle = '#22d3ee';
        }
        ctx.beginPath();
        ctx.arc(dx, dz, 3.8, 0, Math.PI * 2);
        ctx.fill();
        if (rp.hasC4 && (spectatorActive || matchConfig.team === 'T') && bombState === 'carried') {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(dx - 2.5, dz - 2.5, 5, 5);
        }
      });

      if (matchConfig.gameMode === 'bomb' && (bombState === 'dropped' || bombState === 'planted')) {
        const bx = (bombPos.x - radarPos.x) * scale;
        const bz = (bombPos.z - radarPos.z) * scale;
        ctx.fillStyle = bombState === 'planted' ? '#ef4444' : '#facc15';
        ctx.fillRect(bx - 3, bz - 3, 6, 6);
      }

      ctx.restore();

      ctx.strokeStyle = spectatorActive ? 'rgba(34, 211, 238, 0.48)' : 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(half, half);
      ctx.lineTo(half - 16, half - 26);
      ctx.moveTo(half, half);
      ctx.lineTo(half + 16, half - 26);
      ctx.stroke();

      ctx.fillStyle = spectatorActive ? '#22d3ee' : '#22c55e';
      ctx.beginPath();
      ctx.moveTo(half, half - 5);
      ctx.lineTo(half - 4, half + 4);
      ctx.lineTo(half + 4, half + 4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(half, half, half - 2, 0, Math.PI * 2);
      ctx.stroke();
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      builtMap.update?.(clock.elapsedTime, dt);


      if (inputRef.current.toggleSpectatorQueued) {
        inputRef.current.toggleSpectatorQueued = false;
        spectatorActive = !spectatorActive;
        if (spectatorActive) {
          setShowBuyMenu(false);
          setShowPauseMenu(false);
          if (playerState.alive) {
            preSpectatorPos.copy(playerState.pos);
            hasPreSpectatorPos = true;
            spectatorPos.set(playerState.pos.x, playerState.pos.y + 1.85, playerState.pos.z);
          } else {
            hasPreSpectatorPos = false;
            spectatorPos.set(camera.position.x, Math.max(camera.position.y, 2.2), camera.position.z);
          }
          playerState.scoped = false;
          playerState.reloading = false;
          playerState.reloadMagDropped = false;
          playerState.plantProgress = 0;
          playerState.defuseProgress = 0;
          playerState.flashBlindAlpha = 0;
          inputRef.current.firing = false;
          triggerRadio('Mode Spectator Aktif — Terbang & Tembus Tembok (V keluar)');
        } else {
          if (playerState.alive) {
            if (hasPreSpectatorPos) {
              playerState.pos.copy(preSpectatorPos);
            } else {
              const spawns = matchConfig.team === 'CT' ? builtMap.ctSpawns : builtMap.tSpawns;
              const sp = spawns[0];
              playerState.pos.set(sp.x, builtMap.getFloorHeightAt(sp.x, sp.z, sp.y + 0.25), sp.z);
            }
            playerState.velY = 0;
            playerState.onGround = true;
          } else if (!isMp && matchConfig.gameMode !== 'bomb' && playerState.respawnTimer <= 0) {
            spawnPlayer();
          }
          triggerRadio('Mode Spectator Nonaktif — Kembali ke Posisi Aman');
        }
        soundEngine.playUiClick();
      }

      if (inputRef.current.specFastToggleQueued) {
        inputRef.current.specFastToggleQueued = false;
        spectatorFast = !spectatorFast;
        soundEngine.playUiClick();
      }

      if (inputRef.current.flashlightToggleQueued) {
        inputRef.current.flashlightToggleQueued = false;
        if (playerState.alive || spectatorActive) {
          playerFlashlightOn = !playerFlashlightOn;
          soundEngine.playFlashlightClick(playerFlashlightOn);
        }
      }

      if (inputRef.current.restartMatchQueued) {
        inputRef.current.restartMatchQueued = false;
        if (isMp) {
          if (isMpHost) mpClient.send({ type: 'mp:restart_match' });
        } else {
          const mapSwitched = restartSinglePlayerRef.current?.() ?? false;
          if (!mapSwitched) {
            resetFullMatch();
          }
        }
      }

      if (inputRef.current.skipFreezeQueued) {
        inputRef.current.skipFreezeQueued = false;
        if (isMp) {
          mpClient.send({ type: 'mp:skip_freeze' });
        } else if (freezeTimeSec > 0) {
          freezeTimeSec = 0;
          setShowBuyMenu(false);
          soundEngine.playRoundGo();
          triggerRadio(
            matchConfig.gameMode === 'bomb'
              ? matchConfig.team === 'T'
                ? 'RONDE DIMULAI! Serang Site A atau B!'
                : 'RONDE DIMULAI! Pertahankan Site A & B!'
              : 'RONDE DIMULAI! Siap bertempur!'
          );
        }
      }

      if (inputRef.current.buyRequest) {
        const req = inputRef.current.buyRequest;
        inputRef.current.buyRequest = null;

        const buyWeapon = (wId: WeaponId): { ok: boolean; msg: string } => {
          if (wId === 'c4' || wId === 'knife') {
            return { ok: false, msg: 'Item tidak tersedia untuk dibeli' };
          }
          const wCfg = WEAPONS[wId];
          if (wCfg.slot === 'utility') {
            const uId = wId as UtilityWeaponId;
            const totalUtil =
              playerState.utilityCounts.hegrenade +
              playerState.utilityCounts.flashbang +
              playerState.utilityCounts.smoke +
              playerState.utilityCounts.molotov +
              playerState.utilityCounts.incendiary +
              playerState.utilityCounts.decoy;
            if (playerState.utilityCounts[uId] >= 2 || totalUtil >= 4) {
              return { ok: false, msg: 'Slot granat sudah penuh (maks 4 total / 2 per jenis)' };
            }
            if (playerState.cash < wCfg.price) {
              return { ok: false, msg: `Uang kurang ($${wCfg.price})` };
            }
            playerState.cash -= wCfg.price;
            playerState.utilityCounts[uId] += 1;
            return { ok: true, msg: `${wCfg.name} dibeli (Stok: ${playerState.utilityCounts[uId]})` };
          }

          if (wId === 'zeus' && playerState.hasZeus) {
            playerState.activeWeaponId = 'zeus';
            equipWeaponModel('zeus');
            return { ok: true, msg: 'Zeus x27 siap digunakan!' };
          }
          if (playerState.cash < wCfg.price) {
            return { ok: false, msg: `Uang kurang ($${wCfg.price})` };
          }
          playerState.cash -= wCfg.price;
          if (wCfg.slot === 'primary') {
            playerState.primaryId = wId;
            playerState.previousBuys.primary = wId;
          } else if (wCfg.slot === 'secondary') {
            playerState.secondaryId = wId;
            playerState.previousBuys.secondary = wId;
          } else if (wId === 'zeus') {
            playerState.hasZeus = true;
            playerState.previousBuys.hadZeus = true;
          }
          playerState.ammoMag[wId] = wCfg.magSize;
          playerState.ammoRes[wId] = wCfg.reserveAmmo;
          playerState.activeWeaponId = wId;
          playerState.scoped = false;
          if (wId === 'm4a1') playerState.m4a1Suppressed = true;
          if (wId === 'usps') playerState.uspsSuppressed = true;
          playerState.reloading = false;
          playerState.reloadMagDropped = false;
          soundEngine.stopReloadAudio();
          equipWeaponModel(wId);
          return { ok: true, msg: `${wCfg.name} siap digunakan!` };
        };

        const buyVest = (): { ok: boolean; msg: string } => {
          if (playerState.armor >= 100) return { ok: false, msg: 'Kevlar Vest sudah penuh' };
          if (playerState.cash < 650) return { ok: false, msg: 'Uang tidak cukup ($650)' };
          playerState.cash -= 650;
          playerState.armor = 100;
          playerState.previousBuys.hadVest = true;
          return { ok: true, msg: 'Kevlar Vest (100 Armor) dibeli!' };
        };

        const buyVestHelmet = (): { ok: boolean; msg: string } => {
          if (playerState.hasHelmet && playerState.armor >= 100) {
            return { ok: false, msg: 'Kevlar + Helmet sudah lengkap!' };
          }
          const cost = playerState.hasHelmet ? 650 : playerState.armor >= 100 ? 350 : 1000;
          if (playerState.cash < cost) return { ok: false, msg: `Uang tidak cukup ($${cost})` };
          playerState.cash -= cost;
          playerState.armor = 100;
          playerState.hasHelmet = true;
          playerState.previousBuys.hadHelmet = true;
          return { ok: true, msg: `Kevlar + Helmet dibeli ($${cost})!` };
        };

        const buyDefuseKit = (): { ok: boolean; msg: string } => {
          if (matchConfig.team !== 'CT') {
            return { ok: false, msg: 'Defuse Kit hanya untuk tim CT' };
          }
          if (playerState.hasDefuseKit) return { ok: false, msg: 'Defuse Kit sudah dimiliki' };
          if (playerState.cash < 400) return { ok: false, msg: 'Uang tidak cukup ($400)' };
          playerState.cash -= 400;
          playerState.hasDefuseKit = true;
          playerState.previousBuys.hadKit = true;
          return { ok: true, msg: 'Defuse Kit dibeli (Defuse 2x lebih cepat)!' };
        };

        if (req === 'armor_vest') {
          const res = buyVest();
          if (res.ok) soundEngine.playBuyPurchase();
          setBuyFeedback(res.msg);
        } else if (req === 'armor_helmet') {
          const res = buyVestHelmet();
          if (res.ok) soundEngine.playBuyPurchase();
          setBuyFeedback(res.msg);
        } else if (req === 'defuse_kit') {
          const res = buyDefuseKit();
          if (res.ok) soundEngine.playBuyPurchase();
          setBuyFeedback(res.msg);
        } else if (req === 'rebuy') {
          const prev = playerState.previousBuys;
          const bought: string[] = [];
          if (prev.hadHelmet && (!playerState.hasHelmet || playerState.armor < 100)) {
            if (buyVestHelmet().ok) bought.push('Kevlar+Helm');
          } else if (prev.hadVest && playerState.armor < 100) {
            if (buyVest().ok) bought.push('Kevlar');
          }
          if (prev.hadKit && matchConfig.team === 'CT' && !playerState.hasDefuseKit) {
            if (buyDefuseKit().ok) bought.push('Kit');
          }
          if (prev.primary && buyWeapon(prev.primary).ok) bought.push(WEAPONS[prev.primary].shortName);
          if (prev.secondary && buyWeapon(prev.secondary).ok) bought.push(WEAPONS[prev.secondary].shortName);
          if (prev.hadZeus && !playerState.hasZeus && buyWeapon('zeus').ok) bought.push('Zeus');
          if (bought.length > 0) {
            soundEngine.playBuyPurchase();
            setBuyFeedback(`Beli Ulang: ${bought.join(', ')}`);
          } else {
            setBuyFeedback('Belum ada perlengkapan baru untuk dibeli ulang');
          }
        } else if (req === 'autobuy') {
          const bought: string[] = [];
          const ownedFullRifle = new Set<WeaponId>([
            'm4a1',
            'm4a4',
            'ak47',
            'aug',
            'sg553',
            'awp',
            'scar20',
            'g3sg1',
          ]);
          const priCandidates: WeaponId[] =
            matchConfig.team === 'CT'
              ? ['m4a1', 'm4a4', 'famas', 'ump45', 'mp9']
              : ['ak47', 'galil', 'ump45', 'mac10'];
          if (!ownedFullRifle.has(playerState.primaryId)) {
            const pickedPrimary = priCandidates.find((id) => playerState.cash >= WEAPONS[id].price);
            if (pickedPrimary && pickedPrimary !== playerState.primaryId && buyWeapon(pickedPrimary).ok) {
              bought.push(WEAPONS[pickedPrimary].shortName);
            }
          }
          if ((!playerState.hasHelmet || playerState.armor < 100) && buyVestHelmet().ok) {
            bought.push('Kevlar+Helm');
          } else if (playerState.armor < 100 && buyVest().ok) {
            bought.push('Kevlar');
          }
          if (matchConfig.team === 'CT' && !playerState.hasDefuseKit && buyDefuseKit().ok) {
            bought.push('Kit');
          }
          if (playerState.cash >= 700 && playerState.secondaryId !== 'deagle' && buyWeapon('deagle').ok) {
            bought.push('Deagle');
          }
          if (playerState.cash >= 300 && buyWeapon('smoke').ok) bought.push('Smoke');
          if (playerState.cash >= 200 && buyWeapon('flashbang').ok) bought.push('Flash');
          if (bought.length > 0) {
            soundEngine.playBuyPurchase();
            setBuyFeedback(`Auto Beli: ${bought.join(', ')}`);
          } else {
            setBuyFeedback('Uang tidak cukup untuk Auto Beli');
          }
        } else {
          const res = buyWeapon(req);
          if (res.ok) soundEngine.playBuyPurchase();
          setBuyFeedback(res.msg);
        }
      }

      // Check Bombsite proximity
      const distA = Math.hypot(
        playerState.pos.x - builtMap.bombsiteA.center.x,
        playerState.pos.z - builtMap.bombsiteA.center.z
      );
      const distB = Math.hypot(
        playerState.pos.x - builtMap.bombsiteB.center.x,
        playerState.pos.z - builtMap.bombsiteB.center.z
      );
      const nearBombSite: 'A' | 'B' | null =
        distA <= builtMap.bombsiteA.radius
          ? 'A'
          : distB <= builtMap.bombsiteB.radius
            ? 'B'
            : null;
      const canPlant =
        !spectatorActive &&
        freezeTimeSec <= 0 &&
        matchConfig.gameMode === 'bomb' &&
        matchConfig.team === 'T' &&
        playerState.hasC4 &&
        playerState.alive &&
        bombState === 'carried' &&
        nearBombSite !== null;
      const canDefuse =
        !spectatorActive &&
        freezeTimeSec <= 0 &&
        matchConfig.gameMode === 'bomb' &&
        matchConfig.team === 'CT' &&
        playerState.alive &&
        bombState === 'planted' &&
        Math.hypot(playerState.pos.x - bombPos.x, playerState.pos.z - bombPos.z) <= 4.2;

      if (!pauseRef.current && !matchWinner) {
        if (playerState.flashBlindAlpha > 0) {
          playerState.flashBlindAlpha = Math.max(0, playerState.flashBlindAlpha - dt * 0.42);
        }

        if (!isMp) {
          if (freezeTimeSec > 0) {
            freezeTimeSec = Math.max(0, freezeTimeSec - dt);
            if (freezeTimeSec <= 0) {
              setShowBuyMenu(false);
              soundEngine.playRoundGo();
              triggerRadio(
                matchConfig.gameMode === 'bomb'
                  ? matchConfig.team === 'T'
                    ? 'RONDE DIMULAI! Serang Site A atau B!'
                    : 'RONDE DIMULAI! Pertahankan Site A & B!'
                  : 'RONDE DIMULAI! Siap bertempur!'
              );
            }
          } else if (roundEndDelay > 0) {
            roundEndDelay -= dt;
            if (roundEndDelay <= 0) {
              roundNumber += 1;
              startNewRound();
            }
          } else {
            // Match / Round timers
            if (matchConfig.gameMode === 'bomb') {
              if (bombState === 'planted') {
                bombTimerSec -= dt;
                const beepInterval = bombTimerSec < 10 ? 0.32 : bombTimerSec < 20 ? 0.55 : 0.9;
                bombBeepAccum += dt;
                if (bombBeepAccum >= beepInterval) {
                  bombBeepAccum = 0;
                  soundEngine.playBombBeep(bombTimerSec < 10);
                  plantedC4.ledMesh.visible = !plantedC4.ledMesh.visible;
                }
                if (bombTimerSec <= 0) {
                  bombState = 'exploded';
                  plantedC4.group.visible = false;
                  soundEngine.playBombExplosion();
                  endRound('T', 'C4 Meledak!');
                }
              } else {
                timeRemainingSec = Math.max(0, timeRemainingSec - dt);
                if (timeRemainingSec <= 0) {
                  endRound('CT', 'Waktu Habis');
                }
              }

              const hasCtTeam =
                (matchConfig.team === 'CT' && !spectatorActive) ||
                bots.some((b) => b.team === 'CT');
              const hasTTeam =
                (matchConfig.team === 'T' && !spectatorActive) ||
                bots.some((b) => b.team === 'T');

              const aliveCT =
                (matchConfig.team === 'CT' && playerState.alive && !spectatorActive ? 1 : 0) +
                bots.filter((b) => b.team === 'CT' && b.alive).length;
              const aliveT =
                (matchConfig.team === 'T' && playerState.alive && !spectatorActive ? 1 : 0) +
                bots.filter((b) => b.team === 'T' && b.alive).length;

              if (hasCtTeam && aliveCT === 0 && roundEndDelay === 0) {
                endRound('T', 'Semua CT Tereliminasi');
              } else if (hasTTeam && aliveT === 0 && bombState !== 'planted' && roundEndDelay === 0) {
                endRound('CT', 'Semua Terrorist Tereliminasi');
              }
            } else {
              timeRemainingSec = Math.max(0, timeRemainingSec - dt);
              if (ctScore >= matchConfig.targetKills) matchWinner = 'CT';
              else if (tScore >= matchConfig.targetKills) matchWinner = 'T';
              else if (timeRemainingSec <= 0) {
                matchWinner = ctScore >= tScore ? 'CT' : 'T';
              }
            }
          }
        } else if (bombState === 'planted') {
          const beepInterval = bombTimerSec < 10 ? 0.32 : bombTimerSec < 20 ? 0.55 : 0.9;
          bombBeepAccum += dt;
          if (bombBeepAccum >= beepInterval) {
            bombBeepAccum = 0;
            soundEngine.playBombBeep(bombTimerSec < 10);
            plantedC4.ledMesh.visible = !plantedC4.ledMesh.visible;
          }
        }

        // Dropped C4 pickup & spin animation
        if (bombState === 'dropped') {
          droppedC4.group.rotation.y += dt * 1.8;
          if (
            playerState.alive &&
            !spectatorActive &&
            matchConfig.team === 'T' &&
            Math.hypot(playerState.pos.x - bombPos.x, playerState.pos.z - bombPos.z) < 2.1
          ) {
            if (isMp) {
              mpClient.send({ type: 'mp:bomb_pickup', pickerId: myMpId });
            } else {
              bombState = 'carried';
              droppedC4.group.visible = false;
              playerState.hasC4 = true;
              bombCarrierName = matchConfig.playerName;
              triggerRadio('Kamu mengambil C4! Tanam di Site A atau B!');
              soundEngine.playUiClick();
            }
          }
        }

        // Camera look (allowed even during freeze time so player can orient)
        playerState.yaw += inputRef.current.yawDelta;
        playerState.pitch = THREE.MathUtils.clamp(
          playerState.pitch + inputRef.current.pitchDelta,
          -Math.PI / 2 + 0.08,
          Math.PI / 2 - 0.08
        );
        inputRef.current.yawDelta = 0;
        inputRef.current.pitchDelta = 0;

        // Scope / M4A1 silencer toggle (right-click)
        if (inputRef.current.scopeToggleQueued) {
          inputRef.current.scopeToggleQueued = false;
          if (playerState.alive && !playerState.reloading) {
            if (WEAPONS[playerState.activeWeaponId].hasScope) {
              playerState.scoped = !playerState.scoped;
              soundEngine.playScopeZoom(playerState.scoped);
            } else if (playerState.activeWeaponId === 'm4a1') {
              playerState.m4a1Suppressed = !playerState.m4a1Suppressed;
              currentWeaponModel?.setSilencerVisible?.(playerState.m4a1Suppressed);
              soundEngine.playM4a1SilencerToggle(playerState.m4a1Suppressed);
            } else if (playerState.activeWeaponId === 'usps') {
              playerState.uspsSuppressed = !playerState.uspsSuppressed;
              currentWeaponModel?.setSilencerVisible?.(playerState.uspsSuppressed);
              soundEngine.playUspsSilencerToggle(playerState.uspsSuppressed);
            }
          }
        }
        const targetFov = playerState.scoped
          ? (WEAPONS[playerState.activeWeaponId].scopeFov ?? 26)
          : 72;
        if (Math.abs(camera.fov - targetFov) > 0.2) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 14, dt);
          camera.updateProjectionMatrix();
        }

        // Weapon & Utility switching
        if (inputRef.current.switchSlotQueued) {
          const slot = inputRef.current.switchSlotQueued;
          inputRef.current.switchSlotQueued = null;
          let nextId: WeaponId | null = null;
          if (slot === 'primary') nextId = playerState.primaryId;
          else if (slot === 'secondary') nextId = playerState.secondaryId;
          else if (slot === 'melee') {
            nextId =
              playerState.hasZeus && playerState.activeWeaponId === 'knife' ? 'zeus' : 'knife';
          } else if (slot === 'zeus' && playerState.hasZeus) {
            nextId = 'zeus';
          } else if (slot === 'bomb' && playerState.hasC4) nextId = 'c4';
          else if (
            (slot === 'hegrenade' ||
              slot === 'flashbang' ||
              slot === 'smoke' ||
              slot === 'molotov' ||
              slot === 'incendiary' ||
              slot === 'decoy') &&
            playerState.utilityCounts[slot] > 0
          ) {
            nextId = slot;
          }

          if (nextId && nextId !== playerState.activeWeaponId) {
            playerState.activeWeaponId = nextId;
            playerState.scoped = false;
            playerState.reloading = false;
            playerState.reloadMagDropped = false;
            equipWeaponModel(nextId);
            soundEngine.playWeaponDraw(nextId);
          }
        }

        // Plant / Defuse handling
        const holdingPlantOrFire =
          inputRef.current.interactHold ||
          (playerState.activeWeaponId === 'c4' && inputRef.current.firing);
        if (canPlant && holdingPlantOrFire && roundEndDelay === 0) {
          playerState.plantProgress += dt / 2.6;
          if (playerState.plantProgress >= 1 && nearBombSite) {
            plantBombAt(nearBombSite, playerState.pos, matchConfig.playerName, myMpId);
            winterOpsProgressRef.current?.({ c4Actions: 1 });
          }
        } else {
          playerState.plantProgress = 0;
        }

        if (canDefuse && inputRef.current.interactHold && roundEndDelay === 0) {
          if (playerState.defuseProgress === 0) {
            soundEngine.playBombDefuseStart();
          }
          playerState.defuseProgress += dt / (playerState.hasDefuseKit ? 1.6 : 3.2);
          if (playerState.defuseProgress >= 1) {
            playerState.defuseProgress = 0;
            winterOpsProgressRef.current?.({ c4Actions: 1 });
            if (isMp) {
              mpClient.send({
                type: 'mp:bomb_defuse_complete',
                actorName: matchConfig.playerName,
              });
            } else {
              bombState = 'defused';
              plantedC4.group.visible = false;
              soundEngine.playBombDefuse();
              endRound('CT', 'C4 Berhasil Dijinakkan!');
            }
          }
        } else {
          playerState.defuseProgress = 0;
        }

        // Inspect & Reload logic
        if (inputRef.current.inspectQueued) {
          inputRef.current.inspectQueued = false;
          if (!playerState.reloading && !playerState.scoped && !spectatorActive) {
            playerState.inspectTimer = 2.4;
          }
        }
        if (playerState.inspectTimer > 0) {
          if (playerState.reloading || playerState.scoped || inputRef.current.firing) {
            playerState.inspectTimer = 0;
          } else {
            playerState.inspectTimer = Math.max(0, playerState.inspectTimer - dt);
          }
        }

        if (inputRef.current.reloadQueued) {
          inputRef.current.reloadQueued = false;
          const w = WEAPONS[playerState.activeWeaponId];
          if (
            w.slot !== 'melee' &&
            w.slot !== 'bomb' &&
            w.slot !== 'utility' &&
            !playerState.reloading &&
            playerState.ammoMag[w.id] < w.magSize &&
            playerState.ammoRes[w.id] > 0
          ) {
            playerState.reloading = true;
            playerState.reloadMagDropped = false;
            playerState.inspectTimer = 0;
            playerState.scoped = false;
            playerState.reloadTimer = w.reloadMs / 1000;
            soundEngine.playReload(w.reloadMs / 1000, w.id);
          }
        }

        if (playerState.reloading) {
          playerState.reloadTimer -= dt;
          if (playerState.reloadTimer <= 0) {
            const w = WEAPONS[playerState.activeWeaponId];
            const needed = w.magSize - playerState.ammoMag[w.id];
            const load = Math.min(needed, playerState.ammoRes[w.id]);
            playerState.ammoMag[w.id] += load;
            playerState.ammoRes[w.id] -= load;
            playerState.reloading = false;
            playerState.reloadMagDropped = false;
          }
        }

        // Player Movement & Noclip Spectator Free-Fly Camera
        if (spectatorActive) {
          if (currentWeaponModel) currentWeaponModel.group.visible = false;
          const keys = inputRef.current.keys;
          let forward =
            (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) -
            (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0) -
            inputRef.current.joyY;
          let strafe =
            (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) -
            (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) +
            inputRef.current.joyX;
          let vertical =
            (keys['Space'] || inputRef.current.specUp ? 1 : 0) -
            (keys['KeyC'] || keys['ControlLeft'] || keys['KeyQ'] || inputRef.current.specDown ? 1 : 0);

          const mag = Math.hypot(forward, strafe, vertical);
          if (mag > 1) {
            forward /= mag;
            strafe /= mag;
            vertical /= mag;
          }

          const isTurbo = spectatorFast || Boolean(keys['ShiftLeft'] || keys['ShiftRight']);
          const flySpeed = isTurbo ? 28 : 13.5;

          const sinY = Math.sin(playerState.yaw);
          const cosY = Math.cos(playerState.yaw);
          const cosP = Math.cos(playerState.pitch);
          const sinP = Math.sin(playerState.pitch);

          const dirX = -sinY * cosP * forward + cosY * strafe;
          const dirY = sinP * forward + vertical;
          const dirZ = -cosY * cosP * forward - sinY * strafe;

          spectatorPos.x = THREE.MathUtils.clamp(spectatorPos.x + dirX * flySpeed * dt, -180, 180);
          spectatorPos.y = THREE.MathUtils.clamp(spectatorPos.y + dirY * flySpeed * dt, -40, 110);
          spectatorPos.z = THREE.MathUtils.clamp(spectatorPos.z + dirZ * flySpeed * dt, -180, 180);

          camera.position.copy(spectatorPos);
          _euler.set(playerState.pitch, playerState.yaw, 0, 'YXZ');
          camera.quaternion.setFromEuler(_euler);
          inputRef.current.jumpQueued = false;
          inputRef.current.firing = false;
        } else if (playerState.alive) {
          const keys = inputRef.current.keys;
          const wantsCrouch = Boolean(
            keys['ShiftLeft'] || keys['KeyC'] || keys['ControlLeft'] || inputRef.current.crouching
          );
          const ceilClear = builtMap.getCeilingHeightAt
            ? builtMap.getCeilingHeightAt(playerState.pos.x, playerState.pos.z, playerState.pos.y) -
                playerState.pos.y >=
              1.72
            : true;
          const canStand =
            ceilClear &&
            !collidesWithLevel(
              playerState.pos.x,
              playerState.pos.y,
              playerState.pos.z,
              0.34,
              1.75,
              builtMap,
              0.72
            );
          const crouch = wantsCrouch || (playerState.isCrouching && !canStand);
          playerState.isCrouching = crouch;
          const eyeHeight = crouch ? 1.12 : 1.65;
          const bodyHeight = crouch ? 1.18 : 1.75;
          const moveSpeed =
            freezeTimeSec > 0
              ? 0
              : crouch
                ? 3.6
                : (WEAPONS[playerState.activeWeaponId].moveSpeed ?? 6.2);

          let forward =
            freezeTimeSec > 0
              ? 0
              : (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) -
                (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
          let strafe =
            freezeTimeSec > 0
              ? 0
              : (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) -
                (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);

          if (freezeTimeSec <= 0) {
            forward += -inputRef.current.joyY;
            strafe += inputRef.current.joyX;
          }

          const mag = Math.hypot(forward, strafe);
          if (mag > 1) {
            forward /= mag;
            strafe /= mag;
          }

          const sinY = Math.sin(playerState.yaw);
          const cosY = Math.cos(playerState.yaw);

          const moveX = (-sinY * forward + cosY * strafe) * moveSpeed * dt;
          const moveZ = (-cosY * forward - sinY * strafe) * moveSpeed * dt;

          const prevPx = playerState.pos.x;
          const prevPz = playerState.pos.z;
          moveActorWithCollision(
            playerState.pos,
            moveX,
            moveZ,
            0.34,
            bodyHeight,
            builtMap,
            builtMap.meshCollision ? 0.72 : 0.58
          );

          if (inputRef.current.jumpQueued) {
            inputRef.current.jumpQueued = false;
            if (freezeTimeSec <= 0 && playerState.onGround) {
              playerState.velY = 9.5;
              playerState.onGround = false;
            }
          }

          const floorY = builtMap.getFloorHeightAt(
            playerState.pos.x,
            playerState.pos.z,
            playerState.pos.y
          );
          playerState.velY -= 18.0 * dt;
          const nextY = playerState.pos.y + playerState.velY * dt;
          const ceilY = builtMap.getCeilingHeightAt
            ? builtMap.getCeilingHeightAt(playerState.pos.x, playerState.pos.z, playerState.pos.y)
            : Infinity;
          if (
            playerState.velY > 0 &&
            (nextY + bodyHeight > ceilY - 0.05 ||
              collidesWithLevel(
                playerState.pos.x,
                nextY + bodyHeight - 0.24,
                playerState.pos.z,
                0.26,
                0.24,
                builtMap,
                0.0
              ))
          ) {
            playerState.velY = 0;
          } else {
            playerState.pos.y = nextY;
          }
          if (playerState.pos.y <= floorY) {
            playerState.pos.y = floorY;
            playerState.velY = 0;
            playerState.onGround = true;
          } else if (playerState.pos.y > floorY + 0.12) {
            playerState.onGround = false;
          }

          const actualMoveDist = Math.hypot(playerState.pos.x - prevPx, playerState.pos.z - prevPz);
          const movingSpeed = actualMoveDist / Math.max(dt, 0.001);
          playerState.moveSpeedRatio = THREE.MathUtils.clamp(movingSpeed / 6.2, 0, 1.25);
          if (movingSpeed > 0.8 && playerState.onGround) {
            playerState.walkBob += dt * 10;
            playerState.stepTimer -= dt;
            if (playerState.stepTimer <= 0) {
              soundEngine.playFootstep(crouch ? 0.36 : 1);
              playerState.stepTimer = crouch ? 0.5 : 0.34;
            }
          } else {
            playerState.walkBob = THREE.MathUtils.damp(playerState.walkBob, 0, 8, dt);
          }

          const bobY = Math.sin(playerState.walkBob * 2) * 0.024;
          camera.position.set(
            playerState.pos.x,
            playerState.pos.y + eyeHeight + bobY,
            playerState.pos.z
          );
          _euler.set(playerState.pitch, playerState.yaw, 0, 'YXZ');
          camera.quaternion.setFromEuler(_euler);

          playerState.fireCooldown = Math.max(0, playerState.fireCooldown - dt);
          playerState.recoilKick = THREE.MathUtils.damp(playerState.recoilKick, 0, 14, dt);
          playerState.sprayHeat = THREE.MathUtils.damp(
            playerState.sprayHeat,
            0,
            playerState.isCrouching ? 9.5 : 3.8,
            dt
          );

          const weaponCfg = WEAPONS[playerState.activeWeaponId];
          if (inputRef.current.firing) {
            firePlayerWeapon();
            if (!weaponCfg.automatic) {
              inputRef.current.firing = false;
            }
          }

          if (currentWeaponModel) {
            currentWeaponModel.group.visible = !playerState.scoped;
            currentWeaponModel.updateEffect?.(performance.now() * 0.001);

            let reloadPosX = 0;
            let reloadPosY = 0;
            let reloadPosZ = 0;
            let reloadRotX = 0;
            let reloadRotY = 0;
            let reloadRotZ = 0;

            if (playerState.reloading) {
              const reloadDur = Math.max(0.4, weaponCfg.reloadMs / 1000);
              const p = THREE.MathUtils.clamp(1 - playerState.reloadTimer / reloadDur, 0, 1);
              currentWeaponModel.updateReload?.(p);

              if (!playerState.reloadMagDropped && p >= 0.11) {
                playerState.reloadMagDropped = true;
                spawnDroppedMagazine(weaponCfg.id);
              }

              const enter = Math.min(1, p / 0.14);
              const exit = p > 0.88 ? Math.max(0, (1 - p) / 0.12) : 1;
              const pose = Math.sin(Math.min(enter, exit) * (Math.PI / 2));

              if (weaponCfg.id === 'deagle') {
                // Dedicated Desert Eagle .50 AE two-handed reload choreography
                const magReleaseDip = Math.exp(-Math.pow((p - 0.085) / 0.028, 2));
                const magSlamKick = Math.exp(-Math.pow((p - 0.485) / 0.03, 2));
                const rackPull =
                  p >= 0.71 && p < 0.86
                    ? Math.sin(((p - 0.71) / 0.15) * Math.PI)
                    : 0;
                const slideSnapKick = Math.exp(-Math.pow((p - 0.845) / 0.025, 2));

                reloadPosX = -0.026 * pose - 0.012 * rackPull + 0.008 * slideSnapKick;
                reloadPosY =
                  0.028 * pose -
                  0.012 * magReleaseDip +
                  0.022 * magSlamKick +
                  0.01 * rackPull -
                  0.01 * slideSnapKick;
                reloadPosZ = 0.032 * pose + 0.024 * rackPull - 0.012 * slideSnapKick;

                reloadRotX =
                  0.12 * pose -
                  0.05 * magReleaseDip +
                  0.095 * magSlamKick +
                  0.08 * rackPull -
                  0.08 * slideSnapKick;
                reloadRotY = 0.28 * pose - 0.14 * rackPull;
                reloadRotZ = 0.26 * pose - 0.28 * rackPull;
              } else {
                const magOutBump = Math.exp(-Math.pow((p - 0.13) / 0.035, 2));
                const magSlapBump = Math.exp(-Math.pow((p - 0.61) / 0.035, 2));
                const boltRackBump = Math.exp(-Math.pow((p - 0.82) / 0.045, 2));

                reloadPosX = -0.04 * pose + 0.014 * boltRackBump;
                reloadPosY =
                  0.035 * pose - 0.015 * magOutBump + 0.026 * magSlapBump - 0.012 * boltRackBump;
                reloadPosZ = 0.05 * pose + 0.028 * boltRackBump;

                reloadRotX =
                  0.1 * pose - 0.06 * magOutBump + 0.11 * magSlapBump - 0.09 * boltRackBump;
                reloadRotY = 0.36 * pose;
                reloadRotZ = 0.44 * pose - 0.08 * boltRackBump;
              }
            } else {
              currentWeaponModel.updateReload?.(0);
            }

            let inspectPosX = 0;
            let inspectPosY = 0;
            let inspectPosZ = 0;
            let inspectRotX = 0;
            let inspectRotY = 0;
            let inspectRotZ = 0;

            if (!playerState.reloading && playerState.inspectTimer > 0) {
              const ip = 1 - playerState.inspectTimer / 2.4;
              const env = Math.sin(ip * Math.PI);
              const sweep = Math.sin(ip * Math.PI * 2);
              inspectPosX = -0.075 * env;
              inspectPosY = 0.042 * env;
              inspectPosZ = -0.045 * env;
              inspectRotX = 0.16 * env - 0.08 * sweep;
              inspectRotY = 0.72 * env + 0.18 * sweep;
              inspectRotZ = -0.34 * env;
            }

            weaponAnchor.position.set(
              Math.cos(playerState.walkBob) * 0.012 + reloadPosX + inspectPosX,
              Math.sin(playerState.walkBob * 2) * 0.01 + reloadPosY + inspectPosY,
              playerState.recoilKick + reloadPosZ + inspectPosZ
            );
            weaponAnchor.rotation.set(
              playerState.recoilKick * 1.35 + reloadRotX + inspectRotX,
              reloadRotY + inspectRotY,
              reloadRotZ + inspectRotZ
            );

            if (playerState.weaponFlashTimer > 0) {
              playerState.weaponFlashTimer -= dt;
              currentWeaponModel.muzzleFlash.visible = true;
              currentWeaponModel.muzzleFlash.rotation.z += 0.8;
              const isSuppressedShot =
                weaponCfg.id === 'm4a1'
                  ? playerState.m4a1Suppressed
                  : weaponCfg.id === 'usps'
                    ? playerState.uspsSuppressed
                    : Boolean(weaponCfg.suppressed);
              muzzleLight.intensity = isSuppressedShot ? 1.6 : 4.2;
            } else {
              currentWeaponModel.muzzleFlash.visible = false;
              muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 65);
            }
          }
        } else {
          if (currentWeaponModel) currentWeaponModel.group.visible = false;
          if (!isMp && matchConfig.gameMode !== 'bomb') {
            playerState.respawnTimer -= dt;
            if (playerState.respawnTimer <= 0) {
              spawnPlayer();
            }
          }
          camera.position.set(playerState.pos.x, playerState.pos.y + 2.0, playerState.pos.z);
          _euler.set(-0.35, playerState.yaw, 0.25, 'YXZ');
          camera.quaternion.setFromEuler(_euler);
        }

        // Smooth interpolation for remote multiplayer players & outbound player sync
          if (isMp) {
          remotePlayers.forEach((rp) => {
            if (!rp.alive) {
              rp.model.group.visible = false;
              rp.model.setHeadlampEnabled(false);
              return;
            }
            rp.model.group.visible = true;
            rp.model.setHeadlampEnabled(isNightMap);
            const moveDelta = rp.pos.distanceTo(rp.targetPos);
            rp.pos.lerp(rp.targetPos, Math.min(1, dt * 16));
            rp.yaw = lerpAngle(rp.yaw, rp.targetYaw, dt * 18);
            if (moveDelta > 0.02) {
              rp.walkPhase += dt * 8.5;
              rp.model.leftLeg.rotation.x = Math.sin(rp.walkPhase) * 0.38;
              rp.model.rightLeg.rotation.x = -Math.sin(rp.walkPhase) * 0.38;
            } else {
              rp.model.leftLeg.rotation.x = THREE.MathUtils.damp(rp.model.leftLeg.rotation.x, 0, 10, dt);
              rp.model.rightLeg.rotation.x = THREE.MathUtils.damp(rp.model.rightLeg.rotation.x, 0, 10, dt);
            }
            if (rp.flashTimer > 0) {
              rp.flashTimer -= dt;
              rp.model.muzzleFlash.visible = true;
            } else {
              rp.model.muzzleFlash.visible = false;
            }
            rp.model.group.scale.y = THREE.MathUtils.damp(
              rp.model.group.scale.y,
              rp.crouching ? 0.74 : 1.0,
              12,
              dt
            );
            rp.model.group.position.copy(rp.pos);
            rp.model.group.rotation.y = rp.yaw + Math.PI;
          });

          mpStateSendAccum += dt;
          if (mpStateSendAccum >= 0.05) {
            mpStateSendAccum = 0;
            const keys = inputRef.current.keys;
            const isCrouch = Boolean(
              keys['ShiftLeft'] || keys['KeyC'] || keys['ControlLeft'] || inputRef.current.crouching
            );
            mpClient.send({
              type: 'mp:player_update',
              x: Number(playerState.pos.x.toFixed(3)),
              y: Number(playerState.pos.y.toFixed(3)),
              z: Number(playerState.pos.z.toFixed(3)),
              yaw: Number(playerState.yaw.toFixed(3)),
              pitch: Number(playerState.pitch.toFixed(3)),
              crouching: isCrouch,
              weaponId: playerState.activeWeaponId,
            });
          }
        }

        // Radio callout countdown
        if (radioCalloutTimer > 0) {
          radioCalloutTimer -= dt;
          if (radioCalloutTimer <= 0) radioCallout = null;
        }

        // Update Competitive Tactical Bots AI
        const diffAccuracy =
          matchConfig.difficulty === 'easy'
            ? 0.21
            : matchConfig.difficulty === 'normal'
              ? 0.11
              : 0.05;
        const diffBurstDelay =
          matchConfig.difficulty === 'easy'
            ? 0.65
            : matchConfig.difficulty === 'normal'
              ? 0.36
              : 0.22;
        const diffTurnSpeed =
          matchConfig.difficulty === 'easy'
            ? 4.6
            : matchConfig.difficulty === 'normal'
              ? 7.8
              : 12.2;

        const canBotOccupy = (bot: BotActor, nx: number, nz: number, radius = 0.36): boolean => {
          const fh = builtMap.getFloorHeightAt(nx, nz, bot.pos.y);
          if (fh - bot.pos.y > 0.65) return false;
          return !collidesWithLevel(nx, Math.max(bot.pos.y, fh), nz, radius, 1.72, builtMap);
        };

        const pickClearRandomNodeId = (excludePos?: THREE.Vector3): number => {
          const valid = builtMap.navNodes.filter((n) => {
            if (excludePos && n.pos.distanceToSquared(excludePos) < 4) return false;
            return !collidesWithLevel(n.pos.x, n.pos.y, n.pos.z, 0.36, 1.72, builtMap);
          });
          if (valid.length === 0) return Math.floor(Math.random() * builtMap.navNodes.length);
          return valid[Math.floor(Math.random() * valid.length)].id;
        };

        const canBotShortcutTo = (fromPos: THREE.Vector3, toPos: THREE.Vector3): boolean => {
          const dx = toPos.x - fromPos.x;
          const dz = toPos.z - fromPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.05) return true;
          if (dist > 4.6 || Math.abs(toPos.y - fromPos.y) > 1.15) return false;

          const nx = dx / dist;
          const nz = dz / dist;
          const px = -nz * 0.44;
          const pz = nx * 0.44;

          const steps = Math.max(2, Math.ceil(dist / 0.45));
          let prevY = builtMap.getFloorHeightAt(fromPos.x, fromPos.z, fromPos.y);
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const sx = fromPos.x + dx * t;
            const sz = fromPos.z + dz * t;
            const fh = builtMap.getFloorHeightAt(sx, sz, prevY);
            if (Math.abs(fh - prevY) > 0.34) return false;
            if (collidesWithLevel(sx, fh, sz, 0.44, 1.72, builtMap, 0.24)) return false;
            prevY = fh;
          }

          if (
            !hasLineOfSight(
              _v1.set(fromPos.x, fromPos.y + 0.55, fromPos.z),
              _v2.set(toPos.x, toPos.y + 0.55, toPos.z),
              true
            ) ||
            !hasLineOfSight(
              _v1.set(fromPos.x, fromPos.y + 1.25, fromPos.z),
              _v2.set(toPos.x, toPos.y + 1.25, toPos.z),
              true
            ) ||
            !hasLineOfSight(
              _v1.set(fromPos.x + px, fromPos.y + 0.85, fromPos.z + pz),
              _v2.set(toPos.x + px, toPos.y + 0.85, toPos.z + pz),
              true
            ) ||
            !hasLineOfSight(
              _v1.set(fromPos.x - px, fromPos.y + 0.85, fromPos.z - pz),
              _v2.set(toPos.x - px, toPos.y + 0.85, toPos.z - pz),
              true
            )
          ) {
            return false;
          }
          return true;
        };

        const moveBotAlong = (bot: BotActor, moveX: number, moveZ: number): boolean => {
          let tracker = botStuckMap.get(bot.id);
          if (!tracker) {
            tracker = {
              lastX: bot.pos.x,
              lastZ: bot.pos.z,
              timer: 0,
              sidestepDir: bot.strafeDir || 1,
              sidestepTimer: 0,
              avoidNodeIds: new Set<number>(),
            };
            botStuckMap.set(bot.id, tracker);
          }

          const stepLen = Math.hypot(moveX, moveZ);
          if (stepLen < 0.0005) return false;

          let effX = moveX;
          let effZ = moveZ;

          // Soft separation from other bots AND alive player to avoid doorway bottlenecks
          let sepX = 0;
          let sepZ = 0;
          for (let b = 0; b < bots.length; b++) {
            const other = bots[b];
            if (other === bot || !other.alive) continue;
            const dx = bot.pos.x - other.pos.x;
            const dz = bot.pos.z - other.pos.z;
            const distSq = dx * dx + dz * dz;
            if (distSq < 0.81 && distSq > 0.0001) {
              const d = Math.sqrt(distSq);
              const force = (0.9 - d) / 0.9;
              sepX += (dx / d) * force * 0.048;
              sepZ += (dz / d) * force * 0.048;
            }
          }
          if (playerState.alive && !spectatorActive) {
            const pdx = bot.pos.x - playerState.pos.x;
            const pdz = bot.pos.z - playerState.pos.z;
            const pDistSq = pdx * pdx + pdz * pdz;
            if (pDistSq < 0.81 && pDistSq > 0.0001) {
              const d = Math.sqrt(pDistSq);
              const force = (0.9 - d) / 0.9;
              sepX += (pdx / d) * force * 0.05;
              sepZ += (pdz / d) * force * 0.05;
            }
          }
          effX += sepX;
          effZ += sepZ;

          if (tracker.sidestepTimer > 0) {
            const nx = moveX / stepLen;
            const nz = moveZ / stepLen;
            const perpX = -nz * tracker.sidestepDir;
            const perpZ = nx * tracker.sidestepDir;
            effX = (nx * 0.35 + perpX * 0.9) * stepLen + sepX;
            effZ = (nz * 0.35 + perpZ * 0.9) * stepLen + sepZ;
          }

          const bx0 = bot.pos.x;
          const bz0 = bot.pos.z;
          const botStepUp = builtMap.meshCollision ? 0.72 : 0.58;
          const blockedPrimary = moveActorWithCollision(
            bot.pos,
            effX,
            effZ,
            0.36,
            1.72,
            builtMap,
            botStepUp
          );
          let movedDist = Math.hypot(bot.pos.x - bx0, bot.pos.z - bz0);

          if (blockedPrimary && movedDist < stepLen * 0.25) {
            const nx = moveX / stepLen;
            const nz = moveZ / stepLen;
            const dirs = [tracker.sidestepDir, -tracker.sidestepDir];
            for (let i = 0; i < dirs.length; i++) {
              const d = dirs[i];
              const sx = -nz * d * stepLen;
              const sz = nx * d * stepLen;
              const bx1 = bot.pos.x;
              const bz1 = bot.pos.z;
              moveActorWithCollision(bot.pos, sx, sz, 0.36, 1.72, builtMap, botStepUp);
              if (Math.hypot(bot.pos.x - bx1, bot.pos.z - bz1) > stepLen * 0.25) {
                tracker.sidestepDir = d;
                movedDist = stepLen;
                break;
              }
            }
          }

          return movedDist < 0.0005;
        };

        const alertAllies = (sender: BotActor, enemyPos: THREE.Vector3, msg: string) => {
          const spottedNode =
            builtMap.navNodes[findNearestNodeId(enemyPos, builtMap.navNodes)];
          const isSiteAlert =
            spottedNode && (spottedNode.zone === 'A' || spottedNode.zone === 'B');

          for (let k = 0; k < bots.length; k++) {
            const ally = bots[k];
            if (!ally.alive || ally.team !== sender.team || ally.id === sender.id) continue;
            const dAlly = ally.pos.distanceTo(sender.pos);
            if (dAlly < 32) {
              ally.lastKnownEnemyPos.copy(enemyPos);
              ally.enemyMemoryTimer = 4.4;
            }
            // Live competitive rotation: off-site CT defenders rotate promptly when a site push is spotted
            if (
              matchConfig.gameMode === 'bomb' &&
              sender.team === 'CT' &&
              isSiteAlert &&
              spottedNode &&
              (spottedNode.zone === 'A' || spottedNode.zone === 'B') &&
              bombState !== 'planted' &&
              ally.targetSiteChoice !== spottedNode.zone &&
              (ally.state === 'advance' || ally.state === 'hold_angle') &&
              ally.role !== 'anchor'
            ) {
              ally.targetSiteChoice = spottedNode.zone;
              ally.holdTimer = 0;
              ally.laneChoice = (ally.laneChoice + 1) % 3;
              ally.pathQueue = computeBotTacticalPath(
                ally.pos,
                'CT',
                ally.role,
                spottedNode.zone,
                ally.laneChoice,
                ally.routeSeed,
                botStuckMap.get(ally.id)?.avoidNodeIds
              );
            }
          }
          if (sender.team === matchConfig.team && sender.calloutCooldown <= 0) {
            sender.calloutCooldown = 5.5;
            triggerRadio(`${sender.name}: ${msg}`);
          }
        };

        // Determine closest alive CT bot for bomb defusal priority
        let closestCTBotId: string | null = null;
        if (matchConfig.gameMode === 'bomb' && bombState === 'planted') {
          let bestCTDist = Infinity;
          for (let i = 0; i < bots.length; i++) {
            const b = bots[i];
            if (b.team === 'CT' && b.alive) {
              const d = Math.hypot(b.pos.x - bombPos.x, b.pos.z - bombPos.z);
              if (d < bestCTDist) {
                bestCTDist = d;
                closestCTBotId = b.id;
              }
            }
          }
          if (activeDefusingBotId) {
            const activeBot = bots.find((b) => b.id === activeDefusingBotId);
            if (!activeBot || !activeBot.alive) {
              activeDefusingBotId = null;
              botDefuseProgress = 0;
              defusingBotName = null;
            }
          }
        } else {
          activeDefusingBotId = null;
          botDefuseProgress = 0;
          defusingBotName = null;
        }

        if (!isMp || isMpHost) {
          bots.forEach((bot, idx) => {
            if (!bot.alive) {
              if (matchConfig.gameMode !== 'bomb') {
                bot.respawnTimer -= dt;
                if (bot.respawnTimer <= 0) {
                  const spawns = bot.team === 'CT' ? builtMap.ctSpawns : builtMap.tSpawns;
                  const sp = spawns[(idx + Math.floor(Math.random() * 3)) % spawns.length];
                  const jx = sp.x + (Math.random() - 0.5) * 1.4;
                  const jz = sp.z + (Math.random() - 0.5) * 1.4;
                  const jFh = builtMap.getFloorHeightAt(jx, jz, sp.y + 0.25);
                  const useExact = collidesWithLevel(jx, jFh, jz, 0.36, 1.72, builtMap);
                  const spawnX = useExact ? sp.x : jx;
                  const spawnZ = useExact ? sp.z : jz;
                  bot.pos.set(spawnX, builtMap.getFloorHeightAt(spawnX, spawnZ, sp.y + 0.25), spawnZ);
                  botStuckMap.delete(bot.id);
                  bot.hp = 100;
                  bot.alive = true;
                  bot.state = 'advance';
                  bot.crouching = false;
                  bot.ammoInMag = WEAPONS[bot.weaponId].magSize;
                  bot.reloadTimer = 0;
                  bot.enemyMemoryTimer = 0;
                  bot.fireCooldown = 0.6;
                  const randNode = pickClearRandomNodeId(bot.pos);
                  bot.pathQueue = findNavPath(bot.pos, randNode, builtMap.navNodes);
                  bot.model.group.visible = true;
                  bot.model.setHeadlampEnabled(isNightMap);
                  bot.model.group.position.copy(bot.pos);
                  bot.model.group.scale.y = 1;
                }
              }
              return;
            }

            if (freezeTimeSec > 0) {
              bot.model.muzzleFlash.visible = false;
              bot.model.leftLeg.rotation.x = 0;
              bot.model.rightLeg.rotation.x = 0;
              return;
            }

            if (bot.flashTimer > 0) {
              bot.flashTimer -= dt;
              bot.model.muzzleFlash.visible = true;
            } else {
              bot.model.muzzleFlash.visible = false;
            }

            bot.blindTimer = Math.max(0, bot.blindTimer - dt);
            bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);
            bot.calloutCooldown = Math.max(0, bot.calloutCooldown - dt);
            bot.enemyMemoryTimer = Math.max(0, bot.enemyMemoryTimer - dt);

            // T bot automatically picks up dropped C4 when walking near it
            if (
              matchConfig.gameMode === 'bomb' &&
              bombState === 'dropped' &&
              bot.team === 'T' &&
              Math.hypot(bot.pos.x - bombPos.x, bot.pos.z - bombPos.z) < 2.2
            ) {
              if (isMp && isMpHost) {
                mpClient.send({ type: 'mp:bomb_pickup', pickerId: bot.id });
              } else {
                bombState = 'carried';
                droppedC4.group.visible = false;
                bot.hasC4 = true;
                bombCarrierName = bot.name;
                if (matchConfig.team === 'T') {
                  triggerRadio(`${bot.name}: Saya membawa C4!`);
                }
              }
            }

            // Reload timer
            if (bot.reloadTimer > 0) {
              bot.reloadTimer -= dt;
              if (bot.reloadTimer <= 0) {
                bot.ammoInMag = WEAPONS[bot.weaponId].magSize;
                bot.burstShotsLeft = 3;
              }
            }

            // 1. Line of Sight Enemy Scan (Human local player + Remote human players + Bots)
            let nearestEnemyPos: THREE.Vector3 | null = null;
            let nearestEnemyBot: BotActor | null = null;
            let nearestEnemyRemote: RemotePlayerActor | null = null;
            let nearestIsPlayer = false;
            let bestDist = bot.weaponId === 'awp' ? 62 : 48;

            _v1.set(bot.pos.x, bot.pos.y + (bot.crouching ? 1.15 : 1.48), bot.pos.z);

            if (playerState.alive && !spectatorActive && bot.team !== matchConfig.team) {
              _v2.set(playerState.pos.x, playerState.pos.y + 1.38, playerState.pos.z);
              const d = _v1.distanceTo(_v2);
              if (d < bestDist && hasLineOfSight(_v1, _v2)) {
                bestDist = d;
                nearestEnemyPos = _v2.clone();
                nearestIsPlayer = true;
                nearestEnemyBot = null;
                nearestEnemyRemote = null;
              }
            }

            if (isMp) {
              for (const rp of remotePlayers.values()) {
                if (!rp.alive || rp.team === bot.team) continue;
                _v2.set(rp.pos.x, rp.pos.y + (rp.crouching ? 1.12 : 1.4), rp.pos.z);
                const d = _v1.distanceTo(_v2);
                if (d < bestDist && hasLineOfSight(_v1, _v2)) {
                  bestDist = d;
                  nearestEnemyPos = _v2.clone();
                  nearestIsPlayer = false;
                  nearestEnemyBot = null;
                  nearestEnemyRemote = rp;
                }
              }
            }

            for (let j = 0; j < bots.length; j++) {
              const other = bots[j];
              if (!other.alive || other.team === bot.team) continue;
              _v2.set(other.pos.x, other.pos.y + (other.crouching ? 1.12 : 1.4), other.pos.z);
              const d = _v1.distanceTo(_v2);
              if (d < bestDist && hasLineOfSight(_v1, _v2)) {
                bestDist = d;
                nearestEnemyPos = _v2.clone();
                nearestIsPlayer = false;
                nearestEnemyBot = other;
                nearestEnemyRemote = null;
              }
            }

            let isMoving = false;
            let botMoveSpeed = 3.9;

            // 2. Tactical Finite State Machine (with CT Defuse & T Bomb Priority)
            const dBomb = Math.hypot(bot.pos.x - bombPos.x, bot.pos.z - bombPos.z);
            const isDefuserAvailable =
              !activeDefusingBotId || activeDefusingBotId === bot.id;
            const canStickDefuse =
              bot.team === 'CT' &&
              bombState === 'planted' &&
              isDefuserAvailable &&
              dBomb < 3.5 &&
              (!nearestEnemyPos || bestDist > 4.8 || bombTimerSec < 15);

            const carrierTargetSite =
              bot.targetSiteChoice === 'A' ? builtMap.bombsiteA : builtMap.bombsiteB;
            const dCarrierSite = Math.hypot(
              bot.pos.x - carrierTargetSite.center.x,
              bot.pos.z - carrierTargetSite.center.z
            );
            const dyCarrierSite = Math.abs(bot.pos.y - carrierTargetSite.center.y);
            const canCommitPlant =
              matchConfig.gameMode === 'bomb' &&
              bot.hasC4 &&
              bombState === 'carried' &&
              dCarrierSite <= Math.max(5.8, carrierTargetSite.radius * 0.92) &&
              dyCarrierSite < 2.2 &&
              (!nearestEnemyPos || bestDist > 9.5 || bot.plantTimer > 0.65);

            if (canStickDefuse) {
              bot.state = 'defuse_c4';
            } else if (
              matchConfig.gameMode === 'bomb' &&
              bombState === 'planted' &&
              bot.team === 'CT'
            ) {
              if (dBomb < 3.5 && isDefuserAvailable) {
                bot.state = 'defuse_c4';
              } else if (nearestEnemyPos && bestDist < 10.5) {
                bot.state = 'engage';
              } else {
                bot.state = 'retake';
              }
            } else if (canCommitPlant) {
              bot.state = 'plant_c4';
            } else if (nearestEnemyPos) {
              bot.lastKnownEnemyPos.copy(nearestEnemyPos);
              bot.enemyMemoryTimer = 4.2;

              const nearNode = builtMap.navNodes[findNearestNodeId(nearestEnemyPos, builtMap.navNodes)];
              alertAllies(
                bot,
                nearestEnemyPos,
                `Musuh terlihat di ${nearNode ? nearNode.name : 'sektor depan'}!`
              );

              if (
                (bot.hp < 32 || bot.reloadTimer > 0) &&
                bestDist > 6 &&
                matchConfig.difficulty !== 'easy'
              ) {
                bot.state = 'take_cover';
              } else {
                bot.state = 'engage';
              }
            } else if (
              matchConfig.gameMode === 'bomb' &&
              bombState === 'planted' &&
              bot.team === 'T'
            ) {
              bot.state = 'guard_bomb';
            } else if (
              matchConfig.gameMode === 'bomb' &&
              bombState === 'dropped' &&
              bot.team === 'T'
            ) {
              bot.state = 'advance';
            } else if (
              matchConfig.gameMode === 'bomb' &&
              bot.hasC4 &&
              bombState === 'carried'
            ) {
              bot.state = 'advance';
            } else if (matchConfig.gameMode === 'bomb' && bombState === 'carried' && bot.team === 'T') {
              bot.state = 'advance';
            } else if (bot.enemyMemoryTimer > 0) {
              bot.state = 'investigate';
            } else if (bot.holdTimer > 0) {
              bot.state = 'hold_angle';
            } else {
              bot.state = 'advance';
            }

            if (bot.state !== 'defuse_c4' && bot.defuseTimer > 0) {
              bot.defuseTimer = 0;
              if (activeDefusingBotId === bot.id) {
                activeDefusingBotId = null;
                botDefuseProgress = 0;
                defusingBotName = null;
                if (isMp && isMpHost && mpDefuseBroadcastState) {
                  mpDefuseBroadcastState = false;
                  mpClient.send({ type: 'mp:bomb_defuse_state', defusing: false, actorName: '', progress: 0 });
                }
              }
            }

            // 3. Execute Active State
            if (bot.state === 'engage' && nearestEnemyPos) {
              bot.plantTimer = 0;
              const dx = nearestEnemyPos.x - bot.pos.x;
              const dz = nearestEnemyPos.z - bot.pos.z;
              bot.targetYaw = Math.atan2(dx, dz);
              bot.yaw = lerpAngle(bot.yaw, bot.targetYaw, diffTurnSpeed * dt);

              bot.strafeTimer -= dt;
              if (bot.strafeTimer <= 0) {
                bot.strafeTimer = 0.42 + Math.random() * 0.52;
                bot.strafeDir = Math.random() < 0.2 ? 0 : bot.strafeDir === 1 ? -1 : 1;
                bot.crouching =
                  matchConfig.difficulty !== 'easy' && bestDist > 9 && Math.random() < 0.35;
              }

              const strafeSpeed = bot.crouching ? 1.5 : 2.9;
              const perpX = Math.cos(bot.targetYaw) * bot.strafeDir;
              const perpZ = -Math.sin(bot.targetYaw) * bot.strafeDir;
              const botCfg = WEAPONS[bot.weaponId];
              const botIsSniper = Boolean(botCfg.hasScope && (bot.weaponId === 'awp' || bot.weaponId === 'ssg08'));
              let approachFactor = 0;
              if (!botIsSniper && bestDist > 14) approachFactor = 0.65;
              else if (bestDist < 5.5) approachFactor = -0.5;

              const vx = (perpX + Math.sin(bot.targetYaw) * approachFactor) * strafeSpeed * dt;
              const vz = (perpZ + Math.cos(bot.targetYaw) * approachFactor) * strafeSpeed * dt;
              moveBotAlong(bot, vx, vz);
              isMoving = Math.abs(vx) + Math.abs(vz) > 0.002;

              if (
                !bot.utilityUsed &&
                bot.blindTimer <= 0 &&
                matchConfig.difficulty !== 'easy' &&
                bestDist > 8 &&
                bestDist < 22 &&
                Math.random() < 0.014
              ) {
                bot.utilityUsed = true;
                const pickUtil: UtilityWeaponId =
                  Math.random() < 0.38 ? 'smoke' : Math.random() < 0.72 ? 'flashbang' : 'hegrenade';
                _v1.set(bot.pos.x, bot.pos.y + 1.45, bot.pos.z);
                _dir.copy(nearestEnemyPos).sub(_v1).normalize();
                spawnThrownGrenade(pickUtil, _v1, _dir, bot.name, bot.team, false);
                if (isMp && isMpHost) {
                  mpClient.send({
                    type: 'mp:grenade',
                    grenadeId: pickUtil,
                    origin: [_v1.x, _v1.y, _v1.z],
                    dir: [_dir.x, _dir.y, _dir.z],
                  });
                }
                const botSpeak = bot.team === matchConfig.team && bot.calloutCooldown <= 0;
                if (botSpeak) {
                  bot.calloutCooldown = 4.0;
                  triggerRadio(
                    pickUtil === 'hegrenade'
                      ? `${bot.name}: Fire in the hole!`
                      : pickUtil === 'flashbang'
                        ? `${bot.name}: Flashbang out!`
                        : `${bot.name}: Throwing smoke!`
                  );
                }
                soundEngine.playGrenadeThrow(pickUtil, botSpeak);
              }

              const yawAligned = Math.abs(bot.yaw - bot.targetYaw) < 0.32;
              if (yawAligned && bot.fireCooldown <= 0 && bot.reloadTimer <= 0 && bot.blindTimer <= 0.4) {
                if (bot.ammoInMag <= 0) {
                  bot.reloadTimer = 1.65;
                } else {
                  const wCfg = WEAPONS[bot.weaponId];
                  bot.ammoInMag -= 1;
                  bot.burstShotsLeft -= 1;

                  if (botIsSniper) {
                    bot.fireCooldown = (bot.weaponId === 'awp' ? 1.2 : 1.0) + diffBurstDelay;
                  } else if (bot.burstShotsLeft <= 0) {
                    bot.burstShotsLeft = 3 + Math.floor(Math.random() * 2);
                    bot.fireCooldown = diffBurstDelay + Math.random() * 0.24;
                  } else {
                    bot.fireCooldown = wCfg.fireRateMs / 1000 + (matchConfig.difficulty === 'easy' ? 0.09 : 0.03);
                  }

                  bot.flashTimer = 0.055;
                  const distToPlayer = bot.pos.distanceTo(playerState.pos);
                  soundEngine.playGunshot(
                    bot.weaponId,
                    Math.max(0.08, 1 - distToPlayer / 48)
                  );

                  const tracerStart = new THREE.Vector3(
                    bot.pos.x,
                    bot.pos.y + (bot.crouching ? 1.0 : 1.3),
                    bot.pos.z
                  );
                  const blindPenalty = bot.blindTimer > 0 ? 0.45 : 0;
                  const spreadScale = (bot.crouching ? diffAccuracy * 0.65 : diffAccuracy) + blindPenalty;
                  const missX = (Math.random() - 0.5) * spreadScale * bestDist * 0.42;
                  const missY = (Math.random() - 0.5) * spreadScale * bestDist * 0.32;
                  const tracerEnd = new THREE.Vector3(
                    nearestEnemyPos.x + missX,
                    nearestEnemyPos.y + missY,
                    nearestEnemyPos.z
                  );
                  addTracer(tracerStart, tracerEnd, bot.team === 'CT' ? 0x7dd3fc : 0xfb923c);
                  if (isMp && isMpHost) {
                    mpClient.send({
                      type: 'mp:bot_fire',
                      event: {
                        botId: bot.id,
                        weaponId: bot.weaponId,
                        origin: [tracerStart.x, tracerStart.y, tracerStart.z],
                        endPoint: [tracerEnd.x, tracerEnd.y, tracerEnd.z],
                      },
                    });
                  }

                  const hitChance = Math.max(
                    0.1,
                    (botIsSniper ? 0.78 : 0.68) -
                      bestDist * 0.01 -
                      spreadScale * 1.45
                  );
                  if (Math.random() < hitChance) {
                    const isHs = Math.random() < (matchConfig.difficulty === 'hard' ? 0.24 : 0.1);
                    const baseDmg =
                      bot.weaponId === 'awp'
                        ? 76
                        : bot.weaponId === 'ssg08'
                          ? 52
                          : 12 + Math.floor(Math.random() * 10);
                    const dmg = isHs ? Math.round(baseDmg * 1.85) : baseDmg;

                    if (nearestIsPlayer && playerState.alive) {
                      applyDamageToPlayer(
                        dmg,
                        bot.name,
                        bot.team,
                        bot.weaponId,
                        isHs,
                        bot.id
                      );
                    } else if (nearestEnemyRemote && nearestEnemyRemote.alive && isMp && isMpHost) {
                      mpClient.send({
                        type: 'mp:hit_player',
                        targetId: nearestEnemyRemote.id,
                        weaponId: bot.weaponId,
                        part: isHs ? 'head' : 'body',
                      });
                    } else if (nearestEnemyBot && nearestEnemyBot.alive) {
                      applyDamageToBot(
                        nearestEnemyBot,
                        dmg,
                        bot.name,
                        bot.team,
                        false,
                        bot.weaponId,
                        isHs,
                        bot.id
                      );
                      nearestEnemyBot.lastKnownEnemyPos.copy(bot.pos);
                      nearestEnemyBot.enemyMemoryTimer = 3.8;
                    }
                  }
                }
              }
            } else if (bot.state === 'take_cover' && nearestEnemyPos) {
              bot.crouching = false;
              const awayX = bot.pos.x - nearestEnemyPos.x;
              const awayZ = bot.pos.z - nearestEnemyPos.z;
              const len = Math.max(0.1, Math.hypot(awayX, awayZ));
              bot.targetYaw = Math.atan2(nearestEnemyPos.x - bot.pos.x, nearestEnemyPos.z - bot.pos.z);
              bot.yaw = lerpAngle(bot.yaw, bot.targetYaw, diffTurnSpeed * dt);
              moveBotAlong(bot, (awayX / len) * 3.8 * dt, (awayZ / len) * 3.8 * dt);
              isMoving = true;
              if (bot.ammoInMag < 10 && bot.reloadTimer <= 0) {
                bot.reloadTimer = 1.6;
              }
            } else if (bot.state === 'plant_c4') {
              bot.crouching = true;
              bot.plantTimer += dt;
              if (bot.plantTimer >= 2.1 && roundEndDelay === 0) {
                const targetSite =
                  bot.targetSiteChoice === 'A' ? builtMap.bombsiteA : builtMap.bombsiteB;
                bot.hasC4 = false;
                bot.crouching = false;
                plantBombAt(targetSite.id, bot.pos, bot.name, bot.id);
                triggerRadio(`${bot.name}: C4 aktif di Site ${targetSite.id}! Tahan posisi!`);
              }
            } else if (bot.state === 'defuse_c4') {
              bot.crouching = true;
              bot.targetYaw = Math.atan2(bombPos.x - bot.pos.x, bombPos.z - bot.pos.z);
              bot.yaw = lerpAngle(bot.yaw, bot.targetYaw, diffTurnSpeed * dt);
              const defuseDuration = matchConfig.difficulty === 'hard' ? 3.5 : 4.0;
              if (bot.defuseTimer === 0) {
                activeDefusingBotId = bot.id;
                soundEngine.playBombDefuseStart();
                triggerRadio(`${bot.name}: Sedang menjinakkan C4!`);
              }
              bot.defuseTimer += dt;
              botDefuseProgress = Math.min(1, bot.defuseTimer / defuseDuration);
              defusingBotName = bot.name;
              if (isMp && isMpHost) {
                mpDefuseBroadcastState = true;
                mpClient.send({
                  type: 'mp:bomb_defuse_state',
                  defusing: true,
                  actorName: bot.name,
                  progress: botDefuseProgress,
                });
              }
              if (bot.defuseTimer >= defuseDuration && roundEndDelay === 0) {
                botDefuseProgress = 0;
                defusingBotName = null;
                activeDefusingBotId = null;
                if (isMp && isMpHost) {
                  mpDefuseBroadcastState = false;
                  mpClient.send({ type: 'mp:bomb_defuse_complete', actorName: bot.name });
                } else {
                  bombState = 'defused';
                  plantedC4.group.visible = false;
                  soundEngine.playBombDefuse();
                  endRound('CT', `${bot.name} Menjinakkan C4`);
                }
              }
            } else if (bot.state === 'hold_angle') {
              bot.crouching =
                matchConfig.difficulty !== 'easy' &&
                (bot.weaponId === 'awp' || bot.weaponId === 'ssg08');
              bot.holdTimer -= dt;
              bot.yaw += Math.sin(performance.now() * 0.0018 + idx) * 0.45 * dt;
            } else if (bot.state === 'investigate') {
              bot.crouching = false;
              const dx = bot.lastKnownEnemyPos.x - bot.pos.x;
              const dz = bot.lastKnownEnemyPos.z - bot.pos.z;
              const d = Math.hypot(dx, dz);
              if (d < 2.2) {
                bot.enemyMemoryTimer = 0;
                bot.holdTimer = 1.5;
              } else {
                bot.targetYaw = Math.atan2(dx, dz);
                bot.yaw = lerpAngle(bot.yaw, bot.targetYaw, diffTurnSpeed * dt);
                const blocked = moveBotAlong(bot, (dx / d) * 3.4 * dt, (dz / d) * 3.4 * dt);
                isMoving = true;
                const stuckInfo = botStuckMap.get(bot.id);
                if (blocked && stuckInfo && stuckInfo.timer > 0.65) {
                  bot.enemyMemoryTimer = 0;
                }
              }
            } else {
              // 'advance' | 'retake' | 'guard_bomb' -> Nav-graph BFS navigation!
              bot.crouching = false;
              bot.plantTimer = 0;

              // Direct sprint onto planted bomb if close & visible so CT always reaches defuse radius
              const directToBomb =
                bot.state === 'retake' &&
                dBomb < 10.5 &&
                hasLineOfSight(
                  _v1.set(bot.pos.x, bot.pos.y + 1.2, bot.pos.z),
                  _v2.set(bombPos.x, bombPos.y + 0.5, bombPos.z),
                  true
                );

              if (directToBomb) {
                const dx = bombPos.x - bot.pos.x;
                const dz = bombPos.z - bot.pos.z;
                const dist = Math.max(0.01, Math.hypot(dx, dz));
                bot.targetYaw = Math.atan2(dx, dz);
                bot.yaw = lerpAngle(bot.yaw, bot.targetYaw, diffTurnSpeed * dt);
                botMoveSpeed = 4.6;
                moveBotAlong(
                  bot,
                  (dx / dist) * botMoveSpeed * dt,
                  (dz / dist) * botMoveSpeed * dt
                );
                isMoving = true;
              } else {
                let desiredGoalPos: THREE.Vector3 | null = null;
                if (bot.state === 'retake') {
                  desiredGoalPos = bombPos;
                } else if (matchConfig.gameMode === 'bomb' && bombState === 'dropped' && bot.team === 'T') {
                  desiredGoalPos = bombPos;
                } else if (bot.state === 'guard_bomb') {
                  const bombNodeId = findNearestNodeId(bombPos, builtMap.navNodes);
                  const bombNode = builtMap.navNodes[bombNodeId];
                  if (bot.pathQueue.length === 0) {
                    const guardPick =
                      bombNode && bombNode.neighbors.length > 0 && idx % 2 === 1
                        ? bombNode.neighbors[idx % bombNode.neighbors.length]
                        : bombNodeId;
                    bot.pathQueue = findNavPath(bot.pos, guardPick, builtMap.navNodes);
                  }
                } else if (matchConfig.gameMode === 'bomb' && bot.hasC4) {
                  const site = bot.targetSiteChoice === 'A' ? builtMap.bombsiteA : builtMap.bombsiteB;
                  desiredGoalPos = site.center;
                }

                if (desiredGoalPos && bot.pathQueue.length === 0) {
                  const gNode = findNearestNodeId(desiredGoalPos, builtMap.navNodes);
                  bot.pathQueue = findNavPath(bot.pos, gNode, builtMap.navNodes, {
                    jitterSeed: bot.routeSeed,
                    avoidNodeIds: botStuckMap.get(bot.id)?.avoidNodeIds,
                  });
                }

                if (bot.pathQueue.length === 0) {
                  // Rotate wide onto another lane or opposite site when a patrol finishes
                  bot.laneChoice = (bot.laneChoice + 1 + Math.floor(Math.random() * 2)) % 3;
                  bot.routeSeed = (bot.routeSeed + 193) % 10000;
                  if (matchConfig.gameMode === 'bomb' && bot.team === 'CT') {
                    bot.targetSiteChoice = Math.random() < 0.5 ? 'A' : 'B';
                  } else if (matchConfig.gameMode === 'bomb' && bot.team === 'T' && !bot.hasC4) {
                    bot.targetSiteChoice = Math.random() < 0.5 ? 'A' : 'B';
                  }
                  bot.pathQueue = computeBotTacticalPath(
                    bot.pos,
                    bot.team,
                    bot.role,
                    bot.targetSiteChoice,
                    bot.laneChoice,
                    bot.routeSeed,
                    botStuckMap.get(bot.id)?.avoidNodeIds
                  );
                }

                // Hardened look-ahead node smoothing with floor continuity + shoulder clearance
                if (bot.pathQueue.length > 1) {
                  const nextObj = builtMap.navNodes[bot.pathQueue[1]];
                  if (nextObj && canBotShortcutTo(bot.pos, nextObj.pos)) {
                    bot.pathQueue.shift();
                  }
                }

                const activeNodeId = bot.pathQueue[0];
                const nodeObj = builtMap.navNodes[activeNodeId];
                const dest =
                  bot.state === 'retake' && bot.pathQueue.length <= 1
                    ? bombPos
                    : nodeObj
                      ? nodeObj.pos
                      : builtMap.waypoints[0];

                const dx = dest.x - bot.pos.x;
                const dz = dest.z - bot.pos.z;
                const dist = Math.hypot(dx, dz);
                const arrivalRadius = bot.pathQueue.length > 1 ? 1.55 : 1.85;

                let tracker = botStuckMap.get(bot.id);
                const trackerTimer = tracker ? tracker.timer : 0;

                if (dist < arrivalRadius || (dist < arrivalRadius + 0.7 && trackerTimer > 0.35)) {
                  bot.pathQueue.shift();
                  if (
                    bot.pathQueue.length === 0 &&
                    nodeObj?.isHoldSpot &&
                    !bot.hasC4 &&
                    bot.state !== 'retake'
                  ) {
                    bot.holdTimer = 1.4 + Math.random() * 2.0;
                  }
                } else {
                  bot.targetYaw = Math.atan2(dx, dz);
                  bot.yaw = lerpAngle(bot.yaw, bot.targetYaw, diffTurnSpeed * dt);
                  botMoveSpeed = bot.state === 'retake' ? 4.65 : 4.15;
                  const blocked = moveBotAlong(
                    bot,
                    (dx / dist) * botMoveSpeed * dt,
                    (dz / dist) * botMoveSpeed * dt
                  );
                  isMoving = true;
                  if (blocked) {
                    const st = botStuckMap.get(bot.id);
                    if (st && st.sidestepTimer <= 0) {
                      st.sidestepTimer = 0.5;
                      st.sidestepDir *= -1;
                    }
                    if (st && st.timer > 0.55) {
                      if (activeNodeId !== undefined) st.avoidNodeIds.add(activeNodeId);
                      bot.routeSeed = (bot.routeSeed + 313) % 10000;
                      if (bot.state === 'retake') {
                        bot.pathQueue = findNavPath(
                          bot.pos,
                          findNearestNodeId(bombPos, builtMap.navNodes),
                          builtMap.navNodes,
                          { jitterSeed: bot.routeSeed, avoidNodeIds: st.avoidNodeIds }
                        );
                      } else if (bot.hasC4) {
                        const siteCenter = (
                          bot.targetSiteChoice === 'A' ? builtMap.bombsiteA : builtMap.bombsiteB
                        ).center;
                        bot.pathQueue = findNavPath(
                          bot.pos,
                          findNearestNodeId(siteCenter, builtMap.navNodes),
                          builtMap.navNodes,
                          { jitterSeed: bot.routeSeed, avoidNodeIds: st.avoidNodeIds }
                        );
                      } else if (bot.state === 'guard_bomb') {
                        bot.pathQueue = findNavPath(
                          bot.pos,
                          findNearestNodeId(bombPos, builtMap.navNodes),
                          builtMap.navNodes,
                          { jitterSeed: bot.routeSeed, avoidNodeIds: st.avoidNodeIds }
                        );
                      } else {
                        bot.laneChoice = (bot.laneChoice + 1) % 3;
                        bot.pathQueue = computeBotTacticalPath(
                          bot.pos,
                          bot.team,
                          bot.role,
                          bot.targetSiteChoice,
                          bot.laneChoice,
                          bot.routeSeed,
                          st.avoidNodeIds
                        );
                      }
                    }
                  }
                }
              }
            }

            // Anti-stuck progress monitor & corner/prop recovery
            {
              let tracker = botStuckMap.get(bot.id);
              if (!tracker) {
                tracker = {
                  lastX: bot.pos.x,
                  lastZ: bot.pos.z,
                  timer: 0,
                  sidestepDir: bot.strafeDir || 1,
                  sidestepTimer: 0,
                  avoidNodeIds: new Set<number>(),
                };
                botStuckMap.set(bot.id, tracker);
              }
              if (tracker.sidestepTimer > 0) {
                tracker.sidestepTimer = Math.max(0, tracker.sidestepTimer - dt);
              }
              if (isMoving) {
                tracker.timer += dt;
                if (tracker.timer >= 0.4) {
                  const progress = Math.hypot(bot.pos.x - tracker.lastX, bot.pos.z - tracker.lastZ);
                  if (progress >= 0.35) {
                    tracker.lastX = bot.pos.x;
                    tracker.lastZ = bot.pos.z;
                    tracker.timer = 0;
                    if (tracker.avoidNodeIds.size > 6) tracker.avoidNodeIds.clear();
                  } else if (tracker.timer >= 0.95) {
                    if (bot.pathQueue[0] !== undefined) tracker.avoidNodeIds.add(bot.pathQueue[0]);
                    let bestNode: NavNode | null = null;
                    let bestDistSq = Infinity;
                    for (let nIdx = 0; nIdx < builtMap.navNodes.length; nIdx++) {
                      const cand = builtMap.navNodes[nIdx];
                      if (
                        Math.abs(cand.pos.y - bot.pos.y) < 1.8 &&
                        canBotOccupy(bot, cand.pos.x, cand.pos.z, 0.38)
                      ) {
                        const dSq =
                          (cand.pos.x - bot.pos.x) ** 2 + (cand.pos.z - bot.pos.z) ** 2;
                        if (dSq < bestDistSq) {
                          bestDistSq = dSq;
                          bestNode = cand;
                        }
                      }
                    }
                    if (bestNode) {
                      bot.pos.set(
                        bestNode.pos.x,
                        builtMap.getFloorHeightAt(bestNode.pos.x, bestNode.pos.z, bestNode.pos.y),
                        bestNode.pos.z
                      );
                    }
                    bot.routeSeed = (bot.routeSeed + 509) % 10000;
                    if (bot.state === 'retake') {
                      bot.pathQueue = findNavPath(
                        bot.pos,
                        findNearestNodeId(bombPos, builtMap.navNodes),
                        builtMap.navNodes,
                        { jitterSeed: bot.routeSeed, avoidNodeIds: tracker.avoidNodeIds }
                      );
                    } else if (bot.hasC4) {
                      bot.pathQueue = findNavPath(
                        bot.pos,
                        findNearestNodeId(
                          (bot.targetSiteChoice === 'A' ? builtMap.bombsiteA : builtMap.bombsiteB)
                            .center,
                          builtMap.navNodes
                        ),
                        builtMap.navNodes,
                        { jitterSeed: bot.routeSeed, avoidNodeIds: tracker.avoidNodeIds }
                      );
                    } else if (bot.state === 'guard_bomb') {
                      bot.pathQueue = findNavPath(
                        bot.pos,
                        findNearestNodeId(bombPos, builtMap.navNodes),
                        builtMap.navNodes,
                        { jitterSeed: bot.routeSeed, avoidNodeIds: tracker.avoidNodeIds }
                      );
                    } else {
                      bot.laneChoice = (bot.laneChoice + 1) % 3;
                      bot.pathQueue = computeBotTacticalPath(
                        bot.pos,
                        bot.team,
                        bot.role,
                        bot.targetSiteChoice,
                        bot.laneChoice,
                        bot.routeSeed,
                        tracker.avoidNodeIds
                      );
                    }
                    tracker.lastX = bot.pos.x;
                    tracker.lastZ = bot.pos.z;
                    tracker.timer = 0;
                    tracker.sidestepDir *= -1;
                    tracker.sidestepTimer = 0.5;
                  } else if (tracker.sidestepTimer <= 0) {
                    tracker.sidestepDir *= -1;
                    tracker.sidestepTimer = 0.55;
                  }
                }
              } else {
                tracker.lastX = bot.pos.x;
                tracker.lastZ = bot.pos.z;
                tracker.timer = 0;
              }
            }

            bot.pos.y = builtMap.getFloorHeightAt(bot.pos.x, bot.pos.z, bot.pos.y);
            if (isMoving) {
              const prevStepIdx = Math.floor(bot.walkPhase / Math.PI);
              bot.walkPhase += dt * 8.5;
              const nextStepIdx = Math.floor(bot.walkPhase / Math.PI);
              if (nextStepIdx !== prevStepIdx && !bot.crouching) {
                const distToPlayer = bot.pos.distanceTo(playerState.pos);
                if (distToPlayer < 24) {
                  soundEngine.playFootstep(Math.max(0.08, (1 - distToPlayer / 24) * 0.78));
                }
              }
              bot.model.leftLeg.rotation.x = Math.sin(bot.walkPhase) * 0.38;
              bot.model.rightLeg.rotation.x = -Math.sin(bot.walkPhase) * 0.38;
            } else {
              bot.model.leftLeg.rotation.x = THREE.MathUtils.damp(bot.model.leftLeg.rotation.x, 0, 10, dt);
              bot.model.rightLeg.rotation.x = THREE.MathUtils.damp(bot.model.rightLeg.rotation.x, 0, 10, dt);
            }
            bot.model.group.scale.y = THREE.MathUtils.damp(
              bot.model.group.scale.y,
              bot.crouching ? 0.74 : 1.0,
              12,
              dt
            );
            bot.model.group.position.copy(bot.pos);
            bot.model.group.rotation.y = bot.yaw;
          });

          if (isMp && isMpHost && bots.length > 0) {
            mpBotsSendAccum += dt;
            if (mpBotsSendAccum >= 0.066) {
              mpBotsSendAccum = 0;
              const snapshot: RemoteBotState[] = bots.map((b) => ({
                id: b.id,
                name: b.name,
                team: b.team,
                weaponId: b.weaponId,
                hp: Math.max(0, Math.round(b.hp)),
                alive: b.alive,
                x: Number(b.pos.x.toFixed(2)),
                y: Number(b.pos.y.toFixed(2)),
                z: Number(b.pos.z.toFixed(2)),
                yaw: Number(b.yaw.toFixed(2)),
                crouching: b.crouching,
                hasC4: b.hasC4,
                defusing: b.state === 'defuse_c4',
              }));
              mpClient.send({ type: 'mp:bots_snapshot', bots: snapshot });
            }
          }
        } else {
          // Non-host in multiplayer: fade muzzle flashes cleanly
          bots.forEach((b) => {
            if (b.flashTimer > 0) {
              b.flashTimer -= dt;
              b.model.muzzleFlash.visible = true;
            } else {
              b.model.muzzleFlash.visible = false;
            }
          });
        }

        // Update Thrown Grenade Projectiles
        for (let i = thrownGrenades.length - 1; i >= 0; i--) {
          const g = thrownGrenades[i];
          g.fuse -= dt;
          g.vel.y -= 18.5 * dt;

          const nx = g.pos.x + g.vel.x * dt;
          if (
            collidesWithLevel(nx, g.pos.y, g.pos.z, 0.16, 0.25, builtMap, 0.05) ||
            (builtMap.meshCollision &&
              builtMap.meshCollision.isSegmentBlocked(g.pos.x, g.pos.y, g.pos.z, nx, g.pos.y, g.pos.z))
          ) {
            g.vel.x = -g.vel.x * 0.55;
            soundEngine.playGrenadeBounce(Math.max(0.1, 1 - g.pos.distanceTo(playerState.pos) / 35));
          } else {
            g.pos.x = nx;
          }

          const nz = g.pos.z + g.vel.z * dt;
          if (
            collidesWithLevel(g.pos.x, g.pos.y, nz, 0.16, 0.25, builtMap, 0.05) ||
            (builtMap.meshCollision &&
              builtMap.meshCollision.isSegmentBlocked(g.pos.x, g.pos.y, g.pos.z, g.pos.x, g.pos.y, nz))
          ) {
            g.vel.z = -g.vel.z * 0.55;
            soundEngine.playGrenadeBounce(Math.max(0.1, 1 - g.pos.distanceTo(playerState.pos) / 35));
          } else {
            g.pos.z = nz;
          }

          g.pos.y += g.vel.y * dt;
          const fh = builtMap.getFloorHeightAt(g.pos.x, g.pos.z, g.pos.y + 0.25) + 0.12;
          let hitFloor = false;
          if (g.pos.y <= fh) {
            g.pos.y = fh;
            hitFloor = true;
            if (Math.abs(g.vel.y) > 1.8) {
              soundEngine.playGrenadeBounce(Math.max(0.1, 1 - g.pos.distanceTo(playerState.pos) / 35));
            }
            g.vel.y = Math.abs(g.vel.y) * 0.44;
            g.vel.x *= 0.72;
            g.vel.z *= 0.72;
          }

          g.mesh.group.position.copy(g.pos);
          g.mesh.group.rotation.x += dt * 7;
          g.mesh.group.rotation.z += dt * 5;

          if (g.fuse <= 0 || ((g.id === 'molotov' || g.id === 'incendiary') && hitFloor)) {
            detonateGrenade(g);
            scene.remove(g.mesh.group);
            g.mesh.dispose();
            thrownGrenades.splice(i, 1);
          }
        }

        // Update Active Smoke Clouds
        for (let i = smokeClouds.length - 1; i >= 0; i--) {
          const s = smokeClouds[i];
          s.life -= dt;
          const elapsed = s.maxLife - s.life;
          const grow = Math.min(1, 0.24 + elapsed * 1.45);
          const fade = s.life < 1.8 ? Math.max(0.05, s.life / 1.8) : 1;
          s.group.scale.setScalar(grow * (0.9 + fade * 0.1));
          s.group.rotation.y += dt * 0.12;
          s.group.children.forEach((child, idx) => {
            const sp = child as THREE.Sprite;
            if (sp.material) {
              (sp.material as THREE.SpriteMaterial).opacity = 0.84 * fade;
              (sp.material as THREE.SpriteMaterial).rotation += dt * (idx % 2 === 0 ? 0.08 : -0.07);
            }
          });
          if (s.life <= 0) {
            scene.remove(s.group);
            s.dispose();
            smokeClouds.splice(i, 1);
          }
        }

        // Update Active Molotov / Incendiary Fire Zones (20 DPS)
        for (let i = molotovZones.length - 1; i >= 0; i--) {
          const m = molotovZones[i];
          m.life -= dt;
          const tNow = performance.now() * 0.012;
          const fade = m.life < 1.1 ? Math.max(0, m.life / 1.1) : 1;
          m.flames.forEach((f, idx) => {
            const bw = (f.userData.baseW as number) || 1.4;
            const bh = (f.userData.baseH as number) || 1.9;
            const pulse = 0.78 + Math.sin(tNow + idx * 1.35) * 0.28;
            f.scale.set(bw * (0.9 + Math.cos(tNow * 0.8 + idx) * 0.14) * fade, bh * pulse * fade, 1);
          });
          if (m.fireLight) {
            m.fireLight.intensity = (2.6 + Math.sin(tNow * 1.7) * 0.75) * fade;
          }

          const burnDmg = 20 * dt;
          if (
            playerState.alive &&
            !spectatorActive &&
            Math.hypot(playerState.pos.x - m.pos.x, playerState.pos.z - m.pos.z) <= m.radius
          ) {
            applyDamageToPlayer(burnDmg, m.ownerName, m.ownerTeam, m.weaponId, false);
          }
          bots.forEach((b) => {
            if (
              b.alive &&
              Math.hypot(b.pos.x - m.pos.x, b.pos.z - m.pos.z) <= m.radius
            ) {
              applyDamageToBot(
                b,
                burnDmg,
                m.ownerName,
                m.ownerTeam,
                m.ownerIsPlayer,
                m.weaponId,
                false
              );
            }
          });

          if (m.life <= 0) {
            scene.remove(m.group);
            m.dispose();
            molotovZones.splice(i, 1);
          }
        }

        // Update Active Decoy Grenades (Fake Gunfire Audio + Spark)
        for (let i = decoyZones.length - 1; i >= 0; i--) {
          const d = decoyZones[i];
          d.life -= dt;
          d.pulseTimer -= dt;
          if (d.pulseTimer <= 0 && d.life > 0) {
            d.pulseTimer = 0.35 + Math.random() * 0.82;
            const dist = d.pos.distanceTo(playerState.pos);
            soundEngine.playGunshot(d.fakeWeaponId, Math.max(0.08, 1 - dist / 46));
            const randAng = Math.random() * Math.PI * 2;
            addTracer(
              d.pos.clone().add(new THREE.Vector3(0, 0.14, 0)),
              d.pos.clone().add(new THREE.Vector3(Math.cos(randAng) * 2.2, 0.85, Math.sin(randAng) * 2.2)),
              0xfde047
            );
          }
          if (d.life <= 0) {
            scene.remove(d.mesh.group);
            d.mesh.dispose();
            decoyZones.splice(i, 1);
          }
        }

        // Update Flash / HE Burst Effects
        for (let i = flashBursts.length - 1; i >= 0; i--) {
          const f = flashBursts[i];
          f.life -= dt;
          const p = 1 - Math.max(0, f.life / f.maxLife);
          f.mesh.scale.setScalar(1 + p * f.maxScale);
          (f.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.55 * (1 - p));
          if (f.sprite) {
            const sSize = 2.4 + p * f.maxScale * 1.1;
            f.sprite.scale.set(sSize, sSize, 1);
            (f.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, (1 - p) * (1 - p * 0.4));
          }
          if (f.light) {
            f.light.intensity = Math.max(0, 10 * (1 - p) * (1 - p));
          }
          if (f.life <= 0) {
            scene.remove(f.mesh);
            f.mesh.geometry.dispose();
            (f.mesh.material as THREE.Material).dispose();
            if (f.sprite) {
              scene.remove(f.sprite);
              (f.sprite.material as THREE.Material).dispose();
            }
            if (f.light) {
              scene.remove(f.light);
            }
            flashBursts.splice(i, 1);
          }
        }

        for (let i = tracers.length - 1; i >= 0; i--) {
          tracers[i].life -= dt;
          if (tracers[i].life <= 0) {
            scene.remove(tracers[i].line);
            tracers[i].line.geometry.dispose();
            (tracers[i].line.material as THREE.Material).dispose();
            tracers.splice(i, 1);
          }
        }

        // Physical dropped magazines during reload
        for (let i = droppedMags.length - 1; i >= 0; i--) {
          const m = droppedMags[i];
          m.life -= dt;
          m.vel.y -= 17.5 * dt;
          m.pos.addScaledVector(m.vel, dt);

          const floorY = builtMap.getFloorHeightAt(m.pos.x, m.pos.z, m.pos.y + 0.4) + 0.03;
          if (m.pos.y <= floorY) {
            m.pos.y = floorY;
            if (!m.bounced && Math.abs(m.vel.y) > 0.65) {
              m.bounced = true;
              m.vel.y = -m.vel.y * 0.28;
              m.vel.x *= 0.48;
              m.vel.z *= 0.48;
              m.rotVel.multiplyScalar(0.35);
            } else {
              m.vel.set(0, 0, 0);
              m.rotVel.set(0, 0, 0);
            }
          }

          m.group.position.copy(m.pos);
          m.group.rotation.x += m.rotVel.x * dt;
          m.group.rotation.y += m.rotVel.y * dt;
          m.group.rotation.z += m.rotVel.z * dt;

          if (m.life <= 0) {
            scene.remove(m.group);
            m.dispose();
            droppedMags.splice(i, 1);
          }
        }
      }

      // Update Player Head-Mounted Flashlight & Pooled Nearest Soldier Headlamp
      const playerLampActive = (playerState.alive || spectatorActive) && playerFlashlightOn;
      const targetSpotIntensity = playerLampActive ? (isNightMap ? 46 : 16) : 0;
      const targetSpillIntensity = playerLampActive ? (isNightMap ? 1.1 : 0.32) : 0;
      headlampSpot.intensity = THREE.MathUtils.damp(headlampSpot.intensity, targetSpotIntensity, 28, dt);
      headlampSpill.intensity = THREE.MathUtils.damp(headlampSpill.intensity, targetSpillIntensity, 28, dt);
      headlampSpot.castShadow = useShadows && headlampSpot.intensity > 0.5;

      if (pooledSoldierHeadlamp) {
        let bestBotX = 0;
        let bestBotY = 0;
        let bestBotZ = 0;
        let bestBotYaw = 0;
        let bestDistSq = 24 * 24;
        let foundNear = false;
        const camX = camera.position.x;
        const camZ = camera.position.z;

        for (let i = 0; i < bots.length; i++) {
          const b = bots[i];
          if (!b.alive) continue;
          const dx = b.pos.x - camX;
          const dz = b.pos.z - camZ;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestBotX = b.pos.x;
            bestBotY = b.pos.y + (b.crouching ? 1.24 : 1.72);
            bestBotZ = b.pos.z;
            bestBotYaw = b.yaw;
            foundNear = true;
          }
        }
        remotePlayers.forEach((rp) => {
          if (!rp.alive) return;
          const dx = rp.pos.x - camX;
          const dz = rp.pos.z - camZ;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestBotX = rp.pos.x;
            bestBotY = rp.pos.y + (rp.crouching ? 1.24 : 1.72);
            bestBotZ = rp.pos.z;
            bestBotYaw = rp.yaw + Math.PI;
            foundNear = true;
          }
        });

        if (foundNear) {
          const fwdX = Math.sin(bestBotYaw);
          const fwdZ = Math.cos(bestBotYaw);
          pooledSoldierHeadlamp.position.set(bestBotX + fwdX * 0.22, bestBotY, bestBotZ + fwdZ * 0.22);
          pooledSoldierHeadlamp.target.position.set(bestBotX + fwdX * 14, bestBotY - 1.2, bestBotZ + fwdZ * 14);
          pooledSoldierHeadlamp.intensity = 22 * THREE.MathUtils.clamp(1 - Math.sqrt(bestDistSq) / 26, 0.2, 1);
        } else {
          pooledSoldierHeadlamp.intensity = 0;
        }
      }

      hudSyncTimer += dt;
      if (hudSyncTimer >= 0.065) {
        hudSyncTimer = 0;
        drawRadar();
        const activeSkin = getSkinById(
          playerState.activeWeaponId,
          isSkinWeaponId(playerState.activeWeaponId)
            ? equippedSkins[playerState.activeWeaponId]
            : undefined
        );
        const scoreboard: ScoreboardEntry[] = [
          {
            id: myMpId,
            name: matchConfig.playerName,
            team: matchConfig.team,
            kills: playerState.kills,
            deaths: playerState.deaths,
            alive: playerState.alive,
            isPlayer: true,
            hasC4: playerState.hasC4,
          },
          ...Array.from(remotePlayers.values()).map((rp) => ({
            id: rp.id,
            name: rp.name,
            team: rp.team,
            kills: rp.kills,
            deaths: rp.deaths,
            alive: rp.alive,
            isPlayer: false,
          })),
          ...bots.map((b) => ({
            id: b.id,
            name: b.name,
            team: b.team,
            kills: b.kills,
            deaths: b.deaths,
            alive: b.alive,
            isPlayer: false,
            hasC4: b.hasC4,
          })),
        ].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);

          const crosshairGapPx = Math.round(
            THREE.MathUtils.clamp(
              playerState.isCrouching
                ? 5 + playerState.sprayHeat * 2.5 + playerState.moveSpeedRatio * 1.5
                : 12 +
                    playerState.sprayHeat * 6.5 +
                    playerState.moveSpeedRatio * 9 +
                    (!playerState.onGround ? 8 : 0),
              4,
              30
            )
          );

          setHud({
          gameMode: matchConfig.gameMode,
          roundNumber,
          freezeTimeSec: Math.ceil(freezeTimeSec),
          hp: Math.max(0, Math.round(playerState.hp)),
          armor: Math.max(0, Math.round(playerState.armor)),
          hasHelmet: playerState.hasHelmet,
          hasDefuseKit: playerState.hasDefuseKit,
          hasZeus: playerState.hasZeus,
          cash: playerState.cash,
          weaponId: playerState.activeWeaponId,
          primaryId: playerState.primaryId,
          secondaryId: playerState.secondaryId,
          hasC4: playerState.hasC4,
          skinName: isSkinWeaponId(playerState.activeWeaponId)
            ? activeSkin.name
            : WEAPONS[playerState.activeWeaponId].name,
          ammoInMag: playerState.ammoMag[playerState.activeWeaponId],
          ammoReserve: playerState.ammoRes[playerState.activeWeaponId],
          utilityCounts: { ...playerState.utilityCounts },
          isReloading: playerState.reloading,
          isScoped: playerState.scoped,
          m4a1Suppressed: playerState.m4a1Suppressed,
          uspsSuppressed: playerState.uspsSuppressed,
          ctScore,
          tScore,
          timeRemainingSec: Math.ceil(timeRemainingSec),
          bombState,
          bombSite,
          bombTimerSec: Math.ceil(bombTimerSec),
          bombCarrierName,
          nearBombSite,
          canPlant,
          canDefuse,
          plantProgress: Math.min(1, playerState.plantProgress),
          defuseProgress: Math.min(1, playerState.defuseProgress),
          botDefuseProgress,
          defusingBotName,
          roundBanner,
          radioCallout,
          lastKill:
            playerState.lastKill && performance.now() - playerState.lastKill.timestamp < 2600
              ? playerState.lastKill
              : null,
          killFeed: [...killFeed],
          scoreboard,
          hitMarkerAt: playerState.hitMarkerAt,
          headshotAt: playerState.headshotAt,
          damageFlashAt: playerState.damageFlashAt,
          damageDirectionRad: (() => {
            if (
              !playerState.damageSourcePos ||
              performance.now() - playerState.damageFlashAt > 900
            ) {
              return null;
            }
            const dx = playerState.damageSourcePos.x - playerState.pos.x;
            const dz = playerState.damageSourcePos.z - playerState.pos.z;
            if (dx * dx + dz * dz < 0.04) return null;
            const fwdX = -Math.sin(playerState.yaw);
            const fwdZ = -Math.cos(playerState.yaw);
            const rightX = Math.cos(playerState.yaw);
            const rightZ = -Math.sin(playerState.yaw);
            const fwdDot = dx * fwdX + dz * fwdZ;
            const rightDot = dx * rightX + dz * rightZ;
            return Math.atan2(rightDot, fwdDot);
          })(),
          flashBlindAlpha: playerState.flashBlindAlpha,
          isDead: !playerState.alive,
          isCrouching: playerState.isCrouching,
          crosshairGapPx,
          isSpectating: spectatorActive,
          spectatorFast,
          respawnInSec: Math.max(0, Math.ceil(playerState.respawnTimer)),
          flashlightOn: playerFlashlightOn,
          matchWinner,
        });
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
      }
    };

        window.addEventListener('resize', handleResize);
        tick();

        cleanupInner = () => {
          disposed = true;
          if (offMpMessage) offMpMessage();
          window.removeEventListener('resize', handleResize);
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('mousemove', onMouseMove);
          window.removeEventListener('mousedown', onMouseDown);
          window.removeEventListener('mouseup', onMouseUp);
          window.removeEventListener('contextmenu', onContextMenu);
          document.removeEventListener('pointerlockchange', onPointerLockChange);
          if (document.pointerLockElement === renderer.domElement) {
            document.exitPointerLock?.();
          }
          cancelAnimationFrame(frameId);
          clearTimeout(frameId);

          clearUtilities();
          tracers.forEach((t) => {
            t.line.geometry.dispose();
            (t.line.material as THREE.Material).dispose();
          });
          bots.forEach((b) => b.model.dispose());
          remotePlayers.forEach((rp) => rp.model.dispose());
          if (currentWeaponModel) currentWeaponModel.dispose();
          plantedC4.dispose();
          droppedC4.dispose();
          vfxSmokeTex.dispose();
          vfxFireTex.dispose();
          vfxFlareTex.dispose();
          bloomPass?.dispose();
          composerTarget?.dispose();
          composer?.dispose();
          envRT.dispose();
          builtMap.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
        };
      } catch (err) {
        if (!disposed) {
          setMapLoading(false);
          setMapLoadError(err instanceof Error ? err.message : 'Gagal memuat peta 3D.');
        }
      }
    };

    void initScene();

    return () => {
      disposed = true;
      if (cleanupInner) {
        cleanupInner();
      } else {
        earlyBuiltMap?.dispose();
        earlyRenderer?.dispose();
        if (earlyRenderer?.domElement.parentNode === container) {
          container.removeChild(earlyRenderer.domElement);
        }
      }
    };
  }, [
    matchConfig.mapId,
    matchConfig.gameMode,
    matchConfig.team,
    matchConfig.botsPerTeam,
    matchConfig.difficulty,
    matchConfig.targetKills,
    matchConfig.targetRounds,
    multiplayerRoom?.code,
    equippedSkins,
    isTouchUI,
  ]);

  // Left Analog Joystick Touch Handlers
  const updateJoyFromTouch = (cx: number, cy: number) => {
    const maxR = 44;
    const dx = cx - joyOriginRef.current.x;
    const dy = cy - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    inputRef.current.joyX = kx / maxR;
    inputRef.current.joyY = ky / maxR;
    setJoyKnob({ x: kx, y: ky, active: true });
  };

  const onJoyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    joyTouchIdRef.current = t.identifier;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoyFromTouch(t.clientX, t.clientY);
  };

  const onJoyTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchIdRef.current) {
        updateJoyFromTouch(t.clientX, t.clientY);
      }
    }
  };

  const onJoyTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchIdRef.current) {
        joyTouchIdRef.current = null;
        inputRef.current.joyX = 0;
        inputRef.current.joyY = 0;
        setJoyKnob({ x: 0, y: 0, active: false });
      }
    }
  };

  // Right-side Aim Touch Area
  const onLookTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    lookTouchIdRef.current = t.identifier;
    lookLastRef.current = { x: t.clientX, y: t.clientY };
  };

  const onLookTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchIdRef.current) {
        const dx = t.clientX - lookLastRef.current.x;
        const dy = t.clientY - lookLastRef.current.y;
        lookLastRef.current = { x: t.clientX, y: t.clientY };
        const sens = 0.0048 * settings.sensitivity;
        inputRef.current.yawDelta -= dx * sens;
        inputRef.current.pitchDelta -= dy * sens;
      }
    }
  };

  const onLookTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchIdRef.current) {
        lookTouchIdRef.current = null;
      }
    }
  };

  // Fire Button: Shoot + Drag-to-Aim simultaneously!
  const onFireTouchStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    fireTouchIdRef.current = t.identifier;
    fireLastRef.current = { x: t.clientX, y: t.clientY };
    inputRef.current.firing = true;
  };

  const onFireTouchMove = (e: React.TouchEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === fireTouchIdRef.current) {
        const dx = t.clientX - fireLastRef.current.x;
        const dy = t.clientY - fireLastRef.current.y;
        fireLastRef.current = { x: t.clientX, y: t.clientY };
        const sens = 0.0046 * settings.sensitivity;
        inputRef.current.yawDelta -= dx * sens;
        inputRef.current.pitchDelta -= dy * sens;
      }
    }
  };

  const onFireTouchEnd = (e: React.TouchEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === fireTouchIdRef.current) {
        fireTouchIdRef.current = null;
        inputRef.current.firing = false;
      }
    }
  };

  const nowMs = performance.now();
  const showHit = nowMs - hud.hitMarkerAt < 180;
  const showHeadshot = nowMs - hud.headshotAt < 800;
  const showDmgFlash = nowMs - hud.damageFlashAt < 260;

  const mins = Math.floor(hud.timeRemainingSec / 60);
  const secs = String(hud.timeRemainingSec % 60).padStart(2, '0');
  const activeWeapon = WEAPONS[hud.weaponId];
  const activeSkinObj = isSkinWeaponId(hud.weaponId)
    ? getSkinById(hud.weaponId, equippedSkins[hud.weaponId])
    : null;
  const layout = settings.controlLayout?.elements
    ? settings.controlLayout
    : CONTROL_LAYOUT_PRESETS['2finger'];

  const ctRoster = [...hud.scoreboard]
    .filter((e) => e.team === 'CT')
    .sort((a, b) => (a.isPlayer === b.isPlayer ? a.id.localeCompare(b.id) : a.isPlayer ? -1 : 1));
  const tRoster = [...hud.scoreboard]
    .filter((e) => e.team === 'T')
    .sort((a, b) => (a.isPlayer === b.isPlayer ? a.id.localeCompare(b.id) : a.isPlayer ? -1 : 1));
  const ctAliveCount = ctRoster.filter((e) => e.alive).length;
  const tAliveCount = tRoster.filter((e) => e.alive).length;

  const applyLayoutPreset = (presetKey: Exclude<ControlPresetId, 'custom'>) => {
    if (!onChangeSettings) return;
    soundEngine.playUiClick();
    const base = CONTROL_LAYOUT_PRESETS[presetKey];
    onChangeSettings({
      ...settings,
      controlLayout: {
        preset: presetKey,
        elements: JSON.parse(JSON.stringify(base.elements)),
      },
    });
  };

  return (
    <div className="game-surface-touch relative h-screen w-screen overflow-hidden bg-[#0e110e]">
      <div ref={mountRef} className="h-full w-full" />

      {(mapLoading || mapLoadError) && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0c1016] px-6 text-center text-white">
          {mapLoadError ? (
            <div className="max-w-sm rounded-2xl border border-red-500/40 bg-red-950/60 p-5">
              <div className="text-sm font-bold text-red-200">Gagal Memuat Peta 3D</div>
              <p className="mt-1.5 text-xs text-red-100/80">{mapLoadError}</p>
              <button
                type="button"
                onClick={onExitToLobby}
                className="mt-4 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
              >
                Kembali ke Lobby
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <RotateCw className="h-8 w-8 animate-spin text-amber-400" />
              <div className="text-sm font-bold tracking-wide text-amber-100">
                Memuat Peta {currentMapDisplayName}...
              </div>
              <div className="text-xs text-slate-400">
                Menginisialisasi geometri & kolisi taktis
              </div>
            </div>
          )}
        </div>
      )}

      {showDmgFlash && (
        <div className="pointer-events-none fixed inset-0 z-10 border-[12px] border-red-600/55 bg-red-600/15" />
      )}

      {hud.flashBlindAlpha > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 z-20 bg-white"
          style={{ opacity: Math.min(0.96, hud.flashBlindAlpha) }}
        />
      )}

      {/* AWP Scope */}
      {hud.isScoped && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center bg-black/75">
          <div className="relative h-[80vmin] w-[80vmin] rounded-full border-4 border-black bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.94)]">
            <div className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-black/85" />
            <div className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-black/85" />
            <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
          </div>
        </div>
      )}

      {/* Full-Screen Touch Aim Area behind z-30 Controls (supports custom 2/3/4-finger layouts without dead zones) */}
      {isTouchUI && !showBuyMenu && !showPauseMenu && (
        <div
          onTouchStart={onLookTouchStart}
          onTouchMove={onLookTouchMove}
          onTouchEnd={onLookTouchEnd}
          onTouchCancel={onLookTouchEnd}
          className="fixed inset-0 z-10"
        />
      )}

      {/* Center Dynamic Crosshair (tight when crouched, expands wide when standing/moving/spraying) */}
      {!hud.isDead && !hud.isScoped && !hud.isSpectating && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            {hud.isCrouching && (
              <span
                className="h-[2.5px] w-[2.5px] rounded-full"
                style={{ backgroundColor: settings.crosshairColor }}
              />
            )}
            <span
              className="absolute h-[2px] w-2.5 transition-transform duration-75"
              style={{
                backgroundColor: settings.crosshairColor,
                transform: `translateX(-${hud.crosshairGapPx + 4}px)`,
              }}
            />
            <span
              className="absolute h-[2px] w-2.5 transition-transform duration-75"
              style={{
                backgroundColor: settings.crosshairColor,
                transform: `translateX(${hud.crosshairGapPx + 4}px)`,
              }}
            />
            <span
              className="absolute h-2.5 w-[2px] transition-transform duration-75"
              style={{
                backgroundColor: settings.crosshairColor,
                transform: `translateY(-${hud.crosshairGapPx + 4}px)`,
              }}
            />
            <span
              className="absolute h-2.5 w-[2px] transition-transform duration-75"
              style={{
                backgroundColor: settings.crosshairColor,
                transform: `translateY(${hud.crosshairGapPx + 4}px)`,
              }}
            />
            {showHit && (
              <div className="absolute h-6 w-6">
                <span className="absolute left-0 top-1/2 h-[2px] w-full rotate-45 bg-amber-400" />
                <span className="absolute left-0 top-1/2 h-[2px] w-full -rotate-45 bg-amber-400" />
              </div>
            )}
            {hud.damageDirectionRad !== null && (
              <div
                className="absolute h-32 w-32"
                style={{
                  transform: `rotate(${hud.damageDirectionRad}rad)`,
                  opacity: Math.max(0.15, 1 - (nowMs - hud.damageFlashAt) / 900),
                }}
              >
                <svg viewBox="0 0 100 100" className="h-full w-full">
                  <path
                    d="M 32 10 Q 50 3 68 10 L 63 18 Q 50 13 37 18 Z"
                    fill="#ef4444"
                  />
                </svg>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Player Kill Confirmation Banner (shows who you eliminated) */}
      {hud.lastKill && nowMs - hud.lastKill.timestamp < 2600 && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-400/60 bg-[#0c121c]/92 px-3.5 py-1.5 shadow-xl">
          <Crosshair className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="font-display text-xs font-extrabold tracking-wide text-white whitespace-nowrap">
            ELIMINASI: <span className="text-amber-400">{hud.lastKill.victimName}</span>
          </span>
          <span className="text-[11px] font-semibold text-slate-300 whitespace-nowrap">
            · {hud.lastKill.weaponName}
          </span>
          {hud.lastKill.headshot && (
            <span className="rounded bg-red-600 px-1.5 py-0.5 font-display text-[10px] font-black text-white whitespace-nowrap">
              HEADSHOT
            </span>
          )}
          {hud.lastKill.streak >= 2 && (
            <span className="rounded bg-amber-500 px-1.5 py-0.5 font-display text-[10px] font-black text-slate-950 whitespace-nowrap">
              {hud.lastKill.streak}X KILL
            </span>
          )}
        </div>
      )}

      {showHeadshot && !(hud.lastKill && nowMs - hud.lastKill.timestamp < 2600 && hud.lastKill.headshot) && (
        <div className="pointer-events-none fixed left-1/2 top-28 z-20 -translate-x-1/2 rounded bg-red-600/90 px-3 py-1 font-display text-xs font-bold tracking-wider text-white">
          HEADSHOT!
        </div>
      )}

      {/* Plant / Defuse Progress Bar (Player or AI CT Defusal) */}
      {(hud.plantProgress > 0 || hud.defuseProgress > 0 || hud.botDefuseProgress > 0) && (
        <div className="pointer-events-none fixed left-1/2 top-1/3 z-30 w-64 -translate-x-1/2 rounded-lg border border-amber-500/40 bg-[#141815]/95 p-3 text-center">
          <div className="font-display text-xs font-bold text-amber-400">
            {hud.plantProgress > 0
              ? `MENANAM C4 DI SITE ${hud.nearBombSite}...`
              : hud.defuseProgress > 0
                ? 'MENJINAKKAN C4...'
                : `${hud.defusingBotName || 'AI CT'} MENJINAKKAN C4...`}
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded bg-stone-800">
            <div
              className={`h-full ${hud.plantProgress > 0 ? 'bg-red-500' : 'bg-sky-400'}`}
              style={{
                width: `${Math.round((hud.plantProgress || hud.defuseProgress || hud.botDefuseProgress) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Round Banner */}
      {hud.roundBanner && (
        <div className="pointer-events-none fixed left-1/2 top-24 z-30 -translate-x-1/2 rounded-lg border border-amber-500/40 bg-[#141815]/95 px-5 py-2 font-display text-sm font-bold text-amber-300">
          {hud.roundBanner}
        </div>
      )}

      {/* Top Left HUD: Radar + Area + Radio + Live MP Comms Feed */}
      <div className="pointer-events-none fixed left-2.5 top-2.5 z-30 flex flex-col items-start gap-1.5 sm:left-3.5 sm:top-3.5">
        <div className="flex items-start gap-2">
          <div className="flex flex-col items-center gap-1">
            <canvas
              ref={radarCanvasRef}
              width={104}
              height={104}
              className="h-20 w-20 rounded-full sm:h-24 sm:w-24"
            />
            <span className="text-[10px] font-semibold tracking-wide text-stone-200 drop-shadow">
              {hud.nearBombSite ? `Bombsite ${hud.nearBombSite}` : currentMapDisplayName}
            </span>
          </div>
          {hud.radioCallout && (
            <div className="max-w-[190px] rounded-lg border border-amber-500/30 bg-[#141815]/85 px-2.5 py-1 text-[11px] font-semibold text-amber-300 backdrop-blur-sm">
              {hud.radioCallout}
            </div>
          )}
        </div>

        {!showMpChat && mpChatMessages.length > 0 && (
          <div className="flex max-w-[240px] flex-col gap-1">
            {mpChatMessages
              .filter((m) => (liveFeedCutoffTs || Date.now()) - m.timestamp < 7500)
              .slice(-3)
              .map((m) => (
                <div
                  key={m.id}
                  className="rounded-md border border-white/10 bg-slate-950/80 px-2 py-0.5 text-[10px] text-stone-100 backdrop-blur-sm shadow-md"
                >
                  <span
                    className={`font-bold ${
                      m.senderTeam === 'CT' ? 'text-sky-400' : 'text-amber-400'
                    }`}
                  >
                    {m.senderName}:
                  </span>{' '}
                  {m.kind === 'voice' ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (m.audioBase64) {
                          playVoiceNoteAudio(
                            m.id,
                            m.audioBase64,
                            m.mimeType,
                            settingsRef.current.volume
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:text-emerald-200"
                    >
                      <span>🎙️ VN ({formatVoiceDuration(m.durationMs)})</span>
                      <Play className="h-2 w-2 fill-current" />
                    </button>
                  ) : (
                    <span>{m.text}</span>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Top Center HUD: Fixed Dead-Center CS2 Profile Avatars + Score / Timer */}
      <div className="pointer-events-none fixed left-1/2 top-2.5 z-30 flex -translate-x-1/2 flex-col items-center gap-1 sm:top-3.5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 sm:gap-2">
          {/* CT Team Avatars (right-aligned against center clock) */}
          <div className="flex min-w-[64px] items-center justify-end gap-0.5 sm:min-w-[178px] sm:gap-1">
            {ctRoster.map((entry) => (
              <TeamProfileAvatar
                key={entry.id}
                entry={entry}
                equippedAvatarId={equippedAvatarId}
                showC4={false}
              />
            ))}
          </div>

          {/* Center Timer & Score Box (fixed width so avatars stay locked) */}
          <button
            type="button"
            onClick={() => setShowScoreboard((s) => !s)}
            className="pointer-events-auto flex w-[60px] shrink-0 flex-col items-center rounded-lg border border-white/20 bg-slate-950/80 px-1.5 py-1 text-center backdrop-blur-md transition hover:border-white/35 sm:w-[78px] sm:px-2"
            title="Papan Skor (Tab)"
          >
            <div className="font-mono-hud text-[11px] font-bold leading-none text-white tabular-nums sm:text-sm">
              {hud.bombState === 'planted' ? (
                <span className="text-red-400">C4 {hud.bombTimerSec}s</span>
              ) : (
                `${mins}:${secs}`
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono-hud text-[11px] font-extrabold leading-none tabular-nums sm:text-xs">
              <span className="text-sky-400">{hud.ctScore}</span>
              <span className="text-white/30">:</span>
              <span className="text-amber-400">{hud.tScore}</span>
            </div>
          </button>

          {/* T Team Avatars (left-aligned against center clock) */}
          <div className="flex min-w-[64px] items-center justify-start gap-0.5 sm:min-w-[178px] sm:gap-1">
            {tRoster.map((entry) => (
              <TeamProfileAvatar
                key={entry.id}
                entry={entry}
                equippedAvatarId={equippedAvatarId}
                showC4={matchConfig.team === 'T' || hud.isSpectating}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-[10px] font-bold tracking-wide text-stone-200 drop-shadow tabular-nums">
          <span>
            {ctAliveCount} vs {tAliveCount}
          </span>
          {hud.freezeTimeSec > 0 && (
            <span className="text-sky-300">· FASE BELI {hud.freezeTimeSec}s</span>
          )}
          {hud.bombState === 'planted' && (
            <span className="rounded bg-red-600/90 px-1.5 py-0.5 text-[10px] text-white">
              C4 SITE {hud.bombSite}
            </span>
          )}
        </div>
      </div>

      {/* Top Right HUD: Essential Controls Only (Comms in MP + Buy + Pause) + Killfeed */}
      <div className="pointer-events-none fixed right-2.5 top-2.5 z-30 flex flex-col items-end gap-1.5 sm:right-3.5 sm:top-3.5">
        <div className="pointer-events-auto flex items-center gap-1.5">
          {isVoiceNoteSupported() && (
            <button
              type="button"
              onClick={async () => {
                setQuickVoiceError(null);
                if (quickVoiceRecording && quickRecorderRef.current) {
                  const note = await quickRecorderRef.current.stop();
                  quickRecorderRef.current = null;
                  setQuickVoiceRecording(false);
                  setQuickVoiceElapsedMs(0);
                  if (note) {
                    const vnId = `vn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
                    const voiceMsg: MpChatMessage = {
                      id: vnId,
                      clientMsgId: vnId,
                      senderId: mpClient.clientId || 'local_player',
                      senderName: matchConfig.playerName || 'Player',
                      senderTeam: matchConfig.team || 'CT',
                      scope: 'all',
                      kind: 'voice',
                      audioBase64: note.audioBase64,
                      mimeType: note.mimeType,
                      durationMs: note.durationMs,
                      timestamp: Date.now(),
                    };
                    handleSendChatMessage(voiceMsg);
                  }
                  return;
                }
                stopVoiceNotePlayback();
                try {
                  setQuickVoiceRecording(true);
                  setQuickVoiceElapsedMs(0);
                  const session = await startVoiceNoteRecording({
                    maxDurationMs: 10000,
                    onTick: (ms) => setQuickVoiceElapsedMs(ms),
                    onAutoStop: (note: RecordedVoiceNote | null) => {
                      quickRecorderRef.current = null;
                      setQuickVoiceRecording(false);
                      setQuickVoiceElapsedMs(0);
                      if (note) {
                        const vnId = `vn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
                        const voiceMsg: MpChatMessage = {
                          id: vnId,
                          clientMsgId: vnId,
                          senderId: mpClient.clientId || 'local_player',
                          senderName: matchConfig.playerName || 'Player',
                          senderTeam: matchConfig.team || 'CT',
                          scope: 'all',
                          kind: 'voice',
                          audioBase64: note.audioBase64,
                          mimeType: note.mimeType,
                          durationMs: note.durationMs,
                          timestamp: Date.now(),
                        };
                        handleSendChatMessage(voiceMsg);
                      }
                    },
                  });
                  quickRecorderRef.current = session;
                } catch (err) {
                  setQuickVoiceRecording(false);
                  setQuickVoiceError(err instanceof Error ? err.message : 'Mic tidak aktif');
                  window.setTimeout(() => setQuickVoiceError(null), 3000);
                }
              }}
              className={`flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold backdrop-blur-md transition ${
                quickVoiceRecording
                  ? 'border-red-400 bg-red-600/90 text-white animate-pulse'
                  : 'border-rose-400/40 bg-slate-950/75 text-rose-300 hover:bg-slate-900/90'
              }`}
              title="Rekam & Kirim Voisnot"
            >
              {quickVoiceRecording ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  <span className="font-mono-hud tabular-nums">
                    {formatVoiceDuration(quickVoiceElapsedMs)}
                  </span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">VN</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowMpChat((v) => !v);
            }}
            className={`relative flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold backdrop-blur-md transition ${
              showMpChat
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                : 'border-white/20 bg-slate-950/75 text-stone-100 hover:bg-slate-900/90'
            }`}
            title="Chat & Voisnot (Y / Enter)"
          >
            <MessageSquare className="h-3.5 w-3.5" />
              {unreadChatCount > 0 && (
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                  {unreadChatCount}
                </span>
              )}
            </button>

          {(isNightMap || hud.flashlightOn) && (
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
              }}
              onClick={() => {
                inputRef.current.flashlightToggleQueued = true;
              }}
              className={`flex items-center gap-1 rounded-lg border font-bold backdrop-blur-md transition active:scale-95 ${
                isTouchUI ? 'min-h-[40px] px-2.5 py-1.5 text-xs' : 'min-h-[34px] px-2.5 py-1 text-xs'
              } ${
                hud.flashlightOn
                  ? 'border-amber-300/80 bg-amber-400/25 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                  : 'border-white/20 bg-slate-950/75 text-stone-300 hover:bg-slate-900/90'
              }`}
              title="Senter Kepala On/Off (L)"
            >
              <Flashlight className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">{hud.flashlightOn ? 'SENTER ON' : 'SENTER OFF'}</span>
            </button>
          )}
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
            }}
            onClick={() => {
              soundEngine.playUiClick();
              setShowBuyMenu(true);
            }}
            className={`flex items-center gap-1.5 rounded-lg border font-bold backdrop-blur-md transition active:scale-95 ${
              isTouchUI ? 'min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs' : 'min-h-[34px] px-2.5 py-1 text-xs'
            } ${
              hud.freezeTimeSec > 0
                ? 'border-amber-300/85 bg-amber-500/35 text-amber-100 hover:bg-amber-500/45 shadow-md'
                : 'border-amber-400/55 bg-slate-950/85 text-amber-300 hover:bg-slate-900/90'
            }`}
            title="Beli Senjata (B)"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            {isTouchUI && (
              <span className="whitespace-nowrap">
                {hud.freezeTimeSec > 0 ? 'BELI' : 'TOKO'}
              </span>
            )}
            <span className="font-mono-hud tabular-nums">${hud.cash}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPauseMenu(true)}
            className="flex min-h-[34px] items-center justify-center rounded-lg border border-white/20 bg-slate-950/75 px-2.5 py-1 text-xs font-medium text-stone-100 backdrop-blur-md hover:bg-slate-900/90"
            aria-label="Menu"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
        </div>

        {quickVoiceError && (
          <div className="rounded border border-red-400/50 bg-red-950/90 px-2 py-0.5 text-[10px] font-semibold text-red-200">
            {quickVoiceError}
          </div>
        )}

        {/* Killfeed with Weapon SVG Icons */}
        <div className="flex flex-col items-end gap-1">
          {hud.killFeed.map((k) => (
            <div
              key={k.id}
              className="flex items-center gap-1.5 rounded-md border border-white/10 bg-slate-950/75 px-2 py-0.5 text-[11px] font-medium backdrop-blur-sm"
            >
              <span className={k.killerTeam === 'CT' ? 'text-sky-400' : 'text-amber-400'}>
                {k.killer}
              </span>
              <WeaponIcon weaponId={k.weaponId} className="h-3.5 w-8 text-stone-200" />
              {k.headshot && <span className="text-[10px] font-bold text-red-400">HS</span>}
              <span className={k.victimTeam === 'CT' ? 'text-sky-400' : 'text-amber-400'}>
                {k.victim}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Subtle Desktop Pointer Prompt */}
      {!isTouchUI && !pointerLocked && !showBuyMenu && !showPauseMenu && !hud.matchWinner && (
        <div className="pointer-events-none fixed bottom-16 left-1/2 z-20 -translate-x-1/2 rounded bg-[#10151c]/75 px-3 py-1 text-center text-[11px] text-stone-300">
          {hud.isSpectating
            ? 'Klik layar untuk lihat · WASD Terbang · Space/C Naik/Turun · V Keluar'
            : isNightMap
              ? 'Klik layar untuk bidik · WASD Gerak · L Senter · R Reload · B Beli · Tab Skor'
              : 'Klik layar untuk bidik · WASD Gerak · C/Shift Jongkok · R Reload · B Beli · Tab Skor'}
        </div>
      )}

      {/* Respawn Overlay */}
      {hud.isDead && !hud.isSpectating && !hud.matchWinner && hud.roundBanner === null && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center bg-black/45">
          <div className="pointer-events-auto rounded-lg border border-red-500/40 bg-[#141815]/95 px-6 py-4 text-center">
            <div className="font-display text-lg font-bold text-red-400">ANDA TERELIMINASI</div>
            <div className="mt-1 font-mono-hud text-sm text-stone-300">
              {hud.gameMode === 'bomb'
                ? 'Menunggu ronde selesai...'
                : `Respawn dalam ${hud.respawnInSec} detik...`}
            </div>
            <button
              type="button"
              onClick={() => {
                inputRef.current.toggleSpectatorQueued = true;
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-3.5 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Spectator Bebas (Terbang & Tembus Tembok)</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom HUD: Spectator Bar OR Health/Armor & Visual Weapon Card */}
      {hud.isSpectating ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 p-2.5 sm:p-4">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border border-cyan-400/45 bg-[#0c141d]/92 px-3.5 py-2 shadow-xl">
            <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-cyan-300">
              <Eye className="h-4 w-4" />
              <span>SPECTATOR · TEMBUS TEMBOK</span>
            </div>
            <button
              type="button"
              onClick={() => {
                inputRef.current.specFastToggleQueued = true;
              }}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                hud.spectatorFast
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-white/20 bg-white/10 text-stone-200 hover:bg-white/15'
              }`}
            >
              <Gauge className="h-3.5 w-3.5" />
              <span>{hud.spectatorFast ? 'Turbo 2x' : 'Kecepatan 1x'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                inputRef.current.toggleSpectatorQueued = true;
              }}
              className="flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-cyan-400"
            >
              <EyeOff className="h-3.5 w-3.5" />
              <span>Keluar (V)</span>
            </button>
          </div>
          {!isTouchUI && (
            <div className="rounded bg-[#0c141d]/80 px-3 py-1 text-[11px] text-cyan-100/85">
              WASD Terbang Bebas · Space Naik · C / Q Turun · Shift Turbo · V Kembali Bermain
            </div>
          )}
        </div>
      ) : (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between p-2.5 sm:p-4">
          <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#141815]/80 px-3 py-1.5 font-mono-hud">
            <div className="flex items-center gap-1.5 text-amber-400">
              <span className="text-xs font-bold">+</span>
              <span className="text-lg font-bold sm:text-xl">{hud.hp}</span>
            </div>
            <div className="h-4 w-px bg-white/15" />
            <div className="flex items-center gap-1.5 text-sky-400">
              <Shield className="h-3.5 w-3.5" />
              <span className="text-sm font-bold sm:text-base">{hud.armor}</span>
            </div>
          </div>

          {/* Visual Weapon Silhouette + Ammo + Clean Utility Icons */}
          <div className="flex items-end gap-2">
            {!isTouchUI && (
              <div className="flex items-center gap-2 px-1 py-1">
                {(
                  [
                    ['hegrenade', '4'],
                    ['flashbang', '5'],
                    ['smoke', '6'],
                    ['molotov', '7'],
                    ['incendiary', '8'],
                    ['decoy', '9'],
                  ] as [UtilityWeaponId, string][]
                ).map(([uId, keyNum]) => {
                  const cnt = hud.utilityCounts[uId] || 0;
                  if (cnt <= 0) return null;
                  const active = hud.weaponId === uId;
                  return (
                    <div
                      key={uId}
                      className={`flex items-center gap-0.5 text-[10px] font-bold ${
                        active ? 'text-amber-400' : 'text-stone-300/85'
                      }`}
                    >
                      <span className="font-mono-hud opacity-70">{keyNum}</span>
                      <WeaponIcon
                        weaponId={uId}
                        className="h-4 w-5"
                        primaryColor={active ? '#fbbf24' : '#e2e8f0'}
                        accentColor={active ? '#f59e0b' : '#38bdf8'}
                      />
                      <span className="font-mono-hud">x{cnt}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                inputRef.current.inspectQueued = true;
              }}
              className="pointer-events-auto flex items-center gap-3 rounded-lg border border-white/10 bg-[#141815]/85 px-3 py-1.5 text-left transition hover:border-amber-400/40 active:scale-[0.98]"
              title="Inspeksi Senjata (T)"
            >
              <WeaponIcon
                weaponId={hud.weaponId}
                className="h-8 w-16 sm:h-9 sm:w-20"
                primaryColor={activeSkinObj ? '#e7e9e4' : '#cbd5e1'}
                accentColor={activeSkinObj ? activeSkinObj.accentColor : '#f59e0b'}
              />
              <div className="text-right font-mono-hud">
                <div className="text-[10px] font-medium text-amber-400">
                  {hud.weaponId === 'm4a1' || hud.weaponId === 'usps'
                    ? `${hud.skinName} · ${(hud.weaponId === 'm4a1' ? hud.m4a1Suppressed : hud.uspsSuppressed) ? 'SILENCED' : 'UNSILENCED'}`
                    : hud.skinName}
                </div>
                <div
                  className={`text-base font-bold sm:text-lg ${
                    !hud.isReloading &&
                    (activeWeapon.slot === 'primary' || activeWeapon.slot === 'secondary') &&
                    hud.ammoInMag <= Math.max(2, Math.ceil(activeWeapon.magSize * 0.25))
                      ? hud.ammoInMag === 0
                        ? 'animate-pulse text-red-400'
                        : 'text-amber-300'
                      : 'text-white'
                  }`}
                >
                  {hud.isReloading
                    ? 'RELOAD'
                    : hud.weaponId === 'zeus'
                      ? 'ZEUS · 1'
                      : activeWeapon.slot === 'melee'
                        ? 'PISAU'
                        : activeWeapon.slot === 'bomb'
                          ? 'C4'
                          : activeWeapon.slot === 'utility'
                            ? `STOK ${hud.utilityCounts[hud.weaponId as UtilityWeaponId] || 0}`
                            : `${hud.ammoInMag} / ${hud.ammoReserve}`}
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Contextual Plant / Defuse Touch/Click Button (Modern Glass Capsule) */}
      {(hud.canPlant || hud.canDefuse) && !showBuyMenu && !showPauseMenu && (
        <div
          style={{
            left: `${layout.elements.plant.xPct}%`,
            top: `${layout.elements.plant.yPct}%`,
            opacity: layout.elements.plant.opacity,
            transform: `translate(-50%, -50%) scale(${layout.elements.plant.scale})`,
          }}
          className="fixed z-30"
        >
          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              inputRef.current.interactHold = true;
            }}
            onTouchEnd={(e) => {
              e.stopPropagation();
              inputRef.current.interactHold = false;
            }}
            onMouseDown={() => {
              inputRef.current.interactHold = true;
            }}
            onMouseUp={() => {
              inputRef.current.interactHold = false;
            }}
            className={`flex min-h-[46px] items-center gap-2 rounded-full border-2 px-5 py-2 font-display text-xs font-extrabold tracking-wider shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition active:scale-95 whitespace-nowrap ${
              hud.canPlant
                ? 'border-red-300/80 bg-gradient-to-r from-red-600/90 to-rose-500/90 text-white'
                : 'border-sky-300/80 bg-gradient-to-r from-sky-600/90 to-cyan-500/90 text-white'
            }`}
          >
            <WeaponIcon weaponId="c4" className="h-5 w-7 text-white" accentColor="#fde047" />
            {hud.canPlant ? `TAHAN · TANAM C4 (${hud.nearBombSite})` : 'TAHAN · JINAKKAN C4'}
          </button>
        </div>
      )}

      {/* Thumb-Zone Mobile Shop & 1-Tap Auto-Buy Bar during Buy Phase */}
      {isTouchUI &&
        hud.freezeTimeSec > 0 &&
        !showBuyMenu &&
        !showPauseMenu &&
        !hud.matchWinner &&
        !hud.isDead &&
        !hud.isSpectating && (
          <div
            onTouchStart={(e) => e.stopPropagation()}
            className="fixed bottom-24 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-amber-400/45 bg-[#0e141c]/90 p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setShowBuyMenu(true);
              }}
              className="flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black tracking-wide text-slate-950 transition active:scale-95 whitespace-nowrap"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>TOKO SENJATA · ${hud.cash}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                inputRef.current.buyRequest = 'autobuy';
              }}
              className="flex min-h-[46px] items-center gap-1.5 rounded-xl border border-emerald-400/55 bg-emerald-500/20 px-3.5 py-2 text-xs font-extrabold text-emerald-200 transition active:scale-95 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>AUTO BELI</span>
            </button>
          </div>
        )}

      {/* Modern Frosted-Glass Tactical Touch Controls (2/3/4-Finger & Custom Drag Layout) */}
      {isTouchUI && !showBuyMenu && !showPauseMenu && !hud.matchWinner && (
        <>
          {/* Modern Glass Analog Joystick (walking & 3D Spectator flying) */}
          <div
            onTouchStart={onJoyTouchStart}
            onTouchMove={onJoyTouchMove}
            onTouchEnd={onJoyTouchEnd}
            onTouchCancel={onJoyTouchEnd}
            style={{
              left: `${layout.elements.joystick.xPct}%`,
              top: `${layout.elements.joystick.yPct}%`,
              opacity: layout.elements.joystick.opacity,
              transform: `translate(-50%, -50%) scale(${layout.elements.joystick.scale})`,
            }}
            className="fixed z-30 flex h-28 w-28 items-center justify-center rounded-full border border-white/20 bg-slate-950/35 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md"
          >
            {/* Inner guide ring & 4 directional cardinal ticks */}
            <div className="pointer-events-none absolute inset-3 rounded-full border border-white/10" />
            <span className="pointer-events-none absolute top-1.5 h-1.5 w-0.5 rounded-full bg-white/35" />
            <span className="pointer-events-none absolute bottom-1.5 h-1.5 w-0.5 rounded-full bg-white/35" />
            <span className="pointer-events-none absolute left-1.5 h-0.5 w-1.5 rounded-full bg-white/35" />
            <span className="pointer-events-none absolute right-1.5 h-0.5 w-1.5 rounded-full bg-white/35" />

            <div
              className={`flex h-12 w-12 items-center justify-center rounded-full border-2 shadow-lg backdrop-blur-sm ${
                hud.isSpectating
                  ? 'border-cyan-200/80 bg-gradient-to-br from-cyan-400/75 to-sky-600/75'
                  : 'border-amber-200/80 bg-gradient-to-br from-amber-400/80 to-orange-500/75'
              }`}
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            >
              <div className="h-3.5 w-3.5 rounded-full bg-white/65" />
            </div>
          </div>

          {hud.isSpectating ? (
            <div className="fixed bottom-16 right-4 z-30 flex flex-col items-end gap-2.5">
              <button
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  inputRef.current.specUp = true;
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  inputRef.current.specUp = false;
                }}
                onTouchCancel={(e) => {
                  e.stopPropagation();
                  inputRef.current.specUp = false;
                }}
                className="flex h-12 w-24 items-center justify-center gap-1.5 rounded-full border border-cyan-300/60 bg-slate-950/65 text-xs font-bold text-cyan-200 shadow-lg backdrop-blur-md active:scale-95 active:bg-cyan-400 active:text-slate-950"
              >
                <ArrowUp className="h-4 w-4" />
                <span>NAIK</span>
              </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  inputRef.current.specDown = true;
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  inputRef.current.specDown = false;
                }}
                onTouchCancel={(e) => {
                  e.stopPropagation();
                  inputRef.current.specDown = false;
                }}
                className="flex h-12 w-24 items-center justify-center gap-1.5 rounded-full border border-cyan-300/60 bg-slate-950/65 text-xs font-bold text-cyan-200 shadow-lg backdrop-blur-md active:scale-95 active:bg-cyan-400 active:text-slate-950"
              >
                <ArrowDown className="h-4 w-4" />
                <span>TURUN</span>
              </button>
            </div>
          ) : (
            <>
              {/* Modern Dual-Ring Radial Fire + Drag-to-Aim Trigger */}
              <button
                type="button"
                onTouchStart={onFireTouchStart}
                onTouchMove={onFireTouchMove}
                onTouchEnd={onFireTouchEnd}
                onTouchCancel={onFireTouchEnd}
                style={{
                  left: `${layout.elements.fire.xPct}%`,
                  top: `${layout.elements.fire.yPct}%`,
                  opacity: layout.elements.fire.opacity,
                  transform: `translate(-50%, -50%) scale(${layout.elements.fire.scale})`,
                }}
                className="fixed z-30 flex h-[74px] w-[74px] items-center justify-center rounded-full border-2 border-amber-200/85 bg-gradient-to-br from-amber-400/90 to-orange-500/90 text-stone-950 shadow-[0_8px_26px_rgba(245,158,11,0.38)] backdrop-blur-md transition-transform active:scale-90"
                aria-label="Tembak dan Geser untuk Bidik"
              >
                <span className="pointer-events-none absolute inset-1.5 rounded-full border border-stone-950/20" />
                <Crosshair className="h-7 w-7 stroke-[2.3]" />
              </button>

              {/* Modern Circular Crouch Button */}
              <button
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  const next = !inputRef.current.crouching;
                  inputRef.current.crouching = next;
                  setTouchCrouch(next);
                }}
                style={{
                  left: `${layout.elements.crouch.xPct}%`,
                  top: `${layout.elements.crouch.yPct}%`,
                  opacity: layout.elements.crouch.opacity,
                  transform: `translate(-50%, -50%) scale(${layout.elements.crouch.scale})`,
                }}
                className={`fixed z-30 flex h-12 w-12 flex-col items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition active:scale-90 ${
                  touchCrouch
                    ? 'border-amber-200 bg-gradient-to-br from-amber-400 to-orange-500 text-stone-950 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                    : 'border-white/25 bg-slate-950/55 text-slate-100'
                }`}
                aria-label="Jongkok"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                  <circle cx="13" cy="5.5" r="2.2" />
                  <path d="M10.5 9.2c1.6 0 2.9 1.1 3.2 2.6l.5 2.4 3.3 1.4a1.2 1.2 0 1 1-.9 2.2l-4.2-1.8a1.3 1.3 0 0 1-.8-1l-.3-1.4-2.1 2.2v3.7a1.2 1.2 0 1 1-2.4 0v-4.3c0-.3.1-.6.3-.9l2.4-2.7-.2-.8-2.2 1.3a1.1 1.1 0 1 1-1.1-1.9l3.1-1.8c.4-.1.7-.2.9-.2z" />
                </svg>
                <span className="mt-0.5 text-[7px] font-extrabold tracking-wider uppercase leading-none">
                  JONGKOK
                </span>
              </button>

              {/* Modern Circular Reload Button */}
              <button
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  inputRef.current.reloadQueued = true;
                }}
                style={{
                  left: `${layout.elements.reload.xPct}%`,
                  top: `${layout.elements.reload.yPct}%`,
                  opacity: layout.elements.reload.opacity,
                  transform: `translate(-50%, -50%) scale(${layout.elements.reload.scale})`,
                }}
                className={`fixed z-30 flex h-12 w-12 flex-col items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition active:scale-90 ${
                  hud.isReloading
                    ? 'border-amber-300 bg-amber-500/80 text-stone-950'
                    : 'border-white/25 bg-slate-950/55 text-slate-100 active:bg-amber-400 active:text-stone-950'
                }`}
                aria-label="Reload Senjata"
              >
                <RotateCw className={`h-4 w-4 ${hud.isReloading ? 'animate-spin' : ''}`} />
                <span className="mt-0.5 text-[7px] font-extrabold tracking-wider uppercase leading-none">
                  RELOAD
                </span>
              </button>

              {/* Modern Circular Jump Button */}
              <button
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  inputRef.current.jumpQueued = true;
                }}
                style={{
                  left: `${layout.elements.jump.xPct}%`,
                  top: `${layout.elements.jump.yPct}%`,
                  opacity: layout.elements.jump.opacity,
                  transform: `translate(-50%, -50%) scale(${layout.elements.jump.scale})`,
                }}
                className="fixed z-30 flex h-12 w-12 flex-col items-center justify-center rounded-full border border-white/25 bg-slate-950/55 text-slate-100 shadow-lg backdrop-blur-md transition active:scale-90 active:bg-amber-400 active:text-stone-950"
                aria-label="Lompat"
              >
                <ArrowUp className="h-4 w-4" />
                <span className="mt-0.5 text-[7px] font-extrabold tracking-wider uppercase leading-none">
                  LOMPAT
                </span>
              </button>

              {/* Modern Circular Scope / Silencer Button */}
              {(activeWeapon.hasScope || activeWeapon.id === 'm4a1' || activeWeapon.id === 'usps') && (
                <button
                  type="button"
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    inputRef.current.scopeToggleQueued = true;
                  }}
                  style={{
                    left: `${layout.elements.scope.xPct}%`,
                    top: `${layout.elements.scope.yPct}%`,
                    opacity: layout.elements.scope.opacity,
                    transform: `translate(-50%, -50%) scale(${layout.elements.scope.scale})`,
                  }}
                  className={`fixed z-30 flex h-12 w-12 flex-col items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition active:scale-90 ${
                    (activeWeapon.hasScope
                      ? hud.isScoped
                      : activeWeapon.id === 'usps'
                        ? hud.uspsSuppressed
                        : hud.m4a1Suppressed)
                      ? 'border-amber-200 bg-gradient-to-br from-amber-400 to-orange-500 text-stone-950 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                      : 'border-amber-400/45 bg-slate-950/60 text-amber-300'
                  }`}
                  aria-label={activeWeapon.hasScope ? 'Zoom Scope' : 'Pasang/Lepas Silencer'}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="7" />
                    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
                    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
                  </svg>
                  <span className="mt-0.5 text-[7px] font-extrabold tracking-wider uppercase leading-none">
                    {activeWeapon.hasScope ? 'ZOOM' : 'SILENCER'}
                  </span>
                </button>
              )}

              {/* Modern Frosted-Glass Weapon + Tactical Utility Quick-Switch Dock */}
              <div
                style={{
                  left: `${layout.elements.weapons.xPct}%`,
                  top: `${layout.elements.weapons.yPct}%`,
                  opacity: layout.elements.weapons.opacity,
                  transform: `translate(-50%, -50%) scale(${layout.elements.weapons.scale})`,
                }}
                className="fixed z-30 flex items-center gap-1 rounded-2xl border border-white/15 bg-slate-950/60 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md"
              >
                {(
                  [
                    ['primary', hud.primaryId],
                    ['secondary', hud.secondaryId],
                    ['melee', 'knife'],
                    ...(hud.hasZeus ? [['zeus', 'zeus'] as const] : []),
                    ...(hud.hasC4 ? [['bomb', 'c4'] as const] : []),
                  ] as const
                ).map(([slot, iconId]) => {
                  const isActiveSlot =
                    slot === 'zeus'
                      ? hud.weaponId === 'zeus'
                      : slot === 'melee'
                        ? hud.weaponId === 'knife'
                        : activeWeapon.slot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onTouchStart={(e) => {
                        e.stopPropagation();
                        inputRef.current.switchSlotQueued = slot;
                      }}
                      onClick={() => {
                        inputRef.current.switchSlotQueued = slot;
                      }}
                      className={`flex h-8 items-center justify-center rounded-xl px-2 transition ${
                        isActiveSlot
                          ? 'bg-gradient-to-r from-sky-400 to-cyan-300 text-slate-950 shadow-sm'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <WeaponIcon
                        weaponId={iconId}
                        className="h-5 w-10"
                        primaryColor={isActiveSlot ? '#0f172a' : '#e2e8f0'}
                        accentColor={isActiveSlot ? '#78350f' : '#f59e0b'}
                      />
                    </button>
                  );
                })}

                {(
                  [
                    'hegrenade',
                    'flashbang',
                    'smoke',
                    'molotov',
                    'incendiary',
                    'decoy',
                  ] as UtilityWeaponId[]
                ).map((uId) => {
                  const cnt = hud.utilityCounts[uId] || 0;
                  if (cnt <= 0) return null;
                  const isSelected = hud.weaponId === uId;
                  return (
                    <button
                      key={uId}
                      type="button"
                      onTouchStart={(e) => {
                        e.stopPropagation();
                        inputRef.current.switchSlotQueued = uId;
                      }}
                      onClick={() => {
                        inputRef.current.switchSlotQueued = uId;
                      }}
                      className={`relative flex h-8 items-center justify-center rounded-xl px-2 transition ${
                        isSelected
                          ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 shadow-sm'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <WeaponIcon
                        weaponId={uId}
                        className="h-5 w-6"
                        primaryColor={isSelected ? '#0f172a' : '#e2e8f0'}
                        accentColor={isSelected ? '#78350f' : '#38bdf8'}
                      />
                      <span className="ml-0.5 font-mono-hud text-[10px] font-bold">{cnt}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Responsive Buy Menu Overlay (Touch Tabs on Mobile, 6-Col Grid on Desktop) */}
      {showBuyMenu && (
        <BuyMenuModal
          hud={hud}
          team={matchConfig.team}
          equippedSkins={equippedSkins}
          buyFeedback={buyFeedback}
          isTouchUI={isTouchUI}
          onBuy={(req) => {
            inputRef.current.buyRequest = req;
          }}
          onSkipFreeze={() => {
            inputRef.current.skipFreezeQueued = true;
          }}
          onToggleSpectator={() => {
            inputRef.current.toggleSpectatorQueued = true;
            setShowBuyMenu(false);
          }}
          onClose={() => {
            setBuyFeedback(null);
            setShowBuyMenu(false);
          }}
        />
      )}

      {/* Scoreboard */}
      {showScoreboard && !showPauseMenu && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-lg rounded-xl border border-white/15 bg-[#161b17] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
              <h3 className="font-display text-base font-bold text-amber-400">
                Papan Skor — {currentMapDisplayName}
              </h3>
              <button
                type="button"
                onClick={() => setShowScoreboard(false)}
                className="rounded px-2 py-1 text-xs text-stone-300 hover:bg-white/10"
              >
                Tutup
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-stone-400">
                  <tr>
                    <th className="py-1.5">Pemain</th>
                    <th className="py-1.5">Tim</th>
                    <th className="py-1.5 text-right">Kill</th>
                    <th className="py-1.5 text-right">Mati</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono-hud">
                  {hud.scoreboard.map((row) => (
                    <tr
                      key={row.id}
                      className={
                        row.isPlayer ? 'bg-amber-500/10 font-bold text-amber-300' : 'text-stone-200'
                      }
                    >
                      <td className="py-1.5 font-sans">
                        <div className="flex items-center gap-2">
                          <TeamProfileAvatar
                            entry={row}
                            equippedAvatarId={equippedAvatarId}
                            size="sm"
                          />
                          <span>{row.name}</span>
                        </div>
                      </td>
                      <td
                        className={`py-1.5 ${
                          row.team === 'CT' ? 'text-sky-400' : 'text-amber-400'
                        }`}
                      >
                        {row.team}
                      </td>
                      <td className="py-1.5 text-right">{row.kills}</td>
                      <td className="py-1.5 text-right">{row.deaths}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Pause Menu */}
      {showPauseMenu && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#161b17] p-5">
            <h3 className="font-display text-lg font-bold text-stone-100">Menu Pertandingan</h3>
            <p className="mt-1 text-xs text-stone-400">
              {currentMapDisplayName} ·{' '}
              {hud.gameMode === 'bomb'
                ? 'Bomb Defusal'
                : hud.gameMode === 'ctf'
                  ? 'Capture the Flag'
                  : hud.gameMode === 'domination'
                    ? 'Sector Domination'
                    : 'Team Deathmatch'}{' '}
              · Tim {matchConfig.team}
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setShowPauseMenu(false)}
                className="min-h-[44px] w-full rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-stone-950 hover:bg-amber-400"
              >
                Lanjut Bermain
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowScoreboard(true);
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-stone-200 hover:bg-white/10"
              >
                <Users className="h-4 w-4" />
                <span>Papan Skor</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  inputRef.current.toggleSpectatorQueued = true;
                  setShowPauseMenu(false);
                }}
                className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition ${
                  hud.isSpectating
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                    : 'border-cyan-400/35 bg-white/5 text-cyan-300 hover:bg-cyan-500/15'
                }`}
              >
                <Eye className="h-4 w-4" />
                <span>
                  Mode Spectator (Terbang Tembus Tembok): {hud.isSpectating ? 'AKTIF' : 'NONAKTIF'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIsTouchUI((t) => !t)}
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-stone-200 hover:bg-white/10"
              >
                Mode Kontrol: {isTouchUI ? 'Layar Sentuh Android' : 'Mouse + Keyboard PC'}
              </button>
              {isTouchUI && onChangeSettings && (
                <div className="rounded-lg border border-white/10 bg-[#101310] p-2">
                  <div className="mb-1.5 text-[11px] font-medium text-stone-400">
                    Ganti Layout Kontrol Cepat
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['2finger', '2-Jari'],
                        ['3finger', '3-Jari'],
                        ['4finger', '4-Jari'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => applyLayoutPreset(key)}
                        className={`rounded py-1.5 text-xs font-semibold transition ${
                          layout.preset === key
                            ? 'bg-amber-500 text-stone-950'
                            : 'bg-white/5 text-stone-300 hover:bg-white/10'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  inputRef.current.restartMatchQueued = true;
                  setShowPauseMenu(false);
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-stone-200 hover:bg-white/10"
              >
                <RotateCcw className="h-4 w-4" />
                Ulangi Match
              </button>
              <button
                type="button"
                onClick={onExitToLobby}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
              >
                <LogOut className="h-4 w-4" />
                Keluar ke Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Match Winner Modal */}
      {hud.matchWinner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-xl border border-amber-500/40 bg-[#161b17] p-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Trophy className="h-6 w-6" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {hud.matchWinner === 'CT' ? 'Counter-Terrorists Win!' : 'Terrorists Win!'}
            </h2>
            <p className="mt-1 font-mono-hud text-sm text-stone-300">
              Skor Akhir: CT {hud.ctScore} — {hud.tScore} T
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  inputRef.current.restartMatchQueued = true;
                }}
                className="min-h-[44px] flex-1 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-stone-950 hover:bg-amber-400"
              >
                Main Lagi
              </button>
              <button
                type="button"
                onClick={onExitToLobby}
                className="min-h-[44px] flex-1 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-stone-200 hover:bg-white/10"
              >
                Kembali ke Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Match Tactical Chat & Voice Note Drawer */}
      {showMpChat && (
        <div className="pointer-events-auto fixed bottom-16 right-3 z-40 h-72 w-[min(92vw,360px)] sm:bottom-20 sm:right-4">
          <MultiplayerChatPanel
            messages={mpChatMessages}
            myClientId={mpClient.clientId}
            senderName={matchConfig.playerName}
            senderTeam={matchConfig.team}
            onSendMessage={handleSendChatMessage}
            volume={settings.volume}
            autoPlayVoice={autoPlayVoice}
            onToggleAutoPlayVoice={() => setAutoPlayVoice((v) => !v)}
            onInputFocusChange={(focused) => {
              mpChatInputFocusedRef.current = focused;
            }}
            compact
            title={isMpMatch ? 'Radio Tim & Voisnot MP' : 'Radio Tim & Voisnot'}
            onClose={() => {
              mpChatInputFocusedRef.current = false;
              setShowMpChat(false);
            }}
          />
        </div>
      )}
    </div>
  );
};
