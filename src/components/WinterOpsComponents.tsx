import React, { useState } from 'react';
import {
  Check,
  Gift,
  Lock,
  Music,
  Snowflake,
  Sparkles,
  Target,
  UserCheck,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { WEAPON_SKINS, WEAPONS } from '../data/gameData';
import {
  CHRISTMAS_AVATARS,
  CHRISTMAS_BANNERS,
  WINTER_DAILY_MISSIONS,
  WINTER_LOGIN_REWARDS,
} from '../data/winterOpsData';
import type {
  ChristmasAvatarId,
  ChristmasBannerId,
  EquippedSkins,
  GameSettings,
  SkinWeaponId,
  WinterOpsProgressState,
} from '../types/game';
import { WeaponIcon } from './WeaponIcon';

const WINTER_SKIN_IDS = new Set([
  'ak_candy_cane',
  'm4_winter_frost',
  'awp_north_pole',
  'deagle_santa_gold',
  'knife_icicle',
]);

interface ChristmasAvatarBadgeProps {
  avatarId: ChristmasAvatarId;
  size?: 'hud' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const ChristmasAvatarBadge: React.FC<ChristmasAvatarBadgeProps> = ({
  avatarId,
  size = 'md',
  className = '',
}) => {
  const meta =
    CHRISTMAS_AVATARS.find((a) => a.id === avatarId) || CHRISTMAS_AVATARS[0];
  const dim =
    size === 'hud'
      ? 'h-7 w-7 sm:h-8 sm:w-8 rounded-[5px]'
      : size === 'sm'
        ? 'h-8 w-8 rounded-lg'
        : size === 'lg'
          ? 'h-14 w-14 rounded-lg'
          : 'h-10 w-10 rounded-lg';

  return (
    <div
      className={`${dim} relative flex shrink-0 items-center justify-center overflow-hidden border border-amber-400/60 shadow-md ${className}`}
      style={{ backgroundColor: meta.bgHex }}
      title={meta.name}
    >
      <svg
        viewBox="0 0 40 40"
        className="h-full w-full"
        aria-label={meta.name}
      >
        {/* Tactical shoulder silhouette */}
        <path
          d="M7 39 C8 30, 14 27, 20 27 C26 27, 32 30, 33 39 Z"
          fill="#0f172a"
          opacity="0.72"
        />
        {avatarId === 'santa_tac' && (
          <>
            {/* Santa Tactical Helmet + Hat */}
            <circle cx="20" cy="20" r="8" fill="#f1c29b" />
            <path d="M11 16 L20 6 L29 16 Z" fill="#dc2626" />
            <rect x="10" y="14" width="20" height="4" rx="2" fill="#f8fafc" />
            <circle cx="28" cy="8" r="2.5" fill="#f8fafc" />
            {/* Tactical NVG goggles & white beard */}
            <rect x="13" y="17" width="14" height="4" rx="1.2" fill="#0f172a" />
            <rect x="14.5" y="18" width="4.5" height="2" rx="0.5" fill="#38bdf8" />
            <rect x="21" y="18" width="4.5" height="2" rx="0.5" fill="#38bdf8" />
            <path d="M12 22 Q20 31 28 22 Q24 28 20 28 Q16 28 12 22 Z" fill="#f8fafc" />
          </>
        )}
        {avatarId === 'frost_ghost' && (
          <>
            {/* Frost Hood & Balaclava */}
            <path d="M9 30 Q9 10 20 8 Q31 10 31 30 Z" fill="#1e293b" />
            <circle cx="20" cy="19" r="7" fill="#bae6fd" />
            <rect x="13" y="16" width="14" height="4" rx="1.5" fill="#0c4a6e" />
            <circle cx="16.5" cy="18" r="1.4" fill="#fbbf24" />
            <circle cx="23.5" cy="18" r="1.4" fill="#fbbf24" />
            <path d="M15 24 L20 21 L25 24" stroke="#0f172a" strokeWidth="1.6" fill="none" />
          </>
        )}
        {avatarId === 'elf_sniper' && (
          <>
            {/* Recon Elf Beret + Scope Lens */}
            <circle cx="20" cy="20" r="7.5" fill="#e5b899" />
            <path d="M10 15 L19 7 L30 14 Z" fill="#15803d" />
            <rect x="12" y="14" width="16" height="3" rx="1" fill="#dc2626" />
            <circle cx="16.5" cy="19.5" r="2.5" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.2" />
            <circle cx="16.5" cy="19.5" r="1" fill="#ef4444" />
            <rect x="21" y="18.5" width="4" height="2" rx="0.8" fill="#1e293b" />
          </>
        )}
        {avatarId === 'snowman_ops' && (
          <>
            {/* Armored Snowman Helmet + Red Scarf */}
            <circle cx="20" cy="19" r="8" fill="#f8fafc" />
            <rect x="12" y="11" width="16" height="3.5" rx="1" fill="#0f172a" />
            <rect x="14" y="6.5" width="12" height="5" rx="1" fill="#1e293b" />
            <circle cx="17" cy="18" r="1.3" fill="#0f172a" />
            <circle cx="23" cy="18" r="1.3" fill="#0f172a" />
            <polygon points="20,19 26,21 20,22" fill="#f97316" />
            <rect x="12" y="25" width="16" height="4" rx="1.5" fill="#dc2626" />
          </>
        )}
        {avatarId === 'reindeer_heavy' && (
          <>
            {/* Tactical Antlers & Visor */}
            <path d="M13 13 L9 5 M11 9 L7 9 M27 13 L31 5 M29 9 L33 9" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
            <circle cx="20" cy="20" r="7.5" fill="#92400e" />
            <rect x="13" y="16" width="14" height="4" rx="1.5" fill="#1c1917" />
            <circle cx="20" cy="22.5" r="2.2" fill="#ef4444" />
            <rect x="15" y="17.2" width="10" height="1.6" rx="0.8" fill="#22c55e" />
          </>
        )}
        {/* Gold corner star accent */}
        <circle cx="34" cy="6" r="2" fill={meta.trimHex} />
      </svg>
    </div>
  );
};

interface WinterOpsEventPageProps {
  open: boolean;
  onClose: () => void;
  winterOpsState: WinterOpsProgressState;
  equippedSkins: EquippedSkins;
  settings: GameSettings;
  onChangeSettings: (s: GameSettings) => void;
  onClaimLoginDay: (day: number) => void;
  onClaimMission: (missionId: string) => void;
  onEquipSkin: (weaponId: SkinWeaponId, skinId: string) => void;
  onEquipAvatar: (avatarId: ChristmasAvatarId) => void;
  onEquipBanner: (bannerId: ChristmasBannerId) => void;
}

type EventTab = 'login' | 'missions' | 'skins' | 'profile';

export const WinterOpsEventPage: React.FC<WinterOpsEventPageProps> = ({
  open,
  onClose,
  winterOpsState,
  equippedSkins,
  settings,
  onChangeSettings,
  onClaimLoginDay,
  onClaimMission,
  onEquipSkin,
  onEquipAvatar,
  onEquipBanner,
}) => {
  const [tab, setTab] = useState<EventTab>('login');

  if (!open) return null;

  const christmasSkins = WEAPON_SKINS.filter((s) => WINTER_SKIN_IDS.has(s.id));
  const activeBanner =
    CHRISTMAS_BANNERS.find((b) => b.id === winterOpsState.equippedBannerId) ||
    CHRISTMAS_BANNERS[0];
  const activeAvatar =
    CHRISTMAS_AVATARS.find((a) => a.id === winterOpsState.equippedAvatarId) ||
    CHRISTMAS_AVATARS[0];

  const claimableLoginCount = WINTER_LOGIN_REWARDS.filter(
    (r) =>
      r.day <= winterOpsState.unlockedLoginDays &&
      !winterOpsState.claimedLoginDays.includes(r.day)
  ).length;
  const claimableMissionCount = WINTER_DAILY_MISSIONS.filter(
    (m) =>
      (winterOpsState.missionCounters[m.metric] || 0) >= m.target &&
      !winterOpsState.claimedMissionIds.includes(m.id)
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-[#0d141b] text-slate-100 shadow-2xl">
        {/* Festive Christmas Header */}
        <header className="relative flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/25 bg-gradient-to-r from-[#7f1d1d] via-[#14532d] to-[#0f172a] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-red-800/80 text-amber-300 shadow">
              <Snowflake className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-[11px] font-bold tracking-wider text-amber-300 uppercase">
                <span>Seasonal Event · All Maps Updated</span>
                <span className="rounded bg-red-900/80 px-2 py-0.5 text-[10px] text-amber-200 border border-amber-400/30">
                  Batas Klaim: 20 Des 2026
                </span>
              </div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-black tracking-wide text-white sm:text-xl">
                  WINTER OPS 2026
                </h2>
                <a
                  href="https://youtu.be/aBpYk9vuneE?si=1UldkLO0kguJokKZ"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-red-500 whitespace-nowrap"
                  title="Tonton Official Music Video di YouTube"
                >
                  <span>YouTube Bleachers</span>
                </a>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-lg border border-amber-400/40 bg-black/45 px-3 py-1.5 text-xs font-bold text-amber-300 tabular-nums whitespace-nowrap">
              {winterOpsState.eventPoints} Poin Natal
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onChangeSettings({ ...settings, snowEnabled: !settings.snowEnabled });
              }}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                settings.snowEnabled
                  ? 'border-sky-300/60 bg-sky-500/25 text-white'
                  : 'border-white/20 bg-black/35 text-slate-300'
              }`}
            >
              <Snowflake className="h-3.5 w-3.5" />
              <span>Salju: {settings.snowEnabled ? 'ON' : 'OFF'}</span>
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
              className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                settings.christmasMusicEnabled
                  ? 'border-emerald-300/60 bg-emerald-600/30 text-white'
                  : 'border-white/20 bg-black/35 text-slate-300'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              <span>Musik: {settings.christmasMusicEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-black/40 text-white transition hover:bg-red-700/80"
              aria-label="Tutup Event Winter Ops 2026"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Navigation Tabs */}
        <nav className="flex flex-wrap gap-2 border-b border-white/10 bg-[#101820] px-4 py-2.5 sm:px-6">
          {(
            [
              ['login', 'Hadiah Login', Gift, claimableLoginCount],
              ['missions', 'Misi Harian', Target, claimableMissionCount],
              ['skins', 'Skin Natal', Sparkles, 0],
              ['profile', 'Avatar & Banner', UserCheck, 0],
            ] as const
          ).map(([key, label, Icon, badge]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setTab(key);
                }}
                className={`flex min-h-[38px] items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                  active
                    ? 'border-amber-400 bg-gradient-to-r from-red-700 to-emerald-800 text-white shadow'
                    : 'border-white/10 bg-[#15202b] text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-amber-300" />
                <span>{label}</span>
                {badge > 0 && (
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 tabular-nums">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Scrollable Tab Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Bleachers Collab Featured Banner */}
          <div className="relative overflow-hidden rounded-2xl border-2 border-amber-400/40 bg-gradient-to-r from-[#170e28] via-[#0f172a] to-[#12281a] p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row items-center gap-4">
            <div className="h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-amber-400/50 shadow-md">
              <img
                src="/src/assets/images/bleachers_collab_poster_1796468456681.jpg"
                alt="Bleachers Collab Poster"
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="flex-1 text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300 uppercase">
                🎵 Official In-Game MP3 Soundtrack Collab
              </div>
              <h3 className="mt-1 font-display text-base sm:text-lg font-black text-white">
                Bleachers — Merry Christmas Please Don&apos;t Call
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                Lagu resmi kolaborasi diputar dalam game format MP3 di lobi. Poster kolaborasi terpasang di dinding seluruh map! Batas event: <span className="font-bold text-rose-300">20 Desember 2026</span>.
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onChangeSettings({
                      ...settings,
                      christmasMusicEnabled: !settings.christmasMusicEnabled,
                    });
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition shadow ${
                    settings.christmasMusicEnabled
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-white/10 hover:bg-white/20 text-slate-300'
                  }`}
                >
                  <Music className="h-3.5 w-3.5" />
                  <span>{settings.christmasMusicEnabled ? 'Jeda Lagu MP3' : 'Putar Lagu MP3'}</span>
                </button>
                <a
                  href="https://youtu.be/aBpYk9vuneE?si=1UldkLO0kguJokKZ"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-500 px-3 py-1.5 text-xs font-bold text-white transition shadow"
                >
                  <span>Video Klip YouTube</span>
                </a>
              </div>
            </div>
          </div>
          {tab === 'login' && (
            <div>
              <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    Christmas Login Rewards (7 Hari)
                  </h3>
                  <p className="text-xs text-slate-300">
                    Klaim hadiah eksklusif Winter Ops 2026 setiap hari login. Hari terbuka:{' '}
                    <span className="font-bold text-amber-300 tabular-nums">
                      {winterOpsState.unlockedLoginDays}/7
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {WINTER_LOGIN_REWARDS.map((item) => {
                  const unlocked = item.day <= winterOpsState.unlockedLoginDays;
                  const claimed = winterOpsState.claimedLoginDays.includes(item.day);
                  return (
                    <div
                      key={item.day}
                      className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                        claimed
                          ? 'border-emerald-500/40 bg-emerald-950/35'
                          : unlocked
                            ? 'border-amber-400/60 bg-gradient-to-b from-red-950/50 to-[#111922]'
                            : 'border-white/10 bg-[#121a23]/80 opacity-80'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-mono-hud text-xs font-bold text-amber-300 tabular-nums">
                            HARI {item.day}
                          </span>
                          {claimed ? (
                            <Check className="h-4 w-4 text-emerald-400" />
                          ) : !unlocked ? (
                            <Lock className="h-4 w-4 text-slate-500" />
                          ) : (
                            <Gift className="h-4 w-4 text-amber-300" />
                          )}
                        </div>
                        <div className="mt-2 font-display text-sm font-bold text-white">
                          {item.title}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">
                          {item.rewardLabel}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!unlocked || claimed}
                        onClick={() => {
                          soundEngine.playBuyPurchase();
                          onClaimLoginDay(item.day);
                        }}
                        className={`mt-4 min-h-[38px] w-full rounded-lg px-3 py-2 text-xs font-bold transition ${
                          claimed
                            ? 'bg-emerald-700/40 text-emerald-200 cursor-default'
                            : unlocked
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                              : 'bg-white/10 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {claimed ? 'Sudah Diklaim' : unlocked ? 'Klaim Hadiah' : 'Terkunci'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'missions' && (
            <div>
              <div className="mb-4">
                <h3 className="font-display text-base font-bold text-white">
                  Daily Christmas Missions
                </h3>
                <p className="text-xs text-slate-300">
                  Progres dihitung otomatis dari pertempuran nyata di Sandstorm Bazaar, Oasis Kasbah,
                  Jade Ruins, dan Frostbite Outpost.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {WINTER_DAILY_MISSIONS.map((m) => {
                  const val = winterOpsState.missionCounters[m.metric] || 0;
                  const pct = Math.min(100, Math.round((val / m.target) * 100));
                  const completed = val >= m.target;
                  const claimed = winterOpsState.claimedMissionIds.includes(m.id);

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col justify-between rounded-xl border p-4 ${
                        claimed
                          ? 'border-emerald-500/40 bg-emerald-950/30'
                          : completed
                            ? 'border-amber-400/60 bg-red-950/40'
                            : 'border-white/12 bg-[#131c26]'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="font-display text-sm font-bold text-white">{m.title}</h4>
                            <p className="mt-1 text-xs text-slate-300">{m.description}</p>
                          </div>
                          <span className="shrink-0 rounded bg-black/45 px-2 py-1 text-[11px] font-bold text-amber-300 tabular-nums">
                            {Math.min(val, m.target)}/{m.target}
                          </span>
                        </div>

                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/50">
                          <div
                            className="h-full bg-gradient-to-r from-red-500 via-amber-400 to-emerald-400 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-emerald-300">
                          {m.rewardLabel}
                        </span>
                        <button
                          type="button"
                          disabled={!completed || claimed}
                          onClick={() => {
                            soundEngine.playBuyPurchase();
                            onClaimMission(m.id);
                          }}
                          className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                            claimed
                              ? 'bg-emerald-700/40 text-emerald-200 cursor-default'
                              : completed
                                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                : 'bg-white/10 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {claimed ? 'Selesai' : completed ? 'Klaim' : 'Berlangsung'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'skins' && (
            <div>
              <div className="mb-4">
                <h3 className="font-display text-base font-bold text-white">
                  Christmas Weapon Skins · Edisi Winter Ops 2026
                </h3>
                <p className="text-xs text-slate-300">
                  Pasang skin Natal langsung untuk tampilan Lobby 3D dan senjata saat bertempur.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {christmasSkins.map((skin) => {
                  const isEquipped = equippedSkins[skin.weaponId] === skin.id;
                  return (
                    <div
                      key={skin.id}
                      className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                        isEquipped
                          ? 'border-amber-400 bg-gradient-to-br from-red-950/55 via-[#131c26] to-emerald-950/50'
                          : 'border-white/15 bg-[#121a24]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-amber-300 uppercase">
                            {WEAPONS[skin.weaponId].shortName}
                          </span>
                          <span className="text-[11px] font-semibold text-emerald-300">
                            {skin.rarity}
                          </span>
                        </div>

                        <div className="my-3 flex h-16 items-center justify-center rounded-lg border border-white/10 bg-black/35 px-4">
                          <WeaponIcon
                            weaponId={skin.weaponId}
                            className="h-10 w-28"
                            primaryColor={skin.primaryColor}
                            accentColor={skin.accentColor}
                          />
                        </div>

                        <div className="font-display text-sm font-bold text-white">
                          {skin.name}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onEquipSkin(skin.weaponId, skin.id);
                        }}
                        className={`mt-4 min-h-[38px] w-full rounded-lg px-3 py-2 text-xs font-bold transition ${
                          isEquipped
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        }`}
                      >
                        {isEquipped ? 'Sedang Terpasang' : 'Pasang Skin'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              {/* Live Banner + Avatar Preview */}
              <div
                className={`flex flex-col justify-between gap-4 rounded-xl border bg-gradient-to-r p-4 sm:flex-row sm:items-center ${activeBanner.gradientClass}`}
                style={{ borderColor: activeBanner.borderHex }}
              >
                <div className="flex items-center gap-3.5">
                  <ChristmasAvatarBadge avatarId={activeAvatar.id} size="lg" />
                  <div>
                    <div className={`text-[11px] font-bold uppercase ${activeBanner.accentTextClass}`}>
                      {activeBanner.name}
                    </div>
                    <div className="font-display text-base font-black text-white">
                      {activeAvatar.name}
                    </div>
                    <div className="text-xs text-slate-200">
                      {activeAvatar.title} · Winter Ops 2026
                    </div>
                  </div>
                </div>
                <div className="text-xs font-semibold text-amber-200">
                  Tampil otomatis di Lobby Utama
                </div>
              </div>

              {/* Avatar Picker */}
              <div>
                <h4 className="mb-2.5 font-display text-sm font-bold text-white">
                  Christmas Profile Avatar
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {CHRISTMAS_AVATARS.map((av) => {
                    const unlocked = winterOpsState.unlockedAvatars.includes(av.id);
                    const equipped = winterOpsState.equippedAvatarId === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onEquipAvatar(av.id);
                        }}
                        className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                          equipped
                            ? 'border-amber-400 bg-red-950/45'
                            : unlocked
                              ? 'border-white/15 bg-[#131c26] hover:border-white/35'
                              : 'border-white/10 bg-[#0e151d] opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <ChristmasAvatarBadge avatarId={av.id} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-display text-xs font-bold text-white">
                            {av.name}
                          </div>
                          <div className="truncate text-[11px] text-slate-300">{av.title}</div>
                        </div>
                        <span className="text-[11px] font-bold text-amber-300">
                          {equipped ? 'Aktif' : unlocked ? 'Pakai' : 'Terkunci'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Banner Picker */}
              <div>
                <h4 className="mb-2.5 font-display text-sm font-bold text-white">
                  Christmas Banner
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {CHRISTMAS_BANNERS.map((bn) => {
                    const unlocked = winterOpsState.unlockedBanners.includes(bn.id);
                    const equipped = winterOpsState.equippedBannerId === bn.id;
                    return (
                      <button
                        key={bn.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onEquipBanner(bn.id);
                        }}
                        className={`flex items-center justify-between rounded-xl border bg-gradient-to-r p-3.5 text-left transition ${bn.gradientClass} ${
                          equipped
                            ? 'ring-2 ring-amber-400'
                            : unlocked
                              ? 'opacity-90 hover:opacity-100'
                              : 'opacity-45 cursor-not-allowed'
                        }`}
                        style={{ borderColor: bn.borderHex }}
                      >
                        <div>
                          <div className="font-display text-sm font-bold text-white">{bn.name}</div>
                          <div className="text-xs text-slate-200">{bn.subtitle}</div>
                        </div>
                        <span className="rounded bg-black/50 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                          {equipped ? 'Terpasang' : unlocked ? 'Pasang' : 'Klaim Event'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
