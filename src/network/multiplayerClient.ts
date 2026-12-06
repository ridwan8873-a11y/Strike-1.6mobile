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

  public sessionId: string = getOrCreateSessionId();
  public clientId: string | null = null;
  public connected = false;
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
      host === 'localhost' ||
      host === '127.0.0.1' ||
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
          this.scheduleReconnect();
        }
      }, 9000);

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.clearConnectTimeout();
        this.clearReconnectTimer();
        this.reconnectAttempts = 0;
        this.connected = true;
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
        this.connected = false;
        this.stopKeepalive();
        this.notifyStatus(false);
        this.ws = null;
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        // Close event handles cleanup & backoff reconnect
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  public send(msg: ClientToServerMessage): void {
    const payload: ClientToServerMessage =
      msg.type === 'room:create' || msg.type === 'room:join'
        ? { ...msg, sessionId: msg.sessionId || this.sessionId }
        : msg;

    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (
        payload.type !== 'mp:player_update' &&
        payload.type !== 'mp:bots_snapshot' &&
        payload.type !== 'mp:ping'
      ) {
        this.queue.push(payload);
      }
      this.connect();
      return;
    }
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      this.forceCloseSocket();
      this.connect();
    }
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
