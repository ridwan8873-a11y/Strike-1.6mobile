import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { GameCanvas } from './components/GameCanvas';
import { InstallPortal } from './components/InstallPortal';
import { LobbyScreen } from './components/LobbyScreen';
import {
  CONTROL_LAYOUT_PRESETS,
  DEFAULT_MATCH_CONFIG,
  DEFAULT_SETTINGS,
  DEFAULT_SKINS,
  resolveMapId,
  rollDustLineTimeOfDayMapId,
} from './data/gameData';
import {
  DEFAULT_WINTER_OPS_STATE,
  loadWinterOpsState,
  saveWinterOpsState,
  WINTER_DAILY_MISSIONS,
  WINTER_LOGIN_REWARDS,
  WINTER_OPS_STORAGE_KEY,
} from './data/winterOpsData';
import { mpClient } from './network/multiplayerClient';
import type {
  EquippedSkins,
  GameSettings,
  MatchConfig,
  WeaponId,
  WinterOpsProgressState,
} from './types/game';
import type { RoomStateSnapshot } from './types/multiplayer';
import {
  CAREER_PROGRESS_KEY,
  DEFAULT_CAREER_PROGRESS,
  hydrateObjectFromPersistentBackups,
  loadStoredSync,
  recordCareerProgressDelta,
  saveStoredPersistent,
} from './utils/persistentStorage';

type AppView = 'portal' | 'lobby' | 'game';

function normalizeSettings(raw: GameSettings): GameSettings {
  const baseLayout = raw.controlLayout?.elements
    ? {
        preset: raw.controlLayout.preset || '2finger',
        elements: {
          ...CONTROL_LAYOUT_PRESETS['2finger'].elements,
          ...raw.controlLayout.elements,
        },
      }
    : CONTROL_LAYOUT_PRESETS['2finger'];

  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    snowEnabled: raw.snowEnabled ?? false,
    christmasMusicEnabled: raw.christmasMusicEnabled ?? false,
    lobbyMusicEnabled: raw.lobbyMusicEnabled ?? true,
    graphicsQuality: raw.graphicsQuality || 'auto',
    controlLayout: baseLayout,
  };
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
    const stored = loadStoredSync('strike16_match', DEFAULT_MATCH_CONFIG);
    return { ...stored, mapId: resolveMapId(stored.mapId) };
  });
  const [equippedSkins, setEquippedSkins] = useState<EquippedSkins>(() => {
    const loaded = loadStoredSync('strike16_skins', DEFAULT_SKINS);
    try {
      if (typeof window !== 'undefined') {
        let next = loaded;
        if (!window.localStorage.getItem('strike16_m4_cs16_default_v1')) {
          window.localStorage.setItem('strike16_m4_cs16_default_v1', '1');
          next = { ...next, m4a1: 'm4_classic' };
        }
        if (!window.localStorage.getItem('strike16_ak47_cs16_default_v1')) {
          window.localStorage.setItem('strike16_ak47_cs16_default_v1', '1');
          next = { ...next, ak47: 'ak_classic' };
        }
        return next;
      }
    } catch {
      // Ignore storage access errors
    }
    return loaded;
  });
  const [settings, setSettings] = useState<GameSettings>(() =>
    normalizeSettings(loadStoredSync('strike16_settings', DEFAULT_SETTINGS))
  );

  const [winterOpsState, setWinterOpsState] = useState<WinterOpsProgressState>(() =>
    loadWinterOpsState()
  );

  const userEditedRef = useRef({ match: false, skins: false, settings: false, progress: false });

  const [activeMpRoom, setActiveMpRoom] = useState<RoomStateSnapshot | null>(null);
  const [playingMpRoom, setPlayingMpRoom] = useState<RoomStateSnapshot | null>(null);
  const [singlePlayerMapId, setSinglePlayerMapId] = useState<'dust_line' | 'dust_line_night'>('dust_line');

  useEffect(() => {
    let active = true;
    (async () => {
      const [mRes, sRes, stRes, wRes] = await Promise.all([
        hydrateObjectFromPersistentBackups('strike16_match', DEFAULT_MATCH_CONFIG),
        hydrateObjectFromPersistentBackups('strike16_skins', DEFAULT_SKINS),
        hydrateObjectFromPersistentBackups('strike16_settings', DEFAULT_SETTINGS),
        hydrateObjectFromPersistentBackups(WINTER_OPS_STORAGE_KEY, DEFAULT_WINTER_OPS_STATE),
      ]);
      await hydrateObjectFromPersistentBackups(CAREER_PROGRESS_KEY, DEFAULT_CAREER_PROGRESS);
      if (!active) return;

      if (mRes.restored && !userEditedRef.current.match) {
        setMatchConfig({ ...mRes.value, mapId: resolveMapId(mRes.value.mapId) });
      }
      if (sRes.restored && !userEditedRef.current.skins) {
        let migrated = sRes.value;
        if (typeof window !== 'undefined') {
          if (!window.localStorage.getItem('strike16_m4_cs16_hydrated_v1')) {
            migrated = { ...migrated, m4a1: 'm4_classic' };
          }
          if (!window.localStorage.getItem('strike16_ak47_cs16_hydrated_v1')) {
            migrated = { ...migrated, ak47: 'ak_classic' };
          }
          try {
            window.localStorage.setItem('strike16_m4_cs16_hydrated_v1', '1');
            window.localStorage.setItem('strike16_ak47_cs16_hydrated_v1', '1');
          } catch {
            // Ignore storage access errors
          }
        }
        setEquippedSkins(migrated);
      }
      if (stRes.restored && !userEditedRef.current.settings) {
        setSettings(normalizeSettings(stRes.value));
      }
      if (wRes.restored && !userEditedRef.current.progress) {
        setWinterOpsState(loadWinterOpsState());
      }
    })();

    return () => {
      active = false;
    };
  }, []);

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
    saveStoredPersistent('strike16_match', matchConfig);
  }, [matchConfig]);

  useEffect(() => {
    saveStoredPersistent('strike16_skins', equippedSkins);
  }, [equippedSkins]);

  useEffect(() => {
    saveStoredPersistent('strike16_settings', settings);
  }, [settings]);

  useEffect(() => {
    saveWinterOpsState(winterOpsState);
  }, [winterOpsState]);

  useEffect(() => {
    soundEngine.setVolume(settings.volume);
    soundEngine.setChristmasMusicEnabled(false);
    soundEngine.stopChristmasMusic();
    soundEngine.setLobbyMusicEnabled(settings.lobbyMusicEnabled !== false);
  }, [settings.volume, settings.lobbyMusicEnabled]);

  useEffect(() => {
    if (view === 'lobby') {
      soundEngine.startLobbyMusic();
    } else {
      soundEngine.stopLobbyMusic();
    }
    return () => {
      soundEngine.stopLobbyMusic();
    };
  }, [view]);

  const updateMatchConfig = useCallback((next: MatchConfig) => {
    userEditedRef.current.match = true;
    setMatchConfig(next);
  }, []);

  const updateSettings = useCallback((next: GameSettings) => {
    userEditedRef.current.settings = true;
    setSettings(next);
  }, []);

  const handleEquipSkin = (weaponId: WeaponId, skinId: string) => {
    userEditedRef.current.skins = true;
    setEquippedSkins((prev) => ({ ...prev, [weaponId]: skinId }));
  };

  const handleWinterOpsProgress = useCallback(
    (delta: {
      kills?: number;
      deaths?: number;
      headshots?: number;
      c4Actions?: number;
      matchesWon?: number;
      mapsPlayed?: number;
    }) => {
      userEditedRef.current.progress = true;
      recordCareerProgressDelta({
        totalKills: delta.kills || 0,
        totalDeaths: delta.deaths || 0,
        totalHeadshots: delta.headshots || 0,
        c4Plants: delta.c4Actions || 0,
        matchesWon: delta.matchesWon || 0,
        matchesPlayed: delta.mapsPlayed || 0,
        lastPlayedMap: matchConfig.mapId,
      });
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
    [matchConfig.mapId]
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
      : {
          ...matchConfig,
          mapId: singlePlayerMapId,
        };

    return (
      <GameCanvas
        matchConfig={effectiveConfig}
        multiplayerRoom={playingMpRoom}
        initialSpectatorMode={startInSpectator}
        equippedSkins={equippedSkins}
        equippedAvatarId={winterOpsState.equippedAvatarId}
        settings={settings}
        onChangeSettings={updateSettings}
        onWinterOpsProgress={handleWinterOpsProgress}
        onRestartSinglePlayer={() => {
          const nextRolled = rollDustLineTimeOfDayMapId();
          if (nextRolled !== singlePlayerMapId) {
            setSinglePlayerMapId(nextRolled);
            return true;
          }
          return false;
        }}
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
          onChangeMatchConfig={updateMatchConfig}
          equippedSkins={equippedSkins}
          onEquipSkin={handleEquipSkin}
          settings={settings}
          onChangeSettings={updateSettings}
          onStartMatch={(spectator) => {
            setSinglePlayerMapId(rollDustLineTimeOfDayMapId());
            setStartInSpectator(Boolean(spectator));
            setPlayingMpRoom(null);
            setView('game');
          }}
          onBackToPortal={() => setView('portal')}
          activeMpRoom={activeMpRoom}
          inviteRoomCode={inviteRoomCode}
          onStartMultiplayerMatch={handleStartMultiplayerMatch}
          winterOpsState={winterOpsState}
          onUpdateWinterOps={(next) => {
            userEditedRef.current.progress = true;
            setWinterOpsState(next);
          }}
          onOpenWinterOps={() => {}}
          claimableEventCount={claimableEventCount}
        />
      ) : (
        <InstallPortal
          onLaunchGame={() => setView('lobby')}
          settings={settings}
          onChangeSettings={updateSettings}
          onOpenWinterOps={() => {}}
          claimableEventCount={claimableEventCount}
        />
      )}
    </>
  );
}
