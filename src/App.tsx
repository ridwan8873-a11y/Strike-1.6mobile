import { useCallback, useEffect, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { GameCanvas } from './components/GameCanvas';
import { InstallPortal } from './components/InstallPortal';
import { LobbyScreen } from './components/LobbyScreen';
import { WinterOpsEventPage } from './components/WinterOpsComponents';
import {
  CONTROL_LAYOUT_PRESETS,
  DEFAULT_MATCH_CONFIG,
  DEFAULT_SETTINGS,
  DEFAULT_SKINS,
  resolveMapId,
  WEAPON_SKINS,
} from './data/gameData';
import {
  loadWinterOpsState,
  saveWinterOpsState,
  WINTER_DAILY_MISSIONS,
  WINTER_LOGIN_REWARDS,
} from './data/winterOpsData';
import { mpClient } from './network/multiplayerClient';
import type {
  ChristmasAvatarId,
  ChristmasBannerId,
  EquippedSkins,
  GameSettings,
  MatchConfig,
  WeaponId,
  WinterOpsProgressState,
} from './types/game';
import type { RoomStateSnapshot } from './types/multiplayer';

type AppView = 'portal' | 'lobby' | 'game';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function getInviteRoomFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const code = new URLSearchParams(window.location.search).get('room');
    return code ? code.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [inviteRoomCode] = useState<string | null>(() => getInviteRoomFromUrl());
  const [view, setView] = useState<AppView>(() => {
    if (typeof window !== 'undefined') {
      if (getInviteRoomFromUrl()) return 'lobby';
      const isInstalledMode =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      if (isInstalledMode) return 'lobby';
    }
    return 'portal';
  });

  const [matchConfig, setMatchConfig] = useState<MatchConfig>(() => {
    const stored = loadStored('strike16_match', DEFAULT_MATCH_CONFIG);
    return { ...stored, mapId: resolveMapId(stored.mapId) };
  });
  const [equippedSkins, setEquippedSkins] = useState<EquippedSkins>(() =>
    loadStored('strike16_skins', DEFAULT_SKINS)
  );
  const [settings, setSettings] = useState<GameSettings>(() => {
    const stored = loadStored('strike16_settings', DEFAULT_SETTINGS);
    if (!stored.controlLayout?.elements) {
      return { ...stored, controlLayout: CONTROL_LAYOUT_PRESETS['2finger'] };
    }
    return {
      ...stored,
      snowEnabled: stored.snowEnabled ?? true,
      christmasMusicEnabled: stored.christmasMusicEnabled ?? true,
      controlLayout: {
        preset: stored.controlLayout.preset || '2finger',
        elements: {
          ...CONTROL_LAYOUT_PRESETS['2finger'].elements,
          ...stored.controlLayout.elements,
        },
      },
    };
  });

  const [winterOpsState, setWinterOpsState] = useState<WinterOpsProgressState>(() =>
    loadWinterOpsState()
  );
  const [showWinterOps, setShowWinterOps] = useState(false);

  const [activeMpRoom, setActiveMpRoom] = useState<RoomStateSnapshot | null>(null);
  const [playingMpRoom, setPlayingMpRoom] = useState<RoomStateSnapshot | null>(null);
  const [showBleachersModal, setShowBleachersModal] = useState(true);

  useEffect(() => {
    mpClient.connect();
    return mpClient.onMessage((msg) => {
      if (msg.type === 'room:joined') {
        setActiveMpRoom(msg.room);
      } else if (msg.type === 'room:state') {
        setActiveMpRoom(msg.room);
      } else if (msg.type === 'mp:match_started') {
        setActiveMpRoom(msg.room);
        setPlayingMpRoom(msg.room);
        setView('game');
      } else if (msg.type === 'room:left' || msg.type === 'room:resume_failed') {
        setActiveMpRoom(null);
        setPlayingMpRoom(null);
      }
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('strike16_match', JSON.stringify(matchConfig));
    } catch {
      // ignore storage quota errors
    }
  }, [matchConfig]);

  useEffect(() => {
    try {
      localStorage.setItem('strike16_skins', JSON.stringify(equippedSkins));
    } catch {
      // ignore
    }
  }, [equippedSkins]);

  useEffect(() => {
    try {
      localStorage.setItem('strike16_settings', JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    saveWinterOpsState(winterOpsState);
  }, [winterOpsState]);

  // Winter Ops 2026 — Procedural Christmas Music in Main Menu & Lobby (pauses during active combat)
  useEffect(() => {
    soundEngine.setVolume(settings.volume);
    soundEngine.setChristmasMusicEnabled(settings.christmasMusicEnabled);
    if (view === 'game' || !settings.christmasMusicEnabled) {
      soundEngine.stopChristmasMusic();
      return;
    }

    soundEngine.startChristmasMusic();
    const resumeOnGesture = () => {
      if (settings.christmasMusicEnabled) {
        soundEngine.startChristmasMusic();
      }
    };
    window.addEventListener('pointerdown', resumeOnGesture, { once: true });
    window.addEventListener('keydown', resumeOnGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', resumeOnGesture);
      window.removeEventListener('keydown', resumeOnGesture);
    };
  }, [view, settings.christmasMusicEnabled, settings.volume]);

  const handleEquipSkin = (weaponId: WeaponId, skinId: string) => {
    setEquippedSkins((prev) => ({ ...prev, [weaponId]: skinId }));
  };

  const handleClaimLoginDay = (day: number) => {
    const reward = WINTER_LOGIN_REWARDS.find((r) => r.day === day);
    if (!reward) return;
    setWinterOpsState((prev) => {
      if (day > prev.unlockedLoginDays || prev.claimedLoginDays.includes(day)) return prev;
      const unlockedAvatars = reward.unlockAvatarId
        ? Array.from(new Set<ChristmasAvatarId>([...prev.unlockedAvatars, reward.unlockAvatarId]))
        : prev.unlockedAvatars;
      const unlockedBanners = reward.unlockBannerId
        ? Array.from(new Set<ChristmasBannerId>([...prev.unlockedBanners, reward.unlockBannerId]))
        : prev.unlockedBanners;
      return {
        ...prev,
        claimedLoginDays: [...prev.claimedLoginDays, day],
        unlockedAvatars,
        unlockedBanners,
        equippedAvatarId: reward.unlockAvatarId || prev.equippedAvatarId,
        equippedBannerId: reward.unlockBannerId || prev.equippedBannerId,
        eventPoints: prev.eventPoints + reward.rewardPoints,
      };
    });
    if (reward.unlockSkinId) {
      const skinMeta = WEAPON_SKINS.find((s) => s.id === reward.unlockSkinId);
      if (skinMeta) {
        handleEquipSkin(skinMeta.weaponId, skinMeta.id);
      }
    }
  };

  const handleClaimMission = (missionId: string) => {
    const mission = WINTER_DAILY_MISSIONS.find((m) => m.id === missionId);
    if (!mission) return;
    setWinterOpsState((prev) => {
      if (
        prev.claimedMissionIds.includes(missionId) ||
        (prev.missionCounters[mission.metric] || 0) < mission.target
      ) {
        return prev;
      }
      const unlockedAvatars = mission.unlockAvatarId
        ? Array.from(new Set<ChristmasAvatarId>([...prev.unlockedAvatars, mission.unlockAvatarId]))
        : prev.unlockedAvatars;
      const unlockedBanners = mission.unlockBannerId
        ? Array.from(new Set<ChristmasBannerId>([...prev.unlockedBanners, mission.unlockBannerId]))
        : prev.unlockedBanners;
      return {
        ...prev,
        claimedMissionIds: [...prev.claimedMissionIds, missionId],
        unlockedAvatars,
        unlockedBanners,
        equippedAvatarId: mission.unlockAvatarId || prev.equippedAvatarId,
        equippedBannerId: mission.unlockBannerId || prev.equippedBannerId,
        eventPoints: prev.eventPoints + mission.rewardPoints,
      };
    });
  };

  const handleWinterOpsProgress = useCallback(
    (delta: {
      kills?: number;
      headshots?: number;
      c4Actions?: number;
      matchesWon?: number;
      mapsPlayed?: number;
    }) => {
      setWinterOpsState((prev) => ({
        ...prev,
        missionCounters: {
          kills: prev.missionCounters.kills + (delta.kills || 0),
          headshots: prev.missionCounters.headshots + (delta.headshots || 0),
          c4Actions: prev.missionCounters.c4Actions + (delta.c4Actions || 0),
          matchesWon: prev.missionCounters.matchesWon + (delta.matchesWon || 0),
          mapsPlayed: prev.missionCounters.mapsPlayed + (delta.mapsPlayed || 0),
        },
      }));
    },
    []
  );

  const claimableEventCount =
    WINTER_LOGIN_REWARDS.filter(
      (r) =>
        r.day <= winterOpsState.unlockedLoginDays &&
        !winterOpsState.claimedLoginDays.includes(r.day)
    ).length +
    WINTER_DAILY_MISSIONS.filter(
      (m) =>
        (winterOpsState.missionCounters[m.metric] || 0) >= m.target &&
        !winterOpsState.claimedMissionIds.includes(m.id)
    ).length;

  const [startInSpectator, setStartInSpectator] = useState(false);

  const handleStartMultiplayerMatch = (room: RoomStateSnapshot) => {
    setStartInSpectator(false);
    setActiveMpRoom(room);
    setPlayingMpRoom(room);
    setView('game');
  };

  if (view === 'game') {
    const myMpMember = playingMpRoom?.members.find((m) => m.id === mpClient.clientId);
    const effectiveConfig: MatchConfig = playingMpRoom
      ? {
          playerName: myMpMember?.name || matchConfig.playerName,
          gameMode: playingMpRoom.gameMode,
          team: myMpMember?.team || matchConfig.team,
          mapId: resolveMapId(playingMpRoom.mapId),
          botsPerTeam: playingMpRoom.fillWithBots ? playingMpRoom.botsPerTeam : 0,
          difficulty: playingMpRoom.difficulty,
          targetKills: playingMpRoom.targetKills,
          targetRounds: playingMpRoom.targetRounds,
        }
      : matchConfig;

    return (
      <GameCanvas
        matchConfig={effectiveConfig}
        multiplayerRoom={playingMpRoom}
        initialSpectatorMode={startInSpectator}
        equippedSkins={equippedSkins}
        equippedAvatarId={winterOpsState.equippedAvatarId}
        settings={settings}
        onChangeSettings={setSettings}
        onWinterOpsProgress={handleWinterOpsProgress}
        onExitToLobby={() => {
          if (playingMpRoom) {
            mpClient.send({ type: 'room:leave' });
            setPlayingMpRoom(null);
            setActiveMpRoom(null);
          }
          setView('lobby');
        }}
      />
    );
  }

  return (
    <>
      {view === 'lobby' ? (
        <LobbyScreen
          matchConfig={matchConfig}
          onChangeMatchConfig={setMatchConfig}
          equippedSkins={equippedSkins}
          onEquipSkin={handleEquipSkin}
          settings={settings}
          onChangeSettings={setSettings}
          onStartMatch={(spectator) => {
            setStartInSpectator(Boolean(spectator));
            setPlayingMpRoom(null);
            setView('game');
          }}
          onBackToPortal={() => setView('portal')}
          activeMpRoom={activeMpRoom}
          inviteRoomCode={inviteRoomCode}
          onStartMultiplayerMatch={handleStartMultiplayerMatch}
          winterOpsState={winterOpsState}
          onOpenWinterOps={() => setShowWinterOps(true)}
          claimableEventCount={claimableEventCount}
        />
      ) : (
        <InstallPortal
          onLaunchGame={() => setView('lobby')}
          settings={settings}
          onChangeSettings={setSettings}
          onOpenWinterOps={() => setShowWinterOps(true)}
          claimableEventCount={claimableEventCount}
        />
      )}

      <WinterOpsEventPage
        open={showWinterOps}
        onClose={() => setShowWinterOps(false)}
        winterOpsState={winterOpsState}
        equippedSkins={equippedSkins}
        settings={settings}
        onChangeSettings={setSettings}
        onClaimLoginDay={handleClaimLoginDay}
        onClaimMission={handleClaimMission}
        onEquipSkin={handleEquipSkin}
        onEquipAvatar={(equippedAvatarId) =>
          setWinterOpsState((prev) => ({ ...prev, equippedAvatarId }))
        }
        onEquipBanner={(equippedBannerId) =>
          setWinterOpsState((prev) => ({ ...prev, equippedBannerId }))
        }
      />

      {showBleachersModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
          <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border-2 border-amber-400/50 bg-gradient-to-b from-[#181124] via-[#0b0f19] to-[#040812] p-6 text-center shadow-[0_0_60px_rgba(245,158,11,0.25)]">
            <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 font-mono-hud text-[11px] font-bold text-amber-300">
              STRIKE 1.6 MOBILE × BLEACHERS COLLAB
            </div>
            <h2 className="font-display text-2xl font-black text-white sm:text-3xl">
              MERRY CHRISTMAS PLEASE DON&apos;T CALL
            </h2>
            <p className="mt-1 text-xs text-sky-300">
              Official Soundtrack Collaboration · Winter Ops 2026 Edition
            </p>

            <div className="relative my-4 aspect-[3/4] max-h-72 w-full overflow-hidden rounded-2xl border-2 border-amber-400/50 bg-slate-950 shadow-2xl mx-auto flex items-center justify-center">
              <img
                src="/src/assets/images/bleachers_collab_poster_1796468456681.jpg"
                alt="Strike 1.6 Mobile x Bleachers Collaboration Poster"
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute bottom-2 left-2 right-2 rounded-xl bg-black/80 px-3 py-1.5 backdrop-blur-md flex items-center justify-between text-[11px] text-amber-300 font-bold border border-amber-400/40">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  MP3 Collab Resmi Diputar di Lobi
                </span>
                <span className="text-[10px] text-white/80">Bleachers</span>
              </div>
            </div>

            <audio
              id="bleachers-collab-audio"
              autoPlay
              loop
              src="/assets/audio/bleachers_collab.mp3"
              className="hidden"
            />

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-left text-xs leading-relaxed text-stone-300">
              <div className="flex items-center justify-between font-bold text-amber-400">
                <span>Pemberitahuan Update v1.2:</span>
                <span className="text-[11px] text-rose-300 font-semibold">Batas Event: 20 Des 2026</span>
              </div>
              <ul className="mt-1.5 list-disc pl-4 space-y-1 text-stone-300">
                <li>Lagu asli Bleachers diputar otomatis di lobi dan menu game.</li>
                <li>Poster eksklusif kolaborasi terpasang di dinding seluruh map.</li>
                <li>Pembaruan otomatis tanpa uninstall berkat debug keystore tetap.</li>
              </ul>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <a
                href="https://youtu.be/aBpYk9vuneE?si=1UldkLO0kguJokKZ"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-2xl border border-red-500/40 bg-red-600 py-3 font-display text-xs font-bold text-white shadow-lg transition hover:bg-red-500"
              >
                <span>Tonton Official Music Video di YouTube</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setShowBleachersModal(false);
                }}
                className="w-full rounded-2xl bg-[#facc15] py-3.5 font-display text-sm font-black text-slate-950 shadow-xl transition hover:bg-[#eab308] active:scale-98"
              >
                MULAI PERMAINAN SEKARANG
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
