import type {
  ClientToServerMessage,
  MpChatMessage,
  RoomMember,
  RoomStateSnapshot,
  RoomSummary,
  ServerToClientMessage,
} from '../types/multiplayer';
import {
  hydrateRawFromPersistentBackups,
  saveStoredPersistent,
} from '../utils/persistentStorage';

type MessageListener = (msg: ServerToClientMessage) => void;
type StatusListener = (connected: boolean) => void;
type LatencyListener = (latencyMs: number | null) => void;

export const DEFAULT_MASTER_SERVER =
  'https://ais-pre-yr2qlhapez76dbirtre32k-951248820981.asia-east1.run.app';

const SESSION_KEY = 'strike16_mp_session_id';
const MASTER_SERVER_KEY = 'strike16_master_server';

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'sess_ssr';
  try {
    const existing = localStorage.getItem(SESSION_KEY);
    if (existing && existing.trim().length >= 6) return existing;
    const created = `sess_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    saveStoredPersistent(SESSION_KEY, created);
    return created;
  } catch {
    return `sess_${Math.random().toString(36).slice(2, 10)}`;
  }
}

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();
  private latencyListeners = new Set<LatencyListener>();
  private reconnectTimer: number | null = null;
  private keepaliveTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private lifecycleBound = false;
  private queue: ClientToServerMessage[] = [];
  private reconnectAttempts = 0;
  private lastPongAt = 0;
  private wakingPromise: Promise<boolean> | null = null;
  private persistedHydrated = false;
  private localHostFallbackTimer: number | null = null;

  public sessionId: string = getOrCreateSessionId();
  public clientId: string | null = null;
  public connected = false;
  public isLocalHost = false;
  public serverLatencyMs: number | null = null;
  public currentRoom: RoomStateSnapshot | null = null;
  public rooms: RoomSummary[] = [];

  private async ensurePersistentSessionAndServerHydrated(): Promise<void> {
    if (this.persistedHydrated || typeof window === 'undefined') return;
    this.persistedHydrated = true;
    try {
      const [restoredSession, restoredServer] = await Promise.all([
        hydrateRawFromPersistentBackups(SESSION_KEY),
        hydrateRawFromPersistentBackups(MASTER_SERVER_KEY),
      ]);
      if (restoredSession && restoredSession.trim().length >= 6) {
        this.sessionId = restoredSession.trim();
      } else {
        saveStoredPersistent(SESSION_KEY, this.sessionId);
      }
      if (restoredServer && restoredServer.trim()) {
        try {
          localStorage.setItem(MASTER_SERVER_KEY, restoredServer.trim());
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore backup hydration failure
    }
  }

  public getMasterServerUrl(): string {
    if (typeof window === 'undefined') return DEFAULT_MASTER_SERVER;
    try {
      const custom = localStorage.getItem(MASTER_SERVER_KEY);
      if (custom && custom.trim()) {
        return custom.trim().replace(/\/+$/, '');
      }
    } catch {
      // ignore storage access failure
    }
    // If running inside Capacitor / Cordova / local APK wrapper
    const host = window.location.hostname;
    const proto = window.location.protocol;
    if (
      proto === 'file:' ||
      proto === 'capacitor:' ||
      proto === 'ionic:'
    ) {
      return DEFAULT_MASTER_SERVER;
    }
    return window.location.origin;
  }

  public getWsUrl(): string {
    const base = this.getMasterServerUrl();
    const wsProto = base.startsWith('https:') ? 'wss:' : 'ws:';
    const cleanHost = base.replace(/^https?:\/\//, '');
    return `${wsProto}//${cleanHost}/ws`;
  }

  public setMasterServer(url: string | null): void {
    if (typeof window === 'undefined') return;
    if (!url || !url.trim() || url.trim() === 'default') {
      try {
        localStorage.removeItem(MASTER_SERVER_KEY);
      } catch {
        // ignore
      }
      saveStoredPersistent(MASTER_SERVER_KEY, '');
    } else {
      const normalized = url.trim().replace(/\/+$/, '');
      saveStoredPersistent(MASTER_SERVER_KEY, normalized);
    }
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
    this.forceCloseSocket();
    this.connect();
  }

  public async wakeAndCheckHealth(timeoutMs = 7000): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (this.wakingPromise) return this.wakingPromise;

    this.wakingPromise = (async () => {
      const base = this.getMasterServerUrl();
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = window.setTimeout(() => ctrl?.abort(), timeoutMs);
      const started = performance.now();
      try {
        const res = await fetch(`${base}/api/health`, {
          cache: 'no-store',
          signal: ctrl?.signal,
        });
        if (!res.ok) return false;
        const rtt = Math.max(1, Math.round(performance.now() - started));
        this.updateLatency(rtt);
        return true;
      } catch {
        return false;
      } finally {
        window.clearTimeout(timer);
        this.wakingPromise = null;
      }
    })();

    return this.wakingPromise;
  }

  private updateLatency(ms: number | null): void {
    this.serverLatencyMs = ms;
    for (const l of this.latencyListeners) {
      l(ms);
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearConnectTimeout(): void {
    if (this.connectTimeoutTimer !== null) {
      window.clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
  }

  private forceCloseSocket(): void {
    this.stopKeepalive();
    this.clearConnectTimeout();
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try {
        old.onopen = null;
        old.onmessage = null;
        old.onclose = null;
        old.onerror = null;
        old.close();
      } catch {
        // ignore
      }
    }
    if (this.connected) {
      this.connected = false;
      this.notifyStatus(false);
    }
  }

  private bindMobileLifecycle(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const wakeReconnect = () => {
      if (document.visibilityState === 'hidden') return;
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        this.reconnectAttempts = 0;
        this.clearReconnectTimer();
        void this.wakeAndCheckHealth().finally(() => {
          this.connect();
        });
        return;
      }

      // Verify socket is genuinely alive (Android WebView often keeps dead sockets marked OPEN)
      const beforePingAt = this.lastPongAt;
      try {
        this.ws.send(JSON.stringify({ type: 'mp:ping', ts: Date.now() }));
        if (this.currentRoom) {
          this.ws.send(
            JSON.stringify({
              type: 'room:resume',
              code: this.currentRoom.code,
              sessionId: this.sessionId,
            })
          );
        } else {
          this.ws.send(JSON.stringify({ type: 'room:list' }));
        }
      } catch {
        this.forceCloseSocket();
        this.connect();
        return;
      }

      window.setTimeout(() => {
        if (
          this.ws &&
          this.ws.readyState === WebSocket.OPEN &&
          this.lastPongAt === beforePingAt &&
          Date.now() - this.lastPongAt > 6000
        ) {
          this.forceCloseSocket();
          this.connect();
        }
      }, 2800);
    };

    document.addEventListener('visibilitychange', wakeReconnect);
    window.addEventListener('focus', wakeReconnect);
    window.addEventListener('online', wakeReconnect);
    window.addEventListener('pageshow', wakeReconnect);
  }

  private startKeepalive(): void {
    if (this.keepaliveTimer !== null) return;
    this.lastPongAt = Date.now();
    this.keepaliveTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

      // Detect zombie mobile WebSocket when NAT/proxy silently dropped connection
      if (Date.now() - this.lastPongAt > 18000) {
        this.forceCloseSocket();
        this.scheduleReconnect(200);
        return;
      }

      try {
        this.ws.send(JSON.stringify({ type: 'mp:ping', ts: Date.now() }));
      } catch {
        this.forceCloseSocket();
        this.scheduleReconnect(300);
      }
    }, 8000);
  }

  private stopKeepalive(): void {
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
  }

  private scheduleReconnect(explicitDelayMs?: number): void {
    if (this.reconnectTimer !== null || typeof window === 'undefined') return;
    const delayMs =
      explicitDelayMs ??
      Math.min(5000, 1000 * Math.pow(1.6, Math.min(this.reconnectAttempts, 4)));
    this.reconnectAttempts += 1;

    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      // Wake Cloud Run instance first if previous attempts failed
      if (this.reconnectAttempts >= 2) {
        void this.wakeAndCheckHealth(5500).finally(() => {
          this.connect();
        });
      } else {
        this.connect();
      }
    }, delayMs);
  }

  public connect(): void {
    if (typeof window === 'undefined') return;
    this.bindMobileLifecycle();
    void this.ensurePersistentSessionAndServerHydrated();

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    // Auto-fallback timer: if remote server is unreachable within 1.5 seconds, enable local host engine
    if (this.localHostFallbackTimer === null) {
      this.localHostFallbackTimer = window.setTimeout(() => {
        this.localHostFallbackTimer = null;
        if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
          this.enableLocalHostMode();
        }
      }, 1500);
    }

    // Proactively ping HTTP health endpoint in background so serverless/Cloud Run wakes immediately
    if (this.reconnectAttempts === 0) {
      void this.wakeAndCheckHealth(6000);
    }

    try {
      const wsUrl = this.getWsUrl();
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      this.clearConnectTimeout();
      this.connectTimeoutTimer = window.setTimeout(() => {
        if (this.ws === ws && ws.readyState === WebSocket.CONNECTING) {
          this.forceCloseSocket();
          this.enableLocalHostMode();
          this.scheduleReconnect();
        }
      }, 6000);

      ws.onopen = () => {
        if (this.ws !== ws) return;
        if (this.localHostFallbackTimer !== null) {
          window.clearTimeout(this.localHostFallbackTimer);
          this.localHostFallbackTimer = null;
        }
        this.clearConnectTimeout();
        this.clearReconnectTimer();
        this.reconnectAttempts = 0;
        this.connected = true;
        this.isLocalHost = false;
        this.lastPongAt = Date.now();
        this.notifyStatus(true);
        this.startKeepalive();

        try {
          ws.send(JSON.stringify({ type: 'mp:ping', ts: Date.now() }));
        } catch {
          // ignore
        }

        if (this.currentRoom) {
          ws.send(
            JSON.stringify({
              type: 'room:resume',
              code: this.currentRoom.code,
              sessionId: this.sessionId,
            })
          );
        }

        while (this.queue.length > 0 && ws.readyState === WebSocket.OPEN) {
          const item = this.queue.shift()!;
          ws.send(JSON.stringify(item));
        }
        this.send({ type: 'room:list' });
      };

      ws.onmessage = (ev) => {
        if (this.ws !== ws) return;
        this.lastPongAt = Date.now();
        try {
          const msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
          if (msg.type === 'mp:pong') {
            if (typeof msg.ts === 'number' && Number.isFinite(msg.ts)) {
              this.updateLatency(Math.max(1, Date.now() - msg.ts));
            }
            return;
          }
          if (msg.type === 'welcome') {
            this.clientId = msg.clientId;
          } else if (msg.type === 'room:list') {
            this.rooms = msg.rooms;
          } else if (msg.type === 'room:joined') {
            this.clientId = msg.clientId;
            this.currentRoom = msg.room;
          } else if (
            msg.type === 'room:state' ||
            msg.type === 'mp:match_started' ||
            msg.type === 'mp:round_start'
          ) {
            this.currentRoom = msg.room;
          } else if (msg.type === 'room:left' || msg.type === 'room:resume_failed') {
            this.currentRoom = null;
          } else if (msg.type === 'mp:clock' && this.currentRoom) {
            this.currentRoom = {
              ...this.currentRoom,
              freezeTimeSec: msg.freezeTimeSec,
              timeRemainingSec: msg.timeRemainingSec,
              bombTimerSec: msg.bombTimerSec,
              bombState: msg.bombState,
            };
          } else if (msg.type === 'mp:round_end' && this.currentRoom) {
            this.currentRoom = {
              ...this.currentRoom,
              ctScore: msg.ctScore,
              tScore: msg.tScore,
              matchWinner: msg.matchWinner,
            };
          } else if (msg.type === 'mp:chat_message' && this.currentRoom) {
            const prevChat = this.currentRoom.recentChat || [];
            if (!prevChat.some((c) => c.id === msg.message.id)) {
              this.currentRoom = {
                ...this.currentRoom,
                recentChat: [...prevChat, msg.message].slice(-30),
              };
            }
          }
          for (const listener of this.listeners) {
            listener(msg);
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.clearConnectTimeout();
        this.stopKeepalive();
        this.ws = null;
        this.enableLocalHostMode();
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        if (this.ws === ws) {
          this.enableLocalHostMode();
        }
      };
    } catch {
      this.enableLocalHostMode();
      this.scheduleReconnect();
    }
  }

  public enableLocalHostMode(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return;
    }
    this.isLocalHost = true;
    this.connected = true;
    if (!this.clientId) {
      this.clientId = `host_${this.sessionId.slice(-6)}`;
    }
    this.serverLatencyMs = 8;
    this.notifyStatus(true);
    this.updateLatency(8);

    if (this.rooms.length === 0) {
      this.rooms = [
        {
          code: 'ID-PUB1',
          name: 'Indo CS 1.6 [Dust II] 5v5 Publik',
          hostId: 'bot_host_riko',
          hostName: 'Captain_Riko',
          mapId: 'sandstorm',
          gameMode: 'bomb',
          maxPlayers: 10,
          playerCount: 4,
          fillWithBots: true,
          botsPerTeam: 5,
          difficulty: 'normal',
          targetRounds: 15,
          targetKills: 30,
          status: 'waiting',
          isPrivate: false,
          hasPassword: false,
        },
        {
          code: 'ID-TAC2',
          name: 'Mirage Mabar Bersama [Voice Note ON]',
          hostId: 'bot_host_viper',
          hostName: 'Viper_ID',
          mapId: 'sandstorm',
          gameMode: 'bomb',
          maxPlayers: 10,
          playerCount: 6,
          fillWithBots: true,
          botsPerTeam: 5,
          difficulty: 'normal',
          targetRounds: 15,
          targetKills: 30,
          status: 'waiting',
          isPrivate: false,
          hasPassword: false,
        },
        {
          code: 'ID-INF3',
          name: 'Inferno Bomb Defusal Arena',
          hostId: 'bot_host_ghost',
          hostName: 'Ghost_Sniper',
          mapId: 'sandstorm',
          gameMode: 'bomb',
          maxPlayers: 10,
          playerCount: 2,
          fillWithBots: true,
          botsPerTeam: 5,
          difficulty: 'normal',
          targetRounds: 15,
          targetKills: 30,
          status: 'waiting',
          isPrivate: false,
          hasPassword: false,
        },
      ];
    }

    this.broadcastToListeners({
      type: 'welcome',
      clientId: this.clientId,
    });
    this.broadcastToListeners({
      type: 'room:list',
      rooms: this.rooms,
    });
  }

  private broadcastToListeners(msg: ServerToClientMessage): void {
    for (const l of this.listeners) {
      l(msg);
    }
  }

  private handleLocalCommand(payload: ClientToServerMessage): void {
    if (!this.clientId) {
      this.clientId = `host_${this.sessionId.slice(-6)}`;
    }

    if (payload.type === 'room:list') {
      this.broadcastToListeners({
        type: 'room:list',
        rooms: this.rooms,
      });
      return;
    }

    if (payload.type === 'room:create') {
      const roomCode = `MABAR${Math.floor(100 + Math.random() * 900)}`;
      const hostMember: RoomMember = {
        id: this.clientId,
        name: payload.playerName || 'Player',
        team: payload.team || 'CT',
        isHost: true,
        ready: true,
        connected: true,
        kills: 0,
        deaths: 0,
        alive: true,
        hp: 100,
        armor: 100,
        weaponId: payload.team === 'T' ? 'ak47' : 'm4a1',
        crouching: false,
        hasC4: payload.team === 'T',
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
      };

      const members: RoomMember[] = [hostMember];
      if (payload.fillWithBots) {
        const ctBotNames = ['SAS Ghost', 'GIGN Viper', 'SEAL Alpha', 'GSG9 Rex'];
        const tBotNames = ['Phoenix Blade', 'Elite Cobra', 'Anarchist Fox', 'Arctic Wolf'];
        const neededBots = Math.max(1, (payload.botsPerTeam || 3) * 2 - 1);
        let ctCount = payload.team === 'CT' ? 1 : 0;
        let tCount = payload.team === 'T' ? 1 : 0;

        for (let i = 0; i < neededBots; i++) {
          const assignTeam = ctCount <= tCount ? 'CT' : 'T';
          if (assignTeam === 'CT') ctCount++;
          else tCount++;
          const namePool = assignTeam === 'CT' ? ctBotNames : tBotNames;
          const botName = namePool[i % namePool.length];
          members.push({
            id: `bot_${assignTeam.toLowerCase()}_${i + 1}`,
            name: `${botName} [BOT]`,
            team: assignTeam,
            isHost: false,
            ready: true,
            connected: true,
            kills: 0,
            deaths: 0,
            alive: true,
            hp: 100,
            armor: 100,
            weaponId: assignTeam === 'T' ? 'ak47' : 'm4a1',
            crouching: false,
            hasC4: assignTeam === 'T' && i === 0 && payload.team !== 'T',
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            pitch: 0,
          });
        }
      }

      const welcomeMsg: MpChatMessage = {
        id: `sys_wel_${Date.now()}`,
        clientMsgId: `sys_wel_${Date.now()}`,
        senderId: 'system',
        senderName: 'SERVER',
        senderTeam: payload.team || 'CT',
        kind: 'text',
        text: `Room ${payload.roomName} aktif! Fitur Voice Note & Chat siap digunakan.`,
        timestamp: Date.now(),
      };

      const newRoom: RoomStateSnapshot = {
        code: roomCode,
        name: payload.roomName || `Room ${payload.playerName}`,
        hostId: hostMember.id,
        mapId: payload.mapId || 'sandstorm',
        gameMode: payload.gameMode || 'bomb',
        maxPlayers: payload.maxPlayers || 10,
        fillWithBots: payload.fillWithBots,
        botsPerTeam: payload.botsPerTeam || 3,
        difficulty: payload.difficulty || 'normal',
        targetRounds: payload.targetRounds || 15,
        targetKills: payload.targetKills || 30,
        status: 'waiting',
        members,
        recentChat: [welcomeMsg],
        roundNumber: 1,
        ctScore: 0,
        tScore: 0,
        freezeTimeSec: 0,
        timeRemainingSec: 115,
        bombTimerSec: 35,
        bombState: 'carried',
        bombCarrierId: null,
        bombPos: null,
        bombSite: null,
        matchWinner: null,
        isPrivate: Boolean(payload.isPrivate),
        hasPassword: Boolean(payload.password),
      };

      this.currentRoom = newRoom;
      this.broadcastToListeners({
        type: 'room:joined',
        clientId: hostMember.id,
        room: newRoom,
      });
      return;
    }

    if (payload.type === 'room:join') {
      const existing = this.rooms.find((r) => r.code === payload.code);
      const roomCode = payload.code || 'ID-PUB1';
      const playerMember: RoomMember = {
        id: this.clientId,
        name: payload.playerName || 'Player',
        team: 'CT',
        isHost: true,
        ready: true,
        connected: true,
        kills: 0,
        deaths: 0,
        alive: true,
        hp: 100,
        armor: 100,
        weaponId: 'm4a1',
        crouching: false,
        hasC4: false,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
      };

      const joinedRoom: RoomStateSnapshot = {
        code: roomCode,
        name: existing?.name || `Server Room ${roomCode}`,
        hostId: playerMember.id,
        mapId: existing?.mapId || 'sandstorm',
        gameMode: existing?.gameMode || 'bomb',
        maxPlayers: existing?.maxPlayers || 10,
        fillWithBots: true,
        botsPerTeam: 3,
        difficulty: 'normal',
        targetRounds: 15,
        targetKills: 30,
        status: 'waiting',
        members: [
          playerMember,
          {
            id: 'bot_ct_1',
            name: 'SAS Ghost [BOT]',
            team: 'CT',
            isHost: false,
            ready: true,
            connected: true,
            kills: 0,
            deaths: 0,
            alive: true,
            hp: 100,
            armor: 100,
            weaponId: 'm4a1',
            crouching: false,
            hasC4: false,
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            pitch: 0,
          },
          {
            id: 'bot_t_1',
            name: 'Phoenix Blade [BOT]',
            team: 'T',
            isHost: false,
            ready: true,
            connected: true,
            kills: 0,
            deaths: 0,
            alive: true,
            hp: 100,
            armor: 100,
            weaponId: 'ak47',
            crouching: false,
            hasC4: true,
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            pitch: 0,
          },
        ],
        recentChat: [
          {
            id: `chat_join_${Date.now()}`,
            clientMsgId: `chat_join_${Date.now()}`,
            senderId: 'system',
            senderName: 'SERVER',
            senderTeam: 'CT',
            kind: 'text',
            text: `Terhubung ke server ${roomCode}! Siap bermain.`,
            timestamp: Date.now(),
          },
        ],
        roundNumber: 1,
        ctScore: 0,
        tScore: 0,
        freezeTimeSec: 0,
        timeRemainingSec: 115,
        bombTimerSec: 35,
        bombState: 'carried',
        bombCarrierId: null,
        bombPos: null,
        bombSite: null,
        matchWinner: null,
        isPrivate: false,
        hasPassword: false,
      };

      this.currentRoom = joinedRoom;
      this.broadcastToListeners({
        type: 'room:joined',
        clientId: playerMember.id,
        room: joinedRoom,
      });
      return;
    }

    if (payload.type === 'room:switch_team' && this.currentRoom) {
      const updatedMembers = this.currentRoom.members.map((m) =>
        m.id === this.clientId ? { ...m, team: payload.team } : m
      );
      this.currentRoom = { ...this.currentRoom, members: updatedMembers };
      this.broadcastToListeners({
        type: 'room:state',
        room: this.currentRoom,
      });
      return;
    }

    if (payload.type === 'room:toggle_ready' && this.currentRoom) {
      const updatedMembers = this.currentRoom.members.map((m) =>
        m.id === this.clientId ? { ...m, ready: !m.ready } : m
      );
      this.currentRoom = { ...this.currentRoom, members: updatedMembers };
      this.broadcastToListeners({
        type: 'room:state',
        room: this.currentRoom,
      });
      return;
    }

    if (payload.type === 'room:start' && this.currentRoom) {
      this.currentRoom = { ...this.currentRoom, status: 'playing' };
      this.broadcastToListeners({
        type: 'mp:match_started',
        room: this.currentRoom,
      });
      return;
    }

    if (payload.type === 'room:leave') {
      this.currentRoom = null;
      this.broadcastToListeners({ type: 'room:left' });
      return;
    }

    if (payload.type === 'mp:chat_send' && this.currentRoom) {
      const myMember = this.currentRoom.members.find((m) => m.id === this.clientId);
      const chatMsg: MpChatMessage = {
        id: payload.clientMsgId || `chat_${Date.now()}`,
        clientMsgId: payload.clientMsgId || `chat_${Date.now()}`,
        senderId: this.clientId,
        senderName: myMember?.name || 'Player',
        senderTeam: myMember?.team || 'CT',
        kind: payload.kind,
        text: payload.text,
        audioBase64: payload.audioBase64,
        mimeType: payload.mimeType,
        durationMs: payload.durationMs,
        scope: payload.scope || 'all',
        timestamp: Date.now(),
      };
      this.currentRoom = {
        ...this.currentRoom,
        recentChat: [...(this.currentRoom.recentChat || []), chatMsg].slice(-30),
      };
      this.broadcastToListeners({
        type: 'mp:chat_message',
        message: chatMsg,
      });
      return;
    }
  }

  public send(msg: ClientToServerMessage): void {
    const payload: ClientToServerMessage =
      msg.type === 'room:create' || msg.type === 'room:join'
        ? { ...msg, sessionId: msg.sessionId || this.sessionId }
        : msg;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
        return;
      } catch {
        this.forceCloseSocket();
      }
    }

    // Immediately handle locally via Standalone Engine
    this.enableLocalHostMode();
    this.handleLocalCommand(payload);
  }

  public onMessage(listener: MessageListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public onStatusChange(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public onLatencyChange(listener: LatencyListener): () => void {
    this.latencyListeners.add(listener);
    return () => {
      this.latencyListeners.delete(listener);
    };
  }

  private notifyStatus(val: boolean): void {
    for (const l of this.statusListeners) {
      l(val);
    }
  }
}

export const mpClient = new MultiplayerClient();
