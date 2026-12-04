import type {
  ChristmasAvatarId,
  ChristmasBannerId,
  WinterOpsLoginReward,
  WinterOpsMission,
  WinterOpsProgressState,
} from '../types/game';

export const WINTER_OPS_STORAGE_KEY = 'strike16_winter_ops_2026';

export interface ChristmasAvatarMeta {
  id: ChristmasAvatarId;
  name: string;
  title: string;
  bgHex: string;
  accentHex: string;
  trimHex: string;
}

export interface ChristmasBannerMeta {
  id: ChristmasBannerId;
  name: string;
  subtitle: string;
  gradientClass: string;
  borderHex: string;
  accentTextClass: string;
}

export const CHRISTMAS_AVATARS: ChristmasAvatarMeta[] = [
  {
    id: 'santa_tac',
    name: 'Tactical Santa',
    title: 'Komandan Winter Ops',
    bgHex: '#991b1b',
    accentHex: '#f8fafc',
    trimHex: '#fbbf24',
  },
  {
    id: 'frost_ghost',
    name: 'Frost Operative',
    title: 'Penjaga Salju CT',
    bgHex: '#0f4c5c',
    accentHex: '#bae6fd',
    trimHex: '#fbbf24',
  },
  {
    id: 'elf_sniper',
    name: 'Pine Recon Elf',
    title: 'Penembak Jitu Hutan',
    bgHex: '#166534',
    accentHex: '#dc2626',
    trimHex: '#fde047',
  },
  {
    id: 'snowman_ops',
    name: 'Snowman Breacher',
    title: 'Pasukan Serbu Arktik',
    bgHex: '#1e3a5f',
    accentHex: '#f1f5f9',
    trimHex: '#ef4444',
  },
  {
    id: 'reindeer_heavy',
    name: 'Crimson Reindeer',
    title: 'Spesialis C4 Natal',
    bgHex: '#7c2d12',
    accentHex: '#fbbf24',
    trimHex: '#22c55e',
  },
];

export const CHRISTMAS_BANNERS: ChristmasBannerMeta[] = [
  {
    id: 'north_pole_ops',
    name: 'Winter Ops 2026 · Command',
    subtitle: 'Merah Natal & Emas Resmi',
    gradientClass: 'from-[#7f1d1d] via-[#14532d] to-[#1e293b]',
    borderHex: '#fbbf24',
    accentTextClass: 'text-amber-300',
  },
  {
    id: 'arabian_winter',
    name: 'Kasbah · Arabian Winter',
    subtitle: 'Lampu Malam & Emas Gurun',
    gradientClass: 'from-[#172554] via-[#7c2d12] to-[#b45309]',
    borderHex: '#f59e0b',
    accentTextClass: 'text-amber-200',
  },
  {
    id: 'desert_festive',
    name: 'Sandstorm · Desert Christmas',
    subtitle: 'Batu Pasir & Cemara Natal',
    gradientClass: 'from-[#78350f] via-[#991b1b] to-[#166534]',
    borderHex: '#fca5a5',
    accentTextClass: 'text-rose-200',
  },
  {
    id: 'aztec_evergreen',
    name: 'Jade Ruins · Tropical Evergreen',
    subtitle: 'Kabut Kuil & Hutan Natal',
    gradientClass: 'from-[#064e3b] via-[#115e59] to-[#7f1d1d]',
    borderHex: '#34d399',
    accentTextClass: 'text-emerald-200',
  },
];

export const WINTER_LOGIN_REWARDS: WinterOpsLoginReward[] = [
  {
    day: 1,
    title: 'Hari 1 · Paket Salju Awal',
    rewardLabel: 'Avatar Frost Operative + 100 Poin Event',
    rewardPoints: 100,
    unlockAvatarId: 'frost_ghost',
  },
  {
    day: 2,
    title: 'Hari 2 · Lencana Musim Dingin',
    rewardLabel: 'Banner Desert Christmas + 150 Poin Event',
    rewardPoints: 150,
    unlockBannerId: 'desert_festive',
  },
  {
    day: 3,
    title: 'Hari 3 · Senjata M4A1 Winter',
    rewardLabel: 'Skin M4A1-S Winter Ops Frost + 200 Poin',
    rewardPoints: 200,
    unlockSkinId: 'm4_winter_frost',
  },
  {
    day: 4,
    title: 'Hari 4 · Pengintai Cemara',
    rewardLabel: 'Avatar Pine Recon Elf + 200 Poin Event',
    rewardPoints: 200,
    unlockAvatarId: 'elf_sniper',
  },
  {
    day: 5,
    title: 'Hari 5 · Lencana Arabian Night',
    rewardLabel: 'Banner Arabian Winter + 250 Poin Event',
    rewardPoints: 250,
    unlockBannerId: 'arabian_winter',
  },
  {
    day: 6,
    title: 'Hari 6 · Pisau Candy Frost',
    rewardLabel: 'Skin Knife Candy Frost Blade + 300 Poin',
    rewardPoints: 300,
    unlockSkinId: 'knife_icicle',
  },
  {
    day: 7,
    title: 'Hari 7 · Grand Hadiah Natal',
    rewardLabel: 'Avatar Crimson Reindeer + AK-47 Peppermint',
    rewardPoints: 500,
    unlockAvatarId: 'reindeer_heavy',
    unlockSkinId: 'ak_candy_cane',
  },
];

export const WINTER_DAILY_MISSIONS: WinterOpsMission[] = [
  {
    id: 'winter_kills_10',
    title: 'Penembak Malam Natal',
    description: 'Eliminasi 10 lawan di map mana saja selama Winter Ops 2026.',
    metric: 'kills',
    target: 10,
    rewardPoints: 150,
    rewardLabel: '+150 Poin Event',
  },
  {
    id: 'winter_headshots_3',
    title: 'Akurasi Bintang Emas',
    description: 'Cetak 3 Headshot presisi di Mode Bom C4 atau Deathmatch.',
    metric: 'headshots',
    target: 3,
    rewardPoints: 200,
    rewardLabel: 'Avatar Snowman Breacher + 200 Poin',
    unlockAvatarId: 'snowman_ops',
  },
  {
    id: 'winter_c4_1',
    title: 'Pengawal Hadiah Bombsite',
    description: 'Tanam atau jinakkan C4 sebanyak 1 kali di Bombsite A/B.',
    metric: 'c4Actions',
    target: 1,
    rewardPoints: 250,
    rewardLabel: 'Banner Jade Evergreen + 250 Poin',
    unlockBannerId: 'aztec_evergreen',
  },
  {
    id: 'winter_maps_2',
    title: 'Tur Lintas Arena Natal',
    description: 'Selesaikan atau mainkan pertandingan di 2 match berbeda.',
    metric: 'mapsPlayed',
    target: 2,
    rewardPoints: 180,
    rewardLabel: '+180 Poin Event',
  },
  {
    id: 'winter_wins_1',
    title: 'Kemenangan Winter Ops',
    description: 'Menangkan 1 pertandingan penuh bersama timmu.',
    metric: 'matchesWon',
    target: 1,
    rewardPoints: 300,
    rewardLabel: '+300 Poin Event',
  },
];

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export const DEFAULT_WINTER_OPS_STATE: WinterOpsProgressState = {
  claimedLoginDays: [],
  unlockedLoginDays: 1,
  lastLoginDate: getTodayIso(),
  missionCounters: {
    kills: 0,
    headshots: 0,
    c4Actions: 0,
    matchesWon: 0,
    mapsPlayed: 0,
  },
  claimedMissionIds: [],
  equippedAvatarId: 'santa_tac',
  equippedBannerId: 'north_pole_ops',
  unlockedAvatars: ['santa_tac'],
  unlockedBanners: ['north_pole_ops'],
  eventPoints: 0,
};

export function loadWinterOpsState(): WinterOpsProgressState {
  const today = getTodayIso();
  try {
    const raw = localStorage.getItem(WINTER_OPS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_WINTER_OPS_STATE, lastLoginDate: today };
    }
    const parsed = JSON.parse(raw) as Partial<WinterOpsProgressState>;
    const merged: WinterOpsProgressState = {
      ...DEFAULT_WINTER_OPS_STATE,
      ...parsed,
      missionCounters: {
        ...DEFAULT_WINTER_OPS_STATE.missionCounters,
        ...(parsed.missionCounters || {}),
      },
      unlockedAvatars: Array.from(
        new Set<ChristmasAvatarId>(['santa_tac', ...(parsed.unlockedAvatars || [])])
      ),
      unlockedBanners: Array.from(
        new Set<ChristmasBannerId>(['north_pole_ops', ...(parsed.unlockedBanners || [])])
      ),
    };
    if (merged.lastLoginDate !== today) {
      merged.lastLoginDate = today;
      merged.unlockedLoginDays = Math.min(7, (merged.unlockedLoginDays || 1) + 1);
      saveWinterOpsState(merged);
    }
    return merged;
  } catch {
    return { ...DEFAULT_WINTER_OPS_STATE, lastLoginDate: today };
  }
}

export function saveWinterOpsState(state: WinterOpsProgressState): void {
  try {
    localStorage.setItem(WINTER_OPS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
