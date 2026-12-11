import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Crosshair,
  Eye,
  Maximize2,
  Music,
  Play,
  RotateCw,
  Settings,
  Shield,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  APP_VERSION,
  CONTROL_LAYOUT_PRESETS,
  getSkinById,
  MAPS,
  PATCH_NOTES_1_2,
  WEAPON_SKINS,
  WEAPONS,
} from '../data/gameData';
import { CHRISTMAS_BANNERS } from '../data/winterOpsData';
import { mpClient, type ServerConnectionState } from '../network/multiplayerClient';
import type {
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
  onOpenWinterOps: () => void;
  claimableEventCount: number;
}

type LobbyTab = 'match' | 'armory' | 'settings';
type InspectWeaponId = SkinWeaponId | UtilityWeaponId;

const SKIN_WEAPONS: SkinWeaponId[] = ['ak47', 'm4a1', 'awp', 'deagle', 'knife'];

function isSkinWeapon(id: InspectWeaponId): id is SkinWeaponId {
  return (SKIN_WEAPONS as string[]).includes(id);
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
  onOpenWinterOps,
  claimableEventCount,
}) => {
  const [tab, setTab] = useState<LobbyTab>('match');
  const [selectedWeapon, setSelectedWeapon] = useState<InspectWeaponId>('ak47');
  const [showcaseWeapon, setShowcaseWeapon] = useState<SkinWeaponId>(
    matchConfig.team === 'CT' ? 'm4a1' : 'ak47'
  );
  const [showMapModal, setShowMapModal] = useState(false);
  const [showMpModal, setShowMpModal] = useState(() => Boolean(inviteRoomCode));
  const [showPatchModal, setShowPatchModal] = useState(false);
  const [mpConnState, setMpConnState] = useState<ServerConnectionState>(mpClient.connectionState);
  const [mpLatencyMs, setMpLatencyMs] = useState<number | null>(mpClient.serverLatencyMs);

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

  const currentSkin = isSkinWeapon(selectedWeapon)
    ? getSkinById(selectedWeapon, equippedSkins[selectedWeapon])
    : getSkinById(selectedWeapon);
  const showcaseSkin = getSkinById(showcaseWeapon, equippedSkins[showcaseWeapon]);
  const skinsForWeapon = isSkinWeapon(selectedWeapon)
    ? WEAPON_SKINS.filter((s) => s.weaponId === selectedWeapon)
    : [];
  const activeMap = MAPS.find((m) => m.id === matchConfig.mapId) || MAPS[0];
  const equippedBanner =
    CHRISTMAS_BANNERS.find((b) => b.id === winterOpsState.equippedBannerId) ||
    CHRISTMAS_BANNERS[0];

  return (
    <LandscapeGuard>
      <div className="relative flex h-dvh w-screen flex-col overflow-hidden bg-[#0b111b] text-slate-100">
        {/* Full-screen 3D Operative + Tactical Hangar Stage */}
        <div className="absolute inset-0 z-0">
          <LobbyCharacter3D
            team={matchConfig.team}
            weaponId={showcaseWeapon}
            skin={showcaseSkin}
            snowEnabled={settings.snowEnabled}
            paused={tab !== 'match'}
          />
        </div>

        {/* Subtle peripheral vignette — center 3D stage remains completely clear */}
        <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#070b12]/60 via-transparent to-[#070b12]/60" />
        <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[#070b12]/55 via-transparent to-[#070b12]/65" />

        {/* Clean Single-Row Navigation Header with safe top clearance from phone status bar */}
        <header className="relative z-20 flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#090e17]/90 pt-[max(env(safe-area-inset-top,0px),22px)] pr-[max(env(safe-area-inset-right,0px),14px)] pb-2 pl-[max(env(safe-area-inset-left,0px),14px)] sm:pr-5 sm:pl-5">
          {/* Left: Back + Operative Profile */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onBackToPortal();
              }}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </button>

            <div
              className="flex h-9 items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 text-left whitespace-nowrap"
              title="Profil Operative"
            >
              <ChristmasAvatarBadge avatarId={winterOpsState.equippedAvatarId} size="sm" />
              <div className="leading-tight">
                <div className="font-display text-xs font-bold text-white">
                  {matchConfig.playerName}
                </div>
                <div className="text-[10px] font-medium text-amber-300">
                  {matchConfig.team === 'CT' ? 'Counter-Terrorist' : 'Terrorist'}
                </div>
              </div>
            </div>
          </div>

          {/* Center: Clean Segmented Primary Navigation */}
          <nav
            className="flex items-center rounded-lg border border-white/12 bg-[#060910]/90 p-0.5"
            aria-label="Navigasi Lobi"
          >
            {(
              [
                ['match', 'Lobi'],
                ['armory', 'Armory'],
                ['settings', 'Pengaturan'],
              ] as [LobbyTab, string][]
            ).map(([tId, label]) => {
              const active = tab === tId;
              return (
                <button
                  key={tId}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    if (tId === 'armory') setSelectedWeapon(showcaseWeapon);
                    setTab(tId);
                  }}
                  className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-bold transition whitespace-nowrap ${
                    active
                      ? 'bg-[#facc15] text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tId === 'armory' && <Sparkles className="h-3.5 w-3.5" />}
                  {tId === 'settings' && <Settings className="h-3.5 w-3.5" />}
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Version Badge & Fullscreen */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setShowMpModal(true);
              }}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition whitespace-nowrap ${
                activeMpRoom
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : mpConnState === 'offline'
                    ? 'border-red-400/40 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                    : 'border-sky-400/35 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
              }`}
              title="Buka Online Multiplayer Server"
            >
              <Users className="h-3.5 w-3.5" />
              <span>{activeMpRoom ? `Room: ${activeMpRoom.code}` : 'Online MP'}</span>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  mpConnState === 'online'
                    ? 'bg-emerald-400'
                    : mpConnState === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-red-500'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                const next = !(settings.lobbyMusicEnabled ?? true);
                onChangeSettings({ ...settings, lobbyMusicEnabled: next });
              }}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition whitespace-nowrap ${
                (settings.lobbyMusicEnabled ?? true)
                  ? 'border-sky-400/35 bg-sky-500/12 text-sky-200 hover:bg-sky-500/20'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
              }`}
              title={`Musik Lobi: ${(settings.lobbyMusicEnabled ?? true) ? 'Senja Tenang (Aktif)' : 'Nonaktif'}`}
            >
              {(settings.lobbyMusicEnabled ?? true) ? (
                <Music className="h-3.5 w-3.5 text-sky-400 animate-pulse" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span className="hidden md:inline text-[11px] font-medium">Senja Tenang</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setShowPatchModal(true);
              }}
              className="flex h-9 items-center rounded-lg border border-sky-400/35 bg-sky-500/12 px-2.5 font-mono-hud text-xs font-bold text-sky-300 transition hover:bg-sky-500/20 whitespace-nowrap"
              title="Catatan Update v1.2"
            >
              v{APP_VERSION}
            </button>

            <button
              type="button"
              onClick={requestLandscapeFullscreen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              aria-label="Layar Penuh"
              title="Layar Penuh"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Main Content Area: Clean Left Panel, Open Center, Anchored Right Action Stack */}
        <main className="pointer-events-none relative z-20 flex-1 overflow-hidden pt-2.5 pr-[max(env(safe-area-inset-right,0px),14px)] pb-[max(env(safe-area-inset-bottom,0px),10px)] pl-[max(env(safe-area-inset-left,0px),14px)] sm:px-5 sm:py-3.5">
          {tab === 'match' && (
            <div className="flex h-full items-stretch justify-between gap-3">
              {/* Left Tactical Panel (Single Cohesive Card — Zero Stacked Box Soup) */}
              <aside className="pointer-events-auto flex w-52 flex-col justify-between overflow-y-auto rounded-xl border border-white/12 bg-[#0a1019]/88 p-2.5 shadow-2xl sm:w-60 sm:p-3">
                {/* Match & Team Controls */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                      Persiapan Tim
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setShowMpModal(true);
                      }}
                      className="flex items-center gap-1 text-[11px] font-bold text-sky-400 transition hover:text-sky-300 whitespace-nowrap"
                    >
                      <Users className="h-3 w-3" />
                      <span>{activeMpRoom ? `Room ${activeMpRoom.code}` : 'Server'}</span>
                    </button>
                  </div>

                  {/* Team Segmented Switch */}
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/35 p-0.5">
                    {(['CT', 'T'] as const).map((tm) => {
                      const isActive = matchConfig.team === tm;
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
                          className={`flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-bold transition whitespace-nowrap ${
                            isActive
                              ? tm === 'CT'
                                ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
                                : 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Shield className="h-3 w-3" />
                          <span>{tm === 'CT' ? 'CT Force' : 'Terrorist'}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Mode Switch */}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onChangeMatchConfig({
                        ...matchConfig,
                        gameMode: matchConfig.gameMode === 'bomb' ? 'deathmatch' : 'bomb',
                      });
                    }}
                    className="flex h-8 items-center justify-between rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-xs font-semibold text-slate-200 transition hover:border-white/25 whitespace-nowrap"
                  >
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                      <span>Mode</span>
                    </span>
                    <span className="font-bold text-white">
                      {matchConfig.gameMode === 'bomb' ? 'Bom C4' : 'Deathmatch'}
                    </span>
                  </button>
                </div>

                <div className="my-2 border-t border-white/10" />

                {/* Loadout Showcase Picker */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                      Senjata Lobi
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedWeapon(showcaseWeapon);
                        setTab('armory');
                      }}
                      className="text-[11px] font-bold text-amber-400 transition hover:text-amber-300 whitespace-nowrap"
                    >
                      Atur Skin →
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {SKIN_WEAPONS.map((wId) => {
                      const active = showcaseWeapon === wId;
                      const sk = getSkinById(wId, equippedSkins[wId]);
                      return (
                        <button
                          key={wId}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setShowcaseWeapon(wId);
                          }}
                          className={`flex h-8 items-center gap-1.5 rounded-lg border px-2 text-left transition ${
                            wId === 'knife' ? 'col-span-2 justify-center' : ''
                          } ${
                            active
                              ? 'border-amber-400/70 bg-amber-500/18 text-white'
                              : 'border-white/8 bg-white/[0.03] text-slate-300 hover:border-white/20'
                          }`}
                        >
                          <WeaponIcon
                            weaponId={wId}
                            className="h-3.5 w-6 shrink-0"
                            primaryColor="#e2e8f0"
                            accentColor={sk.accentColor}
                          />
                          <span className="truncate font-display text-[11px] font-bold">
                            {WEAPONS[wId].shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </aside>

              {/* Center Stage: 100% Unobstructed Operative */}
              <div className="pointer-events-none flex flex-1 flex-col items-center justify-end pb-1">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300/80">
                  <RotateCw className="h-3 w-3 text-amber-400/90" />
                  <span>Geser untuk putar 360°</span>
                </div>
              </div>

              {/* Right Action Dock: Map Card + Primary Play CTA + Secondary Spectator */}
              <div className="pointer-events-auto flex w-56 flex-col justify-end gap-2 sm:w-64 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowMapModal(true);
                  }}
                  className="group flex w-full items-center justify-between rounded-xl border border-white/12 bg-[#0a1019]/88 p-2.5 shadow-2xl transition hover:border-amber-400/50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={activeMap.image}
                      alt={activeMap.title}
                      referrerPolicy="no-referrer"
                      className="h-10 w-14 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                    />
                    <div className="min-w-0 text-left">
                      <div className="text-[10px] font-semibold text-slate-400 tabular-nums">
                        {matchConfig.botsPerTeam}v{matchConfig.botsPerTeam} · Pilih Arena
                      </div>
                      <div className="truncate font-display text-sm font-extrabold text-white">
                        {activeMap.title}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-amber-300" />
                </button>

                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleStart(false)}
                      className="group flex h-12 w-full flex-col items-center justify-center rounded-xl bg-[#facc15] px-2 font-display text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-[#eab308] active:scale-[0.98]"
                      title="Local Practice — Latihan Offline Melawan Bot AI"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-black tracking-wider">
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>LOCAL PRACTICE</span>
                      </div>
                      <span className="text-[9px] font-bold text-slate-800">Main Bot (Offline)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setShowMpModal(true);
                      }}
                      className="group flex h-12 w-full flex-col items-center justify-center rounded-xl border border-sky-400/40 bg-gradient-to-br from-sky-600 via-indigo-600 to-sky-700 px-2 font-display text-white shadow-lg shadow-sky-600/30 transition hover:from-sky-500 hover:to-indigo-500 active:scale-[0.98]"
                      title="Online Multiplayer — Bermain Lintas Perangkat via Server"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-black tracking-wider">
                        <Users className="h-3.5 w-3.5" />
                        <span>ONLINE MP</span>
                      </div>
                      <span className="flex items-center gap-1 text-[9px] font-bold text-sky-200">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            mpConnState === 'online'
                              ? 'bg-emerald-400'
                              : mpConnState === 'connecting'
                                ? 'bg-amber-400 animate-pulse'
                                : 'bg-red-500'
                          }`}
                        />
                        {activeMpRoom
                          ? `Room ${activeMpRoom.code}`
                          : mpConnState === 'online'
                            ? mpLatencyMs !== null
                              ? `Online · ${mpLatencyMs}ms`
                              : 'Server Online'
                            : mpConnState === 'connecting'
                              ? 'Menghubungkan...'
                              : 'Server Offline'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleStart(true)}
                    className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-[#0a1019]/84 text-[11px] font-semibold text-slate-300 transition hover:border-white/25 hover:text-white active:scale-[0.98] whitespace-nowrap"
                  >
                    <Eye className="h-3 w-3 text-slate-400" />
                    <span>Mode Spectator (Free-Fly)</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'armory' && (
            <div className="pointer-events-auto mx-auto grid h-full min-h-0 max-w-5xl grid-cols-1 gap-3 overflow-y-auto rounded-2xl border border-white/15 bg-[#0a1019]/[0.97] p-3.5 shadow-2xl sm:grid-cols-12 sm:overflow-hidden sm:p-4">
              {/* Left 3D Stage */}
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
                            ? 'border-amber-400 bg-amber-500/20 text-white'
                            : 'border-white/10 bg-[#0b1017] text-slate-300 hover:text-white'
                        }`}
                      >
                        <WeaponIcon
                          weaponId={wId}
                          className="h-5 w-10"
                          primaryColor="#e2e8f0"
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

              {/* Right Panel: Weapon Skins */}
              <div className="flex min-h-0 flex-col justify-between gap-2.5 sm:col-span-5">
                <div className="shrink-0">
                  <h2 className="font-display text-base font-bold text-white">
                    {WEAPONS[selectedWeapon]?.name || selectedWeapon}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Pilih finis material untuk lobi dan pertandingan.
                  </p>
                </div>

                <div className="flex min-h-[140px] flex-1 flex-col gap-2 overflow-y-auto pr-1">
                  {skinsForWeapon.map((skin) => {
                    const equipped =
                      isSkinWeapon(selectedWeapon) && equippedSkins[selectedWeapon] === skin.id;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          if (isSkinWeapon(selectedWeapon)) {
                            onEquipSkin(selectedWeapon, skin.id);
                          }
                        }}
                        className={`flex items-center justify-between rounded-lg border p-2.5 text-left transition ${
                          equipped
                            ? 'border-amber-400 bg-amber-500/18'
                            : 'border-white/10 bg-[#0d131d] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <WeaponIcon
                            weaponId={isSkinWeapon(selectedWeapon) ? selectedWeapon : 'ak47'}
                            className="h-6 w-14 text-slate-100"
                            accentColor={skin.accentColor}
                          />
                          <div>
                            <div className="text-sm font-semibold text-white">{skin.name}</div>
                            <div className="text-[11px] text-slate-400">{skin.rarity}</div>
                          </div>
                        </div>

                        {equipped ? (
                          <span className="text-xs font-bold text-amber-400">Terpasang</span>
                        ) : (
                          <span className="text-xs text-slate-400">Pakai</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setTab('match');
                  }}
                  className="h-10 rounded-xl bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20"
                >
                  ← Kembali ke Lobi
                </button>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="pointer-events-auto mx-auto max-h-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0a1019]/[0.97] p-5 shadow-2xl">
              <div className="mb-4 border-b border-white/10 pb-4">
                <div className="font-display text-sm font-bold text-white">
                  Kontrol &amp; Audio Game
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 rounded-lg border border-white/10 bg-black/25 p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                        Sensitivitas Bidik
                      </span>
                      <span className="font-mono-hud text-amber-300 tabular-nums">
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
                      className="accent-amber-400"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 rounded-lg border border-white/10 bg-black/25 p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                        Volume Audio
                      </span>
                      <span className="font-mono-hud text-sky-300 tabular-nums">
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
                      className="accent-sky-400"
                    />
                  </label>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/25 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-300">Warna Crosshair:</span>
                    <div className="flex items-center gap-1.5">
                      {['#22c55e', '#38bdf8', '#facc15', '#ef4444', '#ffffff'].map((col) => (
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
                              ? 'scale-110 border-white ring-2 ring-amber-400'
                              : 'border-white/25 opacity-75 hover:opacity-100'
                          }`}
                          aria-label={`Crosshair ${col}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1">
                      <span className="text-[11px] font-semibold text-slate-300">Grafis:</span>
                      {(
                        [
                          ['auto', 'Auto'],
                          ['low', 'Rendah'],
                          ['medium', 'Sedang'],
                          ['high', 'Tinggi'],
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
                              ? 'bg-sky-400 text-slate-950'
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
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        settings.autoShootOnTarget
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                          : 'border-white/15 bg-white/5 text-slate-300'
                      }`}
                    >
                      Auto-Fire: {settings.autoShootOnTarget ? 'AKTIF' : 'NONAKTIF'}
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
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        (settings.lobbyMusicEnabled ?? true)
                          ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                          : 'border-white/15 bg-white/5 text-slate-300'
                      }`}
                    >
                      Musik Lobi: {(settings.lobbyMusicEnabled ?? true) ? 'AKTIF (Senja Tenang)' : 'NONAKTIF'}
                    </button>
                  </div>
                </div>
              </div>
              <ControlLayoutEditor
                layout={settings.controlLayout || CONTROL_LAYOUT_PRESETS['2finger']}
                onChange={(controlLayout) => onChangeSettings({ ...settings, controlLayout })}
              />
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setTab('match');
                }}
                className="mt-4 h-10 rounded-xl bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20"
              >
                ← Kembali ke Lobi
              </button>
            </div>
          )}
        </main>

        {/* Map & Mode Selection Modal */}
        {showMapModal && (
          <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
            <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0e1521] p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-white">
                    Pilih Arena & Mode
                  </h2>
                  <p className="text-xs text-slate-400">
                    Tentukan peta dan format pertempuran 5v5.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMapModal(false)}
                  className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  Tutup
                </button>
              </div>

              <div className="my-4 grid grid-cols-2 gap-3">
                {(
                  [
                    ['bomb', 'Bomb Defusal (C4)'],
                    ['deathmatch', 'Deathmatch Cepat'],
                  ] as [GameMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onChangeMatchConfig({ ...matchConfig, gameMode: mode });
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      matchConfig.gameMode === mode
                        ? 'border-amber-400 bg-amber-500/20 font-bold text-white'
                        : 'border-white/10 bg-[#0a0f18] text-slate-300 hover:border-white/30'
                    }`}
                  >
                    <div className="text-sm">{label}</div>
                    <div className="text-[11px] text-slate-400">
                      {mode === 'bomb' ? 'Fase beli, tanam & jinakkan C4' : 'Respawn instan & kill terbanyak'}
                    </div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3">
                {MAPS.map((m) => {
                  return (
                    <div
                      key={m.id}
                      className="group relative overflow-hidden rounded-xl border border-amber-400/80 bg-amber-500/10 shadow-lg text-left"
                    >
                      <div className="relative aspect-[21/9] sm:aspect-[24/9] w-full overflow-hidden bg-slate-900">
                        <img
                          src={m.image}
                          alt={m.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                        <div className="absolute right-3 bottom-2.5 left-3 flex items-center justify-between">
                          <div>
                            <span className="font-display text-sm sm:text-base font-bold text-white block">
                              {m.name}
                            </span>
                            <span className="text-[11px] font-semibold text-amber-300">
                              {m.environment}
                            </span>
                          </div>
                          <span className="flex items-center gap-1.5 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-black text-slate-950">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                            <span>PETA AKTIF</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0a0f18] px-3 py-2">
                  <span className="text-xs font-semibold text-slate-300">AI Bot</span>
                  <div className="flex gap-1">
                    {(
                      [
                        ['easy', 'Mudah'],
                        ['normal', 'Normal'],
                        ['hard', 'Sulit'],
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
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0a0f18] px-3 py-2">
                  <span className="text-xs font-semibold text-slate-300">Format Tim</span>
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
                            ? 'bg-sky-400 text-slate-950'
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
                  className="rounded-xl bg-[#facc15] px-6 py-2.5 font-display text-sm font-black text-slate-950 hover:bg-[#eab308]"
                >
                  Konfirmasi Pilihan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Patch Notes v1.1 Modal */}
        {showPatchModal && (
          <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
            <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-sky-400/30 bg-[#0d1420] p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <span className="font-mono-hud text-[11px] font-bold tracking-wider text-sky-400 uppercase">
                    Strike 1.6 Mobile · Update {APP_VERSION}
                  </span>
                  <h2 className="font-display text-lg font-extrabold text-white">
                    Pembaruan Taktis v{APP_VERSION}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPatchModal(false)}
                  className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  Tutup
                </button>
              </div>
              <div className="mt-4 space-y-2.5">
                {PATCH_NOTES_1_2.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-white/10 bg-[#090e17] p-3"
                  >
                    <div className="font-display text-xs font-bold text-amber-300">{item.title}</div>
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
