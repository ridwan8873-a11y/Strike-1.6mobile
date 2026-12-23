export type TeamId = 'CT' | 'T';

export type GameMode = 'bomb' | 'deathmatch' | 'ctf' | 'domination';

export type MapId =
  | 'dust_line'
  | 'dust_line_night'
  | 'sandstorm'
  | 'kasbah'
  | 'jade_ruins'
  | 'frostbite'
  | 'terminal'
  | 'hangar_nexus';

export type WeaponId =
  // Equipment / Special
  | 'zeus'
  // Pistols (Secondary)
  | 'usps'
  | 'glock18'
  | 'p250'
  | 'dual_berettas'
  | 'fiveseven'
  | 'tec9'
  | 'cz75'
  | 'r8'
  | 'deagle'
  // SMGs
  | 'ump45'
  | 'mp9'
  | 'mac10'
  | 'ppbizon'
  | 'mp7'
  | 'mp5sd'
  | 'p90'
  // Mid-Tier (Shotguns, Scout & LMGs)
  | 'nova'
  | 'mag7'
  | 'sawedoff'
  | 'xm1014'
  | 'ssg08'
  | 'negev'
  | 'm249'
  // Rifles & Snipers
  | 'famas'
  | 'galil'
  | 'm4a1'
  | 'm4a4'
  | 'ak47'
  | 'aug'
  | 'sg553'
  | 'awp'
  | 'scar20'
  | 'g3sg1'
  // Melee, Bomb & Grenades
  | 'knife'
  | 'c4'
  | 'hegrenade'
  | 'flashbang'
  | 'smoke'
  | 'molotov'
  | 'incendiary'
  | 'decoy';

export type UtilityWeaponId =
  | 'hegrenade'
  | 'flashbang'
  | 'smoke'
  | 'molotov'
  | 'incendiary'
  | 'decoy';

export type BuyCategoryId =
  | 'equipment'
  | 'pistols'
  | 'smgs'
  | 'mid_tier'
  | 'rifles'
  | 'grenades';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export type BombState = 'carried' | 'dropped' | 'planted' | 'defused' | 'exploded';

export type ControlPresetId = '2finger' | '3finger' | '4finger' | 'custom';

export type ControlElementId =
  | 'joystick'
  | 'fire'
  | 'scope'
  | 'reload'
  | 'jump'
  | 'crouch'
  | 'weapons'
  | 'plant';

export interface ControlElementLayout {
  xPct: number; // 5..95 from left
  yPct: number; // 10..92 from top
  scale: number; // 0.7..1.5
  opacity: number; // 0.35..1.0
}

export interface ControlLayoutConfig {
  preset: ControlPresetId;
  elements: Record<ControlElementId, ControlElementLayout>;
}

export type SkinPattern =
  | 'classic'
  | 'redline'
  | 'asiimov'
  | 'dragon_lore'
  | 'fade'
  | 'printstream'
  | 'gold'
  | 'emerald'
  | 'blaze'
  | 'crimson'
  | 'inferno_core'
  | 'christmas_candy'
  | 'winter_frost'
  | 'santa_gold';

export type SkinWeaponId = 'ak47' | 'm4a1' | 'awp' | 'deagle' | 'knife';

export interface WeaponSkin {
  id: string;
  weaponId: SkinWeaponId;
  name: string;
  rarity: 'Standar' | 'Klasik' | 'Terbatas' | 'Legendaris';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  pattern: SkinPattern;
  metalness: number;
  roughness: number;
}

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  shortName: string;
  slot: 'primary' | 'secondary' | 'melee' | 'bomb' | 'utility';
  category?: BuyCategoryId;
  damage: number;
  headshotMultiplier: number;
  fireRateMs: number;
  magSize: number;
  reserveAmmo: number;
  reloadMs: number;
  spread: number;
  recoil: number;
  price: number;
  range: number;
  automatic: boolean;
  hasScope?: boolean;
  scopeFov?: number;
  pellets?: number;
  suppressed?: boolean;
  moveSpeed?: number;
}

export interface MapInfo {
  id: MapId;
  name: string;
  title: string;
  environment: string;
  description: string;
  image: string;
  recommendedMode: string;
}

export interface MatchConfig {
  playerName: string;
  gameMode: GameMode;
  team: TeamId;
  mapId: MapId;
  botsPerTeam: number;
  difficulty: BotDifficulty;
  targetKills: number;
  targetRounds: number;
}

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';

export interface GameSettings {
  sensitivity: number;
  volume: number;
  crosshairColor: string;
  autoShootOnTarget: boolean;
  snowEnabled: boolean;
  christmasMusicEnabled: boolean;
  lobbyMusicEnabled?: boolean;
  graphicsQuality?: GraphicsQuality;
  controlLayout: ControlLayoutConfig;
}

export interface PlayerCareerProgress {
  totalKills: number;
  totalDeaths: number;
  totalHeadshots: number;
  matchesPlayed: number;
  matchesWon: number;
  c4Plants: number;
  c4Defuses: number;
  lastPlayedMap: MapId;
  updatedAt: number;
}

export type ChristmasAvatarId =
  | 'santa_tac'
  | 'frost_ghost'
  | 'elf_sniper'
  | 'snowman_ops'
  | 'reindeer_heavy';

export type ChristmasBannerId =
  | 'north_pole_ops'
  | 'arabian_winter'
  | 'desert_festive'
  | 'aztec_evergreen';

export interface WinterOpsMission {
  id: string;
  title: string;
  description: string;
  metric: 'kills' | 'headshots' | 'c4Actions' | 'matchesWon' | 'mapsPlayed';
  target: number;
  rewardPoints: number;
  rewardLabel: string;
  unlockAvatarId?: ChristmasAvatarId;
  unlockBannerId?: ChristmasBannerId;
}

export interface WinterOpsLoginReward {
  day: number;
  title: string;
  rewardLabel: string;
  rewardPoints: number;
  unlockSkinId?: string;
  unlockAvatarId?: ChristmasAvatarId;
  unlockBannerId?: ChristmasBannerId;
}

export interface WinterOpsProgressState {
  claimedLoginDays: number[];
  unlockedLoginDays: number;
  lastLoginDate: string;
  missionCounters: {
    kills: number;
    headshots: number;
    c4Actions: number;
    matchesWon: number;
    mapsPlayed: number;
  };
  claimedMissionIds: string[];
  equippedAvatarId: ChristmasAvatarId;
  equippedBannerId: ChristmasBannerId;
  unlockedAvatars: ChristmasAvatarId[];
  unlockedBanners: ChristmasBannerId[];
  eventPoints: number;
}

export interface KillFeedItem {
  id: string;
  killer: string;
  killerTeam: TeamId;
  victim: string;
  victimTeam: TeamId;
  weaponId: WeaponId;
  weaponName: string;
  headshot: boolean;
  timestamp: number;
}

export interface ScoreboardEntry {
  id: string;
  name: string;
  team: TeamId;
  kills: number;
  deaths: number;
  alive: boolean;
  isPlayer: boolean;
  hasC4?: boolean;
}

export interface KillBannerInfo {
  victimName: string;
  weaponName: string;
  headshot: boolean;
  streak: number;
  timestamp: number;
}

export interface HudSnapshot {
  gameMode: GameMode;
  roundNumber: number;
  freezeTimeSec: number;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  hasZeus: boolean;
  cash: number;
  weaponId: WeaponId;
  primaryId: WeaponId;
  secondaryId: WeaponId;
  hasC4: boolean;
  skinName: string;
  ammoInMag: number;
  ammoReserve: number;
  utilityCounts: Record<UtilityWeaponId, number>;
  isReloading: boolean;
  isScoped: boolean;
  m4a1Suppressed: boolean;
  uspsSuppressed: boolean;
  ctScore: number;
  tScore: number;
  timeRemainingSec: number;
  bombState: BombState;
  bombSite: 'A' | 'B' | null;
  bombTimerSec: number;
  bombCarrierName: string | null;
  nearBombSite: 'A' | 'B' | null;
  canPlant: boolean;
  canDefuse: boolean;
  plantProgress: number;
  defuseProgress: number;
  botDefuseProgress: number;
  defusingBotName: string | null;
  roundBanner: string | null;
  radioCallout: string | null;
  lastKill: KillBannerInfo | null;
  killFeed: KillFeedItem[];
  scoreboard: ScoreboardEntry[];
  hitMarkerAt: number;
  headshotAt: number;
  damageFlashAt: number;
  damageDirectionRad: number | null;
  flashBlindAlpha: number;
  isDead: boolean;
  isCrouching: boolean;
  crosshairGapPx: number;
  isSpectating: boolean;
  spectatorFast: boolean;
  respawnInSec: number;
  flashlightOn?: boolean;
  matchWinner: TeamId | null;
}

export type EquippedSkins = Record<SkinWeaponId, string>;
