import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { resolveMapId, rollDustLineTimeOfDayMapId, WEAPONS } from './src/data/gameData.ts';
import type { BombState, BotDifficulty, GameMode, MapId, TeamId, WeaponId } from './src/types/game.ts';
import type {
  ClientToServerMessage,
  MpChatMessage,
  RemoteBotState,
  RoomMember,
  RoomStateSnapshot,
  RoomStatus,
  RoomSummary,
  ServerToClientMessage,
} from './src/types/multiplayer.ts';

import fs from 'fs';

interface ClientConn {
  id: string;
  sessionId: string | null;
  ws: WebSocket;
  roomCode: string | null;
  playerName: string;
  isAlive: boolean;
  missedPings: number;
}

interface InternalMember extends RoomMember {
  sessionId: string;
  disconnectedAt: number | null;
  respawnTimer: number;
  lastFireAt: number;
}

interface InternalRoom {
  code: string;
  name: string;
  hostId: string;
  mapId: MapId;
  gameMode: GameMode;
  maxPlayers: number;
  fillWithBots: boolean;
  botsPerTeam: number;
  difficulty: BotDifficulty;
  targetRounds: number;
  targetKills: number;
  status: RoomStatus;
  members: InternalMember[];
  roundNumber: number;
  ctScore: number;
  tScore: number;
  freezeTimeSec: number;
  timeRemainingSec: number;
  roundEndDelay: number;
  bombState: BombState;
  bombSite: 'A' | 'B' | null;
  bombCarrierId: string | null;
  bombPos: { x: number; y: number; z: number } | null;
  bombTimerSec: number;
  matchWinner: TeamId | null;
  bots: RemoteBotState[];
  totalCTStart: number;
  totalTStart: number;
  lastClockPush: number;
  lastPruneAt: number;
  isPrivate: boolean;
  password: string | null;
  chatHistory: MpChatMessage[];
  seenChatIds: Set<string>;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const clients = new Map<string, ClientConn>();
const rooms = new Map<string, InternalRoom>();

function randomId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function generateRoomCode(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `R${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

function sanitizeName(raw: unknown, fallback: string): string {
  const s = String(raw ?? '').trim().slice(0, 18);
  return s.length > 0 ? s : fallback;
}

function normalizeRoomCode(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (!str) return '';
  const match = str.match(/[?&]room=([a-zA-Z0-9_-]+)/i);
  if (match?.[1]) {
    return match[1].replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  }
  return str.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

function logServer(level: 'INFO' | 'WARN' | 'ERROR', event: string, detail?: Record<string, unknown>): void {
  const ts = new Date().toISOString();
  const suffix = detail ? ` ${JSON.stringify(detail)}` : '';
  const line = `[${ts}] [${level}] [MP] ${event}${suffix}`;
  if (level === 'ERROR') {
    console.error(line);
  } else if (level === 'WARN') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function finiteOr(raw: unknown, fallback = 0, min = -10000, max = 10000): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function toSafeTuple3(raw: unknown): [number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 3) return null;
  const x = Number(raw[0]);
  const y = Number(raw[1]);
  const z = Number(raw[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  return [clamp(x, -2000, 2000), clamp(y, -500, 500), clamp(z, -2000, 2000)];
}

function isValidWeaponId(raw: unknown): raw is WeaponId {
  return typeof raw === 'string' && Object.prototype.hasOwnProperty.call(WEAPONS, raw);
}

function safeDifficulty(raw: unknown): BotDifficulty {
  return raw === 'easy' || raw === 'hard' ? raw : 'normal';
}

function safeGameMode(raw: unknown): GameMode {
  if (raw === 'deathmatch' || raw === 'ctf' || raw === 'domination') return raw;
  return 'bomb';
}

function safeWsSend(ws: WebSocket, payload: string): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  try {
    ws.send(payload);
    return true;
  } catch (err) {
    logServer('WARN', 'ws_send_failed', { error: err instanceof Error ? err.message : String(err) });
    return false;
  }
}

function sendMsg(ws: WebSocket, msg: ServerToClientMessage): void {
  safeWsSend(ws, JSON.stringify(msg));
}

function broadcastRoom(room: InternalRoom, msg: ServerToClientMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const m of room.members) {
    if (excludeId && m.id === excludeId) continue;
    const c = clients.get(m.id);
    if (c) {
      safeWsSend(c.ws, payload);
    }
  }
}

function toRoomSummary(r: InternalRoom): RoomSummary {
  const host = r.members.find((m) => m.id === r.hostId) || r.members[0];
  return {
    code: r.code,
    name: r.name,
    hostId: r.hostId,
    hostName: host?.name || 'Host',
    mapId: r.mapId,
    gameMode: r.gameMode,
    maxPlayers: r.maxPlayers,
    playerCount: r.members.length,
    fillWithBots: r.fillWithBots,
    botsPerTeam: r.botsPerTeam,
    difficulty: r.difficulty,
    targetRounds: r.targetRounds,
    targetKills: r.targetKills,
    status: r.status,
    isPrivate: r.isPrivate,
    hasPassword: Boolean(r.password),
  };
}

function getRoomSummaries(includePrivate = false): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const r of rooms.values()) {
    if (!includePrivate && r.isPrivate) continue;
    list.push(toRoomSummary(r));
  }
  return list;
}

function broadcastRoomList(): void {
  const msg: ServerToClientMessage = { type: 'room:list', rooms: getRoomSummaries(false) };
  const payload = JSON.stringify(msg);
  for (const c of clients.values()) {
    safeWsSend(c.ws, payload);
  }
}

function toRoomSnapshot(r: InternalRoom): RoomStateSnapshot {
  return {
    code: r.code,
    name: r.name,
    hostId: r.hostId,
    mapId: r.mapId,
    gameMode: r.gameMode,
    maxPlayers: r.maxPlayers,
    fillWithBots: r.fillWithBots,
    botsPerTeam: r.botsPerTeam,
    difficulty: r.difficulty,
    targetRounds: r.targetRounds,
    targetKills: r.targetKills,
    status: r.status,
    members: r.members.map(
      ({ respawnTimer: _rt, lastFireAt: _lf, sessionId: _sid, disconnectedAt: _da, ...member }) =>
        member
    ),
    roundNumber: r.roundNumber,
    ctScore: r.ctScore,
    tScore: r.tScore,
    freezeTimeSec: Math.ceil(r.freezeTimeSec),
    timeRemainingSec: Math.ceil(r.timeRemainingSec),
    bombState: r.bombState,
    bombSite: r.bombSite,
    bombCarrierId: r.bombCarrierId,
    bombPos: r.bombPos,
    bombTimerSec: Math.ceil(r.bombTimerSec),
    matchWinner: r.matchWinner,
    isPrivate: r.isPrivate,
    hasPassword: Boolean(r.password),
    recentChat: r.chatHistory.slice(-25),
  };
}

function assignRandomBombCarrier(room: InternalRoom): void {
  if (room.gameMode !== 'bomb') {
    room.bombCarrierId = null;
    for (const m of room.members) m.hasC4 = false;
    return;
  }

  const tHumans = room.members.filter((m) => m.team === 'T');
  const pool: string[] = tHumans.map((m) => m.id);

  if (room.fillWithBots) {
    const tBotCount = Math.max(0, room.botsPerTeam - tHumans.length);
    for (let i = 0; i < tBotCount; i++) {
      pool.push(`T_bot_${i}`);
    }
  }

  const chosen = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : null;
  room.bombCarrierId = chosen;
  for (const m of room.members) {
    m.hasC4 = m.id === chosen;
  }
}

function setupNewRound(room: InternalRoom, isMatchStart = false): void {
  if (isMatchStart) {
    room.ctScore = 0;
    room.tScore = 0;
    room.roundNumber = 1;
    room.mapId = rollDustLineTimeOfDayMapId();
    room.matchWinner = null;
    for (const m of room.members) {
      m.kills = 0;
      m.deaths = 0;
    }
  }

  room.freezeTimeSec = 8.0;
  room.timeRemainingSec = room.gameMode === 'bomb' ? 115 : 180;
  room.roundEndDelay = 0;
  room.bombState = 'carried';
  room.bombSite = null;
  room.bombPos = null;
  room.bombTimerSec = 35;

  const ctHumans = room.members.filter((m) => m.team === 'CT').length;
  const tHumans = room.members.filter((m) => m.team === 'T').length;
  const ctBots = room.fillWithBots ? Math.max(0, room.botsPerTeam - ctHumans) : 0;
  const tBots = room.fillWithBots ? Math.max(0, room.botsPerTeam - tHumans) : 0;
  room.totalCTStart = ctHumans + ctBots;
  room.totalTStart = tHumans + tBots;
  room.bots = [];

  for (const m of room.members) {
    m.alive = true;
    m.hp = 100;
    m.armor = 100;
    m.respawnTimer = 0;
    m.crouching = false;
    m.weaponId = m.team === 'T' ? 'ak47' : 'm4a1';
  }

  assignRandomBombCarrier(room);

  const tRoundSite: 'A' | 'B' = Math.random() < 0.55 ? 'A' : 'B';
  if (isMatchStart) {
    broadcastRoom(room, { type: 'mp:match_started', room: toRoomSnapshot(room) });
  } else {
    broadcastRoom(room, {
      type: 'mp:round_start',
      room: toRoomSnapshot(room),
      tRoundSite,
    });
  }
}

function endRoomRound(room: InternalRoom, winner: TeamId, reason: string): void {
  if (room.roundEndDelay > 0 || room.matchWinner) return;
  if (winner === 'CT') room.ctScore += 1;
  else room.tScore += 1;

  if (room.ctScore >= room.targetRounds) {
    room.matchWinner = 'CT';
  } else if (room.tScore >= room.targetRounds) {
    room.matchWinner = 'T';
  } else {
    room.roundEndDelay = 2.8;
  }

  broadcastRoom(room, {
    type: 'mp:round_end',
    winner,
    reason,
    ctScore: room.ctScore,
    tScore: room.tScore,
    matchWinner: room.matchWinner,
  });
}

function checkBombRoundElimination(room: InternalRoom): void {
  if (
    room.status !== 'playing' ||
    room.gameMode !== 'bomb' ||
    room.freezeTimeSec > 0 ||
    room.roundEndDelay > 0 ||
    room.matchWinner
  ) {
    return;
  }

  const aliveCTHumans = room.members.filter((m) => m.team === 'CT' && m.alive).length;
  const aliveTHumans = room.members.filter((m) => m.team === 'T' && m.alive).length;
  const aliveCTBots = room.fillWithBots
    ? room.bots.filter((b) => b.team === 'CT' && b.alive).length
    : 0;
  const aliveTBots = room.fillWithBots
    ? room.bots.filter((b) => b.team === 'T' && b.alive).length
    : 0;

  const aliveCT = aliveCTHumans + aliveCTBots;
  const aliveT = aliveTHumans + aliveTBots;

  if (room.totalCTStart > 0 && aliveCT === 0) {
    endRoomRound(room, 'T', 'Semua CT Tereliminasi');
  } else if (room.totalTStart > 0 && aliveT === 0 && room.bombState !== 'planted') {
    endRoomRound(room, 'CT', 'Semua Terrorist Tereliminasi');
  }
}

function handleBombDropOnDeath(room: InternalRoom, member: InternalMember): void {
  if (
    room.gameMode === 'bomb' &&
    room.bombState === 'carried' &&
    room.bombCarrierId === member.id
  ) {
    member.hasC4 = false;
    room.bombCarrierId = null;
    room.bombState = 'dropped';
    room.bombPos = { x: member.x, y: member.y, z: member.z };
    broadcastRoom(room, {
      type: 'mp:bomb_dropped',
      pos: [member.x, member.y, member.z],
    });
  }
}

function promoteHost(room: InternalRoom): void {
  const nextHost = room.members.find((m) => m.connected !== false) || room.members[0];
  if (!nextHost) return;
  for (const m of room.members) {
    m.isHost = m.id === nextHost.id;
  }
  room.hostId = nextHost.id;
}

function leaveCurrentRoom(client: ClientConn): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  const idx = room.members.findIndex(
    (m) => m.id === client.id || (client.sessionId && m.sessionId === client.sessionId)
  );
  if (idx !== -1) {
    const [removed] = room.members.splice(idx, 1);
    handleBombDropOnDeath(room, removed);
  }

  if (room.members.length === 0) {
    rooms.delete(room.code);
    logServer('INFO', 'room_deleted_empty', { code: room.code });
    broadcastRoomList();
    return;
  }

  if (room.hostId === client.id || !room.members.some((m) => m.id === room.hostId)) {
    promoteHost(room);
  }
  broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
  broadcastRoomList();
}

function markDisconnectedFromRoom(client: ClientConn): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  const member = room.members.find((m) => m.id === client.id);
  if (!member) return;
  member.connected = false;
  member.disconnectedAt = Date.now();
  logServer('INFO', 'player_disconnected_grace', {
    clientId: client.id,
    playerName: member.name,
    code: room.code,
  });
  broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
}

function pruneDisconnectedMembers(room: InternalRoom, now: number): boolean {
  const graceMs = room.status === 'waiting' ? 180_000 : 60_000;
  let changed = false;
  for (let i = room.members.length - 1; i >= 0; i--) {
    const m = room.members[i];
    if (m.connected === false && m.disconnectedAt !== null && now - m.disconnectedAt >= graceMs) {
      const [removed] = room.members.splice(i, 1);
      handleBombDropOnDeath(room, removed);
      logServer('INFO', 'member_pruned_timeout', { code: room.code, memberId: removed.id, name: removed.name });
      changed = true;
    }
  }
  if (room.members.length === 0) {
    rooms.delete(room.code);
    logServer('INFO', 'room_pruned_empty', { code: room.code });
    broadcastRoomList();
    return true;
  }
  if (changed) {
    if (!room.members.some((m) => m.id === room.hostId)) {
      promoteHost(room);
    }
    broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
    broadcastRoomList();
  }
  return false;
}

function handleMessage(client: ClientConn, msg: ClientToServerMessage): void {
  if (!msg || typeof msg !== 'object' || typeof (msg as { type?: unknown }).type !== 'string') {
    sendMsg(client.ws, { type: 'error', message: 'Format paket WebSocket tidak valid.' });
    return;
  }

  if (msg.type === 'mp:ping') {
    client.isAlive = true;
    client.missedPings = 0;
    sendMsg(client.ws, { type: 'mp:pong', ts: msg.ts, serverTime: Date.now() });
    return;
  }

  if (msg.type === 'room:list') {
    sendMsg(client.ws, { type: 'room:list', rooms: getRoomSummaries(false) });
    return;
  }

  if (msg.type === 'room:create') {
    leaveCurrentRoom(client);
    const code = generateRoomCode();
    const sessionId = sanitizeName(msg.sessionId, client.id);
    client.sessionId = sessionId;
    const playerName = sanitizeName(msg.playerName, 'Player_Host');
    client.playerName = playerName;
    const roomName = sanitizeName(msg.roomName, `Room ${playerName}`);
    const maxPlayers = clamp(Math.round(Number(msg.maxPlayers) || 10), 2, 10);
    const botsPerTeam = clamp(Math.round(Number(msg.botsPerTeam) || 3), 1, 5);
    const isPrivate = Boolean(msg.isPrivate);
    const password = msg.password ? String(msg.password).trim().slice(0, 20) : null;
    const safeMapId = resolveMapId(msg.mapId);
    const safeMode: GameMode = safeGameMode(msg.gameMode);
    const safeDiff = safeDifficulty(msg.difficulty);

    const member: InternalMember = {
      id: client.id,
      sessionId,
      name: playerName,
      team: msg.team === 'CT' ? 'CT' : 'T',
      isHost: true,
      ready: true,
      connected: true,
      disconnectedAt: null,
      kills: 0,
      deaths: 0,
      alive: true,
      hp: 100,
      armor: 100,
      weaponId: msg.team === 'CT' ? 'm4a1' : 'ak47',
      crouching: false,
      hasC4: false,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      respawnTimer: 0,
      lastFireAt: 0,
    };

    const room: InternalRoom = {
      code,
      name: roomName,
      hostId: client.id,
      mapId: safeMapId,
      gameMode: safeMode,
      maxPlayers,
      fillWithBots: Boolean(msg.fillWithBots),
      botsPerTeam,
      difficulty: safeDiff,
      targetRounds: clamp(Math.round(Number(msg.targetRounds) || 5), 1, 15),
      targetKills: clamp(Math.round(Number(msg.targetKills) || 20), 5, 50),
      status: 'waiting',
      members: [member],
      roundNumber: 1,
      ctScore: 0,
      tScore: 0,
      freezeTimeSec: 8,
      timeRemainingSec: 115,
      roundEndDelay: 0,
      bombState: 'carried',
      bombSite: null,
      bombCarrierId: null,
      bombPos: null,
      bombTimerSec: 35,
      matchWinner: null,
      bots: [],
      totalCTStart: 0,
      totalTStart: 0,
      lastClockPush: 0,
      lastPruneAt: 0,
      isPrivate,
      password,
      chatHistory: [],
      seenChatIds: new Set(),
    };

    rooms.set(code, room);
    client.roomCode = code;
    logServer('INFO', 'room_created', {
      code,
      roomName,
      hostId: client.id,
      hostName: playerName,
      mapId: safeMapId,
      gameMode: safeMode,
      maxPlayers,
      isPrivate,
      hasPassword: Boolean(password),
    });
    sendMsg(client.ws, {
      type: 'room:joined',
      clientId: client.id,
      room: toRoomSnapshot(room),
    });
    broadcastRoomList();
    return;
  }

  if (msg.type === 'room:resume') {
    const code = normalizeRoomCode(msg.code);
    const room = rooms.get(code);
    if (!room) {
      logServer('INFO', 'room_resume_failed_missing', { code, clientId: client.id });
      sendMsg(client.ws, { type: 'room:resume_failed', code });
      sendMsg(client.ws, { type: 'room:list', rooms: getRoomSummaries(false) });
      return;
    }

    const existing = room.members.find((m) => m.sessionId === msg.sessionId);
    if (!existing) {
      logServer('INFO', 'room_resume_failed_no_session', { code, clientId: client.id });
      sendMsg(client.ws, { type: 'room:resume_failed', code });
      sendMsg(client.ws, { type: 'room:list', rooms: getRoomSummaries(false) });
      return;
    }

    const oldId = existing.id;
    existing.id = client.id;
    existing.connected = true;
    existing.disconnectedAt = null;
    if (msg.playerName) {
      existing.name = sanitizeName(msg.playerName, existing.name);
    }
    if (room.hostId === oldId || existing.isHost) {
      room.hostId = client.id;
      existing.isHost = true;
    }
    if (room.bombCarrierId === oldId) {
      room.bombCarrierId = client.id;
    }
    client.sessionId = msg.sessionId;
    client.playerName = existing.name;
    client.roomCode = room.code;

    logServer('INFO', 'room_resumed', {
      code: room.code,
      clientId: client.id,
      oldId,
      playerName: existing.name,
    });
    sendMsg(client.ws, {
      type: 'room:joined',
      clientId: client.id,
      room: toRoomSnapshot(room),
    });
    broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) }, client.id);
    return;
  }

  if (msg.type === 'room:join') {
    const code = normalizeRoomCode(msg.code);
    const room = rooms.get(code);
    if (!room) {
      logServer('WARN', 'room_join_not_found', { code, clientId: client.id });
      sendMsg(client.ws, {
        type: 'error',
        message: `Room "${code || '?'}" tidak ditemukan.`,
      });
      return;
    }

    const sessionId = sanitizeName(msg.sessionId, client.id);
    client.sessionId = sessionId;

    // Idempotent re-join if already inside (by client.id or persistent sessionId)
    const existing = room.members.find((m) => m.id === client.id || m.sessionId === sessionId);
    if (existing) {
      const oldId = existing.id;
      existing.id = client.id;
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.name = sanitizeName(msg.playerName, existing.name);
      if (room.hostId === oldId || existing.isHost) {
        room.hostId = client.id;
        existing.isHost = true;
      }
      if (room.bombCarrierId === oldId) {
        room.bombCarrierId = client.id;
      }
      client.roomCode = code;
      client.playerName = existing.name;
      logServer('INFO', 'room_rejoined', { code, clientId: client.id, playerName: existing.name });
      sendMsg(client.ws, {
        type: 'room:joined',
        clientId: client.id,
        room: toRoomSnapshot(room),
      });
      broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) }, client.id);
      return;
    }

    if (room.members.length >= room.maxPlayers) {
      logServer('WARN', 'room_join_full', {
        code,
        clientId: client.id,
        count: room.members.length,
        max: room.maxPlayers,
      });
      sendMsg(client.ws, {
        type: 'error',
        message: `Room ${code} sudah penuh (${room.members.length}/${room.maxPlayers}).`,
      });
      return;
    }

    if (room.password) {
      const givenPass = String(msg.password || '').trim();
      if (givenPass !== room.password) {
        logServer('WARN', 'room_join_wrong_password', { code, clientId: client.id });
        sendMsg(client.ws, { type: 'error', message: 'Password room salah.' });
        return;
      }
    }

    leaveCurrentRoom(client);
    const playerName = sanitizeName(msg.playerName, `Operative_${client.id.slice(-3)}`);
    client.playerName = playerName;

    const ctCount = room.members.filter((m) => m.team === 'CT').length;
    const tCount = room.members.filter((m) => m.team === 'T').length;
    const assignedTeam: TeamId =
      msg.team === 'CT' || msg.team === 'T' ? msg.team : ctCount <= tCount ? 'CT' : 'T';

    const member: InternalMember = {
      id: client.id,
      sessionId,
      name: playerName,
      team: assignedTeam,
      isHost: false,
      ready: true,
      connected: true,
      disconnectedAt: null,
      kills: 0,
      deaths: 0,
      alive: room.status === 'waiting' || room.gameMode !== 'bomb' || room.freezeTimeSec > 0,
      hp: 100,
      armor: 100,
      weaponId: assignedTeam === 'CT' ? 'm4a1' : 'ak47',
      crouching: false,
      hasC4: false,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      respawnTimer: 0,
      lastFireAt: 0,
    };

    room.members.push(member);
    if (room.status === 'playing') {
      if (assignedTeam === 'CT') room.totalCTStart += 1;
      else room.totalTStart += 1;
    }
    client.roomCode = code;

    logServer('INFO', 'room_joined', {
      code,
      clientId: client.id,
      playerName,
      team: assignedTeam,
      playerCount: room.members.length,
      maxPlayers: room.maxPlayers,
    });
    sendMsg(client.ws, {
      type: 'room:joined',
      clientId: client.id,
      room: toRoomSnapshot(room),
    });
    broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) }, client.id);
    broadcastRoomList();
    return;
  }

  if (msg.type === 'room:leave') {
    leaveCurrentRoom(client);
    sendMsg(client.ws, { type: 'room:left' });
    return;
  }

  const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
  if (!room) {
    if (msg.type.startsWith('room:')) {
      sendMsg(client.ws, { type: 'error', message: 'Anda tidak sedang berada di dalam room aktif.' });
    }
    return;
  }
  const member = room.members.find((m) => m.id === client.id);
  if (!member) return;

  if (msg.type === 'room:switch_team') {
    if (room.status !== 'waiting') return;
    member.team = msg.team === 'CT' ? 'CT' : 'T';
    member.weaponId = member.team === 'CT' ? 'm4a1' : 'ak47';
    broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
    return;
  }

  if (msg.type === 'room:toggle_ready') {
    member.ready = !member.ready;
    broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
    return;
  }

  if (msg.type === 'room:update_config') {
    if (room.hostId !== client.id || room.status !== 'waiting' || !msg.patch) return;
    const p = msg.patch;
    if (p.name !== undefined) room.name = sanitizeName(p.name, room.name);
    if (p.mapId) room.mapId = resolveMapId(p.mapId);
    if (p.gameMode) room.gameMode = safeGameMode(p.gameMode);
    if (p.maxPlayers !== undefined) {
      room.maxPlayers = clamp(Math.round(Number(p.maxPlayers) || 10), Math.max(2, room.members.length), 10);
    }
    if (p.fillWithBots !== undefined) room.fillWithBots = Boolean(p.fillWithBots);
    if (p.botsPerTeam !== undefined) room.botsPerTeam = clamp(Math.round(Number(p.botsPerTeam) || 3), 1, 5);
    if (p.difficulty) room.difficulty = safeDifficulty(p.difficulty);
    if (p.targetRounds !== undefined) room.targetRounds = clamp(Math.round(Number(p.targetRounds) || 5), 1, 15);
    if (p.targetKills !== undefined) room.targetKills = clamp(Math.round(Number(p.targetKills) || 20), 5, 50);
    if (p.isPrivate !== undefined) room.isPrivate = Boolean(p.isPrivate);
    broadcastRoom(room, { type: 'room:state', room: toRoomSnapshot(room) });
    broadcastRoomList();
    return;
  }

  if (msg.type === 'room:start') {
    if (room.hostId !== client.id) {
      sendMsg(client.ws, { type: 'error', message: 'Hanya host yang dapat memulai pertandingan.' });
      return;
    }
    room.status = 'playing';
    logServer('INFO', 'match_started', {
      code: room.code,
      mapId: room.mapId,
      gameMode: room.gameMode,
      players: room.members.length,
    });
    setupNewRound(room, true);
    broadcastRoomList();
    return;
  }

  if (msg.type === 'mp:skip_freeze') {
    if (room.hostId !== client.id && room.members.length > 1) return;
    if (room.freezeTimeSec > 0) {
      room.freezeTimeSec = 0;
      broadcastRoom(room, { type: 'mp:round_go' });
    }
    return;
  }

  if (msg.type === 'mp:restart_match') {
    if (room.hostId !== client.id) return;
    setupNewRound(room, true);
    return;
  }

  if (msg.type === 'mp:chat_send') {
    const clientMsgId = String(msg.clientMsgId || '').trim().slice(0, 64);
    if (!clientMsgId || room.seenChatIds.has(clientMsgId)) return;
    const scope: 'all' | 'team' = msg.scope === 'team' ? 'team' : 'all';

    let chatMessage: MpChatMessage | null = null;
    if (msg.kind === 'text') {
      const cleanText = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 240);
      if (!cleanText) return;
      chatMessage = {
        id: randomId('msg'),
        clientMsgId,
        senderId: member.id,
        senderName: member.name,
        senderTeam: member.team,
        kind: 'text',
        text: cleanText,
        scope,
        timestamp: Date.now(),
      };
    } else if (msg.kind === 'voice') {
      const b64 = String(msg.audioBase64 || '').trim();
      if (!b64 || b64.length > 340_000 || !/^[A-Za-z0-9+/=]+$/.test(b64)) {
        sendMsg(client.ws, { type: 'error', message: 'Ukuran voice note terlalu besar atau tidak valid.' });
        return;
      }
      const mime = String(msg.mimeType || 'audio/webm').trim().slice(0, 48);
      const safeMime = mime.startsWith('audio/') ? mime : 'audio/webm';
      const durationMs = clamp(Math.round(Number(msg.durationMs) || 1000), 200, 12000);
      chatMessage = {
        id: randomId('msg'),
        clientMsgId,
        senderId: member.id,
        senderName: member.name,
        senderTeam: member.team,
        kind: 'voice',
        audioBase64: b64,
        mimeType: safeMime,
        durationMs,
        scope,
        timestamp: Date.now(),
      };
    }

    if (!chatMessage) return;
    room.seenChatIds.add(clientMsgId);
    if (room.seenChatIds.size > 160) {
      const first = room.seenChatIds.values().next().value;
      if (first) room.seenChatIds.delete(first);
    }
    room.chatHistory.push(chatMessage);
    if (room.chatHistory.length > 30) {
      room.chatHistory.splice(0, room.chatHistory.length - 30);
    }

    const packet = JSON.stringify({
      type: 'mp:chat_message',
      message: chatMessage,
    } satisfies ServerToClientMessage);
    for (const m of room.members) {
      if (scope === 'team' && m.team !== member.team) continue;
      const conn = clients.get(m.id);
      if (conn) {
        safeWsSend(conn.ws, packet);
      }
    }
    return;
  }

  if (msg.type === 'mp:player_update') {
    member.x = finiteOr(msg.x, member.x, -1000, 1000);
    member.y = finiteOr(msg.y, member.y, -200, 300);
    member.z = finiteOr(msg.z, member.z, -1000, 1000);
    member.yaw = finiteOr(msg.yaw, member.yaw, -100, 100);
    member.pitch = finiteOr(msg.pitch, member.pitch, -Math.PI, Math.PI);
    member.crouching = Boolean(msg.crouching);
    if (isValidWeaponId(msg.weaponId)) {
      member.weaponId = msg.weaponId;
    }
    broadcastRoom(
      room,
      {
        type: 'mp:player_moved',
        playerId: member.id,
        x: member.x,
        y: member.y,
        z: member.z,
        yaw: member.yaw,
        pitch: member.pitch,
        crouching: member.crouching,
        weaponId: member.weaponId,
      },
      member.id
    );
    return;
  }

  if (msg.type === 'mp:fire') {
    if (!member.alive || room.freezeTimeSec > 0) return;
    const origin = toSafeTuple3(msg.origin);
    const endPoint = toSafeTuple3(msg.endPoint);
    if (!origin || !endPoint || !isValidWeaponId(msg.weaponId)) return;
    broadcastRoom(
      room,
      {
        type: 'mp:fired',
        event: {
          shooterId: member.id,
          weaponId: msg.weaponId,
          origin,
          endPoint,
        },
      },
      member.id
    );
    return;
  }

  if (msg.type === 'mp:hit_player') {
    if (!member.alive || room.freezeTimeSec > 0 || room.roundEndDelay > 0 || room.matchWinner) return;
    const target = room.members.find((m) => m.id === msg.targetId);
    if (!target || !target.alive || target.team === member.team) return;
    if (!isValidWeaponId(msg.weaponId)) return;

    const wCfg = WEAPONS[msg.weaponId];
    if (!wCfg) return;
    const now = Date.now();
    if (now - member.lastFireAt < wCfg.fireRateMs * 0.55) return;
    member.lastFireAt = now;

    const isHeadshot = msg.part === 'head';
    const maxPellets = wCfg.pellets || 1;
    const pelletsHit = Math.max(1, Math.min(maxPellets, Math.round(msg.pelletCount || 1)));
    const rawDmg = Math.round(wCfg.damage * pelletsHit * (isHeadshot ? wCfg.headshotMultiplier : 1));
    const absorbed = Math.min(target.armor, Math.round(rawDmg * 0.35));
    target.armor -= absorbed;
    target.hp = Math.max(0, target.hp - (rawDmg - absorbed));

    broadcastRoom(room, {
      type: 'mp:player_damaged',
      targetId: target.id,
      hp: target.hp,
      armor: target.armor,
      attackerId: member.id,
      attackerName: member.name,
      attackerTeam: member.team,
      weaponId: msg.weaponId,
      headshot: isHeadshot,
    });

    if (target.hp <= 0) {
      target.alive = false;
      target.deaths += 1;
      target.respawnTimer = 3.2;
      member.kills += 1;

      handleBombDropOnDeath(room, target);

      if (room.gameMode !== 'bomb') {
        if (member.team === 'CT') room.ctScore += 1;
        else room.tScore += 1;
        if (room.ctScore >= room.targetKills) room.matchWinner = 'CT';
        else if (room.tScore >= room.targetKills) room.matchWinner = 'T';
      }

      broadcastRoom(room, {
        type: 'mp:kill',
        event: {
          killerId: member.id,
          killerName: member.name,
          killerTeam: member.team,
          victimId: target.id,
          victimName: target.name,
          victimTeam: target.team,
          weaponId: msg.weaponId,
          headshot: isHeadshot,
        },
        ctScore: room.ctScore,
        tScore: room.tScore,
        matchWinner: room.matchWinner,
      });

      checkBombRoundElimination(room);
    }
    return;
  }

  if (msg.type === 'mp:take_damage') {
    if (!member.alive || room.freezeTimeSec > 0 || room.roundEndDelay > 0 || room.matchWinner) return;
    const rawDmg = clamp(Math.round(msg.dmg), 1, 150);
    const absorbed = Math.min(member.armor, Math.round(rawDmg * 0.35));
    member.armor -= absorbed;
    member.hp = Math.max(0, member.hp - (rawDmg - absorbed));

    broadcastRoom(room, {
      type: 'mp:player_damaged',
      targetId: member.id,
      hp: member.hp,
      armor: member.armor,
      attackerId: msg.attackerId,
      attackerName: msg.attackerName,
      attackerTeam: msg.attackerTeam,
      weaponId: msg.weaponId,
      headshot: msg.headshot,
    });

    if (member.hp <= 0) {
      member.alive = false;
      member.deaths += 1;
      member.respawnTimer = 3.2;
      const killerMember = room.members.find((m) => m.id === msg.attackerId);
      if (killerMember && killerMember.id !== member.id) killerMember.kills += 1;

      handleBombDropOnDeath(room, member);

      if (room.gameMode !== 'bomb') {
        if (msg.attackerTeam === 'CT') room.ctScore += 1;
        else room.tScore += 1;
        if (room.ctScore >= room.targetKills) room.matchWinner = 'CT';
        else if (room.tScore >= room.targetKills) room.matchWinner = 'T';
      }

      broadcastRoom(room, {
        type: 'mp:kill',
        event: {
          killerId: msg.attackerId,
          killerName: msg.attackerName,
          killerTeam: msg.attackerTeam,
          victimId: member.id,
          victimName: member.name,
          victimTeam: member.team,
          weaponId: msg.weaponId,
          headshot: msg.headshot,
        },
        ctScore: room.ctScore,
        tScore: room.tScore,
        matchWinner: room.matchWinner,
      });

      checkBombRoundElimination(room);
    }
    return;
  }

  if (msg.type === 'mp:grenade') {
    if (!member.alive || room.freezeTimeSec > 0) return;
    const origin = toSafeTuple3(msg.origin);
    const dir = toSafeTuple3(msg.dir);
    if (!origin || !dir) return;
    broadcastRoom(
      room,
      {
        type: 'mp:grenade_thrown',
        event: {
          throwerId: member.id,
          throwerName: member.name,
          throwerTeam: member.team,
          grenadeId: msg.grenadeId,
          origin,
          dir,
        },
      },
      member.id
    );
    return;
  }

  if (msg.type === 'mp:bomb_dropped') {
    if (room.bombState !== 'carried') return;
    const pos = toSafeTuple3(msg.pos);
    if (!pos) return;
    room.bombState = 'dropped';
    room.bombCarrierId = null;
    room.bombPos = { x: pos[0], y: pos[1], z: pos[2] };
    for (const m of room.members) m.hasC4 = false;
    broadcastRoom(room, { type: 'mp:bomb_dropped', pos });
    return;
  }

  if (msg.type === 'mp:bomb_pickup') {
    if (room.bombState !== 'dropped') return;
    const pickerMember = room.members.find((m) => m.id === msg.pickerId && m.team === 'T' && m.alive);
    const isBotPicker = msg.pickerId.startsWith('T_bot_');
    if (!pickerMember && !isBotPicker) return;

    room.bombState = 'carried';
    room.bombCarrierId = msg.pickerId;
    room.bombPos = null;
    for (const m of room.members) m.hasC4 = m.id === msg.pickerId;
    const carrierName =
      pickerMember?.name ||
      room.bots.find((b) => b.id === msg.pickerId)?.name ||
      'Terrorist';
    broadcastRoom(room, {
      type: 'mp:bomb_picked_up',
      carrierId: msg.pickerId,
      carrierName,
    });
    return;
  }

  if (msg.type === 'mp:bomb_plant') {
    if (
      room.gameMode !== 'bomb' ||
      room.bombState !== 'carried' ||
      room.freezeTimeSec > 0 ||
      room.roundEndDelay > 0
    ) {
      return;
    }
    if (room.bombCarrierId && room.bombCarrierId !== msg.planterId) return;

    room.bombState = 'planted';
    room.bombSite = msg.site;
    room.bombCarrierId = null;
    room.bombPos = { x: msg.pos[0], y: msg.pos[1], z: msg.pos[2] };
    room.bombTimerSec = 35;
    for (const m of room.members) m.hasC4 = false;

    broadcastRoom(room, {
      type: 'mp:bomb_planted',
      site: msg.site,
      pos: msg.pos,
      planterName: msg.planterName,
      bombTimerSec: 35,
    });
    return;
  }

  if (msg.type === 'mp:bomb_defuse_state') {
    if (room.bombState !== 'planted') return;
    broadcastRoom(
      room,
      {
        type: 'mp:bomb_defuse_state',
        defusing: msg.defusing,
        actorName: msg.actorName,
        progress: msg.progress,
      },
      client.id
    );
    return;
  }

  if (msg.type === 'mp:bomb_defuse_complete') {
    if (room.bombState !== 'planted' || room.roundEndDelay > 0 || room.matchWinner) return;
    room.bombState = 'defused';
    broadcastRoom(room, { type: 'mp:bomb_defused', actorName: msg.actorName });
    endRoomRound(room, 'CT', `${msg.actorName} Menjinakkan C4!`);
    return;
  }

  if (msg.type === 'mp:bots_snapshot') {
    if (room.hostId !== client.id) return;
    room.bots = msg.bots;
    broadcastRoom(room, { type: 'mp:bots_snapshot', bots: msg.bots }, client.id);
    checkBombRoundElimination(room);
    return;
  }

  if (msg.type === 'mp:bot_fire') {
    if (room.hostId !== client.id) return;
    broadcastRoom(room, { type: 'mp:bot_fire', event: msg.event }, client.id);
    return;
  }

  if (msg.type === 'mp:hit_bot') {
    const hostConn = clients.get(room.hostId);
    if (!hostConn) return;
    sendMsg(hostConn.ws, {
      type: 'mp:hit_bot',
      event: {
        attackerId: member.id,
        attackerName: member.name,
        attackerTeam: member.team,
        botId: msg.botId,
        weaponId: msg.weaponId,
        dmg: msg.dmg,
        headshot: msg.headshot,
      },
    });
    return;
  }

  if (msg.type === 'mp:bot_killed') {
    if (room.hostId !== client.id) return;
    const killerMember = room.members.find((m) => m.id === msg.killerId);
    if (killerMember) killerMember.kills += 1;

    if (room.gameMode !== 'bomb') {
      if (msg.killerTeam === 'CT') room.ctScore += 1;
      else room.tScore += 1;
      if (room.ctScore >= room.targetKills) room.matchWinner = 'CT';
      else if (room.tScore >= room.targetKills) room.matchWinner = 'T';
    }

    broadcastRoom(room, {
      type: 'mp:kill',
      event: {
        killerId: msg.killerId,
        killerName: msg.killerName,
        killerTeam: msg.killerTeam,
        victimId: msg.victimId,
        victimName: msg.victimName,
        victimTeam: msg.victimTeam,
        weaponId: msg.weaponId,
        headshot: msg.headshot,
      },
      ctScore: room.ctScore,
      tScore: room.tScore,
      matchWinner: room.matchWinner,
    });
    return;
  }

  if (msg.type === 'mp:bot_round_check') {
    if (room.hostId !== client.id) return;
    checkBombRoundElimination(room);
  }
}

// Authoritative Server Room Tick Loop (200ms)
setInterval(() => {
  const dt = 0.2;
  const now = Date.now();
  for (const room of rooms.values()) {
    if (now - room.lastPruneAt >= 2000) {
      room.lastPruneAt = now;
      if (pruneDisconnectedMembers(room, now)) continue;
    }

    if (room.status !== 'playing' || room.matchWinner) continue;

    if (room.freezeTimeSec > 0) {
      room.freezeTimeSec = Math.max(0, room.freezeTimeSec - dt);
      if (room.freezeTimeSec <= 0) {
        broadcastRoom(room, { type: 'mp:round_go' });
      }
    } else if (room.roundEndDelay > 0) {
      room.roundEndDelay -= dt;
      if (room.roundEndDelay <= 0) {
        room.roundNumber += 1;
        setupNewRound(room, false);
      }
    } else {
      if (room.gameMode === 'bomb') {
        if (room.bombState === 'planted') {
          room.bombTimerSec = Math.max(0, room.bombTimerSec - dt);
          if (room.bombTimerSec <= 0) {
            room.bombState = 'exploded';
            broadcastRoom(room, { type: 'mp:bomb_exploded' });
            endRoomRound(room, 'T', 'C4 Meledak!');
          }
        } else {
          room.timeRemainingSec = Math.max(0, room.timeRemainingSec - dt);
          if (room.timeRemainingSec <= 0) {
            endRoomRound(room, 'CT', 'Waktu Habis');
          }
        }
      } else {
        room.timeRemainingSec = Math.max(0, room.timeRemainingSec - dt);
        if (room.timeRemainingSec <= 0) {
          room.matchWinner = room.ctScore >= room.tScore ? 'CT' : 'T';
          broadcastRoom(room, {
            type: 'mp:round_end',
            winner: room.matchWinner,
            reason: 'Waktu Match Selesai',
            ctScore: room.ctScore,
            tScore: room.tScore,
            matchWinner: room.matchWinner,
          });
        }

        // Deathmatch respawn timer for human players
        for (const m of room.members) {
          if (!m.alive) {
            m.respawnTimer -= dt;
            if (m.respawnTimer <= 0) {
              m.alive = true;
              m.hp = 100;
              m.armor = 100;
              broadcastRoom(room, {
                type: 'mp:player_respawned',
                playerId: m.id,
                hp: 100,
                armor: 100,
              });
            }
          }
        }
      }
    }

    if (now - room.lastClockPush >= 500) {
      room.lastClockPush = now;
      broadcastRoom(room, {
        type: 'mp:clock',
        freezeTimeSec: Math.ceil(room.freezeTimeSec),
        timeRemainingSec: Math.ceil(room.timeRemainingSec),
        bombTimerSec: Math.ceil(room.bombTimerSec),
        bombState: room.bombState,
      });
    }
  }
}, 200);

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use('/assets', express.static(path.resolve(__dirname, 'public/assets')));
  app.use('/src/assets', express.static(path.resolve(__dirname, 'src/assets')));

  app.get(['/api/health', '/api/ping'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, serverTime: Date.now(), rooms: rooms.size, clients: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ rooms: getRoomSummaries(false) });
  });

  app.get('/api/rooms/:code', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const code = normalizeRoomCode(req.params.code);
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false });
      return;
    }
    res.json({ exists: true, room: toRoomSummary(room) });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  let servedViaVite = false;

  if (!isProd) {
    // Prevent stale cached HTML/SW from triggering SendBeforeConnectError in dev mode
    app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send('export default function registerDevSW() {}\n');
    });

    const killSwScript = `
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((windowClients) => {
        windowClients.forEach((client) => {
          if (client.url && 'navigate' in client) client.navigate(client.url);
        });
      })
  );
});
`;
    app.get(['/dev-sw.js', '/sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(killSwScript);
    });

    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        plugins: [
          {
            name: 'strike16-disable-vite-hmr-ws',
            enforce: 'post',
            transform(code, id) {
              if (
                id.includes('vite/dist/client/client.mjs') ||
                id.endsWith('/@vite/client')
              ) {
                return code
                  .replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR disabled: WebSocket skipped */'
                  )
                  .replace(
                    'throw new SendBeforeConnectError("send was called before connect")',
                    'return'
                  )
                  .replace(
                    'throw new SendBeforeConnectError("invoke was called before connect")',
                    'return'
                  );
              }
            },
          },
        ],
        appType: 'spa',
      });
      app.use(vite.middlewares);
      servedViaVite = true;
    } catch (err) {
      if (!fs.existsSync(distIndex)) {
        throw err;
      }
    }
  }

  if (!servedViaVite) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
      res.sendFile(distIndex);
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });

  httpServer.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath === '/ws' || urlPath === '/ws/') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  httpServer.on('error', (err) => {
    logServer('ERROR', 'http_server_error', { error: err instanceof Error ? err.message : String(err) });
  });

  wss.on('error', (err) => {
    logServer('ERROR', 'wss_error', { error: err instanceof Error ? err.message : String(err) });
  });

  wss.on('connection', (ws) => {
    const clientId = randomId('plr');
    const conn: ClientConn = {
      id: clientId,
      sessionId: null,
      ws,
      roomCode: null,
      playerName: 'Player',
      isAlive: true,
      missedPings: 0,
    };
    clients.set(clientId, conn);
    logServer('INFO', 'ws_connected', { clientId, totalClients: clients.size });

    sendMsg(ws, { type: 'welcome', clientId });
    sendMsg(ws, { type: 'room:list', rooms: getRoomSummaries(false) });

    ws.on('pong', () => {
      conn.isAlive = true;
      conn.missedPings = 0;
    });

    ws.on('message', (raw) => {
      conn.isAlive = true;
      conn.missedPings = 0;
      try {
        const parsed = JSON.parse(String(raw)) as ClientToServerMessage;
        handleMessage(conn, parsed);
      } catch (err) {
        logServer('WARN', 'ws_message_error', {
          clientId,
          error: err instanceof Error ? err.message : String(err),
        });
        sendMsg(ws, {
          type: 'error',
          message: 'Terjadi kesalahan memproses permintaan ke server.',
        });
      }
    });

    ws.on('error', (err) => {
      logServer('WARN', 'ws_socket_error', {
        clientId,
        error: err instanceof Error ? err.message : String(err),
      });
    });

    ws.on('close', () => {
      markDisconnectedFromRoom(conn);
      clients.delete(clientId);
      logServer('INFO', 'ws_closed', { clientId, totalClients: clients.size });
    });
  });

  // Heartbeat to prune dead sockets (30s interval, 2 missed pings = 60s tolerance)
  setInterval(() => {
    for (const conn of clients.values()) {
      if (!conn.isAlive) {
        conn.missedPings += 1;
        if (conn.missedPings >= 2) {
          try {
            conn.ws.terminate();
          } catch {
            // ignore
          }
          continue;
        }
      }
      conn.isAlive = false;
      try {
        if (conn.ws.readyState === WebSocket.OPEN) {
          conn.ws.ping();
        }
      } catch {
        // ignore
      }
    }
  }, 30000);

  httpServer.listen(PORT, '0.0.0.0', () => {
    logServer('INFO', 'server_started', { port: PORT, prod: isProd });
  });
}

bootstrap();
