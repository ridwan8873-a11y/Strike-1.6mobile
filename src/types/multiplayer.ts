import type {
  BombState,
  BotDifficulty,
  GameMode,
  MapId,
  TeamId,
  UtilityWeaponId,
  WeaponId,
} from './game';

export type RoomStatus = 'waiting' | 'playing';

export interface RoomSummary {
  code: string;
  name: string;
  hostId: string;
  hostName: string;
  mapId: MapId;
  gameMode: GameMode;
  maxPlayers: number;
  playerCount: number;
  fillWithBots: boolean;
  botsPerTeam: number;
  difficulty: BotDifficulty;
  targetRounds: number;
  targetKills: number;
  status: RoomStatus;
  isPrivate: boolean;
  hasPassword: boolean;
}

export interface RoomMember {
  id: string;
  name: string;
  team: TeamId;
  isHost: boolean;
  ready: boolean;
  connected?: boolean;
  kills: number;
  deaths: number;
  alive: boolean;
  hp: number;
  armor: number;
  weaponId: WeaponId;
  crouching: boolean;
  hasC4: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface MpChatMessage {
  id: string;
  clientMsgId: string;
  senderId: string;
  senderName: string;
  senderTeam: TeamId;
  kind: 'text' | 'voice';
  text?: string;
  audioBase64?: string;
  mimeType?: string;
  durationMs?: number;
  scope?: 'all' | 'team';
  timestamp: number;
}

export interface RoomStateSnapshot {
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
  members: RoomMember[];
  recentChat?: MpChatMessage[];
  roundNumber: number;
  ctScore: number;
  tScore: number;
  freezeTimeSec: number;
  timeRemainingSec: number;
  bombState: BombState;
  bombSite: 'A' | 'B' | null;
  bombCarrierId: string | null;
  bombPos: { x: number; y: number; z: number } | null;
  bombTimerSec: number;
  matchWinner: TeamId | null;
  isPrivate: boolean;
  hasPassword: boolean;
}

export interface RemoteBotState {
  id: string;
  name: string;
  team: TeamId;
  weaponId: WeaponId;
  hp: number;
  alive: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouching: boolean;
  hasC4: boolean;
  defusing: boolean;
}

export interface MpKillEvent {
  killerId: string;
  killerName: string;
  killerTeam: TeamId;
  victimId: string;
  victimName: string;
  victimTeam: TeamId;
  weaponId: WeaponId;
  headshot: boolean;
}

export interface MpFireEvent {
  shooterId: string;
  weaponId: WeaponId;
  origin: [number, number, number];
  endPoint: [number, number, number];
}

export interface MpGrenadeEvent {
  throwerId: string;
  throwerName: string;
  throwerTeam: TeamId;
  grenadeId: UtilityWeaponId;
  origin: [number, number, number];
  dir: [number, number, number];
}

export interface MpBotFireEvent {
  botId: string;
  weaponId: WeaponId;
  origin: [number, number, number];
  endPoint: [number, number, number];
}

export interface MpHitBotEvent {
  attackerId: string;
  attackerName: string;
  attackerTeam: TeamId;
  botId: string;
  weaponId: WeaponId;
  dmg: number;
  headshot: boolean;
}

export type ClientToServerMessage =
  | { type: 'mp:ping'; ts?: number }
  | { type: 'room:list' }
  | {
      type: 'room:create';
      sessionId?: string;
      playerName: string;
      roomName: string;
      mapId: MapId;
      gameMode: GameMode;
      team: TeamId;
      maxPlayers: number;
      fillWithBots: boolean;
      botsPerTeam: number;
      difficulty: BotDifficulty;
      targetRounds: number;
      targetKills: number;
      isPrivate?: boolean;
      password?: string;
    }
  | { type: 'room:join'; code: string; playerName: string; team?: TeamId; sessionId?: string; password?: string }
  | { type: 'room:resume'; code: string; sessionId: string; playerName?: string; password?: string }
  | { type: 'room:leave' }
  | { type: 'room:switch_team'; team: TeamId }
  | { type: 'room:toggle_ready' }
  | {
      type: 'room:update_config';
      patch: Partial<
        Pick<
          RoomStateSnapshot,
          | 'name'
          | 'mapId'
          | 'gameMode'
          | 'maxPlayers'
          | 'fillWithBots'
          | 'botsPerTeam'
          | 'difficulty'
          | 'targetRounds'
          | 'targetKills'
          | 'isPrivate'
        >
      >;
    }
  | { type: 'room:start' }
  | {
      type: 'mp:chat_send';
      clientMsgId: string;
      kind: 'text' | 'voice';
      text?: string;
      audioBase64?: string;
      mimeType?: string;
      durationMs?: number;
      scope?: 'all' | 'team';
    }
  | {
      type: 'mp:player_update';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      crouching: boolean;
      weaponId: WeaponId;
    }
  | {
      type: 'mp:fire';
      weaponId: WeaponId;
      origin: [number, number, number];
      endPoint: [number, number, number];
    }
  | {
      type: 'mp:hit_player';
      targetId: string;
      weaponId: WeaponId;
      part: 'head' | 'body';
      pelletCount?: number;
    }
  | {
      type: 'mp:take_damage';
      dmg: number;
      attackerId: string;
      attackerName: string;
      attackerTeam: TeamId;
      weaponId: WeaponId;
      headshot: boolean;
    }
  | {
      type: 'mp:grenade';
      grenadeId: UtilityWeaponId;
      origin: [number, number, number];
      dir: [number, number, number];
    }
  | { type: 'mp:bomb_plant'; site: 'A' | 'B'; pos: [number, number, number]; planterId: string; planterName: string }
  | { type: 'mp:bomb_pickup'; pickerId: string }
  | { type: 'mp:bomb_dropped'; pos: [number, number, number] }
  | { type: 'mp:bomb_defuse_state'; defusing: boolean; actorName: string; progress: number }
  | { type: 'mp:bomb_defuse_complete'; actorName: string }
  | { type: 'mp:skip_freeze' }
  | { type: 'mp:restart_match' }
  | { type: 'mp:bots_snapshot'; bots: RemoteBotState[] }
  | { type: 'mp:bot_fire'; event: MpBotFireEvent }
  | { type: 'mp:hit_bot'; botId: string; weaponId: WeaponId; dmg: number; headshot: boolean }
  | {
      type: 'mp:bot_killed';
      killerId: string;
      killerName: string;
      killerTeam: TeamId;
      victimId: string;
      victimName: string;
      victimTeam: TeamId;
      weaponId: WeaponId;
      headshot: boolean;
    }
  | { type: 'mp:bot_round_check'; aliveCTBots: number; aliveTBots: number };

export type ServerToClientMessage =
  | { type: 'mp:pong'; ts?: number; serverTime?: number }
  | { type: 'welcome'; clientId: string }
  | { type: 'error'; message: string }
  | { type: 'room:list'; rooms: RoomSummary[] }
  | { type: 'room:joined'; clientId: string; room: RoomStateSnapshot }
  | { type: 'room:state'; room: RoomStateSnapshot }
  | { type: 'room:left' }
  | { type: 'room:resume_failed'; code: string }
  | { type: 'mp:chat_message'; message: MpChatMessage }
  | { type: 'mp:match_started'; room: RoomStateSnapshot }
  | { type: 'mp:round_start'; room: RoomStateSnapshot; tRoundSite: 'A' | 'B' }
  | { type: 'mp:round_go' }
  | {
      type: 'mp:round_end';
      winner: TeamId;
      reason: string;
      ctScore: number;
      tScore: number;
      matchWinner: TeamId | null;
    }
  | {
      type: 'mp:player_moved';
      playerId: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      crouching: boolean;
      weaponId: WeaponId;
    }
  | { type: 'mp:fired'; event: MpFireEvent }
  | {
      type: 'mp:player_damaged';
      targetId: string;
      hp: number;
      armor: number;
      attackerId: string;
      attackerName: string;
      attackerTeam: TeamId;
      weaponId: WeaponId;
      headshot: boolean;
    }
  | { type: 'mp:player_respawned'; playerId: string; hp: number; armor: number }
  | { type: 'mp:kill'; event: MpKillEvent; ctScore: number; tScore: number; matchWinner: TeamId | null }
  | { type: 'mp:grenade_thrown'; event: MpGrenadeEvent }
  | {
      type: 'mp:bomb_planted';
      site: 'A' | 'B';
      pos: [number, number, number];
      planterName: string;
      bombTimerSec: number;
    }
  | { type: 'mp:bomb_dropped'; pos: [number, number, number] }
  | { type: 'mp:bomb_picked_up'; carrierId: string; carrierName: string }
  | { type: 'mp:bomb_defuse_state'; defusing: boolean; actorName: string; progress: number }
  | { type: 'mp:bomb_defused'; actorName: string }
  | { type: 'mp:bomb_exploded' }
  | {
      type: 'mp:clock';
      freezeTimeSec: number;
      timeRemainingSec: number;
      bombTimerSec: number;
      bombState: BombState;
    }
  | { type: 'mp:bots_snapshot'; bots: RemoteBotState[] }
  | { type: 'mp:bot_fire'; event: MpBotFireEvent }
  | { type: 'mp:hit_bot'; event: MpHitBotEvent };
