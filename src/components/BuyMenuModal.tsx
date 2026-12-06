import React, { useEffect, useState } from 'react';
import { Eye, Play, RotateCcw, Shield, Sparkles, X, Zap } from 'lucide-react';
import { getSkinById, WEAPONS } from '../data/gameData';
import type {
  EquippedSkins,
  HudSnapshot,
  SkinWeaponId,
  TeamId,
  UtilityWeaponId,
  WeaponId,
} from '../types/game';
import { EquipmentIcon, type EquipmentIconId, WeaponIcon } from './WeaponIcon';

export type BuyRequest =
  | WeaponId
  | 'armor_vest'
  | 'armor_helmet'
  | 'defuse_kit'
  | 'rebuy'
  | 'autobuy';

interface BuyMenuModalProps {
  hud: HudSnapshot;
  team: TeamId;
  equippedSkins: EquippedSkins;
  buyFeedback: string | null;
  onBuy: (req: BuyRequest) => void;
  onSkipFreeze: () => void;
  onToggleSpectator: () => void;
  onClose: () => void;
}

type CardEntry =
  | {
      kind: 'equip';
      req: 'armor_vest' | 'armor_helmet' | 'defuse_kit';
      slotNum: string;
      name: string;
      price: number;
      iconId: EquipmentIconId;
      desc: string;
      owned?: boolean;
      teamOnly?: TeamId;
    }
  | {
      kind: 'weapon';
      req: WeaponId;
      slotNum: string;
      teamOnly?: TeamId;
      desc?: string;
    };

function isSkinWeaponId(id: WeaponId): id is SkinWeaponId {
  return id === 'ak47' || id === 'm4a1' || id === 'awp' || id === 'deagle' || id === 'knife';
}

function formatBuyTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = String(s % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

export const BuyMenuModal: React.FC<BuyMenuModalProps> = ({
  hud,
  team,
  equippedSkins,
  buyFeedback,
  onBuy,
  onSkipFreeze,
  onToggleSpectator,
  onClose,
}) => {
  const [showAllFactions, setShowAllFactions] = useState(false);
  const [inspected, setInspected] = useState<
    | { kind: 'weapon'; id: WeaponId }
    | { kind: 'equip'; id: 'armor_vest' | 'armor_helmet' | 'defuse_kit' }
  >(() => ({ kind: 'weapon', id: hud.primaryId || (team === 'T' ? 'ak47' : 'm4a1') }));

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'F3') {
        e.preventDefault();
        onBuy('autobuy');
      } else if (e.code === 'F4') {
        e.preventDefault();
        onBuy('rebuy');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onBuy]);

  // Dynamic armor & helmet pricing matching CS2 rules
  const vestNeedsRepair = hud.armor < 100;
  const helmetPrice = hud.hasHelmet ? (vestNeedsRepair ? 650 : 0) : hud.armor >= 100 ? 350 : 1000;
  const helmetOwned = hud.hasHelmet && hud.armor >= 100;

  const filterFaction = <T extends { teamOnly?: TeamId }>(items: T[]): T[] => {
    if (showAllFactions) return items;
    return items.filter((item) => !item.teamOnly || item.teamOnly === team);
  };

  const columns: { num: string; title: string; items: CardEntry[] }[] = [
    {
      num: '1',
      title: 'Equipment',
      items: filterFaction<CardEntry>([
        {
          kind: 'equip',
          req: 'armor_vest',
          slotNum: '1',
          name: 'Kevlar Vest',
          price: 650,
          iconId: 'kevlar',
          desc: 'Pelindung tubuh 100 Armor menahan tembakan badan.',
          owned: hud.armor >= 100,
        },
        {
          kind: 'equip',
          req: 'armor_helmet',
          slotNum: '2',
          name: 'Kevlar + Helmet',
          price: helmetPrice || 1000,
          iconId: 'kevlar_helmet',
          desc: 'Vest penuh + Helm pelindung headshot fatal.',
          owned: helmetOwned,
        },
        {
          kind: 'weapon',
          req: 'zeus',
          slotNum: '3',
          desc: 'Senjata kejut listrik jarak dekat 115 DMG sekali pakai.',
        },
        {
          kind: 'equip',
          req: 'defuse_kit',
          slotNum: '4',
          name: 'Defuse Kit',
          price: 400,
          iconId: 'defuse_kit',
          desc: 'Memotong waktu penjinakan C4 CT menjadi 2x lebih cepat.',
          owned: hud.hasDefuseKit,
          teamOnly: 'CT',
        },
        {
          kind: 'weapon',
          req: 'usps',
          slotNum: '5',
          teamOnly: 'CT',
          desc: 'Pistol standar CT dengan peredam suara presisi tinggi.',
        },
        {
          kind: 'weapon',
          req: 'glock18',
          slotNum: '5',
          teamOnly: 'T',
          desc: 'Pistol standar Terrorist berkapasitas 20 peluru.',
        },
      ]),
    },
    {
      num: '2',
      title: 'Pistols',
      items: filterFaction<CardEntry>([
        { kind: 'weapon', req: 'p250', slotNum: '1', desc: 'Pistol ekonomis berdaya tembus armor baik.' },
        {
          kind: 'weapon',
          req: 'dual_berettas',
          slotNum: '2',
          desc: 'Sepasang pistol 30 peluru dengan fire rate tinggi.',
        },
        {
          kind: 'weapon',
          req: 'fiveseven',
          slotNum: '3',
          teamOnly: 'CT',
          desc: 'Pistol CT berkecepatan tinggi dengan 20 peluru.',
        },
        {
          kind: 'weapon',
          req: 'tec9',
          slotNum: '3',
          teamOnly: 'T',
          desc: 'Pistol semi-auto Terrorist lincah untuk rush jarak dekat.',
        },
        {
          kind: 'weapon',
          req: 'cz75',
          slotNum: '4',
          desc: 'Pistol otomatis penuh jarak dekat berkecepatan ekstrem.',
        },
        {
          kind: 'weapon',
          req: 'r8',
          slotNum: '5',
          desc: 'Revolver kaliber berat berdaya hancur tinggi & akurat.',
        },
        {
          kind: 'weapon',
          req: 'deagle',
          slotNum: '6',
          desc: 'Pistol ikonik .50 AE dengan potensi one-tap headshot.',
        },
      ]),
    },
    {
      num: '3',
      title: 'SMGs',
      items: filterFaction<CardEntry>([
        { kind: 'weapon', req: 'ump45', slotNum: '1', desc: 'SMG kaliber .45 dengan damage tinggi & stabil.' },
        {
          kind: 'weapon',
          req: 'mp9',
          slotNum: '2',
          teamOnly: 'CT',
          desc: 'SMG super cepat CT untuk menahan rush jarak dekat.',
        },
        {
          kind: 'weapon',
          req: 'mac10',
          slotNum: '2',
          teamOnly: 'T',
          desc: 'SMG kompak murah dengan laju tembak brutal.',
        },
        {
          kind: 'weapon',
          req: 'ppbizon',
          slotNum: '3',
          desc: 'Magasin heliks 64 peluru untuk tembakan berkelanjutan.',
        },
        { kind: 'weapon', req: 'mp7', slotNum: '4', desc: 'SMG serbaguna dengan akurasi stabil di jarak menengah.' },
        {
          kind: 'weapon',
          req: 'mp5sd',
          slotNum: '5',
          desc: 'SMG taktis berperedam suara tanpa kilatan besar.',
        },
        { kind: 'weapon', req: 'p90', slotNum: '6', desc: 'SMG 50 peluru berkecepatan tinggi anti-eco.' },
      ]),
    },
    {
      num: '4',
      title: 'Mid-Tier',
      items: filterFaction<CardEntry>([
        {
          kind: 'weapon',
          req: 'nova',
          slotNum: '1',
          desc: 'Shotgun pump-action 8 pelet hemat biaya untuk sudut sempit.',
        },
        {
          kind: 'weapon',
          req: 'mag7',
          slotNum: '2',
          teamOnly: 'CT',
          desc: 'Shotgun taktis CT berdaya hancur pelet tinggi.',
        },
        {
          kind: 'weapon',
          req: 'sawedoff',
          slotNum: '2',
          teamOnly: 'T',
          desc: 'Shotgun laras pendek Terrorist mematikan jarak dekat.',
        },
        {
          kind: 'weapon',
          req: 'xm1014',
          slotNum: '3',
          desc: 'Shotgun otomatis penuh beruntun untuk pembersih ruangan.',
        },
        {
          kind: 'weapon',
          req: 'ssg08',
          slotNum: '4',
          desc: 'Sniper ringan berkecepatan gerak tinggi dengan scope presisi.',
        },
        {
          kind: 'weapon',
          req: 'negev',
          slotNum: '5',
          desc: 'LMG penekan posisi dengan 150 peluru per sabuk.',
        },
        {
          kind: 'weapon',
          req: 'm249',
          slotNum: '6',
          desc: 'Senapan mesin berat 100 peluru berdaya hancur besar.',
        },
      ]),
    },
    {
      num: '5',
      title: 'Rifles',
      items: filterFaction<CardEntry>([
        {
          kind: 'weapon',
          req: 'famas',
          slotNum: '1',
          teamOnly: 'CT',
          desc: 'Senapan serbu ekonomis CT yang handal untuk full-buy hemat.',
        },
        {
          kind: 'weapon',
          req: 'galil',
          slotNum: '1',
          teamOnly: 'T',
          desc: 'Senapan serbu ekonomis T dengan magasin 35 peluru.',
        },
        {
          kind: 'weapon',
          req: 'm4a1',
          slotNum: '2',
          teamOnly: 'CT',
          desc: 'Karabin berperedam akurat dengan kontrol recoil terbaik.',
        },
        {
          kind: 'weapon',
          req: 'm4a4',
          slotNum: '3',
          teamOnly: 'CT',
          desc: 'Senapan serbu utama CT 30 peluru bertenaga konsisten.',
        },
        {
          kind: 'weapon',
          req: 'ak47',
          slotNum: '3',
          teamOnly: 'T',
          desc: 'Senapan serbu legendaris dengan headshot 1-peluru mematikan.',
        },
        {
          kind: 'weapon',
          req: 'aug',
          slotNum: '4',
          teamOnly: 'CT',
          desc: 'Rifle bullpup CT dilengkapi scope optik jarak menengah.',
        },
        {
          kind: 'weapon',
          req: 'sg553',
          slotNum: '4',
          teamOnly: 'T',
          desc: 'Rifle Terrorist dilengkapi scope optik penembus armor.',
        },
        {
          kind: 'weapon',
          req: 'awp',
          slotNum: '5',
          desc: 'Sniper magnum kaliber .338 one-shot body & head.',
        },
        {
          kind: 'weapon',
          req: 'scar20',
          slotNum: '6',
          teamOnly: 'CT',
          desc: 'Auto-sniper semi-otomatis CT penahan lorong jarak jauh.',
        },
        {
          kind: 'weapon',
          req: 'g3sg1',
          slotNum: '6',
          teamOnly: 'T',
          desc: 'Auto-sniper Terrorist bertenaga tinggi dengan scope ganda.',
        },
      ]),
    },
    {
      num: '6',
      title: 'Grenades',
      items: filterFaction<CardEntry>([
        {
          kind: 'weapon',
          req: 'flashbang',
          slotNum: '1',
          desc: 'Membutakan pandangan & telinga musuh sesaat saat meledak.',
        },
        {
          kind: 'weapon',
          req: 'smoke',
          slotNum: '2',
          desc: 'Membentuk tabir asap pekat selama 12.5 detik menutup garis pandang.',
        },
        {
          kind: 'weapon',
          req: 'hegrenade',
          slotNum: '3',
          desc: 'Granat fragmentasi berdaya ledak hingga 92 DMG area.',
        },
        {
          kind: 'weapon',
          req: 'incendiary',
          slotNum: '4',
          teamOnly: 'CT',
          desc: 'Granat termit CT membakar area masuk selama 6.5 detik.',
        },
        {
          kind: 'weapon',
          req: 'molotov',
          slotNum: '4',
          teamOnly: 'T',
          desc: 'Botol api T membakar posisi bertahan lawan 20 DPS.',
        },
        {
          kind: 'weapon',
          req: 'decoy',
          slotNum: '5',
          desc: 'Memancarkan suara tembakan palsu untuk mengecoh rotasi musuh.',
        },
      ]),
    },
  ];

  const totalUtilCount =
    (hud.utilityCounts.hegrenade || 0) +
    (hud.utilityCounts.flashbang || 0) +
    (hud.utilityCounts.smoke || 0) +
    (hud.utilityCounts.molotov || 0) +
    (hud.utilityCounts.incendiary || 0) +
    (hud.utilityCounts.decoy || 0);

  const renderInspectPanel = () => {
    if (inspected.kind === 'equip') {
      const isVest = inspected.id === 'armor_vest';
      const isHelmet = inspected.id === 'armor_helmet';
      const title = isVest ? 'Kevlar Vest' : isHelmet ? 'Kevlar + Helmet' : 'Defuse Kit';
      const price = isVest ? 650 : isHelmet ? (helmetPrice || 1000) : 400;
      const eqIcon: EquipmentIconId = isVest ? 'kevlar' : isHelmet ? 'kevlar_helmet' : 'defuse_kit';
      const desc = isVest
        ? 'Mengurangi damage peluru ke badan hingga 35% dan menaikkan armor menjadi 100.'
        : isHelmet
          ? 'Memberikan Vest 100 Armor + Helm baja pelindung fatal headshot.'
          : 'Alat pemotong kabel C4 eksklusif CT: waktu defuse berkurang dari 3.2s menjadi 1.6s.';
      return (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-sky-400">
                EQUIPMENT
              </div>
              <div className="font-display text-sm font-extrabold text-white">{title}</div>
            </div>
            <div className="font-mono-hud text-sm font-extrabold text-emerald-400">
              ${price}
            </div>
          </div>
          <div className="flex h-20 items-center justify-center rounded-lg border border-white/10 bg-[#0b1017]/90 p-2">
            <EquipmentIcon
              itemId={eqIcon}
              className="h-14 w-24 text-slate-100"
              accentColor="#38bdf8"
            />
          </div>
          <p className="text-[11px] leading-relaxed text-slate-300">{desc}</p>
        </div>
      );
    }

    const w = WEAPONS[inspected.id];
    const skin = isSkinWeaponId(w.id) ? getSkinById(w.id, equippedSkins[w.id]) : null;
    const totalDmg = w.damage * (w.pellets || 1);
    const dmgPct = Math.min(100, Math.round((totalDmg / 115) * 100));
    const rofPct =
      w.slot === 'utility' || w.id === 'zeus'
        ? 0
        : Math.min(100, Math.round(((900 - Math.min(840, w.fireRateMs)) / 840) * 100));
    const mobPct = Math.min(100, Math.round(((w.moveSpeed || 6.2) / 7.5) * 100));
    const accPct = Math.min(100, Math.max(15, Math.round((1 - w.spread / 0.08) * 100)));

    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
              {(w.category || w.slot).replace('_', '-').toUpperCase()}
              {w.suppressed ? ' · SILENCED' : ''}
              {w.hasScope ? ' · OPTIC' : ''}
            </div>
            <div className="truncate font-display text-sm font-extrabold text-white">{w.name}</div>
          </div>
          <div className="shrink-0 font-mono-hud text-sm font-extrabold text-emerald-400">
            ${w.price}
          </div>
        </div>

        <div className="flex h-20 items-center justify-center rounded-lg border border-white/10 bg-[#0b1017]/90 p-2">
          <WeaponIcon
            weaponId={w.id}
            className="h-14 w-32 text-slate-100"
            primaryColor={skin ? '#f1f5f9' : '#e2e8f0'}
            accentColor={skin ? skin.accentColor : '#f59e0b'}
          />
        </div>

        {w.slot !== 'utility' ? (
          <div className="space-y-1.5 text-[10px]">
            <div>
              <div className="mb-0.5 flex justify-between text-slate-300">
                <span>DAMAGE{w.pellets ? ` (${w.pellets} PELET)` : ''}</span>
                <span className="font-mono-hud font-bold text-white">{totalDmg}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-amber-400" style={{ width: `${dmgPct}%` }} />
              </div>
            </div>
            {w.id !== 'zeus' && (
              <div>
                <div className="mb-0.5 flex justify-between text-slate-300">
                  <span>LAJU TEMBAK</span>
                  <span className="font-mono-hud font-bold text-white">
                    {Math.round(60000 / Math.max(50, w.fireRateMs))} RPM
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-sky-400" style={{ width: `${rofPct}%` }} />
                </div>
              </div>
            )}
            <div>
              <div className="mb-0.5 flex justify-between text-slate-300">
                <span>AKURASI</span>
                <span className="font-mono-hud font-bold text-white">{accPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-emerald-400" style={{ width: `${accPct}%` }} />
              </div>
            </div>
            <div className="flex items-center justify-between pt-0.5 text-slate-300">
              <span>KAPASITAS MAG</span>
              <span className="font-mono-hud font-bold text-amber-300">
                {w.magSize} / {w.reserveAmmo}
              </span>
            </div>
            <div>
              <div className="mb-0.5 flex justify-between text-slate-300">
                <span>MOBILITAS</span>
                <span className="font-mono-hud font-bold text-white">{mobPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-cyan-400" style={{ width: `${mobPct}%` }} />
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-white/10 bg-black/25 p-2 text-[11px] text-slate-300">
            Stok dimiliki:{' '}
            <span className="font-mono-hud font-bold text-emerald-400">
              {hud.utilityCounts[w.id as UtilityWeaponId] || 0}/2
            </span>{' '}
            (Maks 4 granat total).
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-1.5 sm:p-3 backdrop-blur-[3px]">
      <div className="flex max-h-[95vh] w-full max-w-[1260px] flex-col overflow-hidden rounded-xl border border-white/15 bg-[#12161c]/95 shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
        {/* Top CS2 Buy Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0d1117]/95 px-3 py-2 sm:px-4">
          <div className="flex items-center gap-3">
            <div className="font-mono-hud text-lg font-black tracking-tight text-emerald-400 sm:text-2xl">
              ${hud.cash}
            </div>
            <span
              className={`rounded px-2 py-0.5 font-display text-[10px] font-extrabold tracking-wider uppercase whitespace-nowrap ${
                team === 'CT'
                  ? 'border border-sky-400/40 bg-sky-500/20 text-sky-300'
                  : 'border border-amber-400/40 bg-amber-500/20 text-amber-300'
              }`}
            >
              {team === 'CT' ? 'Counter-Terrorist' : 'Terrorist'}
            </span>
          </div>

          <div className="flex items-center gap-2 text-center">
            <span className="text-[11px] font-semibold tracking-wide text-slate-400 whitespace-nowrap">
              {hud.freezeTimeSec > 0 ? 'Sisa Waktu Beli' : `Ronde ${hud.roundNumber}`}
            </span>
            <span className="font-mono-hud text-base font-black text-white sm:text-lg">
              {hud.freezeTimeSec > 0 ? formatBuyTime(hud.freezeTimeSec) : 'SIAP'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAllFactions((prev) => !prev)}
              className={`min-h-[34px] rounded border px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap ${
                showAllFactions
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {showAllFactions ? 'Semua Senjata' : `Khusus ${team}`}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded border border-white/15 bg-white/5 text-slate-300 transition hover:bg-white/15 hover:text-white"
              aria-label="Tutup Buy Menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {buyFeedback && (
          <div className="border-b border-sky-400/25 bg-sky-500/15 px-3 py-1 text-center text-[11px] font-semibold text-sky-200">
            {buyFeedback}
          </div>
        )}

        {/* Main Body: 6-Column CS2 Buy Grid + Right Loadout/Stats Panel */}
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5 lg:flex-row lg:overflow-hidden lg:p-3">
          {/* 6 Columns (scrollable horizontally on narrow phones so nothing wraps awkwardly) */}
          <div className="min-w-0 flex-1 overflow-x-auto lg:overflow-y-auto">
            <div className="grid min-w-[780px] grid-cols-6 gap-1.5 sm:gap-2">
              {columns.map((col) => (
                <div
                  key={col.title}
                  className="flex flex-col rounded-lg border border-white/10 bg-[#171c24]/75 p-1.5"
                >
                  <div className="mb-1.5 flex items-center gap-1.5 border-b border-white/10 px-1 pb-1">
                    <span className="font-mono-hud text-[11px] font-bold text-slate-400">
                      {col.num}
                    </span>
                    <span className="truncate font-display text-xs font-extrabold tracking-wide text-white">
                      {col.title}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {col.items.map((item, idx) => {
                      if (item.kind === 'equip') {
                        const isOwned = Boolean(item.owned);
                        const canAfford = hud.cash >= item.price && !isOwned;
                        const isSelected =
                          inspected.kind === 'equip' && inspected.id === item.req;

                        return (
                          <button
                            key={`${item.req}_${idx}`}
                            type="button"
                            onMouseEnter={() => setInspected({ kind: 'equip', id: item.req })}
                            onClick={() => {
                              setInspected({ kind: 'equip', id: item.req });
                              onBuy(item.req);
                            }}
                            className={`group relative flex min-h-[60px] flex-col justify-between rounded border px-2 py-1.5 text-left transition ${
                              isOwned
                                ? 'border-emerald-400/55 bg-emerald-950/35'
                                : isSelected
                                  ? 'border-sky-400/75 bg-[#242c38]'
                                  : canAfford
                                    ? 'border-white/12 bg-[#1e2530]/90 hover:border-sky-400/75 hover:bg-[#252e3c]'
                                    : 'border-white/5 bg-[#131820]/70 opacity-55'
                            }`}
                          >
                            <div className="flex w-full items-start justify-between gap-1">
                              <span className="font-mono-hud text-[10px] font-bold text-slate-400">
                                {item.slotNum}
                              </span>
                              <span className="truncate text-right font-display text-[10px] font-bold text-slate-100">
                                {item.name}
                              </span>
                            </div>

                            <div className="my-0.5 flex items-center justify-center">
                              <EquipmentIcon
                                itemId={item.iconId}
                                className="h-7 w-14 text-slate-100"
                                accentColor={isOwned ? '#34d399' : '#38bdf8'}
                              />
                            </div>

                            <div className="flex w-full items-center justify-between">
                              <span className="text-[9px] font-bold text-emerald-400">
                                {isOwned ? 'DIMILIKI' : ''}
                              </span>
                              <span
                                className={`font-mono-hud text-[10px] font-bold ${
                                  isOwned
                                    ? 'text-emerald-300'
                                    : canAfford
                                      ? 'text-slate-200'
                                      : 'text-rose-400'
                                }`}
                              >
                                {isOwned ? '✓' : `$${item.price}`}
                              </span>
                            </div>
                          </button>
                        );
                      }

                      const w = WEAPONS[item.req];
                      const skin = isSkinWeaponId(w.id)
                        ? getSkinById(w.id, equippedSkins[w.id])
                        : null;
                      const isEquipped =
                        hud.primaryId === w.id ||
                        hud.secondaryId === w.id ||
                        (w.id === 'zeus' && hud.hasZeus);
                      const utilOwned =
                        w.slot === 'utility' ? hud.utilityCounts[w.id as UtilityWeaponId] || 0 : 0;
                      const utilMaxed = w.slot === 'utility' && (utilOwned >= 2 || totalUtilCount >= 4);
                      const canAfford = hud.cash >= w.price && !utilMaxed;
                      const isSelected = inspected.kind === 'weapon' && inspected.id === w.id;

                      return (
                        <button
                          key={`${w.id}_${idx}`}
                          type="button"
                          onMouseEnter={() => setInspected({ kind: 'weapon', id: w.id })}
                          onClick={() => {
                            setInspected({ kind: 'weapon', id: w.id });
                            onBuy(w.id);
                          }}
                          className={`group relative flex min-h-[60px] flex-col justify-between rounded border px-2 py-1.5 text-left transition ${
                            isEquipped
                              ? 'border-amber-400/70 bg-amber-950/30'
                              : isSelected
                                ? 'border-sky-400/75 bg-[#242c38]'
                                : canAfford
                                  ? 'border-white/12 bg-[#1e2530]/90 hover:border-sky-400/75 hover:bg-[#252e3c]'
                                  : 'border-white/5 bg-[#131820]/70 opacity-55'
                          }`}
                        >
                          <div className="flex w-full items-start justify-between gap-1">
                            <span className="font-mono-hud text-[10px] font-bold text-slate-400">
                              {item.slotNum}
                            </span>
                            <span className="truncate text-right font-display text-[10px] font-bold text-slate-100">
                              {w.shortName}
                            </span>
                          </div>

                          <div className="my-0.5 flex items-center justify-center">
                            <WeaponIcon
                              weaponId={w.id}
                              className="h-7 w-16 text-slate-100"
                              primaryColor={skin ? '#f1f5f9' : '#e2e8f0'}
                              accentColor={
                                isEquipped
                                  ? '#fbbf24'
                                  : skin
                                    ? skin.accentColor
                                    : w.slot === 'utility'
                                      ? '#38bdf8'
                                      : '#f59e0b'
                              }
                            />
                          </div>

                          <div className="flex w-full items-center justify-between">
                            {w.slot === 'utility' ? (
                              <span className="font-mono-hud text-[9px] font-bold text-sky-300">
                                {utilOwned > 0 ? `${utilOwned}/2` : ''}
                              </span>
                            ) : isEquipped ? (
                              <span className="text-[9px] font-extrabold text-amber-300">
                                DIPAKAI
                              </span>
                            ) : item.teamOnly && showAllFactions ? (
                              <span className="text-[8px] font-bold text-slate-400">
                                {item.teamOnly}
                              </span>
                            ) : (
                              <span />
                            )}
                            <span
                              className={`font-mono-hud text-[10px] font-bold ${
                                canAfford ? 'text-slate-200' : 'text-rose-400'
                              }`}
                            >
                              ${w.price}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Loadout & Ballistic Inspect Sidebar */}
          <div className="flex w-full shrink-0 flex-col justify-between gap-2.5 rounded-lg border border-white/10 bg-[#161b23]/90 p-3 lg:w-64">
            {renderInspectPanel()}

            {/* Active Player Loadout Summary */}
            <div className="border-t border-white/10 pt-2">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Loadout Aktif
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[10px] lg:grid-cols-1">
                <div className="flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1">
                  <span className="text-slate-400">Primary</span>
                  <span className="font-bold text-amber-300 truncate max-w-[115px]">
                    {WEAPONS[hud.primaryId]?.shortName || '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1">
                  <span className="text-slate-400">Pistol</span>
                  <span className="font-bold text-slate-100 truncate max-w-[115px]">
                    {WEAPONS[hud.secondaryId]?.shortName || '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1">
                  <span className="flex items-center gap-1 text-slate-400">
                    <Shield className="h-3 w-3 text-sky-400" /> Armor
                  </span>
                  <span className="font-mono-hud font-bold text-sky-300">
                    {hud.armor} {hud.hasHelmet ? '+ Helm' : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1">
                  <span className="text-slate-400">Perlengkapan</span>
                  <span className="font-mono-hud font-bold text-emerald-300">
                    {hud.hasDefuseKit ? 'Kit · ' : ''}
                    {hud.hasZeus ? 'Zeus · ' : ''}
                    Granat {totalUtilCount}/4
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom CS2 Buy Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0d1117]/95 px-3 py-2 sm:px-4">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => onBuy('rebuy')}
              className="flex min-h-[38px] items-center gap-1.5 rounded border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-200 transition hover:border-sky-400/50 hover:bg-white/10 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 text-sky-300" />
              <span>[F4] BELI ULANG</span>
            </button>
            <button
              type="button"
              onClick={() => onBuy('autobuy')}
              className="flex min-h-[38px] items-center gap-1.5 rounded border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/25 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>[F3] AUTO BELI</span>
            </button>
            <button
              type="button"
              onClick={onToggleSpectator}
              className="flex min-h-[38px] items-center gap-1.5 rounded border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25 whitespace-nowrap"
            >
              <Eye className="h-3.5 w-3.5 text-cyan-300" />
              <span>{hud.isSpectating ? 'Keluar Spectator' : 'Spectator'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {hud.freezeTimeSec > 0 && (
              <button
                type="button"
                onClick={onSkipFreeze}
                className="flex min-h-[38px] items-center gap-1.5 rounded bg-emerald-500 px-4 py-1.5 text-[11px] font-black tracking-wide text-slate-950 transition hover:bg-emerald-400 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>SIAP · MULAI RONDE</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[38px] items-center gap-1 rounded border border-white/15 bg-white/10 px-4 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/15 whitespace-nowrap"
            >
              <Zap className="hidden" />
              <span>[ESC / B] TUTUP</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
