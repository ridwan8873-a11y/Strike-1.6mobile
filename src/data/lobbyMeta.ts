import { WEAPON_SKINS } from './gameData';
import { CHRISTMAS_AVATARS, CHRISTMAS_BANNERS } from './winterOpsData';
import type {
  ChristmasAvatarId,
  ChristmasBannerId,
  GameMode,
  PlayerCareerProgress,
  SkinWeaponId,
  WinterOpsProgressState,
} from '../types/game';
import { loadCareerProgress, loadStoredSync, saveStoredPersistent } from '../utils/persistentStorage';

export const LOBBY_META_KEY = 'strike16_lobby_meta_v1';

export interface ClanMemberEntry {
  name: string;
  role: 'Leader' | 'Officer' | 'Member';
  kd: string;
  online: boolean;
}

export interface LobbyAccountState {
  gold: number;
  diamonds: number;
  unlockedSkinIds: string[];
  readMailIds: string[];
  claimedMailIds: string[];
  clanName: string;
  clanTag: string;
  clanMotto: string;
  clanMembers: ClanMemberEntry[];
}

export const GAME_MODE_META: Record<
  GameMode,
  { id: GameMode; shortLabel: string; label: string; subtitle: string; matchType: string }
> = {
  bomb: {
    id: 'bomb',
    shortLabel: 'Bomb',
    label: 'Bomb Defusal',
    subtitle: 'Tanam & jinakkan C4 di Site A / B',
    matchType: 'Bomb Defusal',
  },
  deathmatch: {
    id: 'deathmatch',
    shortLabel: 'TDM',
    label: 'Team Deathmatch',
    subtitle: 'Respawn cepat · Eliminasi terbanyak',
    matchType: 'Team Deathmatch',
  },
  ctf: {
    id: 'ctf',
    shortLabel: 'CTF',
    label: 'Capture the Flag',
    subtitle: 'Rebut bendera markas lawan & bawa pulang',
    matchType: 'Capture the Flag',
  },
  domination: {
    id: 'domination',
    shortLabel: 'Domination',
    label: 'Sector Domination',
    subtitle: 'Kuasai sektor A, Mid & B untuk poin tim',
    matchType: 'Sector Domination',
  },
};

export const DEFAULT_LOBBY_ACCOUNT: LobbyAccountState = {
  gold: 32750,
  diamonds: 1250,
  unlockedSkinIds: [
    'ak_classic',
    'm4_classic',
    'awp_classic',
    'awp_dragon',
    'deagle_classic',
    'deagle_blaze',
    'knife_classic',
    'knife_fade',
  ],
  readMailIds: [],
  claimedMailIds: [],
  clanName: 'Garuda Strike Ops',
  clanTag: 'GSO',
  clanMotto: 'Presisi Taktis · Satu Komando',
  clanMembers: [
    { name: 'Cmdr_Valkyrie', role: 'Officer', kd: '1.84', online: true },
    { name: 'Reza_AWP', role: 'Member', kd: '1.62', online: true },
    { name: 'Niko_Breach', role: 'Member', kd: '1.41', online: false },
    { name: 'Dina_Clutch', role: 'Member', kd: '1.53', online: true },
  ],
};

export function loadLobbyAccountState(): LobbyAccountState {
  const loaded = loadStoredSync<LobbyAccountState>(LOBBY_META_KEY, DEFAULT_LOBBY_ACCOUNT);
  return {
    ...DEFAULT_LOBBY_ACCOUNT,
    ...loaded,
    unlockedSkinIds: Array.from(
      new Set([...DEFAULT_LOBBY_ACCOUNT.unlockedSkinIds, ...(loaded.unlockedSkinIds || [])])
    ),
    readMailIds: loaded.readMailIds || [],
    claimedMailIds: loaded.claimedMailIds || [],
    clanMembers: loaded.clanMembers?.length ? loaded.clanMembers : DEFAULT_LOBBY_ACCOUNT.clanMembers,
  };
}

export function saveLobbyAccountState(state: LobbyAccountState): void {
  saveStoredPersistent(LOBBY_META_KEY, state);
}

export interface RankTierInfo {
  name: string;
  tierRoman: string;
  color: string;
  minXp: number;
  nextXp: number;
  badgeIcon: 'bronze' | 'silver' | 'gold' | 'emerald' | 'master';
}

export const RANK_TIERS: RankTierInfo[] = [
  { name: 'Recruit', tierRoman: 'I', color: '#94a3b8', minXp: 0, nextXp: 600, badgeIcon: 'bronze' },
  { name: 'Silver Tactical', tierRoman: 'II', color: '#cbd5e1', minXp: 600, nextXp: 1500, badgeIcon: 'silver' },
  { name: 'Gold Nova', tierRoman: 'III', color: '#FFC928', minXp: 1500, nextXp: 3000, badgeIcon: 'gold' },
  { name: 'Master Guardian', tierRoman: 'IV', color: '#19BCEB', minXp: 3000, nextXp: 5200, badgeIcon: 'emerald' },
  { name: 'Strike Elite', tierRoman: 'V', color: '#E9A91B', minXp: 5200, nextXp: 9000, badgeIcon: 'master' },
];

export function computePlayerProgression(
  career?: PlayerCareerProgress,
  winter?: WinterOpsProgressState
): {
  xpTotal: number;
  level: number;
  levelXp: number;
  levelXpCap: number;
  levelPct: number;
  rank: RankTierInfo;
  kdRatio: string;
  hsRate: string;
  winRate: string;
  career: PlayerCareerProgress;
} {
  const c = career || loadCareerProgress();
  const baseXp = 2400; // Veteran starting tactical baseline for existing profile continuity
  const earnedXp =
    c.totalKills * 28 +
    c.totalHeadshots * 16 +
    c.matchesPlayed * 85 +
    c.matchesWon * 140 +
    (c.c4Plants + c.c4Defuses) * 45 +
    (winter?.eventPoints || 0);
  const xpTotal = baseXp + earnedXp;

  // 220 XP per level cleanly scaled so level starts around Lv.12 and grows with every match
  const xpPerLevel = 220;
  const level = Math.max(1, Math.floor(xpTotal / xpPerLevel) + 1);
  const levelXp = xpTotal % xpPerLevel;
  const levelPct = Math.min(100, Math.max(4, Math.round((levelXp / xpPerLevel) * 100)));

  let rank = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (xpTotal >= tier.minXp) rank = tier;
  }

  const kdRatio = (c.totalKills / Math.max(1, c.totalDeaths)).toFixed(2);
  const hsRate = c.totalKills > 0 ? `${Math.round((c.totalHeadshots / c.totalKills) * 100)}%` : '0%';
  const winRate = c.matchesPlayed > 0 ? `${Math.round((c.matchesWon / c.matchesPlayed) * 100)}%` : '0%';

  return {
    xpTotal,
    level,
    levelXp,
    levelXpCap: xpPerLevel,
    levelPct,
    rank,
    kdRatio,
    hsRate,
    winRate,
    career: c,
  };
}

export interface ShopCatalogItem {
  id: string;
  kind: 'skin' | 'avatar' | 'banner' | 'currency';
  title: string;
  subtitle: string;
  rarity: 'Standar' | 'Klasik' | 'Terbatas' | 'Legendaris';
  currency: 'gold' | 'diamond';
  price: number;
  weaponId?: SkinWeaponId;
  skinId?: string;
  avatarId?: ChristmasAvatarId;
  bannerId?: ChristmasBannerId;
  accentColor: string;
  primaryColor?: string;
  grantGold?: number;
}

export const SHOP_CATALOG: ShopCatalogItem[] = [
  ...WEAPON_SKINS.filter(
    (s) => !DEFAULT_LOBBY_ACCOUNT.unlockedSkinIds.includes(s.id)
  ).map((s) => ({
    id: `skin_${s.id}`,
    kind: 'skin' as const,
    title: s.name,
    subtitle: `Skin ${s.weaponId.toUpperCase()}`,
    rarity: s.rarity,
    currency: s.rarity === 'Legendaris' ? ('diamond' as const) : ('gold' as const),
    price: s.rarity === 'Legendaris' ? 320 : s.rarity === 'Terbatas' ? 4800 : 2200,
    weaponId: s.weaponId,
    skinId: s.id,
    accentColor: s.accentColor,
    primaryColor: s.primaryColor,
  })),
  ...CHRISTMAS_AVATARS.filter((a) => a.id !== 'santa_tac').map((a) => ({
    id: `avatar_${a.id}`,
    kind: 'avatar' as const,
    title: a.name,
    subtitle: a.title,
    rarity: 'Terbatas' as const,
    currency: 'gold' as const,
    price: 3500,
    avatarId: a.id,
    accentColor: a.trimHex,
    primaryColor: a.bgHex,
  })),
  ...CHRISTMAS_BANNERS.filter((b) => b.id !== 'north_pole_ops').map((b) => ({
    id: `banner_${b.id}`,
    kind: 'banner' as const,
    title: b.name,
    subtitle: b.subtitle,
    rarity: 'Terbatas' as const,
    currency: 'gold' as const,
    price: 2900,
    bannerId: b.id,
    accentColor: b.borderHex,
  })),
];

export interface InboxMessage {
  id: string;
  title: string;
  sender: string;
  dateLabel: string;
  body: string;
  rewardGold?: number;
  rewardDiamonds?: number;
}

export const TACTICAL_INBOX_MESSAGES: InboxMessage[] = [
  {
    id: 'welcome_strike_one_supply',
    title: 'Paket Suplai Operasi Gurun Dust Line',
    sender: 'Markas Komando Strike One',
    dateLabel: 'Hari Ini',
    body: 'Selamat bertugas di lobi baru Strike One! Klaim paket dukungan taktis untuk membuka skin senjata dan avatar di Shop.',
    rewardGold: 2500,
    rewardDiamonds: 150,
  },
  {
    id: 'patch_v1_2_audio_notes',
    title: 'Pembaruan Taktis v1.2 — Audio & Navigasi Bot',
    sender: 'Tim Pengembang',
    dateLabel: 'v1.2',
    body: 'Audio tembakan autentik CS 1.6 (AK-47, M4A1-S, AWP, Deagle, USP-S), rotasi siang/malam acak di Dust Line, serta perbaikan navigasi bot CT telah aktif.',
  },
  {
    id: 'desert_ops_modes_live',
    title: '4 Mode Pertempuran Aktif',
    sender: 'Divisi Matchmaking',
    dateLabel: 'Musim 1',
    body: 'Bomb Defusal, Team Deathmatch, Capture the Flag, dan Sector Domination kini tersedia langsung dari panel Match di lobi.',
  },
];

export interface LeaderboardEntry {
  rank: number;
  name: string;
  clanTag: string;
  level: number;
  kills: number;
  kd: string;
  winRate: string;
  score: number;
  isSelf?: boolean;
}

export function buildLeaderboard(
  playerName: string,
  clanTag: string,
  playerLevel: number,
  playerKills: number,
  playerKd: string,
  playerWinRate: string,
  playerXp: number
): LeaderboardEntry[] {
  const baseRows: Omit<LeaderboardEntry, 'rank'>[] = [
    { name: 'Raka_Prime', clanTag: 'INA', level: 29, kills: 1420, kd: '2.34', winRate: '68%', score: 14820 },
    { name: 'Valkyrie_ID', clanTag: 'GSO', level: 26, kills: 1185, kd: '2.11', winRate: '64%', score: 12940 },
    { name: 'Kenz_OneTap', clanTag: 'ELITE', level: 24, kills: 980, kd: '1.96', winRate: '61%', score: 11210 },
    { name: 'Bima_Sniper', clanTag: 'AWP', level: 21, kills: 842, kd: '1.79', winRate: '58%', score: 9640 },
    { name: 'Surya_RushB', clanTag: 'DUST', level: 17, kills: 615, kd: '1.52', winRate: '54%', score: 7180 },
    { name: 'Fajar_Clutch', clanTag: 'TAC', level: 14, kills: 410, kd: '1.31', winRate: '51%', score: 4820 },
    {
      name: playerName || 'Player_ID',
      clanTag: clanTag || 'GSO',
      level: playerLevel,
      kills: playerKills,
      kd: playerKd,
      winRate: playerWinRate,
      score: playerXp,
      isSelf: true,
    },
    { name: 'Rookie_Nusa', clanTag: 'NEW', level: 8, kills: 145, kd: '0.94', winRate: '45%', score: 1850 },
  ];

  return baseRows
    .sort((a, b) => b.score - a.score)
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}
