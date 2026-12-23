import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronRight,
  Coins,
  Crosshair,
  Diamond,
  Eye,
  Flag,
  Gamepad2,
  Gift,
  Home,
  Inbox,
  Lock,
  Mail,
  Maximize2,
  Moon,
  Music,
  Pencil,
  Play,
  RotateCw,
  Settings,
  Shield,
  ShoppingBag,
  Sun,
  Swords,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  APP_VERSION,
  CONTROL_LAYOUT_PRESETS,
  DUST_LINE_DAY_IMAGE_URL,
  DUST_LINE_NIGHT_IMAGE_URL,
  getSkinById,
  MAPS,
  PATCH_NOTES_1_2,
  WEAPON_SKINS,
  WEAPONS,
} from '../data/gameData';
import {
  computePlayerProgression,
  GAME_MODE_META,
  loadLobbyAccountState,
  saveLobbyAccountState,
  TACTICAL_INBOX_MESSAGES,
  type LobbyAccountState,
  type ShopCatalogItem,
} from '../data/lobbyMeta';
import { WINTER_DAILY_MISSIONS, WINTER_LOGIN_REWARDS } from '../data/winterOpsData';
import { mpClient, type ServerConnectionState } from '../network/multiplayerClient';
import type {
  ChristmasAvatarId,
  ChristmasBannerId,
  EquippedSkins,
  GameMode,
  GameSettings,
  MatchConfig,
  SkinWeaponId,
  UtilityWeaponId,
  WinterOpsProgressState,
} from '../types/game';
import type { RoomStateSnapshot } from '../types/multiplayer';
import { ControlLayoutEditor } from './ControlLayoutEditor';
import { LandscapeGuard } from './LandscapeGuard';
import { LobbyCharacter3D } from './LobbyCharacter3D';
import {
  ClanView,
  EventView,
  InboxModal,
  LeaderboardView,
  LockerView,
  RankView,
  ShopView,
} from './LobbySubPages';
import { MultiplayerRoomModal } from './MultiplayerRoomModal';
import { WeaponIcon } from './WeaponIcon';
import { WeaponPreview3D } from './WeaponPreview3D';
import { ChristmasAvatarBadge } from './WinterOpsComponents';

interface LobbyScreenProps {
  matchConfig: MatchConfig;
  onChangeMatchConfig: (cfg: MatchConfig) => void;
  equippedSkins: EquippedSkins;
  onEquipSkin: (weaponId: SkinWeaponId, skinId: string) => void;
  settings: GameSettings;
  onChangeSettings: (s: GameSettings) => void;
  onStartMatch: (startAsSpectator?: boolean) => void;
  onBackToPortal: () => void;
  activeMpRoom: RoomStateSnapshot | null;
  inviteRoomCode: string | null;
  onStartMultiplayerMatch: (room: RoomStateSnapshot) => void;
  winterOpsState: WinterOpsProgressState;
  onUpdateWinterOps?: (next: WinterOpsProgressState) => void;
  onOpenWinterOps: () => void;
  claimableEventCount: number;
}

type LobbyView =
  | 'home'
  | 'locker'
  | 'shop'
  | 'event'
  | 'leaderboard'
  | 'armory'
  | 'clan'
  | 'rank'
  | 'settings';

type InspectWeaponId = SkinWeaponId | UtilityWeaponId;

const SKIN_WEAPONS: SkinWeaponId[] = ['ak47', 'm4a1', 'awp', 'deagle', 'knife'];
const MODE_ORDER: GameMode[] = ['deathmatch', 'bomb', 'ctf', 'domination'];

function isSkinWeapon(id: InspectWeaponId): id is SkinWeaponId {
  return (SKIN_WEAPONS as string[]).includes(id);
}

function getModeIcon(mode: GameMode) {
  switch (mode) {
    case 'deathmatch':
      return <Swords className="h-3.5 w-3.5 shrink-0" />;
    case 'bomb':
      return <Target className="h-3.5 w-3.5 shrink-0" />;
    case 'ctf':
      return <Flag className="h-3.5 w-3.5 shrink-0" />;
    case 'domination':
      return <Shield className="h-3.5 w-3.5 shrink-0" />;
  }
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  matchConfig,
  onChangeMatchConfig,
  equippedSkins,
  onEquipSkin,
  settings,
  onChangeSettings,
  onStartMatch,
  onBackToPortal,
  activeMpRoom,
  inviteRoomCode,
  onStartMultiplayerMatch,
  winterOpsState,
  onUpdateWinterOps,
  claimableEventCount,
}) => {
  const [activeView, setActiveView] = useState<LobbyView>('home');
  const [lobbyAccount, setLobbyAccount] = useState<LobbyAccountState>(() =>
    loadLobbyAccountState()
  );
  const [selectedWeapon, setSelectedWeapon] = useState<InspectWeaponId>('ak47');
  const [showcaseWeapon, setShowcaseWeapon] = useState<SkinWeaponId>(
    matchConfig.team === 'CT' ? 'm4a1' : 'ak47'
  );
  const [previewTimeOfDay, setPreviewTimeOfDay] = useState<'day' | 'night'>('day');
  const [showMapModal, setShowMapModal] = useState(false);
  const [showMpModal, setShowMpModal] = useState(() => Boolean(inviteRoomCode));
  const [showInboxModal, setShowInboxModal] = useState(false);
  const [showPatchModal, setShowPatchModal] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
  const [draftName, setDraftName] = useState(matchConfig.playerName);
  const [quickMatchBusy, setQuickMatchBusy] = useState(false);
  const [quickMatchToast, setQuickMatchToast] = useState<string | null>(null);
  const [mpConnState, setMpConnState] = useState<ServerConnectionState>(mpClient.connectionState);
  const [mpLatencyMs, setMpLatencyMs] = useState<number | null>(mpClient.serverLatencyMs);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    saveLobbyAccountState(lobbyAccount);
  }, [lobbyAccount]);

  useEffect(() => {
    setMpConnState(mpClient.connectionState);
    setMpLatencyMs(mpClient.serverLatencyMs);
    const offState = mpClient.onConnectionStateChange(setMpConnState);
    const offLat = mpClient.onLatencyChange(setMpLatencyMs);
    return () => {
      offState();
      offLat();
    };
  }, []);

  const progression = useMemo(
    () => computePlayerProgression(undefined, winterOpsState),
    [winterOpsState]
  );

  const unreadMailCount = useMemo(
    () =>
      TACTICAL_INBOX_MESSAGES.filter(
        (m) =>
          (m.rewardGold || m.rewardDiamonds) &&
          !lobbyAccount.claimedMailIds.includes(m.id)
      ).length,
    [lobbyAccount.claimedMailIds]
  );

  const liveEventClaimCount = useMemo(() => {
    const loginClaimable = WINTER_LOGIN_REWARDS.filter(
      (r) =>
        r.day <= winterOpsState.unlockedLoginDays &&
        !winterOpsState.claimedLoginDays.includes(r.day)
    ).length;
    const missionClaimable = WINTER_DAILY_MISSIONS.filter(
      (m) =>
        (winterOpsState.missionCounters[m.metric] || 0) >= m.target &&
        !winterOpsState.claimedMissionIds.includes(m.id)
    ).length;
    return Math.max(claimableEventCount, loginClaimable + missionClaimable);
  }, [winterOpsState, claimableEventCount]);

  const requestLandscapeFullscreen = async () => {
    soundEngine.playUiClick();
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      if (orientation?.lock) {
        await orientation.lock('landscape');
      }
    } catch {
      // Ignore if browser restricts fullscreen/orientation lock
    }
  };

  const handleStart = async (startAsSpectator = false) => {
    soundEngine.playUiClick();
    soundEngine.stopLobbyMusic();
    await requestLandscapeFullscreen();
    onStartMatch(startAsSpectator);
  };

  const handleQuickMatch = async () => {
    soundEngine.playUiClick();
    if (activeMpRoom) {
      setShowMpModal(true);
      return;
    }
    setQuickMatchBusy(true);
    setQuickMatchToast('Searching live rooms...');
    try {
      const res = await mpClient.fetchRooms();
      const openRooms = (res.ok ? res.rooms : mpClient.rooms).filter(
        (r) =>
          !r.isPrivate &&
          !r.hasPassword &&
          r.status === 'waiting' &&
          r.playerCount < r.maxPlayers
      );
      const preferred =
        openRooms.find((r) => r.gameMode === matchConfig.gameMode) || openRooms[0];

      if (preferred && mpClient.connectionState === 'online') {
        const sent = mpClient.send({
          type: 'room:join',
          code: preferred.code,
          playerName: matchConfig.playerName,
          team: matchConfig.team,
        });
        if (sent) {
          setQuickMatchToast(`Joining ${preferred.code}...`);
          setShowMpModal(true);
          window.setTimeout(() => setQuickMatchToast(null), 2000);
          setQuickMatchBusy(false);
          return;
        }
      }
      setQuickMatchToast('No open lobby yet — opening Server Browser');
      setShowMpModal(true);
      window.setTimeout(() => setQuickMatchToast(null), 2400);
    } catch {
      setShowMpModal(true);
      setQuickMatchToast(null);
    } finally {
      setQuickMatchBusy(false);
    }
  };

  const updateAccount = (updater: (prev: LobbyAccountState) => LobbyAccountState) => {
    setLobbyAccount((prev) => updater(prev));
  };

  const handlePurchaseItem = (item: ShopCatalogItem): boolean => {
    const balance = item.currency === 'diamond' ? lobbyAccount.diamonds : lobbyAccount.gold;
    if (balance < item.price) return false;

    updateAccount((prev) => ({
      ...prev,
      gold: item.currency === 'gold' ? prev.gold - item.price : prev.gold,
      diamonds: item.currency === 'diamond' ? prev.diamonds - item.price : prev.diamonds,
      unlockedSkinIds:
        item.kind === 'skin' && item.skinId
          ? Array.from(new Set([...prev.unlockedSkinIds, item.skinId]))
          : prev.unlockedSkinIds,
    }));

    if (onUpdateWinterOps) {
      if (item.kind === 'avatar' && item.avatarId) {
        onUpdateWinterOps({
          ...winterOpsState,
          unlockedAvatars: Array.from(
            new Set<ChristmasAvatarId>([...winterOpsState.unlockedAvatars, item.avatarId])
          ),
        });
      } else if (item.kind === 'banner' && item.bannerId) {
        onUpdateWinterOps({
          ...winterOpsState,
          unlockedBanners: Array.from(
            new Set<ChristmasBannerId>([...winterOpsState.unlockedBanners, item.bannerId])
          ),
        });
      }
    }
    return true;
  };

  const handleEquipPurchased = (item: ShopCatalogItem) => {
    if (item.kind === 'skin' && item.weaponId && item.skinId) {
      onEquipSkin(item.weaponId, item.skinId);
      setShowcaseWeapon(item.weaponId);
    } else if (item.kind === 'avatar' && item.avatarId && onUpdateWinterOps) {
      onUpdateWinterOps({ ...winterOpsState, equippedAvatarId: item.avatarId });
    } else if (item.kind === 'banner' && item.bannerId && onUpdateWinterOps) {
      onUpdateWinterOps({ ...winterOpsState, equippedBannerId: item.bannerId });
    }
  };

  const handleClaimMail = (mailId: string, gold: number, diamonds: number) => {
    updateAccount((prev) => {
      if (prev.claimedMailIds.includes(mailId)) return prev;
      return {
        ...prev,
        gold: prev.gold + gold,
        diamonds: prev.diamonds + diamonds,
        readMailIds: Array.from(new Set([...prev.readMailIds, mailId])),
        claimedMailIds: [...prev.claimedMailIds, mailId],
      };
    });
  };

  const handleClaimLoginDay = (day: number) => {
    const reward = WINTER_LOGIN_REWARDS.find((r) => r.day === day);
    if (!reward || winterOpsState.claimedLoginDays.includes(day)) return;
    if (day > winterOpsState.unlockedLoginDays) return;

    updateAccount((prev) => ({
      ...prev,
      gold: prev.gold + 500,
      unlockedSkinIds: reward.unlockSkinId
        ? Array.from(new Set([...prev.unlockedSkinIds, reward.unlockSkinId]))
        : prev.unlockedSkinIds,
    }));

    if (onUpdateWinterOps) {
      onUpdateWinterOps({
        ...winterOpsState,
        claimedLoginDays: [...winterOpsState.claimedLoginDays, day],
        eventPoints: winterOpsState.eventPoints + reward.rewardPoints,
        unlockedAvatars: reward.unlockAvatarId
          ? Array.from(
              new Set<ChristmasAvatarId>([...winterOpsState.unlockedAvatars, reward.unlockAvatarId])
            )
          : winterOpsState.unlockedAvatars,
        unlockedBanners: reward.unlockBannerId
          ? Array.from(
              new Set<ChristmasBannerId>([...winterOpsState.unlockedBanners, reward.unlockBannerId])
            )
          : winterOpsState.unlockedBanners,
      });
    }
  };

  const handleClaimMission = (missionId: string) => {
    const mission = WINTER_DAILY_MISSIONS.find((m) => m.id === missionId);
    if (!mission || winterOpsState.claimedMissionIds.includes(missionId)) return;
    if ((winterOpsState.missionCounters[mission.metric] || 0) < mission.target) return;

    updateAccount((prev) => ({ ...prev, gold: prev.gold + 600 }));
    if (onUpdateWinterOps) {
      onUpdateWinterOps({
        ...winterOpsState,
        claimedMissionIds: [...winterOpsState.claimedMissionIds, missionId],
        eventPoints: winterOpsState.eventPoints + mission.rewardPoints,
        unlockedAvatars: mission.unlockAvatarId
          ? Array.from(
              new Set<ChristmasAvatarId>([
                ...winterOpsState.unlockedAvatars,
                mission.unlockAvatarId,
              ])
            )
          : winterOpsState.unlockedAvatars,
        unlockedBanners: mission.unlockBannerId
          ? Array.from(
              new Set<ChristmasBannerId>([
                ...winterOpsState.unlockedBanners,
                mission.unlockBannerId,
              ])
            )
          : winterOpsState.unlockedBanners,
      });
    }
  };

  const currentSkin = isSkinWeapon(selectedWeapon)
    ? getSkinById(selectedWeapon, equippedSkins[selectedWeapon])
    : getSkinById(selectedWeapon);
  const showcaseSkin = getSkinById(showcaseWeapon, equippedSkins[showcaseWeapon]);
  const skinsForWeapon = isSkinWeapon(selectedWeapon)
    ? WEAPON_SKINS.filter((s) => s.weaponId === selectedWeapon)
    : [];
  const activeMap = MAPS.find((m) => m.id === matchConfig.mapId) || MAPS[0];
  const activeModeMeta = GAME_MODE_META[matchConfig.gameMode] || GAME_MODE_META.bomb;
  const previewImageUrl =
    previewTimeOfDay === 'night' ? DUST_LINE_NIGHT_IMAGE_URL : DUST_LINE_DAY_IMAGE_URL;
  const ownedSkinSet = new Set(lobbyAccount.unlockedSkinIds);

  const leftNavItems: {
    id: LobbyView;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'home',
      title: 'PLAY',
      subtitle: 'Desert Command',
      icon: <Gamepad2 className="h-5 w-5" />,
    },
    {
      id: 'locker',
      title: 'LOCKER',
      subtitle: 'Skins & Avatars',
      icon: <Shield className="h-5 w-5" />,
    },
    {
      id: 'shop',
      title: 'SHOP',
      subtitle: 'Gold & Diamonds',
      icon: <ShoppingBag className="h-5 w-5" />,
    },
    {
      id: 'event',
      title: 'EVENT',
      subtitle: 'Rewards & Ops',
      icon: <Gift className="h-5 w-5" />,
      badge: liveEventClaimCount > 0 ? liveEventClaimCount : undefined,
    },
    {
      id: 'leaderboard',
      title: 'LEADERBOARD',
      subtitle: 'Global Ranks',
      icon: <Trophy className="h-5 w-5" />,
    },
  ];

  const bottomNavItems: { id: LobbyView; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'HOME', icon: <Home className="h-4 w-4" /> },
    { id: 'armory', label: 'ARMORY', icon: <Wrench className="h-4 w-4" /> },
    { id: 'clan', label: 'CLAN', icon: <Users className="h-4 w-4" /> },
    { id: 'rank', label: 'RANK', icon: <Award className="h-4 w-4" /> },
  ];

  return (
    <LandscapeGuard>
      <div className="relative flex h-dvh w-screen flex-col overflow-hidden bg-[#111827] text-[#F5F5F5]">
        {/* Full-screen Sunlit 3D Desert Military Base + Center Character Showcase */}
        <div className="absolute inset-0 z-0">
          <LobbyCharacter3D
            team={matchConfig.team}
            weaponId={showcaseWeapon}
            skin={showcaseSkin}
            paused={activeView !== 'home'}
          />
        </div>

        {/* Subtle warm-to-navy edge framing so HUD pops without darkening center operative */}
        <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#111827]/55 via-transparent to-[#111827]/55" />
        <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[#111827]/65 via-transparent to-[#111827]/72" />

        {/* ============================ TOP BAR ============================ */}
        <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-white/12 bg-[#111827]/92 pt-[max(env(safe-area-inset-top,0px),10px)] pr-[max(env(safe-area-inset-right,0px),12px)] pb-2 pl-[max(env(safe-area-inset-left,0px),12px)] sm:px-4">
          {/* Left: Back + STRIKE ONE Logo + Player Profile & XP */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onBackToPortal();
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-slate-200 transition hover:border-[#FFC928]/50 hover:text-[#FFC928] active:scale-95"
              title="Back to Menu"
              aria-label="Back to Menu"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            {/* STRIKE ONE Logo Mark */}
            <div className="hidden items-center gap-1.5 pr-1 sm:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#FFC928] to-[#E9A91B] text-[#111827] shadow-md">
                <Crosshair className="h-4 w-4 stroke-[2.6]" />
              </div>
              <div className="leading-none">
                <div className="font-display text-sm font-black tracking-wider text-[#F5F5F5]">
                  STRIKE <span className="text-[#FFC928]">ONE</span>
                </div>
                <div className="font-mono-hud text-[9px] font-bold tracking-widest text-[#19BCEB]">
                  TACTICAL OPS
                </div>
              </div>
            </div>

            {/* Player Avatar, Username, Level & XP Progress */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setDraftName(matchConfig.playerName);
                setShowNameModal(true);
              }}
              className="group flex min-w-0 items-center gap-2 rounded-xl border border-white/12 bg-[#0b101b]/90 px-2 py-1 text-left transition hover:border-[#FFC928]/50 active:scale-[0.98]"
              title="Edit operative callsign"
            >
              <ChristmasAvatarBadge avatarId={winterOpsState.equippedAvatarId} size="sm" />
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="max-w-[96px] truncate font-display text-xs font-extrabold text-[#F5F5F5] sm:max-w-[140px]">
                    {matchConfig.playerName}
                  </span>
                  <Pencil className="hidden h-2.5 w-2.5 text-slate-400 group-hover:text-[#FFC928] sm:inline" />
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className="font-mono-hud text-[9px] font-extrabold text-[#FFC928] tabular-nums">
                    LV.{progression.level}
                  </span>
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/12 sm:w-20">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FFC928] to-[#19BCEB]"
                      style={{ width: `${progression.levelPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </button>
          </div>

          {/* Right: Gold, Diamonds, Inbox, Settings, Live Online Status */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Gold */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setActiveView('shop');
              }}
              className="flex h-8 items-center gap-1 rounded-lg border border-[#FFC928]/35 bg-[#FFC928]/12 px-2 font-mono-hud text-[11px] font-extrabold text-[#FFC928] tabular-nums transition hover:bg-[#FFC928]/20 sm:px-2.5 sm:text-xs"
              title="Gold currency — Open Shop"
            >
              <Coins className="h-3.5 w-3.5 shrink-0" />
              <span>{lobbyAccount.gold.toLocaleString()}</span>
            </button>

            {/* Diamonds */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setActiveView('shop');
              }}
              className="hidden h-8 items-center gap-1 rounded-lg border border-[#19BCEB]/35 bg-[#19BCEB]/12 px-2 font-mono-hud text-[11px] font-extrabold text-[#19BCEB] tabular-nums transition hover:bg-[#19BCEB]/20 sm:flex sm:px-2.5 sm:text-xs"
              title="Diamond currency — Open Shop"
            >
              <Diamond className="h-3.5 w-3.5 shrink-0" />
              <span>{lobbyAccount.diamonds.toLocaleString()}</span>
            </button>

            {/* Inbox */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setShowInboxModal(true);
              }}
              className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-slate-200 transition hover:border-[#FFC928]/50 hover:text-[#FFC928] active:scale-95"
              aria-label="Inbox"
              title="Command Inbox"
            >
              <Inbox className="h-4 w-4" />
              {unreadMailCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FFC928] px-1 font-mono-hud text-[9px] font-black text-[#111827]">
                  {unreadMailCount}
                </span>
              )}
            </button>

            {/* Settings */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setActiveView(activeView === 'settings' ? 'home' : 'settings');
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition active:scale-95 ${
                activeView === 'settings'
                  ? 'border-[#FFC928] bg-[#FFC928] text-[#111827]'
                  : 'border-white/12 bg-white/5 text-slate-200 hover:border-[#FFC928]/50 hover:text-[#FFC928]'
              }`}
              aria-label="Settings"
              title="Settings"
            >
              <Settings className="h-4 w-4" />
            </button>

            {/* Online Connection Indicator */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setShowMpModal(true);
              }}
              className={`flex h-8 items-center gap-1.5 rounded-lg border px-2 font-mono-hud text-[10px] font-bold transition active:scale-95 sm:px-2.5 sm:text-[11px] ${
                mpConnState === 'online'
                  ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
                  : mpConnState === 'connecting'
                    ? 'border-[#FFC928]/40 bg-[#FFC928]/12 text-[#FFC928]'
                    : 'border-rose-400/40 bg-rose-500/12 text-rose-300'
              }`}
              title="Live multiplayer server status — Open rooms"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  mpConnState === 'online'
                    ? 'online-beacon bg-emerald-400'
                    : mpConnState === 'connecting'
                      ? 'animate-pulse bg-[#FFC928]'
                      : 'bg-rose-500'
                }`}
              />
              <span className="hidden md:inline">
                {activeMpRoom
                  ? `RM ${activeMpRoom.code}`
                  : mpConnState === 'online'
                    ? mpLatencyMs !== null
                      ? `ONLINE ${mpLatencyMs}ms`
                      : 'ONLINE'
                    : mpConnState === 'connecting'
                      ? 'SYNCING'
                      : 'OFFLINE'}
              </span>
            </button>
          </div>
        </header>

        {/* ============================ MAIN STAGE ============================ */}
        <main className="pointer-events-none relative z-20 flex-1 overflow-hidden px-[max(env(safe-area-inset-left,0px),10px)] py-2.5 sm:px-4 sm:py-3">
          {activeView === 'home' && (
            <div className="flex h-full items-stretch justify-between gap-2 sm:gap-4">
              {/* LEFT NAVIGATION CARDS */}
              <nav
                className="pointer-events-auto flex w-[136px] shrink-0 flex-col justify-center gap-1.5 sm:w-[196px] sm:gap-2"
                aria-label="Primary Lobby Menu"
              >
                {leftNavItems.map((item) => {
                  const selected = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setActiveView(item.id);
                      }}
                      className={`group relative flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition duration-150 hover:translate-x-1 active:scale-[0.97] sm:px-3 sm:py-2.5 ${
                        selected
                          ? 'border-[#FFC928] bg-[#FFC928] text-[#111827] shadow-lg shadow-[#FFC928]/25'
                          : 'border-white/12 bg-[#111827]/[0.88] text-[#F5F5F5] hover:border-[#FFC928]/60 hover:bg-[#111827]/95'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition sm:h-9 sm:w-9 ${
                          selected
                            ? 'bg-[#111827]/15 text-[#111827]'
                            : 'bg-white/8 text-[#FFC928] group-hover:bg-[#FFC928]/18'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0 leading-tight">
                        <div className="truncate font-display text-xs font-black tracking-wide sm:text-sm">
                          {item.title}
                        </div>
                        <div
                          className={`hidden truncate text-[10px] font-medium sm:block ${
                            selected ? 'text-[#111827]/80' : 'text-slate-400'
                          }`}
                        >
                          {item.subtitle}
                        </div>
                      </div>
                      {item.badge && (
                        <span className="ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#19BCEB] px-1 font-mono-hud text-[10px] font-black text-[#111827]">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* CENTER STAGE: UNOBSTRUCTED 3D OPERATIVE + MINIMAL TEAM/WEAPON STRIP */}
              <div className="pointer-events-none flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5 pb-0.5">
                <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-xl border border-white/12 bg-[#111827]/[0.84] px-2 py-1 shadow-lg">
                  {(['CT', 'T'] as const).map((tm) => {
                    const active = matchConfig.team === tm;
                    return (
                      <button
                        key={tm}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onChangeMatchConfig({ ...matchConfig, team: tm });
                          if (showcaseWeapon === 'ak47' || showcaseWeapon === 'm4a1') {
                            setShowcaseWeapon(tm === 'CT' ? 'm4a1' : 'ak47');
                          }
                        }}
                        className={`rounded-md px-2 py-0.5 font-display text-[10px] font-black tracking-wider transition active:scale-95 ${
                          active
                            ? tm === 'CT'
                              ? 'bg-[#19BCEB] text-[#111827]'
                              : 'bg-[#FFC928] text-[#111827]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {tm}
                      </button>
                    );
                  })}
                  <span className="mx-0.5 h-3.5 w-px bg-white/15" />
                  {SKIN_WEAPONS.map((wId) => {
                    const active = showcaseWeapon === wId;
                    return (
                      <button
                        key={wId}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setShowcaseWeapon(wId);
                        }}
                        className={`rounded-md px-1.5 py-0.5 font-display text-[10px] font-bold transition active:scale-95 ${
                          active
                            ? 'bg-white/20 text-[#FFC928]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {WEAPONS[wId].shortName}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5 rounded-full bg-[#111827]/72 px-2.5 py-0.5 text-[10px] font-semibold text-slate-200">
                  <RotateCw className="h-3 w-3 text-[#FFC928]" />
                  <span>Drag to rotate 360°</span>
                </div>
              </div>

              {/* RIGHT MATCH PANEL + LARGE GLOWING QUICK MATCH CTA */}
              <aside className="pointer-events-auto flex w-[224px] shrink-0 flex-col justify-end gap-2 sm:w-[272px]">
                <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#111827]/[0.92] shadow-2xl">
                  {/* Map Preview Image with smooth Day / Night transition */}
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0b101b]">
                    {!imgFailed ? (
                      <img
                        key={previewTimeOfDay}
                        src={previewImageUrl}
                        alt={`Dust Line ${previewTimeOfDay === 'night' ? 'Night' : 'Day'} tactical fortress preview`}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="map-preview-enter h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#c2935c] via-[#7c4f24] to-[#111827]">
                        <span className="font-display text-lg font-black tracking-widest text-[#F5F5F5]">
                          DUST LINE
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#111827] via-[#111827]/25 to-transparent" />

                    {/* Day/Night Preview Switcher Chip */}
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setImgFailed(false);
                        setPreviewTimeOfDay((p) => (p === 'day' ? 'night' : 'day'));
                      }}
                      className="absolute top-2 right-2 flex items-center gap-1 rounded-md border border-white/20 bg-[#111827]/85 px-2 py-0.5 text-[10px] font-bold text-[#F5F5F5] transition hover:border-[#FFC928]"
                      title="Toggle Day / Night map preview"
                    >
                      {previewTimeOfDay === 'day' ? (
                        <>
                          <Sun className="h-3 w-3 text-[#FFC928]" />
                          <span>DAY</span>
                        </>
                      ) : (
                        <>
                          <Moon className="h-3 w-3 text-[#19BCEB]" />
                          <span>NIGHT</span>
                        </>
                      )}
                    </button>

                    {/* Map Name & Match Info Overlay */}
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setShowMapModal(true);
                      }}
                      className="group absolute right-0 bottom-0 left-0 flex items-end justify-between px-3 pb-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="font-mono-hud text-[9px] font-bold uppercase tracking-wider text-[#FFC928]">
                          {activeModeMeta.matchType} · {matchConfig.botsPerTeam * 2}P ({matchConfig.botsPerTeam}v{matchConfig.botsPerTeam})
                        </div>
                        <div className="truncate font-display text-base font-black tracking-wide text-[#F5F5F5]">
                          {activeMap.title.toUpperCase()}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#FFC928] transition group-hover:translate-x-0.5" />
                    </button>
                  </div>

                  {/* 4 Game Modes Switcher Grid */}
                  <div className="p-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span>Game Mode</span>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setShowMapModal(true);
                        }}
                        className="text-[#19BCEB] hover:text-white"
                      >
                        Options →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {MODE_ORDER.map((mode) => {
                        const active = matchConfig.gameMode === mode;
                        const meta = GAME_MODE_META[mode];
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onChangeMatchConfig({ ...matchConfig, gameMode: mode });
                            }}
                            className={`flex h-9 items-center gap-1.5 rounded-lg border px-2 text-left transition active:scale-[0.97] ${
                              active
                                ? 'border-[#FFC928] bg-[#FFC928]/18 text-[#FFC928]'
                                : 'border-white/10 bg-[#0b101b] text-slate-300 hover:border-white/25 hover:text-white'
                            }`}
                          >
                            {getModeIcon(mode)}
                            <span className="truncate font-display text-[10px] font-extrabold sm:text-[11px]">
                              {meta.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Local Practice / Online Rooms / Spectate */}
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStart(false)}
                        className="flex h-7 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-[10px] font-bold text-[#F5F5F5] transition hover:border-[#19BCEB]/60 hover:text-[#19BCEB] active:scale-95"
                        title="Play offline against AI bots"
                      >
                        Practice
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setShowMpModal(true);
                        }}
                        className="flex h-7 items-center justify-center rounded-lg border border-[#19BCEB]/35 bg-[#19BCEB]/10 text-[10px] font-bold text-[#19BCEB] transition hover:bg-[#19BCEB]/20 active:scale-95"
                        title="Browse or create online multiplayer rooms"
                      >
                        Rooms
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStart(true)}
                        className="flex h-7 items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/5 text-[10px] font-bold text-slate-300 transition hover:text-white active:scale-95"
                        title="Free-fly Spectator Mode"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Spec</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Quick Match Status Notice */}
                {quickMatchToast && (
                  <div className="rounded-lg border border-[#19BCEB]/40 bg-[#111827]/95 px-2.5 py-1 text-center text-[10px] font-bold text-[#19BCEB]">
                    {quickMatchToast}
                  </div>
                )}

                {/* Large Glowing Yellow QUICK MATCH Button */}
                <button
                  type="button"
                  disabled={quickMatchBusy}
                  onClick={handleQuickMatch}
                  className="quick-match-glow flex h-13 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#FFC928] via-[#FFC928] to-[#E9A91B] font-display text-base font-black tracking-wider text-[#111827] uppercase transition hover:brightness-105 active:scale-[0.97] disabled:opacity-75 sm:h-14 sm:text-lg"
                >
                  <Play className="h-5 w-5 fill-current sm:h-6 sm:w-6" />
                  <span>{quickMatchBusy ? 'MATCHING...' : 'QUICK MATCH'}</span>
                </button>
              </aside>
            </div>
          )}

          {/* ===================== FUNCTIONAL SUB-PAGES ===================== */}
          {activeView === 'locker' && (
            <LockerView
              equippedSkins={equippedSkins}
              onEquipSkin={onEquipSkin}
              lobbyAccount={lobbyAccount}
              winterOpsState={winterOpsState}
              onEquipAvatar={(avatarId) =>
                onUpdateWinterOps?.({ ...winterOpsState, equippedAvatarId: avatarId })
              }
              onEquipBanner={(bannerId) =>
                onUpdateWinterOps?.({ ...winterOpsState, equippedBannerId: bannerId })
              }
              onOpenShop={() => setActiveView('shop')}
              onClose={() => setActiveView('home')}
            />
          )}

          {activeView === 'shop' && (
            <ShopView
              lobbyAccount={lobbyAccount}
              winterOpsState={winterOpsState}
              onPurchaseItem={handlePurchaseItem}
              onEquipPurchased={handleEquipPurchased}
              onClose={() => setActiveView('home')}
            />
          )}

          {activeView === 'event' && (
            <EventView
              winterOpsState={winterOpsState}
              onClaimLoginDay={handleClaimLoginDay}
              onClaimMission={handleClaimMission}
              onClose={() => setActiveView('home')}
            />
          )}

          {activeView === 'leaderboard' && (
            <LeaderboardView
              playerName={matchConfig.playerName}
              clanTag={lobbyAccount.clanTag}
              winterOpsState={winterOpsState}
              onClose={() => setActiveView('home')}
            />
          )}

          {activeView === 'clan' && (
            <ClanView
              lobbyAccount={lobbyAccount}
              playerName={matchConfig.playerName}
              onUpdateClan={(clanName, clanTag, clanMotto) =>
                updateAccount((prev) => ({ ...prev, clanName, clanTag, clanMotto }))
              }
              onClose={() => setActiveView('home')}
            />
          )}

          {activeView === 'rank' && (
            <RankView
              winterOpsState={winterOpsState}
              onClose={() => setActiveView('home')}
            />
          )}

          {activeView === 'armory' && (
            <div className="lobby-panel-enter pointer-events-auto mx-auto grid h-full min-h-0 max-w-5xl grid-cols-1 gap-3 overflow-y-auto rounded-2xl border border-white/15 bg-[#111827]/[0.96] p-3.5 shadow-2xl sm:grid-cols-12 sm:overflow-hidden sm:p-4">
              <div className="flex min-h-0 flex-col gap-2.5 sm:col-span-7">
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {SKIN_WEAPONS.map((wId) => {
                    const active = selectedWeapon === wId;
                    const sk = getSkinById(wId, equippedSkins[wId]);
                    return (
                      <button
                        key={wId}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedWeapon(wId);
                        }}
                        className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 transition ${
                          active
                            ? 'border-[#FFC928] bg-[#FFC928]/20 text-[#FFC928]'
                            : 'border-white/10 bg-[#0b101b] text-slate-300 hover:text-white'
                        }`}
                      >
                        <WeaponIcon
                          weaponId={wId}
                          className="h-5 w-10"
                          primaryColor="#F5F5F5"
                          accentColor={sk.accentColor}
                        />
                        <span className="text-xs font-bold">{WEAPONS[wId].shortName}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="h-[220px] min-h-[200px] w-full sm:h-auto sm:min-h-0 sm:flex-1">
                  <WeaponPreview3D weaponId={selectedWeapon} skin={currentSkin} />
                </div>
              </div>

              <div className="flex min-h-0 flex-col justify-between gap-2.5 sm:col-span-5">
                <div className="flex shrink-0 items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#F5F5F5]">
                      {WEAPONS[selectedWeapon]?.name || selectedWeapon}
                    </h2>
                    <p className="text-xs text-slate-400">
                      Inspect 3D weapon finish for lobby and matches.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView('home')}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-slate-300 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex min-h-[140px] flex-1 flex-col gap-2 overflow-y-auto pr-1">
                  {skinsForWeapon.map((skin) => {
                    const owned = ownedSkinSet.has(skin.id);
                    const equipped =
                      isSkinWeapon(selectedWeapon) && equippedSkins[selectedWeapon] === skin.id;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          if (owned && isSkinWeapon(selectedWeapon)) {
                            onEquipSkin(selectedWeapon, skin.id);
                            setShowcaseWeapon(selectedWeapon);
                          } else {
                            setActiveView('shop');
                          }
                        }}
                        className={`flex items-center justify-between rounded-xl border p-2.5 text-left transition ${
                          equipped
                            ? 'border-[#FFC928] bg-[#FFC928]/15'
                            : 'border-white/10 bg-[#0b101b] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <WeaponIcon
                            weaponId={isSkinWeapon(selectedWeapon) ? selectedWeapon : 'ak47'}
                            className="h-6 w-14 text-slate-100"
                            accentColor={skin.accentColor}
                          />
                          <div>
                            <div className="text-sm font-bold text-[#F5F5F5]">{skin.name}</div>
                            <div className="text-[11px] text-slate-400">{skin.rarity}</div>
                          </div>
                        </div>

                        {equipped ? (
                          <span className="text-xs font-extrabold text-[#FFC928]">Equipped</span>
                        ) : owned ? (
                          <span className="text-xs font-bold text-slate-300">Equip</span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs font-bold text-[#19BCEB]">
                            <Lock className="h-3 w-3" />
                            Shop
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setActiveView('home');
                  }}
                  className="h-10 rounded-xl bg-white/10 px-4 text-xs font-bold text-[#F5F5F5] transition hover:bg-white/20"
                >
                  ← Back to Lobby
                </button>
              </div>
            </div>
          )}

          {activeView === 'settings' && (
            <div className="lobby-panel-enter pointer-events-auto mx-auto max-h-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#111827]/[0.96] p-4 shadow-2xl sm:p-5">
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <div className="font-display text-base font-extrabold text-[#F5F5F5]">
                  Controls, Audio & Graphics
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('home')}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-[#0b101b] p-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <Crosshair className="h-3.5 w-3.5 text-[#FFC928]" />
                      Aim Sensitivity
                    </span>
                    <span className="font-mono-hud text-[#FFC928] tabular-nums">
                      {settings.sensitivity.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.2}
                    step={0.05}
                    value={settings.sensitivity}
                    onChange={(e) =>
                      onChangeSettings({ ...settings, sensitivity: Number(e.target.value) })
                    }
                    className="accent-[#FFC928]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-[#0b101b] p-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="h-3.5 w-3.5 text-[#19BCEB]" />
                      Master Audio
                    </span>
                    <span className="font-mono-hud text-[#19BCEB] tabular-nums">
                      {Math.round(settings.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.volume}
                    onChange={(e) =>
                      onChangeSettings({ ...settings, volume: Number(e.target.value) })
                    }
                    className="accent-[#19BCEB]"
                  />
                </label>
              </div>

              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b101b] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-300">Crosshair:</span>
                  <div className="flex items-center gap-1.5">
                    {['#22c55e', '#19BCEB', '#FFC928', '#ef4444', '#F5F5F5'].map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onChangeSettings({ ...settings, crosshairColor: col });
                        }}
                        style={{ backgroundColor: col }}
                        className={`h-5 w-5 rounded-full border transition ${
                          settings.crosshairColor === col
                            ? 'scale-110 border-white ring-2 ring-[#FFC928]'
                            : 'border-white/25 opacity-75 hover:opacity-100'
                        }`}
                        aria-label={`Crosshair ${col}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#111827] px-2 py-1">
                    <span className="text-[11px] font-semibold text-slate-300">Graphics:</span>
                    {(
                      [
                        ['auto', 'Auto'],
                        ['low', 'Low'],
                        ['medium', 'Med'],
                        ['high', 'High'],
                      ] as const
                    ).map(([qVal, qLabel]) => (
                      <button
                        key={qVal}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onChangeSettings({ ...settings, graphicsQuality: qVal });
                        }}
                        className={`rounded px-2 py-0.5 text-[11px] font-bold transition ${
                          (settings.graphicsQuality || 'auto') === qVal
                            ? 'bg-[#19BCEB] text-[#111827]'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {qLabel}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onChangeSettings({
                        ...settings,
                        autoShootOnTarget: !settings.autoShootOnTarget,
                      });
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                      settings.autoShootOnTarget
                        ? 'border-[#FFC928] bg-[#FFC928]/20 text-[#FFC928]'
                        : 'border-white/15 bg-white/5 text-slate-300'
                    }`}
                  >
                    Auto-Fire: {settings.autoShootOnTarget ? 'ON' : 'OFF'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onChangeSettings({
                        ...settings,
                        lobbyMusicEnabled: !(settings.lobbyMusicEnabled ?? true),
                      });
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                      (settings.lobbyMusicEnabled ?? true)
                        ? 'border-[#19BCEB] bg-[#19BCEB]/20 text-[#19BCEB]'
                        : 'border-white/15 bg-white/5 text-slate-300'
                    }`}
                  >
                    Music: {(settings.lobbyMusicEnabled ?? true) ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              <ControlLayoutEditor
                layout={settings.controlLayout || CONTROL_LAYOUT_PRESETS['2finger']}
                onChange={(controlLayout) => onChangeSettings({ ...settings, controlLayout })}
              />
            </div>
          )}
        </main>

        {/* ============================ BOTTOM NAVIGATION BAR ============================ */}
        <footer className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-t border-white/12 bg-[#111827]/94 pr-[max(env(safe-area-inset-right,0px),12px)] pb-[max(env(safe-area-inset-bottom,0px),6px)] pl-[max(env(safe-area-inset-left,0px),12px)] sm:px-4">
          <div className="hidden items-center gap-1.5 text-[11px] font-bold text-slate-400 md:flex">
            <span className="font-mono-hud text-[#19BCEB]">[{lobbyAccount.clanTag}]</span>
            <span className="truncate max-w-[140px]">{lobbyAccount.clanName}</span>
          </div>

          <nav
            className="mx-auto flex items-center gap-1 sm:gap-2"
            aria-label="Bottom Lobby Navigation"
          >
            {bottomNavItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    if (item.id === 'armory') setSelectedWeapon(showcaseWeapon);
                    setActiveView(item.id);
                  }}
                  className={`relative flex h-10 items-center gap-1.5 px-3 font-display text-xs font-extrabold tracking-wider transition active:scale-95 sm:px-5 ${
                    active ? 'text-[#FFC928]' : 'text-slate-300 hover:text-[#F5F5F5]'
                  }`}
                >
                  {active && (
                    <span className="absolute top-0 right-2 left-2 h-[3px] rounded-b-full bg-[#FFC928]" />
                  )}
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Utilities */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onChangeSettings({
                  ...settings,
                  lobbyMusicEnabled: !(settings.lobbyMusicEnabled ?? true),
                });
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                (settings.lobbyMusicEnabled ?? true)
                  ? 'border-[#19BCEB]/40 bg-[#19BCEB]/12 text-[#19BCEB]'
                  : 'border-white/10 bg-white/5 text-slate-400'
              }`}
              title="Toggle Lobby Music"
              aria-label="Toggle Lobby Music"
            >
              {(settings.lobbyMusicEnabled ?? true) ? (
                <Music className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setShowPatchModal(true);
              }}
              className="hidden h-8 items-center rounded-lg border border-white/12 bg-white/5 px-2 font-mono-hud text-[10px] font-bold text-slate-300 hover:text-white sm:flex"
              title="Patch Notes"
            >
              v{APP_VERSION}
            </button>
            <button
              type="button"
              onClick={requestLandscapeFullscreen}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-slate-300 transition hover:text-white"
              title="Fullscreen"
              aria-label="Fullscreen"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </footer>

        {/* ============================ MODALS ============================ */}
        {showInboxModal && (
          <InboxModal
            lobbyAccount={lobbyAccount}
            onClaimMail={handleClaimMail}
            onClose={() => setShowInboxModal(false)}
          />
        )}

        {showNameModal && (
          <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="lobby-panel-enter w-full max-w-sm rounded-2xl border border-white/15 bg-[#111827] p-5 shadow-2xl">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-extrabold text-[#F5F5F5]">
                  Operative Callsign
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNameModal(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                type="text"
                maxLength={18}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/15 bg-[#0b101b] px-3 text-sm font-bold text-[#F5F5F5] outline-none focus:border-[#FFC928]"
                placeholder="Enter callsign..."
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNameModal(false)}
                  className="h-9 rounded-lg bg-white/10 px-4 text-xs font-bold text-slate-200 hover:bg-white/20"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    const cleaned = draftName.trim().slice(0, 18) || 'Player_ID';
                    onChangeMatchConfig({ ...matchConfig, playerName: cleaned });
                    setShowNameModal(false);
                  }}
                  className="h-9 rounded-lg bg-[#FFC928] px-4 text-xs font-extrabold text-[#111827] hover:bg-[#E9A91B]"
                >
                  Save Callsign
                </button>
              </div>
            </div>
          </div>
        )}

        {showMapModal && (
          <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
            <div className="lobby-panel-enter max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#111827] p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#F5F5F5]">
                    Match Configuration & Arena
                  </h2>
                  <p className="text-xs text-slate-400">
                    Dust Line rotates randomly between sunlit day and moonlit night in matches.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMapModal(false)}
                  className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  Close
                </button>
              </div>

              <div className="my-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {MODE_ORDER.map((mode) => {
                  const meta = GAME_MODE_META[mode];
                  const active = matchConfig.gameMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onChangeMatchConfig({ ...matchConfig, gameMode: mode });
                      }}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-[#FFC928] bg-[#FFC928]/15 text-white'
                          : 'border-white/10 bg-[#0b101b] text-slate-300 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-display text-sm font-extrabold">
                        {getModeIcon(mode)}
                        <span>{meta.label}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{meta.subtitle}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  {
                    label: 'Dust Line · Day',
                    env: 'Sunlit Desert Fortress',
                    img: DUST_LINE_DAY_IMAGE_URL,
                  },
                  {
                    label: 'Dust Line · Night',
                    env: 'Moonlit Headlamp Ops',
                    img: DUST_LINE_NIGHT_IMAGE_URL,
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="overflow-hidden rounded-xl border border-[#FFC928]/60 bg-[#0b101b]"
                  >
                    <div className="relative aspect-[16/9] w-full">
                      <img
                        src={m.img}
                        alt={m.label}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#111827]/95 via-transparent to-transparent" />
                      <div className="absolute right-3 bottom-2 left-3 flex items-center justify-between">
                        <div>
                          <div className="font-display text-sm font-bold text-[#F5F5F5]">
                            {m.label}
                          </div>
                          <div className="text-[10px] font-semibold text-[#FFC928]">{m.env}</div>
                        </div>
                        <span className="flex items-center gap-1 rounded-full bg-[#FFC928] px-2 py-0.5 text-[10px] font-black text-[#111827]">
                          <Check className="h-3 w-3 stroke-[3]" />
                          ACTIVE
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0b101b] px-3 py-2">
                  <span className="text-xs font-semibold text-slate-300">Bot Difficulty</span>
                  <div className="flex gap-1">
                    {(
                      [
                        ['easy', 'Easy'],
                        ['normal', 'Normal'],
                        ['hard', 'Hard'],
                      ] as const
                    ).map(([diff, label]) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onChangeMatchConfig({ ...matchConfig, difficulty: diff });
                        }}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                          matchConfig.difficulty === diff
                            ? 'bg-[#FFC928] text-[#111827]'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0b101b] px-3 py-2">
                  <span className="text-xs font-semibold text-slate-300">Team Size</span>
                  <div className="flex gap-1">
                    {[3, 4, 5].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onChangeMatchConfig({ ...matchConfig, botsPerTeam: cnt });
                        }}
                        className={`rounded-md px-2.5 py-1 font-mono-hud text-[11px] font-bold transition ${
                          matchConfig.botsPerTeam === cnt
                            ? 'bg-[#19BCEB] text-[#111827]'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {cnt}v{cnt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowMapModal(false)}
                  className="rounded-xl bg-[#FFC928] px-6 py-2.5 font-display text-sm font-black text-[#111827] hover:bg-[#E9A91B]"
                >
                  Confirm Setup
                </button>
              </div>
            </div>
          </div>
        )}

        {showPatchModal && (
          <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
            <div className="lobby-panel-enter max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#19BCEB]/35 bg-[#111827] p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[#19BCEB]" />
                  <div>
                    <span className="font-mono-hud text-[10px] font-bold tracking-wider text-[#19BCEB] uppercase">
                      Strike One · Update {APP_VERSION}
                    </span>
                    <h2 className="font-display text-base font-extrabold text-[#F5F5F5]">
                      Patch Notes v{APP_VERSION}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPatchModal(false)}
                  className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  Close
                </button>
              </div>
              <div className="mt-4 space-y-2.5">
                {PATCH_NOTES_1_2.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-white/10 bg-[#0b101b] p-3"
                  >
                    <div className="font-display text-xs font-bold text-[#FFC928]">
                      {item.title}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <MultiplayerRoomModal
          open={showMpModal}
          initialRoomCode={inviteRoomCode}
          matchConfig={matchConfig}
          activeRoom={activeMpRoom}
          onChangePlayerName={(playerName) => onChangeMatchConfig({ ...matchConfig, playerName })}
          onClose={() => setShowMpModal(false)}
          onMatchStarted={async (room) => {
            setShowMpModal(false);
            soundEngine.stopLobbyMusic();
            await requestLandscapeFullscreen();
            onStartMultiplayerMatch(room);
          }}
        />
      </div>
    </LandscapeGuard>
  );
};
