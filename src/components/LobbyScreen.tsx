import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Crosshair,
  Eye,
  Gift,
  Maximize2,
  Music,
  Play,
  RotateCw,
  Settings,
  Shield,
  Snowflake,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  CONTROL_LAYOUT_PRESETS,
  getSkinById,
  MAPS,
  WEAPON_SKINS,
  WEAPONS,
} from '../data/gameData';
import { CHRISTMAS_BANNERS } from '../data/winterOpsData';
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
      <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#131b28] text-slate-100">
        {/* Full-screen 3D Character + Christmas Hangar Backdrop Stage */}
        <div className="absolute inset-0 z-0">
          <LobbyCharacter3D
            team={matchConfig.team}
            weaponId={showcaseWeapon}
            skin={showcaseSkin}
            snowEnabled={settings.snowEnabled}
          />
        </div>

        {/* Light edge scrims only — keeps center 3D scene & backdrop bright and unobstructed */}
        <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-black/45 via-transparent to-black/45" />
        <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-t from-black/50 via-transparent to-transparent" />

        {/* Compact Corner-Anchored Top Header (Center remains 100% open above character's head) */}
        <header className="pointer-events-none relative z-20 flex shrink-0 items-center justify-between gap-3 px-3 py-2 sm:px-5 sm:py-2.5">
          {/* Top-Left: Back + Christmas Profile Banner & Avatar */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onBackToPortal();
              }}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#0c121c]/88 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-[#141d2b] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Menu</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenWinterOps();
              }}
              className={`flex items-center gap-2.5 rounded-xl border bg-gradient-to-r px-2.5 py-1 text-left shadow-lg transition hover:brightness-110 ${equippedBanner.gradientClass}`}
              style={{ borderColor: equippedBanner.borderHex }}
              title="Ubah Avatar & Banner Winter Ops 2026"
            >
              <ChristmasAvatarBadge avatarId={winterOpsState.equippedAvatarId} size="sm" />
              <div className="leading-tight">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white whitespace-nowrap">
                  <span className="font-display">{matchConfig.playerName}</span>
                  <span className={`text-[10px] font-semibold ${equippedBanner.accentTextClass}`}>
                    · Winter Ops
                  </span>
                </div>
                <div className="text-[10px] text-slate-200 tabular-nums whitespace-nowrap">
                  {winterOpsState.eventPoints} Poin Natal
                </div>
              </div>
            </button>
          </div>

          {/* Top-Right: Winter Ops Event, Snow/Music Quick Toggles, Armory, Settings & Fullscreen */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenWinterOps();
              }}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-300/60 bg-gradient-to-r from-red-800/90 to-emerald-800/90 px-2.5 py-1.5 text-xs font-bold text-white shadow-lg transition hover:brightness-110 whitespace-nowrap shrink-0"
            >
              <Gift className="h-3.5 w-3.5 text-amber-300" />
              <span>WINTER OPS</span>
              {claimableEventCount > 0 && (
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 tabular-nums">
                  {claimableEventCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onChangeSettings({ ...settings, snowEnabled: !settings.snowEnabled });
              }}
              className={`flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold shadow-lg transition whitespace-nowrap shrink-0 ${
                settings.snowEnabled
                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-100'
                  : 'border-white/15 bg-[#0c121c]/88 text-slate-400'
              }`}
              title="Aktifkan/Matikan Efek Salju"
              aria-label="Toggle Efek Salju"
            >
              <Snowflake className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onChangeSettings({
                  ...settings,
                  christmasMusicEnabled: !settings.christmasMusicEnabled,
                });
              }}
              className={`flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold shadow-lg transition whitespace-nowrap shrink-0 ${
                settings.christmasMusicEnabled
                  ? 'border-emerald-400/50 bg-emerald-600/25 text-emerald-100'
                  : 'border-white/15 bg-[#0c121c]/88 text-slate-400'
              }`}
              title="Aktifkan/Matikan Musik Natal"
              aria-label="Toggle Musik Natal"
            >
              <Music className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setSelectedWeapon(showcaseWeapon);
                setTab('armory');
              }}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/20 px-2.5 py-1.5 text-xs font-bold text-amber-300 shadow-lg transition hover:bg-amber-500/30 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Armory Skin</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setTab('settings');
              }}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#0c121c]/88 px-2.5 py-1.5 text-xs font-bold text-slate-200 shadow-lg transition hover:bg-[#141d2b] whitespace-nowrap shrink-0"
            >
              <Settings className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden md:inline">Pengaturan</span>
            </button>

            <button
              type="button"
              onClick={requestLandscapeFullscreen}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#0c121c]/88 px-2.5 py-1.5 text-xs font-bold text-slate-200 shadow-lg transition hover:bg-[#141d2b] whitespace-nowrap shrink-0"
              aria-label="Layar Penuh"
            >
              <Maximize2 className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden lg:inline">Fullscreen</span>
            </button>
          </div>
        </header>

        {/* Main Content Area: Left & Right Flanks keep Center 3D Character 100% Clear */}
        <main className="pointer-events-none relative z-20 flex-1 overflow-hidden px-3 pb-2.5 pt-1 sm:px-5 sm:pb-3">
          {tab === 'match' && (
            <div className="flex h-full items-stretch justify-between gap-2">
              {/* Left Flank: Event/Armory Shortcuts + Weapon Showcase Selector */}
              <div className="pointer-events-auto flex w-48 flex-col justify-between gap-2 sm:w-56">
                {/* Event, Multiplayer & Skin Stack */}
                <div className="flex flex-col gap-1.5 rounded-xl border border-white/15 bg-[#0c121c]/85 p-2 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setShowMpModal(true);
                    }}
                    className="flex items-center gap-2 rounded-lg border border-sky-400/45 bg-sky-500/20 px-2.5 py-1.5 text-left transition hover:bg-sky-500/30"
                  >
                    <Users className="h-4 w-4 shrink-0 text-sky-400" />
                    <div className="min-w-0">
                      <div className="text-[9px] font-bold tracking-wider text-sky-300 uppercase">
                        {activeMpRoom ? `Server [${activeMpRoom.code}]` : 'Find Servers (CS 1.6)'}
                      </div>
                      <div className="truncate font-display text-xs font-bold text-white">
                        {activeMpRoom
                          ? `${activeMpRoom.members.length} Pemain di Room`
                          : 'Master Server List'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onOpenWinterOps();
                    }}
                    className="flex items-center gap-2 rounded-lg border border-amber-400/55 bg-gradient-to-r from-red-900/75 via-emerald-900/65 to-[#121a28] px-2.5 py-1.5 text-left transition hover:brightness-110"
                  >
                    <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[9px] font-bold tracking-wider text-amber-300 uppercase">
                        Event Natal
                      </div>
                      <div className="truncate font-display text-xs font-bold text-white">
                        WINTER OPS 2026
                      </div>
                    </div>
                    {claimableEventCount > 0 && (
                      <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 tabular-nums">
                        {claimableEventCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSelectedWeapon(showcaseWeapon);
                      setTab('armory');
                    }}
                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#121a28]/90 px-2.5 py-1.5 text-left transition hover:border-amber-400/40"
                  >
                    <Sparkles className="h-4 w-4 shrink-0 text-sky-400" />
                    <div className="min-w-0">
                      <div className="text-[9px] font-bold tracking-wider text-rose-400 uppercase">
                        Koleksi Skin
                      </div>
                      <div className="truncate font-display text-xs font-bold text-white">
                        Ganti Skin Senjata
                      </div>
                    </div>
                  </button>
                </div>

                {/* Left-Side Weapon Showcase Picker (never blocks character center) */}
                <div className="flex flex-col gap-1.5 rounded-xl border border-white/15 bg-[#0c121c]/85 p-2 shadow-xl">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-bold text-slate-400">Senjata Lobi</span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedWeapon(showcaseWeapon);
                        setTab('armory');
                      }}
                      className="text-[10px] font-bold text-amber-400 hover:text-amber-300"
                    >
                      Armory →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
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
                          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-left transition ${
                            wId === 'knife' ? 'col-span-2 justify-center' : ''
                          } ${
                            active
                              ? 'border-amber-400 bg-amber-500/20 text-white'
                              : 'border-white/10 bg-[#121a28]/80 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <WeaponIcon
                            weaponId={wId}
                            className="h-3.5 w-7 shrink-0"
                            primaryColor="#e2e8f0"
                            accentColor={sk.accentColor}
                          />
                          <span className="truncate font-display text-[11px] font-bold text-white">
                            {WEAPONS[wId].shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Center Stage Column: 100% Unobstructed Character Face & Body */}
              <div className="pointer-events-none flex flex-1 flex-col items-center justify-end pb-0.5">
                <div className="flex items-center gap-1.5 rounded-lg bg-black/45 px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
                  <RotateCw className="h-3 w-3 text-amber-400" />
                  <span>Geser untuk putar 360°</span>
                </div>
              </div>

              {/* Right Flank: Mode/Team Switcher, Map Card & Big Play Button */}
              <div className="pointer-events-auto flex w-56 flex-col items-end justify-end gap-2 sm:w-72">
                <div className="flex w-full items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onChangeMatchConfig({
                        ...matchConfig,
                        gameMode: matchConfig.gameMode === 'bomb' ? 'deathmatch' : 'bomb',
                      });
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0c121c]/88 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 shadow-lg transition hover:border-white/30 whitespace-nowrap"
                  >
                    <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                    <span>{matchConfig.gameMode === 'bomb' ? 'Bom C4' : 'Deathmatch'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      const nextTeam = matchConfig.team === 'CT' ? 'T' : 'CT';
                      onChangeMatchConfig({ ...matchConfig, team: nextTeam });
                      if (showcaseWeapon === 'ak47' || showcaseWeapon === 'm4a1') {
                        setShowcaseWeapon(nextTeam === 'CT' ? 'm4a1' : 'ak47');
                      }
                    }}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-[#0c121c]/88 px-3 py-1.5 shadow-lg transition hover:bg-[#141d2b] whitespace-nowrap"
                  >
                    <Shield
                      className={`h-3.5 w-3.5 shrink-0 ${
                        matchConfig.team === 'CT' ? 'text-sky-400' : 'text-amber-400'
                      }`}
                    />
                    <span className="truncate font-display text-[11px] font-bold text-white">
                      {matchConfig.team === 'CT' ? 'Counter-Terrorist' : 'Terrorist'}
                    </span>
                  </button>
                </div>

                {/* Map & Mode Selector Button */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowMapModal(true);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-white/20 bg-[#0c121c]/88 px-3 py-2 shadow-xl transition hover:border-amber-400/50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={activeMap.image}
                      alt={activeMap.title}
                      referrerPolicy="no-referrer"
                      className="h-8 w-12 shrink-0 rounded-md object-cover"
                    />
                    <div className="min-w-0 text-left">
                      <div className="truncate text-[10px] font-bold text-slate-400">
                        Map · {matchConfig.botsPerTeam}v{matchConfig.botsPerTeam}
                      </div>
                      <div className="truncate font-display text-xs font-extrabold text-white">
                        {activeMap.title}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>

                {/* CS2 Yellow Play Button */}
                <button
                  type="button"
                  onClick={() => handleStart(false)}
                  className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-[#facc15] font-display text-lg font-black tracking-wider text-slate-950 shadow-2xl transition hover:bg-[#eab308] active:scale-[0.98]"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>{activeMap.name}</span>
                </button>

                {/* Free-Fly Noclip Spectator Launch Button */}
                <button
                  type="button"
                  onClick={() => handleStart(true)}
                  className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 font-display text-[11px] font-extrabold tracking-wide text-cyan-200 shadow-lg transition hover:bg-cyan-500/25 active:scale-[0.98]"
                >
                  <Eye className="h-3.5 w-3.5 text-cyan-300" />
                  <span>SPECTATOR · TERBANG TEMBUS TEMBOK</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'armory' && (
            <div className="pointer-events-auto mx-auto grid h-full max-w-5xl grid-cols-1 gap-4 overflow-y-auto rounded-2xl border border-white/20 bg-[#0c121c]/95 p-4 shadow-2xl lg:grid-cols-12">
              {/* Left 3D Stage */}
              <div className="flex flex-col gap-3 lg:col-span-7">
                <div className="flex flex-wrap items-center gap-1.5">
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
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-white'
                            : 'border-white/10 bg-[#0b1017] text-slate-300 hover:text-white'
                        }`}
                      >
                        <WeaponIcon
                          weaponId={wId}
                          className="h-5 w-11"
                          primaryColor="#e2e8f0"
                          accentColor={sk.accentColor}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="h-52 flex-1 sm:h-64">
                  <WeaponPreview3D weaponId={selectedWeapon} skin={currentSkin} />
                </div>
              </div>

              {/* Right Panel: Weapon Skins */}
              <div className="flex flex-col justify-between gap-3 lg:col-span-5">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Skin {WEAPONS[selectedWeapon]?.name || selectedWeapon}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Pilih finis senjata untuk lobi dan permainan Anda.
                  </p>
                </div>

                <div className="flex max-h-[260px] flex-col gap-2 overflow-y-auto">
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
                            ? 'border-amber-400 bg-amber-500/20'
                            : 'border-white/10 bg-[#0b1017] hover:border-white/25'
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
                  className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
                >
                  ← Kembali ke Lobi
                </button>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="pointer-events-auto mx-auto max-h-full max-w-2xl overflow-y-auto rounded-2xl border border-white/25 bg-[#0c121c]/95 p-5 shadow-2xl">
              <div className="mb-4 rounded-xl border border-amber-400/30 bg-gradient-to-r from-red-950/50 via-emerald-950/40 to-[#0f172a] p-3.5">
                <div className="font-display text-sm font-bold text-amber-300">
                  Pengaturan Winter Ops 2026
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onChangeSettings({ ...settings, snowEnabled: !settings.snowEnabled });
                    }}
                    className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition ${
                      settings.snowEnabled
                        ? 'border-sky-400/60 bg-sky-500/20 text-white'
                        : 'border-white/15 bg-black/30 text-slate-300'
                    }`}
                  >
                    <Snowflake className="h-4 w-4" />
                    <span>Efek Salju 3D: {settings.snowEnabled ? 'AKTIF' : 'NONAKTIF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onChangeSettings({
                        ...settings,
                        christmasMusicEnabled: !settings.christmasMusicEnabled,
                      });
                    }}
                    className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition ${
                      settings.christmasMusicEnabled
                        ? 'border-emerald-400/60 bg-emerald-600/25 text-white'
                        : 'border-white/15 bg-black/30 text-slate-300'
                    }`}
                  >
                    <Music className="h-4 w-4" />
                    <span>Musik Natal: {settings.christmasMusicEnabled ? 'AKTIF' : 'NONAKTIF'}</span>
                  </button>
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
                className="mt-4 rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
              >
                ← Kembali ke Lobi
              </button>
            </div>
          )}
        </main>

        {/* Map & Mode Selection Modal */}
        {showMapModal && (
          <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
            <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/20 bg-[#121824] p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-white">
                    Pilih Map & Mode Pertandingan
                  </h2>
                  <p className="text-xs text-slate-400">
                    Pilih arena pertempuran dan mode 5v5 Counter-Strike.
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

              {/* Mode Selector */}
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
                        : 'border-white/10 bg-[#0b1017] text-slate-300 hover:border-white/30'
                    }`}
                  >
                    <div className="text-sm">{label}</div>
                    <div className="text-[11px] text-slate-400">
                      {mode === 'bomb' ? 'Fase beli, tanam & jinakkan C4' : 'Respawn instan & kill terbanyak'}
                    </div>
                  </button>
                ))}
              </div>

              {/* Map Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {MAPS.map((m) => {
                  const selected = matchConfig.mapId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onChangeMatchConfig({ ...matchConfig, mapId: m.id });
                      }}
                      className={`group relative overflow-hidden rounded-xl border text-left transition ${
                        selected
                          ? 'border-amber-400 bg-amber-500/20 shadow-lg'
                          : 'border-white/10 bg-[#0b1017] hover:border-white/25'
                      }`}
                    >
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                        <img
                          src={m.image}
                          alt={m.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                        <div className="absolute right-2 bottom-1.5 left-2 flex items-center justify-between">
                          <span className="font-display text-xs font-bold text-white">{m.name}</span>
                          {selected && (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowMapModal(false)}
                  className="rounded-xl bg-amber-500 px-6 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  Konfirmasi Pilihan
                </button>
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
            await requestLandscapeFullscreen();
            onStartMultiplayerMatch(room);
          }}
        />
      </div>
    </LandscapeGuard>
  );
};
