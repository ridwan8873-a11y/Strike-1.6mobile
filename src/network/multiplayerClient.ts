import type {
  ClientToServerMessage,
  RoomStateSnapshot,
  RoomSummary,
  ServerToClientMessage,
} from '../types/multiplayer';

type MessageListener = (msg: ServerToClientMessage) => void;
type StatusListener = (connected: boolean) => void;

export const DEFAULT_MASTER_SERVER =
  'https://ais-pre-yr2qlhapez76dbirtre32k-951248820981.asia-east1.run.app';

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'sess_ssr';
  try {
    const existing = localStorage.getItem('strike16_mp_session_id');
    if (existing && existing.trim().length >= 6) return existing;
    const created = `sess_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem('strike16_mp_session_id', created);
    return created;
  } catch {
    return `sess_${Math.random().toString(36).slice(2, 10)}`;
  }
}

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();
  private reconnectTimer: number | null = null;
  private keepaliveTimer: number | null = null;
  private lifecycleBound = false;
  private queue: ClientToServerMessage[] = [];

  public readonly sessionId: string = getOrCreateSessionId();
  public clientId: string | null = null;
  public connected = false;
  public currentRoom: RoomStateSnapshot | null = null;
  public rooms: RoomSummary[] = [];

  public getMasterServerUrl(): string {
    if (typeof window === 'undefined') return DEFAULT_MASTER_SERVER;
    const custom = localStorage.getItem('strike16_master_server');
    if (custom && custom.trim()) {
      return custom.trim().replace(/\/+$/, '');
    }
    // If running in APK wrapper (file:, capacitor:, localhost, 127.0.0.1)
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
      localStorage.removeItem('strike16_master_server');
    } else {
      localStorage.setItem('strike16_master_server', url.trim().replace(/\/+$/, ''));
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connect();
  }

  private bindMobileLifecycle(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const wakeReconnect = () => {
      if (document.visibilityState === 'visible') {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
          this.connect();
        } else {
          this.ws.send(JSON.stringify({ type: 'mp:ping' }));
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
        }
      }
    };

    document.addEventListener('visibilitychange', wakeReconnect);
    window.addEventListener('focus', wakeReconnect);
    window.addEventListener('online', wakeReconnect);
  }

  private startKeepalive(): void {
    if (this.keepaliveTimer !== null) return;
    this.keepaliveTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'mp:ping' }));
      }
    }, 15000);
  }

  private stopKeepalive(): void {
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
  }

  public connect(): void {
    if (typeof window === 'undefined') return;
    this.bindMobileLifecycle();

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    try {
      const wsUrl = this.getWsUrl();
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.notifyStatus(true);
        this.startKeepalive();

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
        try {
          const msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
          if (msg.type === 'mp:pong') {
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
          }
          for (const listener of this.listeners) {
            listener(msg);
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.stopKeepalive();
        this.notifyStatus(false);
        this.ws = null;
        if (this.reconnectTimer === null) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
          }, 1500);
        }
      };

      ws.onerror = () => {
        // Closed handler handles reconnect
      };
    } catch {
      // Ignore connection setup error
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
    this.ws.send(JSON.stringify(payload));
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

  private notifyStatus(val: boolean): void {
    for (const l of this.statusListeners) {
      l(val);
    }
  }
}

export const mpClient = new MultiplayerClient();
