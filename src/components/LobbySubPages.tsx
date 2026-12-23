import React, { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Copy,
  Diamond,
  Gift,
  Lock,
  Mail,
  Shield,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { WEAPON_SKINS, WEAPONS } from '../data/gameData';
import {
  buildLeaderboard,
  computePlayerProgression,
  RANK_TIERS,
  SHOP_CATALOG,
  TACTICAL_INBOX_MESSAGES,
  type LobbyAccountState,
  type ShopCatalogItem,
} from '../data/lobbyMeta';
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
  SkinWeaponId,
  WinterOpsProgressState,
} from '../types/game';
import { WeaponIcon } from './WeaponIcon';
import { ChristmasAvatarBadge } from './WinterOpsComponents';

const SKIN_WEAPONS: SkinWeaponId[] = ['ak47', 'm4a1', 'awp', 'deagle', 'knife'];

const PANEL_SHELL =
  'pointer-events-auto mx-auto flex h-full max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#111827]/[0.96] shadow-2xl';

interface PanelHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClose: () => void;
  rightSlot?: React.ReactNode;
}

const PanelHeader: React.FC<PanelHeaderProps> = ({
  icon,
  title,
  subtitle,
  onClose,
  rightSlot,
}) => (
  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0d1320] px-4 py-3 sm:px-5">
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFC928]/15 text-[#FFC928] ring-1 ring-[#FFC928]/35">
        {icon}
      </div>
      <div className="min-w-0">
        <h2 className="truncate font-display text-base font-extrabold tracking-wide text-[#F5F5F5] uppercase sm:text-lg">
          {title}
        </h2>
        <p className="truncate text-[11px] text-slate-400">{subtitle}</p>
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-2">
      {rightSlot}
      <button
        type="button"
        onClick={() => {
          soundEngine.playUiClick();
          onClose();
        }}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-slate-300 transition hover:bg-white/15 hover:text-white active:scale-95"
        aria-label="Close panel"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  </div>
);

/* ============================== LOCKER VIEW ============================== */

interface LockerViewProps {
  equippedSkins: EquippedSkins;
  onEquipSkin: (weaponId: SkinWeaponId, skinId: string) => void;
  lobbyAccount: LobbyAccountState;
  winterOpsState: WinterOpsProgressState;
  onEquipAvatar: (id: ChristmasAvatarId) => void;
  onEquipBanner: (id: ChristmasBannerId) => void;
  onOpenShop: () => void;
  onClose: () => void;
}

export const LockerView: React.FC<LockerViewProps> = ({
  equippedSkins,
  onEquipSkin,
  lobbyAccount,
  winterOpsState,
  onEquipAvatar,
  onEquipBanner,
  onOpenShop,
  onClose,
}) => {
  const [section, setSection] = useState<'skins' | 'avatars' | 'banners'>('skins');
  const [activeWeapon, setActiveWeapon] = useState<SkinWeaponId>('ak47');

  const ownedSkins = new Set(lobbyAccount.unlockedSkinIds);
  const ownedAvatars = new Set(winterOpsState.unlockedAvatars);
  const ownedBanners = new Set(winterOpsState.unlockedBanners);

  const skinsForWeapon = WEAPON_SKINS.filter((s) => s.weaponId === activeWeapon);

  return (
    <div className={`${PANEL_SHELL} lobby-panel-enter`}>
      <PanelHeader
        icon={<Shield className="h-4 w-4" />}
        title="Locker"
        subtitle="Manage owned weapon finishes, operator avatars, and profile banners"
        onClose={onClose}
        rightSlot={
          <div className="flex items-center rounded-lg border border-white/12 bg-[#090d16] p-0.5">
            {(
              [
                ['skins', 'Skins'],
                ['avatars', 'Avatars'],
                ['banners', 'Banners'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSection(id);
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                  section === id
                    ? 'bg-[#FFC928] text-[#111827]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        {section === 'skins' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {SKIN_WEAPONS.map((wId) => {
                const active = activeWeapon === wId;
                return (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActiveWeapon(wId);
                    }}
                    className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition active:scale-95 ${
                      active
                        ? 'border-[#FFC928] bg-[#FFC928]/15 text-[#FFC928]'
                        : 'border-white/10 bg-[#0b101b] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <WeaponIcon
                      weaponId={wId}
                      className="h-4 w-8"
                      primaryColor="#F5F5F5"
                      accentColor={active ? '#FFC928' : '#19BCEB'}
                    />
                    <span>{WEAPONS[wId].shortName}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {skinsForWeapon.map((skin) => {
                const unlocked = ownedSkins.has(skin.id);
                const equipped = equippedSkins[activeWeapon] === skin.id;
                return (
                  <div
                    key={skin.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-3 transition ${
                      equipped
                        ? 'border-[#FFC928] bg-[#FFC928]/10'
                        : 'border-white/10 bg-[#0b101b] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-bold text-[#F5F5F5]">
                          {skin.name}
                        </div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          {skin.rarity}
                        </div>
                      </div>
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/15"
                        style={{ backgroundColor: skin.accentColor }}
                      />
                    </div>

                    <div className="flex h-14 items-center justify-center rounded-lg bg-[#111827] px-3">
                      <WeaponIcon
                        weaponId={activeWeapon}
                        className="h-9 w-24"
                        primaryColor={skin.primaryColor}
                        accentColor={skin.accentColor}
                      />
                    </div>

                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onEquipSkin(activeWeapon, skin.id);
                        }}
                        className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition active:scale-95 ${
                          equipped
                            ? 'bg-[#FFC928] text-[#111827]'
                            : 'border border-white/15 bg-white/5 text-[#F5F5F5] hover:bg-white/15'
                        }`}
                      >
                        {equipped && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        <span>{equipped ? 'EQUIPPED' : 'EQUIP'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onOpenShop();
                        }}
                        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[#19BCEB]/40 bg-[#19BCEB]/10 text-xs font-bold text-[#19BCEB] transition hover:bg-[#19BCEB]/20 active:scale-95"
                      >
                        <Lock className="h-3 w-3" />
                        <span>UNLOCK IN SHOP</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {section === 'avatars' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {CHRISTMAS_AVATARS.map((av) => {
              const unlocked = ownedAvatars.has(av.id);
              const equipped = winterOpsState.equippedAvatarId === av.id;
              return (
                <div
                  key={av.id}
                  className={`flex flex-col items-center gap-2.5 rounded-xl border p-3.5 text-center transition ${
                    equipped
                      ? 'border-[#FFC928] bg-[#FFC928]/10'
                      : 'border-white/10 bg-[#0b101b]'
                  }`}
                >
                  <ChristmasAvatarBadge avatarId={av.id} size="lg" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-xs font-bold text-[#F5F5F5]">
                      {av.name}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">{av.title}</div>
                  </div>
                  {unlocked ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onEquipAvatar(av.id);
                      }}
                      className={`h-8 w-full rounded-lg text-[11px] font-extrabold transition active:scale-95 ${
                        equipped
                          ? 'bg-[#FFC928] text-[#111827]'
                          : 'border border-white/15 bg-white/5 text-white hover:bg-white/15'
                      }`}
                    >
                      {equipped ? 'EQUIPPED' : 'EQUIP'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onOpenShop();
                      }}
                      className="flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-[#19BCEB]/40 bg-[#19BCEB]/10 text-[11px] font-bold text-[#19BCEB] hover:bg-[#19BCEB]/20"
                    >
                      <Lock className="h-3 w-3" />
                      <span>SHOP</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {section === 'banners' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {CHRISTMAS_BANNERS.map((bn) => {
              const unlocked = ownedBanners.has(bn.id);
              const equipped = winterOpsState.equippedBannerId === bn.id;
              return (
                <div
                  key={bn.id}
                  className={`overflow-hidden rounded-xl border transition ${
                    equipped ? 'border-[#FFC928]' : 'border-white/12'
                  }`}
                >
                  <div
                    className={`flex h-20 items-end justify-between bg-gradient-to-r p-3 ${bn.gradientClass}`}
                  >
                    <div>
                      <div className="font-display text-sm font-extrabold text-white drop-shadow">
                        {bn.name}
                      </div>
                      <div className={`text-[11px] font-semibold ${bn.accentTextClass}`}>
                        {bn.subtitle}
                      </div>
                    </div>
                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onEquipBanner(bn.id);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-extrabold transition active:scale-95 ${
                          equipped
                            ? 'bg-[#FFC928] text-[#111827]'
                            : 'bg-[#111827]/85 text-white hover:bg-[#111827]'
                        }`}
                      >
                        {equipped ? 'EQUIPPED' : 'EQUIP'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onOpenShop();
                        }}
                        className="flex items-center gap-1 rounded-lg bg-[#111827]/85 px-3 py-1.5 text-[11px] font-bold text-[#19BCEB]"
                      >
                        <Lock className="h-3 w-3" />
                        <span>SHOP</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================== SHOP VIEW ============================== */

interface ShopViewProps {
  lobbyAccount: LobbyAccountState;
  winterOpsState: WinterOpsProgressState;
  onPurchaseItem: (item: ShopCatalogItem) => boolean;
  onEquipPurchased: (item: ShopCatalogItem) => void;
  onClose: () => void;
}

export const ShopView: React.FC<ShopViewProps> = ({
  lobbyAccount,
  winterOpsState,
  onPurchaseItem,
  onEquipPurchased,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'skin' | 'avatar' | 'banner'>('all');
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  const items = SHOP_CATALOG.filter((it) => filter === 'all' || it.kind === filter);
  const ownedSkins = new Set(lobbyAccount.unlockedSkinIds);
  const ownedAvatars = new Set(winterOpsState.unlockedAvatars);
  const ownedBanners = new Set(winterOpsState.unlockedBanners);

  const isOwned = (it: ShopCatalogItem) => {
    if (it.kind === 'skin' && it.skinId) return ownedSkins.has(it.skinId);
    if (it.kind === 'avatar' && it.avatarId) return ownedAvatars.has(it.avatarId);
    if (it.kind === 'banner' && it.bannerId) return ownedBanners.has(it.bannerId);
    return false;
  };

  const handleBuy = (it: ShopCatalogItem) => {
    soundEngine.playUiClick();
    const ok = onPurchaseItem(it);
    if (ok) {
      setFeedback({ text: `Unlocked ${it.title}!`, ok: true });
    } else {
      setFeedback({
        text: `Not enough ${it.currency === 'diamond' ? 'Diamonds' : 'Gold'} for ${it.title}.`,
        ok: false,
      });
    }
  };

  return (
    <div className={`${PANEL_SHELL} lobby-panel-enter`}>
      <PanelHeader
        icon={<ShoppingBag className="h-4 w-4" />}
        title="Tactical Shop"
        subtitle="Spend Gold & Diamonds to unlock finishes, avatars, and profile banners"
        onClose={onClose}
        rightSlot={
          <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
            <span className="flex items-center gap-1 rounded-lg border border-[#FFC928]/35 bg-[#FFC928]/10 px-2.5 py-1 text-[#FFC928]">
              <Coins className="h-3.5 w-3.5" />
              {lobbyAccount.gold.toLocaleString()}
            </span>
            <span className="flex items-center gap-1 rounded-lg border border-[#19BCEB]/35 bg-[#19BCEB]/10 px-2.5 py-1 text-[#19BCEB]">
              <Diamond className="h-3.5 w-3.5" />
              {lobbyAccount.diamonds.toLocaleString()}
            </span>
          </div>
        }
      />

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0b101b] px-4 py-2 sm:px-5">
        <div className="flex items-center gap-1.5">
          {(
            [
              ['all', 'All Items'],
              ['skin', 'Skins'],
              ['avatar', 'Avatars'],
              ['banner', 'Banners'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setFilter(id);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                filter === id
                  ? 'bg-[#FFC928] text-[#111827]'
                  : 'bg-white/5 text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {feedback && (
          <span
            className={`text-xs font-bold ${
              feedback.ok ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {feedback.text}
          </span>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const owned = isOwned(item);
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#0b101b] p-3.5 transition hover:border-white/25"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        item.rarity === 'Legendaris'
                          ? 'text-[#FFC928]'
                          : item.rarity === 'Terbatas'
                            ? 'text-[#19BCEB]'
                            : 'text-slate-400'
                      }`}
                    >
                      {item.rarity}
                    </span>
                    <div className="truncate font-display text-sm font-extrabold text-[#F5F5F5]">
                      {item.title}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">{item.subtitle}</div>
                  </div>
                </div>

                <div className="flex h-16 items-center justify-center rounded-lg bg-[#111827] px-3">
                  {item.kind === 'skin' && item.weaponId && (
                    <WeaponIcon
                      weaponId={item.weaponId}
                      className="h-10 w-28"
                      primaryColor={item.primaryColor || '#e2e8f0'}
                      accentColor={item.accentColor}
                    />
                  )}
                  {item.kind === 'avatar' && item.avatarId && (
                    <ChristmasAvatarBadge avatarId={item.avatarId} size="md" />
                  )}
                  {item.kind === 'banner' && (
                    <div
                      className="h-8 w-full rounded-md border"
                      style={{
                        borderColor: item.accentColor,
                        background: `linear-gradient(90deg, #111827, ${item.accentColor}55, #111827)`,
                      }}
                    />
                  )}
                </div>

                {owned ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onEquipPurchased(item);
                    }}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-xs font-extrabold text-emerald-300 transition hover:bg-emerald-500/25 active:scale-95"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>OWNED · EQUIP</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleBuy(item)}
                    className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition active:scale-95 ${
                      item.currency === 'diamond'
                        ? 'bg-[#19BCEB] text-[#111827] hover:bg-[#38bdf8]'
                        : 'bg-[#FFC928] text-[#111827] hover:bg-[#E9A91B]'
                    }`}
                  >
                    {item.currency === 'diamond' ? (
                      <Diamond className="h-3.5 w-3.5" />
                    ) : (
                      <Coins className="h-3.5 w-3.5" />
                    )}
                    <span className="tabular-nums">{item.price.toLocaleString()}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================== EVENT VIEW ============================== */

interface EventViewProps {
  winterOpsState: WinterOpsProgressState;
  onClaimLoginDay: (day: number) => void;
  onClaimMission: (missionId: string) => void;
  onClose: () => void;
}

export const EventView: React.FC<EventViewProps> = ({
  winterOpsState,
  onClaimLoginDay,
  onClaimMission,
  onClose,
}) => {
  const [subTab, setSubTab] = useState<'login' | 'missions'>('login');

  return (
    <div className={`${PANEL_SHELL} lobby-panel-enter`}>
      <PanelHeader
        icon={<Gift className="h-4 w-4" />}
        title="Desert & Winter Events"
        subtitle="Complete daily combat missions & claim 7-day supply drops"
        onClose={onClose}
        rightSlot={
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 rounded-lg border border-[#FFC928]/35 bg-[#FFC928]/10 px-2.5 py-1 font-mono-hud text-xs font-bold text-[#FFC928] tabular-nums sm:flex">
              <Sparkles className="h-3 w-3" />
              {winterOpsState.eventPoints} PTS
            </span>
            <div className="flex rounded-lg border border-white/12 bg-[#090d16] p-0.5">
              {(
                [
                  ['login', '7-Day Login'],
                  ['missions', 'Missions'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSubTab(id);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                    subTab === id
                      ? 'bg-[#FFC928] text-[#111827]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        {subTab === 'login' ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {WINTER_LOGIN_REWARDS.map((r) => {
              const unlocked = r.day <= winterOpsState.unlockedLoginDays;
              const claimed = winterOpsState.claimedLoginDays.includes(r.day);
              return (
                <div
                  key={r.day}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 ${
                    claimed
                      ? 'border-emerald-500/30 bg-emerald-500/5'
                      : unlocked
                        ? 'border-[#FFC928] bg-[#FFC928]/10'
                        : 'border-white/10 bg-[#0b101b] opacity-70'
                  }`}
                >
                  <div>
                    <div className="font-mono-hud text-[11px] font-bold uppercase text-[#FFC928]">
                      Day {r.day}
                    </div>
                    <div className="font-display text-sm font-extrabold text-[#F5F5F5]">
                      {r.title.replace(/^Hari \d+ · /, '')}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-300">{r.rewardLabel}</div>
                    <div className="mt-1 text-[10px] font-bold text-[#19BCEB]">
                      +500 Gold Bonus
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!unlocked || claimed}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onClaimLoginDay(r.day);
                    }}
                    className={`flex h-8 w-full items-center justify-center gap-1 rounded-lg text-xs font-extrabold transition ${
                      claimed
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : unlocked
                          ? 'bg-[#FFC928] text-[#111827] hover:bg-[#E9A91B] active:scale-95'
                          : 'bg-white/5 text-slate-500'
                    }`}
                  >
                    {claimed ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>CLAIMED</span>
                      </>
                    ) : unlocked ? (
                      <span>CLAIM</span>
                    ) : (
                      <>
                        <Lock className="h-3 w-3" />
                        <span>LOCKED</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {WINTER_DAILY_MISSIONS.map((m) => {
              const progress = winterOpsState.missionCounters[m.metric] || 0;
              const pct = Math.min(100, Math.round((progress / m.target) * 100));
              const done = progress >= m.target;
              const claimed = winterOpsState.claimedMissionIds.includes(m.id);
              return (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#0b101b] p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-extrabold text-[#F5F5F5]">
                        {m.title}
                      </span>
                      <span className="text-[11px] font-bold text-[#FFC928]">
                        {m.rewardLabel} · +600 Gold
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{m.description}</p>
                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#FFC928] to-[#E9A91B] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono-hud text-[11px] font-bold text-slate-300 tabular-nums">
                        {Math.min(progress, m.target)}/{m.target}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!done || claimed}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onClaimMission(m.id);
                    }}
                    className={`h-9 shrink-0 rounded-lg px-5 text-xs font-extrabold transition ${
                      claimed
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : done
                          ? 'bg-[#FFC928] text-[#111827] hover:bg-[#E9A91B] active:scale-95'
                          : 'bg-white/5 text-slate-500'
                    }`}
                  >
                    {claimed ? 'CLAIMED' : done ? 'CLAIM' : 'IN PROGRESS'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================== LEADERBOARD VIEW ============================== */

interface LeaderboardViewProps {
  playerName: string;
  clanTag: string;
  winterOpsState: WinterOpsProgressState;
  onClose: () => void;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  playerName,
  clanTag,
  winterOpsState,
  onClose,
}) => {
  const prog = computePlayerProgression(undefined, winterOpsState);
  const rows = buildLeaderboard(
    playerName,
    clanTag,
    prog.level,
    prog.career.totalKills,
    prog.kdRatio,
    prog.winRate,
    prog.xpTotal
  );

  return (
    <div className={`${PANEL_SHELL} lobby-panel-enter`}>
      <PanelHeader
        icon={<Trophy className="h-4 w-4" />}
        title="Global Leaderboard"
        subtitle="Top Strike One tactical operators ranked by combat rating"
        onClose={onClose}
      />

      <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-5">
        <table className="w-full min-w-[540px] border-separate border-spacing-y-1.5 text-left text-xs">
          <thead>
            <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <th className="px-3 py-1.5">Rank</th>
              <th className="px-3 py-1.5">Operative</th>
              <th className="px-3 py-1.5 text-right">Level</th>
              <th className="px-3 py-1.5 text-right">Kills</th>
              <th className="px-3 py-1.5 text-right">K/D</th>
              <th className="px-3 py-1.5 text-right">Win Rate</th>
              <th className="px-3 py-1.5 text-right">Score</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={`${r.name}_${r.rank}`}
                className={`rounded-xl transition ${
                  r.isSelf
                    ? 'bg-[#FFC928]/15 text-white ring-1 ring-[#FFC928]/60'
                    : 'bg-[#0b101b] text-slate-200'
                }`}
              >
                <td className="rounded-l-xl px-3 py-2.5 font-mono-hud font-extrabold">
                  <span
                    className={
                      r.rank === 1
                        ? 'text-[#FFC928]'
                        : r.rank === 2
                          ? 'text-slate-200'
                          : r.rank === 3
                            ? 'text-[#E9A91B]'
                            : 'text-slate-400'
                    }
                  >
                    #{r.rank}
                  </span>
                </td>
                <td className="px-3 py-2.5 font-display text-sm font-bold">
                  <span className="mr-1.5 text-[10px] font-bold text-[#19BCEB]">
                    [{r.clanTag}]
                  </span>
                  {r.name}
                  {r.isSelf && (
                    <span className="ml-2 text-[10px] font-bold uppercase text-[#FFC928]">
                      YOU
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-mono-hud tabular-nums">
                  Lv.{r.level}
                </td>
                <td className="px-3 py-2.5 text-right font-mono-hud tabular-nums">
                  {r.kills.toLocaleString()}
                </td>
                <td className="px-3 py-2.5 text-right font-mono-hud font-bold text-[#19BCEB] tabular-nums">
                  {r.kd}
                </td>
                <td className="px-3 py-2.5 text-right font-mono-hud tabular-nums">
                  {r.winRate}
                </td>
                <td className="rounded-r-xl px-3 py-2.5 text-right font-mono-hud font-extrabold text-[#FFC928] tabular-nums">
                  {r.score.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ============================== CLAN VIEW ============================== */

interface ClanViewProps {
  lobbyAccount: LobbyAccountState;
  playerName: string;
  onUpdateClan: (name: string, tag: string, motto: string) => void;
  onClose: () => void;
}

export const ClanView: React.FC<ClanViewProps> = ({
  lobbyAccount,
  playerName,
  onUpdateClan,
  onClose,
}) => {
  const [name, setName] = useState(lobbyAccount.clanName);
  const [tag, setTag] = useState(lobbyAccount.clanTag);
  const [motto, setMotto] = useState(lobbyAccount.clanMotto);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSave = () => {
    soundEngine.playUiClick();
    const cleanName = name.trim() || 'Garuda Strike Ops';
    const cleanTag = (tag.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)) || 'GSO';
    const cleanMotto = motto.trim() || 'One Squad · One Target';
    onUpdateClan(cleanName, cleanTag, cleanMotto);
    setNotice('Clan profile saved!');
    window.setTimeout(() => setNotice(null), 2200);
  };

  const handleCopyInvite = async () => {
    soundEngine.playUiClick();
    try {
      await navigator.clipboard.writeText(`STRIKE-ONE CLAN [${lobbyAccount.clanTag}] ${lobbyAccount.clanName}`);
      setNotice('Clan invite copied!');
    } catch {
      setNotice(`Invite Tag: [${lobbyAccount.clanTag}]`);
    }
    window.setTimeout(() => setNotice(null), 2200);
  };

  return (
    <div className={`${PANEL_SHELL} lobby-panel-enter`}>
      <PanelHeader
        icon={<Users className="h-4 w-4" />}
        title={`[${lobbyAccount.clanTag}] ${lobbyAccount.clanName}`}
        subtitle={lobbyAccount.clanMotto}
        onClose={onClose}
        rightSlot={
          <button
            type="button"
            onClick={handleCopyInvite}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[#19BCEB]/40 bg-[#19BCEB]/12 px-3 text-xs font-bold text-[#19BCEB] transition hover:bg-[#19BCEB]/25 active:scale-95"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy Invite</span>
          </button>
        }
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:grid-cols-12 sm:p-5">
        <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0b101b] p-4 sm:col-span-5">
          <div className="font-display text-sm font-extrabold text-[#FFC928] uppercase">
            Edit Clan Identity
          </div>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
            Clan Name
            <input
              type="text"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 rounded-lg border border-white/15 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FFC928]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
            Tag (max 5 chars)
            <input
              type="text"
              maxLength={5}
              value={tag}
              onChange={(e) => setTag(e.target.value.toUpperCase())}
              className="h-9 rounded-lg border border-white/15 bg-[#111827] px-3 font-mono-hud text-sm uppercase text-[#19BCEB] outline-none focus:border-[#FFC928]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
            Motto
            <input
              type="text"
              maxLength={48}
              value={motto}
              onChange={(e) => setMotto(e.target.value)}
              className="h-9 rounded-lg border border-white/15 bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FFC928]"
            />
          </label>
          <button
            type="button"
            onClick={handleSave}
            className="mt-1 h-9 rounded-lg bg-[#FFC928] font-display text-xs font-extrabold uppercase tracking-wider text-[#111827] transition hover:bg-[#E9A91B] active:scale-95"
          >
            Save Clan Changes
          </button>
          {notice && <div className="text-center text-xs font-bold text-emerald-400">{notice}</div>}
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#0b101b] p-4 sm:col-span-7">
          <div className="font-display text-sm font-extrabold text-[#F5F5F5] uppercase">
            Squad Roster ({lobbyAccount.clanMembers.length + 1} Members)
          </div>
          <div className="flex items-center justify-between rounded-lg border border-[#FFC928]/40 bg-[#FFC928]/10 px-3 py-2.5">
            <div>
              <div className="font-display text-sm font-bold text-white">
                {playerName} <span className="text-[10px] text-[#FFC928]">(LEADER)</span>
              </div>
              <div className="text-[11px] text-slate-300">Active Commander</div>
            </div>
            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Online
            </span>
          </div>
          {lobbyAccount.clanMembers.map((mem) => (
            <div
              key={mem.name}
              className="flex items-center justify-between rounded-lg border border-white/10 bg-[#111827] px-3 py-2.5"
            >
              <div>
                <div className="font-display text-sm font-bold text-slate-100">
                  {mem.name}
                </div>
                <div className="text-[11px] text-slate-400">
                  {mem.role} · K/D {mem.kd}
                </div>
              </div>
              <span
                className={`flex items-center gap-1.5 text-xs font-bold ${
                  mem.online ? 'text-emerald-400' : 'text-slate-500'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    mem.online ? 'bg-emerald-400' : 'bg-slate-600'
                  }`}
                />
                {mem.online ? 'Online' : 'Offline'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================== RANK VIEW ============================== */

interface RankViewProps {
  winterOpsState: WinterOpsProgressState;
  onClose: () => void;
}

export const RankView: React.FC<RankViewProps> = ({ winterOpsState, onClose }) => {
  const prog = computePlayerProgression(undefined, winterOpsState);
  const nextPct = Math.min(
    100,
    Math.round(
      ((prog.xpTotal - prog.rank.minXp) / Math.max(1, prog.rank.nextXp - prog.rank.minXp)) * 100
    )
  );

  return (
    <div className={`${PANEL_SHELL} lobby-panel-enter`}>
      <PanelHeader
        icon={<Award className="h-4 w-4" />}
        title="Rank & Career"
        subtitle="Competitive tier roadmap and lifetime combat statistics"
        onClose={onClose}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-5">
        {/* Current Rank Hero */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#FFC928]/40 bg-gradient-to-r from-[#0b101b] via-[#111827] to-[#1e293b] p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 font-display text-xl font-black"
              style={{
                borderColor: prog.rank.color,
                color: prog.rank.color,
                backgroundColor: `${prog.rank.color}1A`,
              }}
            >
              {prog.rank.tierRoman}
            </div>
            <div>
              <div className="font-mono-hud text-[11px] font-bold uppercase text-[#19BCEB]">
                Current Tier · Level {prog.level}
              </div>
              <div className="font-display text-2xl font-black text-[#F5F5F5]">
                {prog.rank.name}
              </div>
              <div className="font-mono-hud text-xs text-slate-300 tabular-nums">
                {prog.xpTotal.toLocaleString()} / {prog.rank.nextXp.toLocaleString()} XP
              </div>
            </div>
          </div>
          <div className="w-full sm:w-64">
            <div className="mb-1 flex justify-between text-[11px] font-bold text-slate-300">
              <span>Tier Progress</span>
              <span className="font-mono-hud text-[#FFC928] tabular-nums">{nextPct}%</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FFC928] to-[#19BCEB]"
                style={{ width: `${nextPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Career Stats Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Total Kills', prog.career.totalKills.toLocaleString(), '#F5F5F5'],
            ['Headshots', prog.career.totalHeadshots.toLocaleString(), '#FFC928'],
            ['HS Rate', prog.hsRate, '#19BCEB'],
            ['K/D Ratio', prog.kdRatio, '#19BCEB'],
            ['Matches Won', prog.career.matchesWon.toLocaleString(), '#22c55e'],
            ['Win Rate', prog.winRate, '#FFC928'],
          ].map(([label, val, col]) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-[#0b101b] p-3 text-center"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {label}
              </div>
              <div
                className="mt-1 font-mono-hud text-lg font-extrabold tabular-nums"
                style={{ color: col }}
              >
                {val}
              </div>
            </div>
          ))}
        </div>

        {/* Rank Roadmap */}
        <div>
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Rank Progression Roadmap
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {RANK_TIERS.map((tier) => {
              const reached = prog.xpTotal >= tier.minXp;
              const current = prog.rank.name === tier.name;
              return (
                <div
                  key={tier.name}
                  className={`rounded-xl border p-3 text-center transition ${
                    current
                      ? 'border-[#FFC928] bg-[#FFC928]/12'
                      : reached
                        ? 'border-white/20 bg-[#0b101b]'
                        : 'border-white/8 bg-[#0b101b] opacity-55'
                  }`}
                >
                  <div
                    className="font-display text-lg font-black"
                    style={{ color: tier.color }}
                  >
                    {tier.tierRoman}
                  </div>
                  <div className="mt-0.5 text-xs font-bold text-[#F5F5F5]">{tier.name}</div>
                  <div className="font-mono-hud text-[10px] text-slate-400 tabular-nums">
                    {tier.minXp.toLocaleString()} XP
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================== INBOX MODAL ============================== */

interface InboxModalProps {
  lobbyAccount: LobbyAccountState;
  onClaimMail: (mailId: string, gold: number, diamonds: number) => void;
  onClose: () => void;
}

export const InboxModal: React.FC<InboxModalProps> = ({
  lobbyAccount,
  onClaimMail,
  onClose,
}) => (
  <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
    <div className="lobby-panel-enter flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#111827] shadow-2xl">
      <PanelHeader
        icon={<Mail className="h-4 w-4" />}
        title="Command Inbox"
        subtitle="Supply dispatches, announcements, and reward packages"
        onClose={onClose}
      />
      <div className="flex flex-col gap-3 overflow-y-auto p-4 sm:p-5">
        {TACTICAL_INBOX_MESSAGES.map((msg) => {
          const claimed = lobbyAccount.claimedMailIds.includes(msg.id);
          const hasReward = Boolean(msg.rewardGold || msg.rewardDiamonds);
          return (
            <div
              key={msg.id}
              className="rounded-xl border border-white/10 bg-[#0b101b] p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-display text-sm font-extrabold text-[#F5F5F5]">
                    {msg.title}
                  </div>
                  <div className="text-[11px] font-semibold text-[#19BCEB]">
                    {msg.sender} · {msg.dateLabel}
                  </div>
                </div>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">{msg.body}</p>
              {hasReward && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                    {msg.rewardGold && (
                      <span className="flex items-center gap-1 text-[#FFC928]">
                        <Coins className="h-3.5 w-3.5" />+{msg.rewardGold.toLocaleString()}
                      </span>
                    )}
                    {msg.rewardDiamonds && (
                      <span className="flex items-center gap-1 text-[#19BCEB]">
                        <Diamond className="h-3.5 w-3.5" />+{msg.rewardDiamonds}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={claimed}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onClaimMail(msg.id, msg.rewardGold || 0, msg.rewardDiamonds || 0);
                    }}
                    className={`rounded-lg px-4 py-1.5 text-xs font-extrabold transition ${
                      claimed
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-[#FFC928] text-[#111827] hover:bg-[#E9A91B] active:scale-95'
                    }`}
                  >
                    {claimed ? 'CLAIMED' : 'CLAIM SUPPLY'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  </div>
);
