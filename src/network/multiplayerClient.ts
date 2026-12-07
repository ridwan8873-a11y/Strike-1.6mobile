import type {
  ClientToServerMessage,
  RoomStateSnapshot,
  RoomSummary,
  ServerToClientMessage,
} from '../types/multiplayer';
import {
  hydrateRawFromPersistentBackups,
  saveStoredPersistent,
} from '../utils/persistentStorage';

export type ServerConnectionState = 'connecting' | 'online' | 'offline';

type MessageListener = (msg: ServerToClientMessage) => void;
type StatusListener = (connected: boolean) => void;
type ConnectionStateListener = (state: ServerConnectionState) => void;
type LatencyListener = (latencyMs: number | null) => void;

const ENV_MASTER_SERVER = (
  import.meta as unknown as { env?: Record<string, string | undefined> }
).env?.VITE_MASTER_SERVER?.trim();

export const DEFAULT_MASTER_SERVER = (
  ENV_MASTER_SERVER ||
  'https://ais-pre-yr2qlhapez76dbirtre32k-951248820981.asia-east1.run.app'
).replace(/\/+$/, '');

const SESSION_KEY = 'strike16_mp_session_id';
const MASTER_SERVER_KEY = 'strike16_master_server';

const EPHEMERAL_MESSAGE_TYPES = new Set<ClientToServerMessage['type']>([
  'mp:ping',
  'mp:player_update',
  'mp:fire',
  'mp:bots_snapshot',
  'mp:bot_fire',
]);

export function isNativeApkRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (
    window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }
  ).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  const proto = window.location.protocol;
  const host = window.location.hostname;
  const port = window.location.port;
  if (proto === 'file:' || proto === 'capacitor:' || proto === 'ionic:') return true;
  if ((host === 'localhost' || host === '127.0.0.1') && !port) return true;
  return false;
}

function normalizeServerUrl(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^wss?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
  }
  return `https://${trimmed}`;
}

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'sess_ssr';
  try {
    const existing = localStorage.getItem(SESSION_KEY);
    if (existing && existing.trim().length >= 6) return existing.trim();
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
  private stateListeners = new Set<ConnectionStateListener>();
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

  public sessionId: string = getOrCreateSessionId();
  public clientId: string | null = null;
  public connected = false;
  public connectionState: ServerConnectionState = 'connecting';
  public lastError: string | null = null;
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
        const cleaned = normalizeServerUrl(restoredServer);
        const isBrokenApkLocalhost =
          isNativeApkRuntime() &&
          cleaned !== null &&
          /^https?:\/\/(localhost|127\.0\.0\.1)$/i.test(cleaned);
        if (cleaned && !isBrokenApkLocalhost) {
          try {
            localStorage.setItem(MASTER_SERVER_KEY, cleaned);
          } catch {
            // ignore
          }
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
        const normalized = normalizeServerUrl(custom);
        if (normalized) {
          const isBrokenApkLocalhost =
            isNativeApkRuntime() &&
            /^https?:\/\/(localhost|127\.0\.0\.1)$/i.test(normalized);
          if (!isBrokenApkLocalhost) {
            return normalized;
          }
        }
      }
    } catch {
      // ignore storage access failure
    }
    if (isNativeApkRuntime()) {
      return DEFAULT_MASTER_SERVER;
    }
    return window.location.origin;
  }

  public getWsUrl(): string {
    const base = this.getMasterServerUrl();
    const wsProto = base.startsWith('https:') ? 'wss:' : 'ws:';
    const cleanHost = base.replace(/^https?:\/\//i, '');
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
      const normalized = normalizeServerUrl(url);
      if (normalized) {
        saveStoredPersistent(MASTER_SERVER_KEY, normalized);
      }
    }
    this.rooms = [];
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
    this.forceCloseSocket(false);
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
        const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
        if (!data?.ok) return false;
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

  public async fetchRooms(
    timeoutMs = 7000
  ): Promise<{ ok: boolean; rooms: RoomSummary[]; error?: string }> {
    if (typeof window === 'undefined') {
      return { ok: false, rooms: [], error: 'Tidak berjalan di browser.' };
    }
    const base = this.getMasterServerUrl();
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => ctrl?.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}/api/rooms`, {
        cache: 'no-store',
        signal: ctrl?.signal,
      });
      if (!res.ok) {
        return {
          ok: false,
          rooms: [],
          error: `Server merespons HTTP ${res.status} saat mengambil daftar room.`,
        };
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return {
          ok: false,
          rooms: [],
          error: 'Server tidak mengembalikan JSON (kemungkinan proxy/autentikasi memblokir akses).',
        };
      }
      const data = (await res.json()) as { rooms?: RoomSummary[] };
      const list = Array.isArray(data.rooms) ? data.rooms : [];
      this.rooms = list;
      return { ok: true, rooms: list };
    } catch {
      return {
        ok: false,
        rooms: [],
        error: 'SERVER OFFLINE: Gagal menghubungi endpoint /api/rooms.',
      };
    } finally {
      window.clearTimeout(timer);
    }
  }

  private updateLatency(ms: number | null): void {
    this.serverLatencyMs = ms;
    for (const l of this.latencyListeners) {
      l(ms);
    }
  }

  private setConnectionState(next: ServerConnectionState, errorText: string | null = null): void {
    this.connectionState = next;
    this.lastError = errorText;
    for (const l of this.stateListeners) {
      l(next);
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

  private rejectPendingRoomActions(reason: string): void {
    if (this.queue.length === 0) return;
    const hadCriticalAction = this.queue.some(
      (q) =>
        q.type === 'room:create' ||
        q.type === 'room:join' ||
        q.type === 'room:start' ||
        q.type === 'mp:chat_send'
    );
    this.queue = [];
    if (hadCriticalAction) {
      this.emitToListeners({ type: 'error', message: reason });
    }
  }

  private forceCloseSocket(markOffline = true): void {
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
    if (markOffline) {
      this.updateLatency(null);
      this.setConnectionState('offline', 'Koneksi server terputus.');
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
        this.forceCloseSocket(true);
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
          this.forceCloseSocket(true);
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

      if (Date.now() - this.lastPongAt > 20000) {
        this.forceCloseSocket(true);
        this.scheduleReconnect(300);
        return;
      }

      try {
        this.ws.send(JSON.stringify({ type: 'mp:ping', ts: Date.now() }));
      } catch {
        this.forceCloseSocket(true);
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
      Math.min(6000, 1200 * Math.pow(1.6, Math.min(this.reconnectAttempts, 4)));
    this.reconnectAttempts += 1;

    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.reconnectAttempts >= 2) {
        void this.wakeAndCheckHealth(5500).finally(() => {
          this.connect();
        });
      } else {
        this.connect();
      }
    }, delayMs);
  }

  public retryConnection(): void {
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
    this.forceCloseSocket(false);
    void this.wakeAndCheckHealth(5500).finally(() => {
      this.connect();
    });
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

    this.setConnectionState('connecting', null);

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
          this.forceCloseSocket(true);
          this.rejectPendingRoomActions(
            'SERVER OFFLINE: Waktu tunggu koneksi ke server habis. Periksa internet atau URL server.'
          );
          this.scheduleReconnect();
        }
      }, 8000);

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.clearConnectTimeout();
        this.clearReconnectTimer();
        this.reconnectAttempts = 0;
        this.connected = true;
        this.lastPongAt = Date.now();
        this.setConnectionState('online', null);
        this.notifyStatus(true);
        this.startKeepalive();

        try {
          ws.send(JSON.stringify({ type: 'mp:ping', ts: Date.now() }));
        } catch {
          // ignore
        }

        if (this.currentRoom) {
          try {
            ws.send(
              JSON.stringify({
                type: 'room:resume',
                code: this.currentRoom.code,
                sessionId: this.sessionId,
              })
            );
          } catch {
            // ignore
          }
        }

        const pending = this.queue.splice(0, this.queue.length);
        for (const item of pending) {
          if (ws.readyState !== WebSocket.OPEN) break;
          try {
            ws.send(JSON.stringify(item));
          } catch {
            // ignore
          }
        }

        if (!this.currentRoom && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'room:list' }));
          } catch {
            // ignore
          }
        }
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
          this.emitToListeners(msg);
        } catch {
          // Ignore malformed packet
        }
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.clearConnectTimeout();
        this.stopKeepalive();
        this.ws = null;
        if (this.connected) {
          this.connected = false;
          this.notifyStatus(false);
        }
        this.updateLatency(null);
        this.setConnectionState('offline', 'SERVER OFFLINE: Tidak terhubung ke server.');
        this.rejectPendingRoomActions(
          'SERVER OFFLINE: Server multiplayer tidak terjangkau. Periksa koneksi internet atau URL server.'
        );
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        if (this.ws === ws) {
          this.lastError = 'Gagal membuat koneksi WebSocket ke server.';
        }
      };
    } catch {
      this.ws = null;
      this.connected = false;
      this.updateLatency(null);
      this.setConnectionState('offline', 'SERVER OFFLINE: Gagal menginisialisasi koneksi.');
      this.notifyStatus(false);
      this.rejectPendingRoomActions('SERVER OFFLINE: Tidak dapat terhubung ke server.');
      this.scheduleReconnect();
    }
  }

  private emitToListeners(msg: ServerToClientMessage): void {
    for (const l of this.listeners) {
      l(msg);
    }
  }

  public send(msg: ClientToServerMessage): boolean {
    const payload: ClientToServerMessage =
      msg.type === 'room:create' || msg.type === 'room:join'
        ? { ...msg, sessionId: msg.sessionId || this.sessionId }
        : msg;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
        return true;
      } catch {
        this.forceCloseSocket(true);
      }
    }

    // Never queue ephemeral tick packets while disconnected
    if (EPHEMERAL_MESSAGE_TYPES.has(payload.type)) {
      return false;
    }

    // Replace duplicate pending room:create / room:join / room:list entries
    if (
      payload.type === 'room:create' ||
      payload.type === 'room:join' ||
      payload.type === 'room:list'
    ) {
      this.queue = this.queue.filter((q) => q.type !== payload.type);
    }

    if (this.queue.length < 32) {
      this.queue.push(payload);
    }

    if (!this.ws || this.ws.readyState !== WebSocket.CONNECTING) {
      this.reconnectAttempts = 0;
      this.clearReconnectTimer();
      this.connect();
    }
    return true;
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

  public onConnectionStateChange(listener: ConnectionStateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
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
