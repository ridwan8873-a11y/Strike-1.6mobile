import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Filter,
  Globe,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  ShieldCheck,
  Terminal,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { playVoiceNoteAudio } from '../audio/voiceNote';
import { MAPS, resolveMapId } from '../data/gameData';
import { GAME_MODE_META } from '../data/lobbyMeta';
import {
  DEFAULT_MASTER_SERVER,
  isNativeApkRuntime,
  mpClient,
  type ServerConnectionState,
} from '../network/multiplayerClient';
import type { GameMode, MapId, MatchConfig, TeamId } from '../types/game';
import type { MpChatMessage, RoomStateSnapshot, RoomSummary } from '../types/multiplayer';
import { MultiplayerChatPanel } from './MultiplayerChatPanel';

interface MultiplayerRoomModalProps {
  open: boolean;
  initialRoomCode?: string | null;
  matchConfig: MatchConfig;
  activeRoom: RoomStateSnapshot | null;
  onChangePlayerName: (name: string) => void;
  onClose: () => void;
  onMatchStarted: (room: RoomStateSnapshot) => void;
}

type BrowserTab = 'internet' | 'private' | 'create';

function extractRoomCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/[?&]room=([a-zA-Z0-9_-]+)/i);
  if (match?.[1]) {
    return match[1].replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  }
  return trimmed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

export const MultiplayerRoomModal: React.FC<MultiplayerRoomModalProps> = ({
  open,
  initialRoomCode,
  matchConfig,
  activeRoom,
  onChangePlayerName,
  onClose,
  onMatchStarted,
}) => {
  const [activeTab, setActiveTab] = useState<BrowserTab>(() =>
    initialRoomCode ? 'private' : 'internet'
  );
  const [wsConnected, setWsConnected] = useState(mpClient.connected);
  const [connectionState, setConnectionState] = useState<ServerConnectionState>(
    mpClient.connectionState
  );
  const [serverLatencyMs, setServerLatencyMs] = useState<number | null>(mpClient.serverLatencyMs);
  const [rooms, setRooms] = useState<RoomSummary[]>(mpClient.rooms);
  const [selectedRoomCode, setSelectedRoomCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [isSubmittingJoin, setIsSubmittingJoin] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [chatMessages, setChatMessages] = useState<MpChatMessage[]>(() => activeRoom?.recentChat || []);
  const [autoPlayVoice, setAutoPlayVoice] = useState(true);
  const [showCustomServerBar, setShowCustomServerBar] = useState(false);
  const [customServerDraft, setCustomServerDraft] = useState(() => mpClient.getMasterServerUrl());

  const onMatchStartedRef = useRef(onMatchStarted);
  onMatchStartedRef.current = onMatchStarted;
  const autoPlayVoiceRef = useRef(autoPlayVoice);
  autoPlayVoiceRef.current = autoPlayVoice;
  const submitGuardTimerRef = useRef<number | null>(null);

  // Filter state
  const [filterMap, setFilterMap] = useState<string>('all');
  const [filterMode, setFilterMode] = useState<string>('all');
  const [filterNonFull, setFilterNonFull] = useState<boolean>(false);
  const [showFilterBar, setShowFilterBar] = useState<boolean>(false);

  // Password Prompt Modal state
  const [passwordPromptRoom, setPasswordPromptRoom] = useState<RoomSummary | null>(null);
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [showPasswordText, setShowPasswordText] = useState<boolean>(false);

  // Create form state
  const [roomName, setRoomName] = useState(() => `Room ${matchConfig.playerName}`);
  const [createMap, setCreateMap] = useState<MapId>(() => resolveMapId(matchConfig.mapId));
  const [createMode, setCreateMode] = useState<GameMode>(matchConfig.gameMode);
  const [createTeam, setCreateTeam] = useState<TeamId>(matchConfig.team);
  const [fillWithBots, setFillWithBots] = useState(true);
  const [botsPerTeam, setBotsPerTeam] = useState(matchConfig.botsPerTeam);
  const [isPrivateRoom, setIsPrivateRoom] = useState(false);
  const [createPassword, setCreatePassword] = useState('');

  // Join by code form state
  const [joinCode, setJoinCode] = useState(() =>
    initialRoomCode ? extractRoomCode(initialRoomCode) : ''
  );
  const [joinCodePassword, setJoinCodePassword] = useState('');

  const [masterServerTarget, setMasterServerTarget] = useState<string>(() => {
    if (typeof window === 'undefined') return 'shared';
    const isApk = isNativeApkRuntime();
    const saved = localStorage.getItem('strike16_master_server');
    if (!saved) return isApk ? 'shared' : 'origin';
    if (saved === DEFAULT_MASTER_SERVER) return 'shared';
    if (!isApk && saved === window.location.origin) return 'origin';
    return 'custom';
  });

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(extractRoomCode(initialRoomCode));
      setActiveTab('private');
    }
  }, [initialRoomCode]);

  const clearSubmitGuard = () => {
    if (submitGuardTimerRef.current !== null) {
      window.clearTimeout(submitGuardTimerRef.current);
      submitGuardTimerRef.current = null;
    }
  };

  const fetchRoomsHttp = async () => {
    const res = await mpClient.fetchRooms();
    if (res.ok) {
      setRooms(res.rooms);
    } else if (!mpClient.connected) {
      setRooms([]);
    }
  };

  useEffect(() => {
    if (activeRoom?.recentChat) {
      setChatMessages(activeRoom.recentChat);
    } else if (!activeRoom) {
      setChatMessages([]);
    }
  }, [activeRoom?.code]);

  useEffect(() => {
    if (!open) return;
    mpClient.connect();
    void mpClient.wakeAndCheckHealth();
    setWsConnected(mpClient.connected);
    setConnectionState(mpClient.connectionState);
    setServerLatencyMs(mpClient.serverLatencyMs);
    setRooms(mpClient.rooms);
    void fetchRoomsHttp();

    const pollId = window.setInterval(() => {
      if (!mpClient.currentRoom) {
        void fetchRoomsHttp();
        if (mpClient.connected) {
          mpClient.send({ type: 'room:list' });
        }
      }
    }, 3500);

    const offStatus = mpClient.onStatusChange((c) => {
      setWsConnected(c);
      if (!c) {
        setIsSubmittingCreate(false);
        setIsSubmittingJoin(false);
        clearSubmitGuard();
      }
    });

    const offConnState = mpClient.onConnectionStateChange((st) => {
      setConnectionState(st);
    });

    const offLatency = mpClient.onLatencyChange((ms) => {
      setServerLatencyMs(ms);
    });

    const offMsg = mpClient.onMessage((msg) => {
      if (msg.type === 'room:list') {
        setRooms(msg.rooms);
      } else if (msg.type === 'error') {
        clearSubmitGuard();
        setIsSubmittingCreate(false);
        setIsSubmittingJoin(false);
        setErrorMsg(msg.message);
      } else if (msg.type === 'room:joined') {
        clearSubmitGuard();
        setIsSubmittingCreate(false);
        setIsSubmittingJoin(false);
        setErrorMsg(null);
        setPasswordPromptRoom(null);
        setPasswordInput('');
        if (msg.room.recentChat) {
          setChatMessages(msg.room.recentChat);
        }
        if (msg.room.status === 'playing') {
          onMatchStartedRef.current(msg.room);
        }
      } else if (msg.type === 'room:left' || msg.type === 'room:resume_failed') {
        clearSubmitGuard();
        setIsSubmittingCreate(false);
        setIsSubmittingJoin(false);
        setChatMessages([]);
        if (msg.type === 'room:resume_failed') {
          setErrorMsg('Sesi room sebelumnya sudah berakhir. Silakan buat atau gabung room lagi.');
        }
      } else if (msg.type === 'mp:chat_message') {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === msg.message.id)) return prev;
          return [...prev, msg.message].slice(-40);
        });
        if (
          autoPlayVoiceRef.current &&
          msg.message.kind === 'voice' &&
          msg.message.audioBase64 &&
          msg.message.senderId !== mpClient.clientId
        ) {
          playVoiceNoteAudio(msg.message.id, msg.message.audioBase64, msg.message.mimeType, 0.85);
        }
      } else if (msg.type === 'mp:match_started') {
        onMatchStartedRef.current(msg.room);
      }
    });

    return () => {
      window.clearInterval(pollId);
      clearSubmitGuard();
      offStatus();
      offConnState();
      offLatency();
      offMsg();
    };
  }, [open]);

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (filterMap !== 'all' && r.mapId !== filterMap) return false;
      if (filterMode !== 'all' && r.gameMode !== filterMode) return false;
      if (filterNonFull && r.playerCount >= r.maxPlayers) return false;
      return true;
    });
  }, [rooms, filterMap, filterMode, filterNonFull]);

  if (!open) return null;

  const armSubmitTimeout = (kind: 'create' | 'join') => {
    clearSubmitGuard();
    submitGuardTimerRef.current = window.setTimeout(() => {
      if (kind === 'create') setIsSubmittingCreate(false);
      else setIsSubmittingJoin(false);
      setErrorMsg(
        'SERVER OFFLINE: Server tidak merespons tepat waktu. Periksa koneksi internet atau URL Server Anda.'
      );
    }, 9500);
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingCreate) return;
    soundEngine.playUiClick();
    setErrorMsg(null);
    setIsSubmittingCreate(true);
    armSubmitTimeout('create');

    const sent = mpClient.send({
      type: 'room:create',
      playerName: matchConfig.playerName.trim() || 'Player',
      roomName: roomName.trim() || `Room ${matchConfig.playerName}`,
      mapId: createMap,
      gameMode: createMode,
      team: createTeam,
      maxPlayers: 10,
      fillWithBots,
      botsPerTeam,
      difficulty: matchConfig.difficulty,
      targetRounds: matchConfig.targetRounds,
      targetKills: matchConfig.targetKills,
      isPrivate: isPrivateRoom,
      password: isPrivateRoom && createPassword.trim() ? createPassword.trim() : undefined,
    });
    if (!sent) {
      clearSubmitGuard();
      setIsSubmittingCreate(false);
      setErrorMsg('SERVER OFFLINE: Tidak dapat mengirim permintaan CREATE ROOM.');
    }
  };

  const executeJoinRoom = (targetCode: string, pass?: string) => {
    const clean = extractRoomCode(targetCode);
    if (!clean) {
      setErrorMsg('Masukkan kode room terlebih dahulu.');
      return;
    }
    if (isSubmittingJoin) return;
    soundEngine.playUiClick();
    setErrorMsg(null);
    setIsSubmittingJoin(true);
    armSubmitTimeout('join');
    const sent = mpClient.send({
      type: 'room:join',
      code: clean,
      playerName: matchConfig.playerName.trim() || 'Player',
      password: pass ? pass.trim() : undefined,
    });
    if (!sent) {
      clearSubmitGuard();
      setIsSubmittingJoin(false);
      setErrorMsg('SERVER OFFLINE: Tidak dapat bergabung ke room.');
    }
  };

  const handleSelectOrConnect = (room: RoomSummary) => {
    if (selectedRoomCode !== room.code) {
      soundEngine.playUiClick();
      setSelectedRoomCode(room.code);
      return;
    }
    // Double click / second click -> connect immediately
    handleConnectSelected(room);
  };

  const handleConnectSelected = (targetRoom?: RoomSummary | null) => {
    const room = targetRoom || rooms.find((r) => r.code === selectedRoomCode);
    if (!room) {
      setErrorMsg('Pilih server terlebih dahulu dari daftar.');
      return;
    }
    if (room.hasPassword) {
      soundEngine.playUiClick();
      setPasswordPromptRoom(room);
      setPasswordInput('');
      return;
    }
    executeJoinRoom(room.code);
  };

  const handleCopy = async (kind: 'code' | 'link', text: string) => {
    soundEngine.playUiClick();
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    }
  };

  const handleShareInvite = async (room: RoomStateSnapshot) => {
    soundEngine.playUiClick();
    const url = `${mpClient.getMasterServerUrl()}/?room=${room.code}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Strike 1.6 Mobile · Room ${room.code}`,
          text: `Gabung ke server "${room.name}"! Kode Server: ${room.code}${
            room.hasPassword ? ' (Dilindungi Password)' : ''
          }`,
          url,
        });
        return;
      } catch {
        // User cancelled or unsupported; fallback to copy
      }
    }
    handleCopy('link', url);
  };

  const isHost = activeRoom ? activeRoom.hostId === mpClient.clientId : false;
  const myMember = activeRoom?.members.find((m) => m.id === mpClient.clientId) || null;
  const ctMembers = activeRoom ? activeRoom.members.filter((m) => m.team === 'CT') : [];
  const tMembers = activeRoom ? activeRoom.members.filter((m) => m.team === 'T') : [];
  const selectedRoomObj = rooms.find((r) => r.code === selectedRoomCode) || null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 font-mono-hud text-xs">
      {/* Classic CS 1.6 VGUI Window Container */}
      <div className="flex h-full max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-lg rounded-b-md border-2 border-[#5a6750] bg-[#3c4436] text-[#c5ceba] shadow-[0_10px_35px_rgba(0,0,0,0.85)]">
        {/* Title Bar (CS 1.6 VGUI Greenish Beveled Bar) */}
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#2a3025] bg-gradient-to-r from-[#4d5745] via-[#454e3e] to-[#3a4234] px-2.5 select-none">
          <div className="flex items-center gap-2">
            {/* Steam / Valve Lambda Tactical Icon */}
            <div className="flex h-4 w-4 items-center justify-center rounded-sm bg-[#2c3326] text-[#eab308] border border-[#5d6854]">
              <span className="font-bold text-[10px] leading-none">λ</span>
            </div>
            <span className="font-display text-xs font-black tracking-wider text-[#e6ece0] drop-shadow-sm">
              {activeRoom
                ? `Strike 1.6 · Lobby Server [ ${activeRoom.name} ] (${activeRoom.code})`
                : 'Servers'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Master Server Target Switcher (Allows APK & Web to cross-play on the exact same server) */}
            <div className="flex items-center gap-1 rounded bg-[#252c20] border border-[#525f48] px-1.5 py-0.5 text-[10px]">
              <Globe className="h-3 w-3 text-sky-400 shrink-0" />
              <select
                value={masterServerTarget}
                onChange={(e) => {
                  const val = e.target.value;
                  setMasterServerTarget(val);
                  if (val === 'shared') {
                    setShowCustomServerBar(false);
                    mpClient.setMasterServer(DEFAULT_MASTER_SERVER);
                    void fetchRoomsHttp();
                  } else if (val === 'origin' && !isNativeApkRuntime()) {
                    setShowCustomServerBar(false);
                    mpClient.setMasterServer(window.location.origin);
                    void fetchRoomsHttp();
                  } else {
                    setCustomServerDraft(mpClient.getMasterServerUrl());
                    setShowCustomServerBar(true);
                  }
                  soundEngine.playUiClick();
                }}
                className="rounded bg-transparent text-[10px] font-bold text-amber-300 outline-none cursor-pointer max-w-[130px] sm:max-w-none"
              >
                <option value="shared" className="bg-[#1e2319] text-white">
                  Server Bersama (Default)
                </option>
                {!isNativeApkRuntime() && typeof window !== 'undefined' && (
                  <option value="origin" className="bg-[#1e2319] text-white">
                    Server Web Ini ({window.location.hostname.slice(0, 12)})
                  </option>
                )}
                <option value="custom" className="bg-[#1e2319] text-white">
                  Custom Server URL (VPS/LAN)...
                </option>
              </select>
            </div>

            <div
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-bold ${
                connectionState === 'online'
                  ? 'bg-[#213322]/90 border-emerald-500/50 text-emerald-300'
                  : connectionState === 'connecting'
                    ? 'bg-[#332e1e]/90 border-amber-500/50 text-amber-300'
                    : 'bg-[#3b1c1c]/90 border-red-500/60 text-red-300'
              }`}
            >
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  connectionState === 'online'
                    ? 'bg-emerald-400'
                    : connectionState === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-red-500'
                }`}
              />
              <span>
                {connectionState === 'online'
                  ? serverLatencyMs !== null
                    ? `ONLINE (${serverLatencyMs}ms)`
                    : 'ONLINE'
                  : connectionState === 'connecting'
                    ? 'MENGHUBUNGKAN...'
                    : 'SERVER OFFLINE'}
              </span>
              {connectionState === 'offline' && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setErrorMsg(null);
                    mpClient.retryConnection();
                    void fetchRoomsHttp();
                  }}
                  className="ml-1 rounded bg-red-500/30 px-1.5 py-0.2 text-[9px] text-white hover:bg-red-500/50"
                >
                  Coba Lagi
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              className="flex h-5 w-5 items-center justify-center rounded-sm border border-[#6b7960] bg-[#4a5542] text-[#e2ebd9] shadow-inner transition hover:bg-[#c53939] hover:border-[#e05555]"
              aria-label="Close"
            >
              <X className="h-3 w-3 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Custom Server URL Inline Bar (APK-safe without window.prompt) */}
        {showCustomServerBar && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (customServerDraft.trim()) {
                mpClient.setMasterServer(customServerDraft.trim());
                void fetchRoomsHttp();
              }
              setShowCustomServerBar(false);
            }}
            className="flex flex-wrap items-center gap-2 border-b border-[#4c5a42] bg-[#1e2419] px-3 py-2 text-[11px]"
          >
            <span className="font-bold text-amber-300">URL Server:</span>
            <input
              type="url"
              value={customServerDraft}
              onChange={(e) => setCustomServerDraft(e.target.value)}
              placeholder="https://... atau http://192.168.x.x:3000"
              className="min-w-[180px] flex-1 rounded border border-[#525f48] bg-[#10140d] px-2.5 py-1 text-xs text-white outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="rounded bg-amber-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-300"
            >
              Simpan & Sambungkan
            </button>
            <button
              type="button"
              onClick={() => setShowCustomServerBar(false)}
              className="rounded border border-white/15 px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10"
            >
              Tutup
            </button>
          </form>
        )}

        {/* Authentic Server Status Sub-Banner (Never fakes Online when offline) */}
        {!activeRoom && (
          <div
            className={`flex items-center justify-between border-b px-3 py-1 text-[10px] ${
              connectionState === 'offline'
                ? 'border-[#732a2a] bg-[#361616] text-red-200'
                : 'border-[#2b3324] bg-[#22281c] text-[#9eb08e]'
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full shrink-0 ${
                  connectionState === 'online'
                    ? 'bg-emerald-400'
                    : connectionState === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-red-500'
                }`}
              />
              <span className="truncate">
                {connectionState === 'online' ? (
                  <>
                    ONLINE MULTIPLAYER aktif ke <strong>{mpClient.getMasterServerUrl()}</strong>
                  </>
                ) : connectionState === 'connecting' ? (
                  <>Menghubungkan ke server multiplayer ({mpClient.getMasterServerUrl()})...</>
                ) : (
                  <>
                    <strong>SERVER OFFLINE</strong>: Server ({mpClient.getMasterServerUrl()}) tidak dapat
                    dihubungi. Ganti Custom Server URL (VPS/LAN) atau klik Coba Lagi.
                  </>
                )}
              </span>
            </div>
            <span className="text-amber-300 font-mono text-[9px] shrink-0 hidden sm:inline ml-2">
              {connectionState === 'online'
                ? serverLatencyMs !== null
                  ? `Terhubung · ${serverLatencyMs}ms`
                  : 'Terhubung'
                : connectionState === 'connecting'
                  ? 'Menyambungkan...'
                  : 'Offline'}
            </span>
          </div>
        )}

        {/* Error Notification Bar */}
        {errorMsg && (
          <div className="flex items-center justify-between border-b border-[#732a2a] bg-[#5a2121] px-3 py-1.5 text-[11px] font-bold text-[#ffd2d2]">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-[#ffd2d2] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Master Browser Tabs (Internet, Private / Kode, Buat Server) */}
        {!activeRoom ? (
          <div className="flex flex-1 flex-col overflow-hidden bg-[#2d3327]">
            {/* Tab Strip */}
            <div className="flex shrink-0 items-end gap-1 border-b border-[#21261d] bg-[#343b2e] px-2 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setActiveTab('internet');
                }}
                className={`flex items-center gap-1.5 rounded-t px-3.5 py-1.5 text-xs font-bold transition ${
                  activeTab === 'internet'
                    ? 'border-t-2 border-x-2 border-[#5a6750] bg-[#2d3327] text-[#f4f7f0] -mb-[1px]'
                    : 'border border-transparent bg-[#384131] text-[#9da88e] hover:bg-[#404a39] hover:text-[#e0e7da]'
                }`}
              >
                <span>Internet</span>
                <span className="rounded bg-[#22271e] px-1.5 py-0.2 text-[10px] text-[#b3c2a3]">
                  {rooms.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setActiveTab('private');
                }}
                className={`flex items-center gap-1.5 rounded-t px-3.5 py-1.5 text-xs font-bold transition ${
                  activeTab === 'private'
                    ? 'border-t-2 border-x-2 border-[#5a6750] bg-[#2d3327] text-[#f4f7f0] -mb-[1px]'
                    : 'border border-transparent bg-[#384131] text-[#9da88e] hover:bg-[#404a39] hover:text-[#e0e7da]'
                }`}
              >
                <Lock className="h-3 w-3 text-amber-400" />
                <span>Private (Pake Kode)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setActiveTab('create');
                }}
                className={`flex items-center gap-1.5 rounded-t px-3.5 py-1.5 text-xs font-bold transition ${
                  activeTab === 'create'
                    ? 'border-t-2 border-x-2 border-[#5a6750] bg-[#2d3327] text-[#f4f7f0] -mb-[1px]'
                    : 'border border-transparent bg-[#384131] text-[#9da88e] hover:bg-[#404a39] hover:text-[#e0e7da]'
                }`}
              >
                <Plus className="h-3.5 w-3.5 text-emerald-400" />
                <span>Buat Server</span>
              </button>

              {/* Player Nickname in top right of tab strip */}
              <div className="ml-auto hidden sm:flex items-center gap-2 pb-1 text-[11px]">
                <span className="text-[#8e9d80]">Player Name:</span>
                <input
                  type="text"
                  maxLength={16}
                  value={matchConfig.playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  className="w-32 rounded border border-[#525f48] bg-[#1d221a] px-2 py-0.5 text-xs font-bold text-amber-300 outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* TAB 1: INTERNET MASTER SERVER LIST */}
            {activeTab === 'internet' && (
              <div className="flex flex-1 flex-col overflow-hidden p-2">
                {/* Filter Sub-bar toggle */}
                {showFilterBar && (
                  <div className="mb-2 flex flex-wrap items-center gap-2 rounded border border-[#444e3b] bg-[#23281e] p-2 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#96a688]">Map:</span>
                      <select
                        value={filterMap}
                        onChange={(e) => setFilterMap(e.target.value)}
                        className="rounded border border-[#525f48] bg-[#1a1e16] px-2 py-0.5 text-xs text-white"
                      >
                        <option value="all">Semua Map</option>
                        {MAPS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[#96a688]">Mode:</span>
                      <select
                        value={filterMode}
                        onChange={(e) => setFilterMode(e.target.value)}
                        className="rounded border border-[#525f48] bg-[#1a1e16] px-2 py-0.5 text-xs text-white"
                      >
                        <option value="all">Semua Mode</option>
                        <option value="bomb">Bomb Defusal (C4)</option>
                        <option value="deathmatch">Team Deathmatch</option>
                        <option value="ctf">Capture the Flag</option>
                        <option value="domination">Sector Domination</option>
                      </select>
                    </div>

                    <label className="flex items-center gap-1.5 cursor-pointer text-[#96a688]">
                      <input
                        type="checkbox"
                        checked={filterNonFull}
                        onChange={(e) => setFilterNonFull(e.target.checked)}
                        className="accent-amber-400"
                      />
                      <span>Server Tidak Penuh</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setFilterMap('all');
                        setFilterMode('all');
                        setFilterNonFull(false);
                      }}
                      className="ml-auto rounded border border-[#525f48] bg-[#2f3629] px-2 py-0.5 text-[10px] text-[#c2d0b5] hover:bg-[#3c4634]"
                    >
                      Reset Filter
                    </button>
                  </div>
                )}

                {/* CS 1.6 Server Table */}
                <div className="flex-1 overflow-y-auto rounded border-2 border-[#1c2118] bg-[#171b13] shadow-inner">
                  <table className="w-full border-collapse text-left text-xs select-none">
                    <thead className="sticky top-0 z-10 border-b border-[#2a3023] bg-[#333a2d] text-[11px] font-bold text-[#adbda0]">
                      <tr>
                        <th className="w-7 px-1.5 py-1 text-center border-r border-[#2a3023]">
                          <Lock className="inline h-3 w-3" />
                        </th>
                        <th className="w-7 px-1.5 py-1 text-center border-r border-[#2a3023]">
                          <ShieldCheck className="inline h-3 w-3" />
                        </th>
                        <th className="w-18 px-2 py-1 border-r border-[#2a3023]">Players</th>
                        <th className="px-3 py-1 border-r border-[#2a3023]">
                          Servers ({filteredRooms.length})
                        </th>
                        <th className="w-28 px-2 py-1 border-r border-[#2a3023] hidden sm:table-cell">
                          Game
                        </th>
                        <th className="w-24 px-2 py-1 border-r border-[#2a3023]">Map</th>
                        <th className="w-16 px-2 py-1 text-right">Latency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRooms.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-[#7e8c72]">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Terminal className="h-8 w-8 text-[#536048]" />
                              <div className="font-bold text-[#b5c5a7]">
                                {connectionState === 'offline'
                                  ? 'SERVER OFFLINE — Tidak dapat memuat daftar room'
                                  : 'Tidak ada server publik yang sedang aktif'}
                              </div>
                              <div className="text-[11px] text-[#78876c] max-w-sm">
                                {connectionState === 'offline' ? (
                                  <>
                                    Periksa koneksi internet Anda atau atur Custom Server URL di
                                    bagian atas, lalu klik{' '}
                                    <span className="font-bold text-red-300">"Coba Lagi"</span>.
                                  </>
                                ) : (
                                  <>
                                    Klik tombol{' '}
                                    <span className="font-bold text-[#d2e2c2]">"Buat Server"</span>{' '}
                                    di atas untuk membuat room sendiri, atau buka tab{' '}
                                    <span className="font-bold text-[#d2e2c2]">"Private"</span> jika
                                    memiliki kode invite.
                                  </>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredRooms.map((r, idx) => {
                          const isSelected = selectedRoomCode === r.code;
                          const isFull = r.playerCount >= r.maxPlayers;
                          return (
                            <tr
                              key={r.code}
                              onClick={() => handleSelectOrConnect(r)}
                              onDoubleClick={() => handleConnectSelected(r)}
                              className={`cursor-pointer transition-colors border-b border-[#20251a] ${
                                isSelected
                                  ? 'bg-[#4f5c45] text-white font-bold'
                                  : idx % 2 === 0
                                  ? 'bg-[#181d14] text-[#cbd7be] hover:bg-[#252c20]'
                                  : 'bg-[#141811] text-[#cbd7be] hover:bg-[#252c20]'
                              }`}
                            >
                              {/* Password/Lock icon */}
                              <td className="px-1.5 py-1 text-center">
                                {r.isPrivate || r.hasPassword ? (
                                  <Lock className="inline h-3 w-3 text-amber-400" />
                                ) : (
                                  <Unlock className="inline h-3 w-3 opacity-25" />
                                )}
                              </td>

                              {/* VAC Shield icon */}
                              <td className="px-1.5 py-1 text-center text-sky-400">
                                <Shield className="inline h-3 w-3" />
                              </td>

                              {/* Players Count */}
                              <td
                                className={`px-2 py-1 font-bold ${
                                  isFull ? 'text-red-400' : 'text-emerald-400'
                                }`}
                              >
                                {r.playerCount} / {r.maxPlayers}
                              </td>

                              {/* Server Name */}
                              <td className="px-3 py-1">
                                <div className="flex items-center gap-1.5 truncate">
                                  <span className="truncate">{r.name}</span>
                                  {r.status === 'playing' && (
                                    <span className="shrink-0 rounded bg-emerald-500/20 px-1 text-[9px] font-bold text-emerald-300">
                                      IN MATCH
                                    </span>
                                  )}
                                  <span className="shrink-0 text-[10px] text-[#7a886f] font-mono">
                                    [{r.code}]
                                  </span>
                                </div>
                              </td>

                              {/* Game / Mode */}
                              <td className="px-2 py-1 text-[#9fb090] hidden sm:table-cell truncate">
                                {GAME_MODE_META[r.gameMode]?.label || 'Bomb Defusal'}
                              </td>

                              {/* Map */}
                              <td className="px-2 py-1 text-amber-300 font-semibold">
                                {r.mapId === 'dust_line_night'
                                  ? 'Dust Line (Malam)'
                                  : MAPS.find((m) => m.id === resolveMapId(r.mapId))?.name || r.mapId}
                              </td>

                              {/* Latency / Ping */}
                              <td className="px-2 py-1 text-right text-emerald-400 font-semibold">
                                {wsConnected && serverLatencyMs !== null
                                  ? `${serverLatencyMs} ms`
                                  : '--'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* CS 1.6 Bottom Action Bar */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#3c4436] pt-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowFilterBar((v) => !v)}
                      className={`flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-bold shadow-sm transition ${
                        showFilterBar
                          ? 'border-[#718063] bg-[#49543f] text-white'
                          : 'border-[#4e5b44] bg-[#333b2c] text-[#cbd8bf] hover:bg-[#3d4735]'
                      }`}
                    >
                      <Filter className="h-3 w-3" />
                      <span>{showFilterBar ? 'Tutup Filter' : 'Change filters'}</span>
                    </button>
                    <span className="hidden md:inline text-[11px] text-[#869677]">
                      Game: Counter-Strike 1.6;
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setActiveTab('create');
                      }}
                      className="rounded border border-[#4e5b44] bg-[#333b2c] px-3.5 py-1.5 text-xs font-bold text-[#cbd8bf] transition hover:bg-[#3d4735]"
                    >
                      Add a Server
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        mpClient.retryConnection();
                        void fetchRoomsHttp();
                      }}
                      className="flex items-center gap-1 rounded border border-[#4e5b44] bg-[#333b2c] px-3 py-1.5 text-xs font-bold text-[#cbd8bf] transition hover:bg-[#3d4735]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Refresh</span>
                    </button>

                    <button
                      type="button"
                      disabled={!selectedRoomCode || isSubmittingJoin}
                      onClick={() => handleConnectSelected()}
                      className="rounded border border-[#6b795e] bg-gradient-to-b from-[#eab308] to-[#ca8a04] px-5 py-1.5 text-xs font-black text-slate-950 shadow-md transition hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {isSubmittingJoin ? 'Menyambung...' : 'Connect'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: PRIVATE ROOM / JOIN BY CODE */}
            {activeTab === 'private' && (
              <div className="flex flex-1 flex-col items-center justify-center p-4">
                <div className="w-full max-w-md rounded-lg border-2 border-[#4f5c45] bg-[#22271d] p-5 shadow-xl">
                  <div className="mb-4 flex items-center gap-2 border-b border-[#363e2e] pb-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded bg-amber-500/20 text-amber-400">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-display text-sm font-extrabold text-[#edf3e7]">
                        GABUNG ROOM PRIVATE (PAKE KODE)
                      </h3>
                      <p className="text-[11px] text-[#8ea07f]">
                        Hanya pemain yang punya kode / password yang bisa masuk ke room ini.
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      executeJoinRoom(joinCode, joinCodePassword);
                    }}
                    className="flex flex-col gap-3"
                  >
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#a6b697]">
                        Kode Room atau Link Undangan:
                      </label>
                      <input
                        type="text"
                        value={joinCode}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.includes('room=')) {
                            setJoinCode(extractRoomCode(val));
                          } else {
                            setJoinCode(val.replace(/\s+/g, '').toUpperCase().slice(0, 10));
                          }
                        }}
                        placeholder="Contoh: S4K9M atau tempel link invite"
                        className="w-full rounded border border-[#525f48] bg-[#141810] px-3 py-2 text-sm font-bold tracking-widest text-amber-300 uppercase outline-none focus:border-amber-400"
                        autoFocus
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#a6b697]">
                        Password Room (Opsional / Jika Diatur Host):
                      </label>
                      <input
                        type="password"
                        value={joinCodePassword}
                        onChange={(e) => setJoinCodePassword(e.target.value)}
                        placeholder="Kosongkan jika room tidak pakai password"
                        className="w-full rounded border border-[#525f48] bg-[#141810] px-3 py-2 text-xs font-semibold text-white outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="mt-2 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setActiveTab('internet');
                        }}
                        className="rounded border border-[#525f48] bg-[#32392c] px-4 py-2 text-xs font-bold text-[#c1d0b5] hover:bg-[#3c4634]"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingJoin}
                        className="rounded border border-[#7a8a6c] bg-amber-400 px-6 py-2 font-display text-xs font-black text-slate-950 shadow transition hover:bg-amber-300 disabled:opacity-50"
                      >
                        {isSubmittingJoin ? 'BERGABUNG...' : 'GABUNG KE ROOM'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* TAB 3: CREATE SERVER / BUAT ROOM */}
            {activeTab === 'create' && (
              <div className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-6">
                <form
                  onSubmit={handleCreateRoom}
                  className="mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-lg border-2 border-[#4f5c45] bg-[#22271d] p-5 shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-[#363e2e] pb-3">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded bg-emerald-500/20 text-emerald-400">
                        <Plus className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="font-display text-sm font-extrabold text-[#edf3e7]">
                          BUAT SERVER BARU (HOST MATCH)
                        </h3>
                        <p className="text-[11px] text-[#8ea07f]">
                          Atur mode, map, bot AI, serta tingkat privasi room Anda.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Room Name */}
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#a6b697]">
                      Nama Server / Room:
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="Contoh: Server Sandstorm Pro [5v5]"
                      className="w-full rounded border border-[#525f48] bg-[#141810] px-3 py-2 text-xs font-bold text-white outline-none focus:border-amber-400"
                    />
                  </div>

                  {/* Privacy Toggle: Publik vs Private (agar orang lain gak bisa join sembarangan) */}
                  <div className="rounded-lg border border-[#48533e] bg-[#1a1f16] p-3.5">
                    <div className="mb-2 text-xs font-bold text-[#e1ebda]">
                      Tipe Akses Room (Privasi):
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setIsPrivateRoom(false)}
                        className={`flex items-center justify-center gap-2 rounded border p-2.5 text-xs font-bold transition ${
                          !isPrivateRoom
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                            : 'border-[#3d4634] bg-[#252b1f] text-[#8c9c7f]'
                        }`}
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        <div className="text-left">
                          <div>Publik (Terbuka)</div>
                          <div className="text-[10px] font-normal opacity-80">
                            Muncul di list server
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsPrivateRoom(true)}
                        className={`flex items-center justify-center gap-2 rounded border p-2.5 text-xs font-bold transition ${
                          isPrivateRoom
                            ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                            : 'border-[#3d4634] bg-[#252b1f] text-[#8c9c7f]'
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <div className="text-left">
                          <div>Private (Terkunci)</div>
                          <div className="text-[10px] font-normal opacity-80">
                            Hanya pake kode/pass
                          </div>
                        </div>
                      </button>
                    </div>

                    {isPrivateRoom && (
                      <div className="mt-3 rounded border border-amber-500/30 bg-[#292212] p-2.5 text-[11px]">
                        <label className="mb-1 block font-bold text-amber-300">
                          Password Room (Opsional):
                        </label>
                        <input
                          type="text"
                          maxLength={16}
                          value={createPassword}
                          onChange={(e) => setCreatePassword(e.target.value)}
                          placeholder="Beri password tambahan (mis. 1234)"
                          className="w-full rounded border border-amber-500/40 bg-[#151108] px-2.5 py-1.5 text-xs font-bold text-amber-200 outline-none focus:border-amber-400"
                        />
                        <p className="mt-1 text-[10px] text-amber-300/80">
                          Teman Anda hanya perlu memasukkan Kode Room atau Password ini agar orang
                          asing tidak bisa sembarangan masuk.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Map & Mode */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#a6b697]">Map:</label>
                      <select
                        value={createMap}
                        onChange={(e) => setCreateMap(e.target.value as MapId)}
                        className="w-full rounded border border-[#525f48] bg-[#141810] px-3 py-2 text-xs font-bold text-white outline-none focus:border-amber-400"
                      >
                        {MAPS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.title})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#a6b697]">Mode:</label>
                      <select
                        value={createMode}
                        onChange={(e) => setCreateMode(e.target.value as GameMode)}
                        className="w-full rounded border border-[#525f48] bg-[#141810] px-3 py-2 text-xs font-bold text-white outline-none focus:border-amber-400"
                      >
                        <option value="bomb">Bomb Defusal (C4)</option>
                        <option value="deathmatch">Team Deathmatch</option>
                        <option value="ctf">Capture the Flag</option>
                        <option value="domination">Sector Domination</option>
                      </select>
                    </div>
                  </div>

                  {/* Team choice & Bot fill */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#a6b697]">
                        Pilih Tim Awal:
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCreateTeam('CT')}
                          className={`rounded border py-2 text-xs font-bold transition ${
                            createTeam === 'CT'
                              ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                              : 'border-[#3e4735] bg-[#171b13] text-[#8e9e81]'
                          }`}
                        >
                          CT
                        </button>
                        <button
                          type="button"
                          onClick={() => setCreateTeam('T')}
                          className={`rounded border py-2 text-xs font-bold transition ${
                            createTeam === 'T'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                              : 'border-[#3e4735] bg-[#171b13] text-[#8e9e81]'
                          }`}
                        >
                          T
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#a6b697]">
                        Bot AI:
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setFillWithBots((v) => !v)}
                          className={`flex-1 rounded border py-2 text-xs font-bold transition ${
                            fillWithBots
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                              : 'border-[#3e4735] bg-[#171b13] text-[#8e9e81]'
                          }`}
                        >
                          {fillWithBots ? 'Bot Aktif' : 'PvP Murni'}
                        </button>
                        {fillWithBots && (
                          <select
                            value={botsPerTeam}
                            onChange={(e) => setBotsPerTeam(Number(e.target.value))}
                            className="rounded border border-[#525f48] bg-[#141810] px-2 py-2 text-xs font-bold text-amber-300"
                          >
                            {[2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>
                                {n}v{n}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#363e2e] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setActiveTab('internet');
                      }}
                      className="rounded border border-[#525f48] bg-[#32392c] px-4 py-2 text-xs font-bold text-[#c1d0b5] hover:bg-[#3c4634]"
                    >
                      Kembali ke List
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingCreate}
                      className="rounded border border-[#7a8a6c] bg-[#eab308] px-6 py-2 font-display text-xs font-black text-slate-950 shadow transition hover:bg-[#ca8a04] disabled:opacity-50"
                    >
                      {isSubmittingCreate ? 'MEMBUAT ROOM...' : 'BUAT DAN BUKA ROOM'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        ) : (
          /* ================= WAITING ROOM LOBBY ================= */
          <div className="flex flex-1 flex-col overflow-y-auto bg-[#262c20] p-3 sm:p-5">
            {/* Top Room Banner with Code, Copy, Share, and Privacy Indicator */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-[#4f5c45] bg-[#1c2118] p-3 shadow-md">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <div className="text-[10px] font-bold tracking-wider text-[#8e9d80] uppercase">
                    KODE SERVER
                  </div>
                  <div className="font-mono-hud text-xl font-black tracking-widest text-amber-400">
                    {activeRoom.code}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopy('code', activeRoom.code)}
                    className="flex items-center gap-1 rounded border border-[#525f48] bg-[#2d3427] px-2.5 py-1.5 text-xs font-bold text-[#d0dcbf] hover:bg-[#3c4534]"
                  >
                    {copiedType === 'code' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedType === 'code' ? 'Tersalin' : 'Salin Kode'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const url = `${mpClient.getMasterServerUrl()}/?room=${activeRoom.code}`;
                      handleCopy('link', url);
                    }}
                    className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/20 px-2.5 py-1.5 text-xs font-bold text-sky-300 hover:bg-sky-500/30"
                  >
                    {copiedType === 'link' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedType === 'link' ? 'Link Tersalin' : 'Salin Link'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleShareInvite(activeRoom)}
                    className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Bagikan</span>
                  </button>
                </div>

                {/* Privacy Badge */}
                <div
                  className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-bold ${
                    activeRoom.isPrivate || activeRoom.hasPassword
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                      : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {activeRoom.isPrivate || activeRoom.hasPassword ? (
                    <>
                      <Lock className="h-3 w-3" />
                      <span>ROOM PRIVATE (TERKUNCI)</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3 w-3" />
                      <span>ROOM PUBLIK</span>
                    </>
                  )}
                </div>
              </div>

              {/* Host Config Quick Toggles */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  disabled={!isHost}
                  value="dust_line"
                  onChange={(e) =>
                    mpClient.send({
                      type: 'room:update_config',
                      patch: { mapId: e.target.value as MapId },
                    })
                  }
                  className="rounded border border-[#525f48] bg-[#141810] px-2 py-1 text-xs font-bold text-white disabled:opacity-60"
                >
                  {MAPS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>

                <select
                  disabled={!isHost}
                  value={activeRoom.gameMode}
                  onChange={(e) =>
                    mpClient.send({
                      type: 'room:update_config',
                      patch: { gameMode: e.target.value as GameMode },
                    })
                  }
                  className="rounded border border-[#525f48] bg-[#141810] px-2 py-1 text-xs font-bold text-white disabled:opacity-60"
                >
                  <option value="bomb">Bomb Defusal</option>
                  <option value="deathmatch">Team Deathmatch</option>
                  <option value="ctf">Capture the Flag</option>
                  <option value="domination">Sector Domination</option>
                </select>

                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    mpClient.send({
                      type: 'room:update_config',
                      patch: { fillWithBots: !activeRoom.fillWithBots },
                    })
                  }
                  className={`rounded border px-2 py-1 text-xs font-bold disabled:opacity-60 ${
                    activeRoom.fillWithBots
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                      : 'border-[#525f48] bg-[#141810] text-[#8e9d80]'
                  }`}
                >
                  Bot AI: {activeRoom.fillWithBots ? `${activeRoom.botsPerTeam}v${activeRoom.botsPerTeam}` : 'Mati'}
                </button>
              </div>
            </div>

            {/* Team Roster Grid (CT vs Terrorist) */}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  ['CT', 'Counter-Terrorist (CT)', ctMembers, 'border-sky-500/40 text-sky-400'],
                  ['T', 'Terrorist (T)', tMembers, 'border-amber-500/40 text-amber-400'],
                ] as const
              ).map(([teamKey, title, members, styleCls]) => (
                <div
                  key={teamKey}
                  className={`flex flex-col gap-2 rounded-lg border-2 bg-[#1c2118] p-3 ${styleCls.split(' ')[0]}`}
                >
                  <div className="flex items-center justify-between border-b border-[#2d3527] pb-2">
                    <span className={`font-display text-xs font-extrabold ${styleCls.split(' ')[1]}`}>
                      {title} ({members.length})
                    </span>
                    {myMember?.team !== teamKey && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          mpClient.send({ type: 'room:switch_team', team: teamKey });
                        }}
                        className="rounded border border-[#525f48] bg-[#2e3728] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#3d4835]"
                      >
                        Pindah ke {teamKey}
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {members.map((m) => (
                      <div
                        key={m.id}
                        className={`flex items-center justify-between rounded border px-2.5 py-1.5 ${
                          m.id === mpClient.clientId
                            ? 'border-amber-400/60 bg-amber-500/10'
                            : 'border-[#363e2e] bg-[#131710]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {m.isHost && <Crown className="h-3 w-3 text-amber-400" />}
                          <span className="text-xs font-bold text-[#e1ebda]">
                            {m.name} {m.id === mpClient.clientId ? '(Anda)' : ''}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold ${
                            m.connected === false ? 'text-amber-300' : 'text-emerald-400'
                          }`}
                        >
                          {m.connected === false
                            ? 'DISCONNECTED'
                            : m.isHost
                            ? 'HOST'
                            : m.ready
                            ? 'READY'
                            : 'WAITING'}
                        </span>
                      </div>
                    ))}

                    {activeRoom.fillWithBots &&
                      Array.from({
                        length: Math.max(0, activeRoom.botsPerTeam - members.length),
                      }).map((_, bIdx) => (
                        <div
                          key={`bot_slot_${teamKey}_${bIdx}`}
                          className="flex items-center justify-between rounded border border-dashed border-[#363e2e] bg-[#12150f] px-2.5 py-1 text-[10px] text-[#76846c]"
                        >
                          <span>Bot AI ({teamKey})</span>
                          <span>Auto Fill</span>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Real-Time Chat & Voice Note Panel in Waiting Room */}
            <div className="mt-3">
              <MultiplayerChatPanel
                messages={chatMessages}
                myClientId={mpClient.clientId}
                senderName={matchConfig.playerName}
                senderTeam={activeRoom?.members?.find((p) => p.id === mpClient.clientId)?.team || 'CT'}
                onSendMessage={(m) => setChatMessages((prev) => [...prev, m])}
                autoPlayVoice={autoPlayVoice}
                onToggleAutoPlayVoice={() => setAutoPlayVoice((v) => !v)}
              />
            </div>

            {/* Bottom Actions Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#3c4436] pt-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  mpClient.send({ type: 'room:leave' });
                }}
                className="flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/20 px-4 py-2 text-xs font-bold text-red-300 hover:bg-red-500/30"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar Server</span>
              </button>

              <div className="flex items-center gap-2">
                {!isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      mpClient.send({ type: 'room:toggle_ready' });
                    }}
                    className="rounded border border-sky-400/50 bg-sky-500/20 px-4 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/30"
                  >
                    {myMember?.ready ? 'Batalkan Siap' : 'Tandai Siap'}
                  </button>
                )}

                {isHost ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      mpClient.send({ type: 'room:start' });
                    }}
                    className="flex items-center gap-2 rounded border border-[#859677] bg-[#eab308] px-6 py-2.5 font-display text-sm font-black text-slate-950 shadow-lg hover:bg-[#ca8a04]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>START MATCH</span>
                  </button>
                ) : (
                  <div className="rounded border border-[#525f48] bg-[#1b2016] px-4 py-2 text-xs font-bold text-[#b5c5a7]">
                    Menunggu Host memulai match...
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= PASSWORD PROMPT MODAL ================= */}
        {passwordPromptRoom && (
          <div className="pointer-events-auto fixed inset-0 z-60 flex items-center justify-center bg-black/85 p-3">
            <div className="w-full max-w-sm rounded-lg border-2 border-[#5a6750] bg-[#282f22] p-4 text-[#c5ceba] shadow-2xl">
              <div className="mb-3 flex items-center justify-between border-b border-[#3c4436] pb-2">
                <div className="flex items-center gap-2 font-display text-xs font-black text-white">
                  <KeyRound className="h-4 w-4 text-amber-400" />
                  <span>PASSWORD DIPERLUKAN</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPasswordPromptRoom(null)}
                  className="text-[#8e9d80] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <p className="mb-3 text-[11px] text-[#a4b595]">
                Server <strong className="text-white font-bold">{passwordPromptRoom.name}</strong>{' '}
                dilindungi password. Masukkan password untuk bergabung:
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  executeJoinRoom(passwordPromptRoom.code, passwordInput);
                }}
                className="flex flex-col gap-3"
              >
                <div className="relative">
                  <input
                    type={showPasswordText ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Masukkan password server..."
                    className="w-full rounded border border-[#525f48] bg-[#141810] px-3 py-2 pr-9 text-xs font-bold text-white outline-none focus:border-amber-400"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswordText((v) => !v)}
                    className="absolute right-2.5 top-2 text-[#7f9072] hover:text-white"
                  >
                    {showPasswordText ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPasswordPromptRoom(null)}
                    className="rounded border border-[#525f48] bg-[#333b2c] px-3.5 py-1.5 text-xs font-bold text-[#c1d0b5] hover:bg-[#3d4735]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="rounded border border-[#7a8a6c] bg-amber-400 px-5 py-1.5 font-display text-xs font-black text-slate-950 hover:bg-amber-300"
                  >
                    GABUNG
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
