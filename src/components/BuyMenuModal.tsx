import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Play, RotateCcw, Shield, Sparkles, X } from 'lucide-react';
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
  isTouchUI?: boolean;
  onBuy: (req: BuyRequest) => void;
  onSkipFreeze: () => void;
  onToggleSpectator: () => void;
  onClose: () => void;
}

type CategoryKey = 'rifles' | 'smgs' | 'pistols' | 'midtier' | 'equip' | 'grenades';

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
  isTouchUI = false,
  onBuy,
  onSkipFreeze,
  onToggleSpectator,
  onClose,
}) => {
  const [showAllFactions, setShowAllFactions] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryKey>(() =>
    hud.cash >= 1800 ? 'rifles' : hud.cash >= 1050 ? 'smgs' : 'pistols'
  );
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

  const columns: {
    key: CategoryKey;
    num: string;
    title: string;
    mobileTitle: string;
    items: CardEntry[];
  }[] = useMemo(
    () => [
      {
        key: 'equip',
        num: '1',
        title: 'Equipment',
        mobileTitle: 'Armor & Alat',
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
        key: 'pistols',
        num: '2',
        title: 'Pistols',
        mobileTitle: 'Pistol',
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
        key: 'smgs',
        num: '3',
        title: 'SMGs',
        mobileTitle: 'SMG',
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
        key: 'midtier',
        num: '4',
        title: 'Mid-Tier',
        mobileTitle: 'Shotgun & LMG',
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
        key: 'rifles',
        num: '5',
        title: 'Rifles',
        mobileTitle: 'Rifle & Sniper',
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
        key: 'grenades',
        num: '6',
        title: 'Grenades',
        mobileTitle: 'Granat',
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
    ],
    [helmetOwned, helmetPrice, hud.armor, hud.hasDefuseKit, showAllFactions, team]
  );

  // Mobile-friendly tab ordering: primary combat choices first
  const mobileTabOrder: CategoryKey[] = ['rifles', 'smgs', 'pistols', 'equip', 'midtier', 'grenades'];
  const mobileTabs = mobileTabOrder
    .map((k) => columns.find((c) => c.key === k)!)
    .filter(Boolean);
  const activeCol = columns.find((c) => c.key === activeCategory) || columns[4];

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
      const price = isVest ? 650 : isHelmet ? helmetPrice || 1000 : 400;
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
                Perlengkapan
              </div>
              <div className="font-display text-sm font-extrabold text-white">{title}</div>
            </div>
            <div className="font-mono-hud text-sm font-extrabold tabular-nums text-emerald-400">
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
          <div className="shrink-0 font-mono-hud text-sm font-extrabold tabular-nums text-emerald-400">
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
                <span className="font-mono-hud font-bold tabular-nums text-white">{totalDmg}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-amber-400" style={{ width: `${dmgPct}%` }} />
              </div>
            </div>
            {w.id !== 'zeus' && (
              <div>
                <div className="mb-0.5 flex justify-between text-slate-300">
                  <span>LAJU TEMBAK</span>
                  <span className="font-mono-hud font-bold tabular-nums text-white">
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
                <span className="font-mono-hud font-bold tabular-nums text-white">{accPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-emerald-400" style={{ width: `${accPct}%` }} />
              </div>
            </div>
            <div className="flex items-center justify-between pt-0.5 text-slate-300">
              <span>KAPASITAS MAG</span>
              <span className="font-mono-hud font-bold tabular-nums text-amber-300">
                {w.magSize} / {w.reserveAmmo}
              </span>
            </div>
            <div>
              <div className="mb-0.5 flex justify-between text-slate-300">
                <span>MOBILITAS</span>
                <span className="font-mono-hud font-bold tabular-nums text-white">{mobPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-cyan-400" style={{ width: `${mobPct}%` }} />
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-white/10 bg-black/25 p-2 text-[11px] text-slate-300">
            Stok dimiliki:{' '}
            <span className="font-mono-hud font-bold tabular-nums text-emerald-400">
              {hud.utilityCounts[w.id as UtilityWeaponId] || 0}/2
            </span>{' '}
            (Maks 4 granat total).
          </div>
        )}
      </div>
    );
  };

  const renderMobileCard = (item: CardEntry, idx: number) => {
    if (item.kind === 'equip') {
      const isOwned = Boolean(item.owned);
      const canAfford = hud.cash >= item.price && !isOwned;
      return (
        <button
          key={`${item.req}_${idx}`}
          type="button"
          onClick={() => {
            setInspected({ kind: 'equip', id: item.req });
            onBuy(item.req);
          }}
          className={`flex min-h-[70px] sm:min-h-[82px] flex-col justify-between rounded-xl border p-2 sm:p-2.5 text-left transition active:scale-[0.98] ${
            isOwned
              ? 'border-emerald-400/60 bg-emerald-950/40'
              : canAfford
                ? 'border-white/15 bg-[#1b222d] hover:border-sky-400/70'
                : 'border-white/10 bg-[#141820]/75 opacity-60'
          }`}
        >
          <div className="flex w-full items-start justify-between gap-2">
            <span className="font-display text-[13px] font-extrabold leading-tight text-white">
              {item.name}
            </span>
            <span
              className={`shrink-0 font-mono-hud text-xs font-black tabular-nums ${
                isOwned ? 'text-emerald-300' : canAfford ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {isOwned ? 'DIMILIKI' : `$${item.price}`}
            </span>
          </div>

          <div className="my-1 flex items-center justify-between gap-2">
            <EquipmentIcon
              itemId={item.iconId}
              className="h-9 w-16 shrink-0 text-slate-100"
              accentColor={isOwned ? '#34d399' : '#38bdf8'}
            />
            <span className="line-clamp-2 text-[11px] leading-snug text-slate-300">
              {item.desc}
            </span>
          </div>
        </button>
      );
    }

    const w = WEAPONS[item.req];
    const skin = isSkinWeaponId(w.id) ? getSkinById(w.id, equippedSkins[w.id]) : null;
    const isEquipped =
      hud.primaryId === w.id ||
      hud.secondaryId === w.id ||
      (w.id === 'zeus' && hud.hasZeus);
    const utilOwned =
      w.slot === 'utility' ? hud.utilityCounts[w.id as UtilityWeaponId] || 0 : 0;
    const utilMaxed = w.slot === 'utility' && (utilOwned >= 2 || totalUtilCount >= 4);
    const canAfford = hud.cash >= w.price && !utilMaxed;
    const totalDmg = w.damage * (w.pellets || 1);
    const rpm = w.slot !== 'utility' && w.id !== 'zeus' ? Math.round(60000 / Math.max(50, w.fireRateMs)) : 0;

    return (
      <button
        key={`${w.id}_${idx}`}
        type="button"
        onClick={() => {
          setInspected({ kind: 'weapon', id: w.id });
          onBuy(w.id);
        }}
        className={`flex min-h-[70px] sm:min-h-[82px] flex-col justify-between rounded-xl border p-2 sm:p-2.5 text-left transition active:scale-[0.98] ${
          isEquipped
            ? 'border-amber-400/75 bg-amber-950/35'
            : canAfford
              ? 'border-white/15 bg-[#1b222d] hover:border-amber-400/60'
              : 'border-white/10 bg-[#141820]/75 opacity-60'
        }`}
      >
        <div className="flex w-full items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate font-display text-[13px] font-extrabold leading-tight text-white">
              {w.shortName}
            </div>
            <div className="mt-0.5 text-[10px] font-semibold text-slate-400 tabular-nums">
              {w.slot === 'utility'
                ? `Stok ${utilOwned}/2`
                : isEquipped
                  ? 'Sedang dipakai'
                  : rpm > 0
                    ? `DMG ${totalDmg} · ${rpm} RPM`
                    : `DMG ${totalDmg}`}
            </div>
          </div>

          <span
            className={`shrink-0 font-mono-hud text-xs font-black tabular-nums ${
              isEquipped
                ? 'text-amber-300'
                : utilMaxed
                  ? 'text-sky-300'
                  : canAfford
                    ? 'text-emerald-400'
                    : 'text-rose-400'
            }`}
          >
            ${w.price}
          </span>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <WeaponIcon
            weaponId={w.id}
            className="h-9 w-20 shrink-0 text-slate-100"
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
          <span
            className={`text-[11px] font-bold whitespace-nowrap ${
              isEquipped
                ? 'text-amber-300'
                : utilMaxed
                  ? 'text-slate-400'
                  : canAfford
                    ? 'text-sky-300'
                    : 'text-rose-400/90'
            }`}
          >
            {isEquipped
              ? 'Dipakai'
              : utilMaxed
                ? 'Penuh'
                : canAfford
                  ? 'Ketuk Beli'
                  : 'Kurang'}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div
      onTouchStart={(e) => e.stopPropagation()}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-1 sm:p-3 backdrop-blur-[3px]"
    >
      <div className="flex h-[96vh] max-h-[96vh] w-full max-w-[1260px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#12161c]/95 shadow-[0_24px_64px_rgba(0,0,0,0.85)] lg:h-auto">
        {/* Top Buy Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0d1117]/95 px-2.5 py-1.5 sm:px-4 sm:py-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="font-mono-hud text-lg font-black tracking-tight tabular-nums text-emerald-400 sm:text-2xl">
              ${hud.cash}
            </div>
            <span className="text-[11px] sm:text-xs font-bold tracking-wide text-slate-300 whitespace-nowrap">
              {team === 'CT' ? 'Counter-Terrorist' : 'Terrorist'}
              <span className="mx-1.5 text-slate-600">·</span>
              <span className="font-mono-hud tabular-nums text-white">
                {hud.freezeTimeSec > 0 ? `Beli ${formatBuyTime(hud.freezeTimeSec)}` : `Ronde ${hud.roundNumber}`}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAllFactions((prev) => !prev)}
              className={`min-h-[36px] sm:min-h-[40px] rounded-lg border px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold transition whitespace-nowrap ${
                showAllFactions
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              {showAllFactions ? 'Semua Tim' : `Khusus ${team}`}
            </button>
            {isTouchUI && (
              <button
                type="button"
                onClick={onToggleSpectator}
                className="flex min-h-[36px] sm:min-h-[40px] items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] sm:text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25 whitespace-nowrap lg:hidden"
                aria-label="Mode Spectator"
              >
                <Eye className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Spectator</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[38px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-100 transition hover:bg-white/20"
              aria-label="Tutup Toko"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {buyFeedback && (
          <div className="border-b border-sky-400/25 bg-sky-500/15 px-3 py-1.5 text-center text-xs font-semibold text-sky-100">
            {buyFeedback}
          </div>
        )}

        {/* MOBILE / TOUCH VIEW (Phones portrait & landscape, plus tablets when isTouchUI) */}
        <div className={`flex min-h-0 flex-1 flex-col ${isTouchUI ? 'flex' : 'flex lg:hidden'}`}>
          {/* Compact Active Loadout Summary Strip */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-white/10 bg-[#151a22] px-2.5 py-1 text-[10px] sm:px-3 sm:py-1.5 sm:text-[11px] text-slate-300 whitespace-nowrap">
            <span>
              Utama: <strong className="text-amber-300">{WEAPONS[hud.primaryId]?.shortName || '-'}</strong>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              Pistol: <strong className="text-white">{WEAPONS[hud.secondaryId]?.shortName || '-'}</strong>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              Armor:{' '}
              <strong className="font-mono-hud tabular-nums text-sky-300">
                {hud.armor}
                {hud.hasHelmet ? '+Helm' : ''}
              </strong>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              Granat: <strong className="font-mono-hud tabular-nums text-emerald-300">{totalUtilCount}/4</strong>
            </span>
          </div>

          {/* Horizontal Thumb-Friendly Category Tabs */}
          <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-[#0f141b] px-2.5 py-1.5 sm:py-2">
            {mobileTabs.map((tab) => {
              const isActive = tab.key === activeCategory;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveCategory(tab.key)}
                  className={`min-h-[36px] sm:min-h-[42px] shrink-0 rounded-lg border px-3 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-extrabold transition whitespace-nowrap ${
                    isActive
                      ? 'border-amber-400 bg-amber-400 text-slate-950 shadow-sm'
                      : 'border-white/12 bg-white/5 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {tab.mobileTitle}
                </button>
              );
            })}
          </div>

          {/* Scrollable 2-Col (Portrait) / 3-Col (Landscape) Large Tap Weapon Grid */}
          <div className="min-h-0 flex-1 overflow-y-auto p-2.5 sm:p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5">
              {activeCol.items.map((item, idx) => renderMobileCard(item, idx))}
            </div>
          </div>
        </div>

        {/* DESKTOP VIEW (6-Column CS2 Buy Grid + Right Loadout/Stats Panel) */}
        <div
          className={`min-h-0 flex-1 flex-row gap-3 overflow-hidden p-3 ${
            isTouchUI ? 'hidden' : 'hidden lg:flex'
          }`}
        >
          <div className="min-w-0 flex-1 overflow-y-auto">
            <div className="grid grid-cols-6 gap-2">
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
                                className={`font-mono-hud text-[10px] font-bold tabular-nums ${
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
                      const utilMaxed =
                        w.slot === 'utility' && (utilOwned >= 2 || totalUtilCount >= 4);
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
                              className={`font-mono-hud text-[10px] font-bold tabular-nums ${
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
          <div className="flex w-64 shrink-0 flex-col justify-between gap-2.5 rounded-lg border border-white/10 bg-[#161b23]/90 p-3">
            {renderInspectPanel()}

            <div className="border-t border-white/10 pt-2">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Loadout Aktif
              </div>
              <div className="grid grid-cols-1 gap-1.5 text-[10px]">
                <div className="flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1">
                  <span className="text-slate-400">Primary</span>
                  <span className="max-w-[115px] truncate font-bold text-amber-300">
                    {WEAPONS[hud.primaryId]?.shortName || '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1">
                  <span className="text-slate-400">Pistol</span>
                  <span className="max-w-[115px] truncate font-bold text-slate-100">
                    {WEAPONS[hud.secondaryId]?.shortName || '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1">
                  <span className="flex items-center gap-1 text-slate-400">
                    <Shield className="h-3 w-3 text-sky-400" /> Armor
                  </span>
                  <span className="font-mono-hud font-bold tabular-nums text-sky-300">
                    {hud.armor} {hud.hasHelmet ? '+ Helm' : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded border border-white/10 bg-black/30 px-2 py-1">
                  <span className="text-slate-400">Perlengkapan</span>
                  <span className="font-mono-hud font-bold tabular-nums text-emerald-300">
                    {hud.hasDefuseKit ? 'Kit · ' : ''}
                    {hud.hasZeus ? 'Zeus · ' : ''}
                    Granat {totalUtilCount}/4
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Action Bar (Thumb-optimized on Mobile, Shortcuts on Desktop) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 sm:gap-2 border-t border-white/10 bg-[#0d1117]/95 px-2.5 py-1.5 sm:px-4 sm:py-2">
          <div className="flex flex-1 items-center gap-1.5 sm:gap-2 sm:flex-none">
            <button
              type="button"
              onClick={() => onBuy('rebuy')}
              className="flex min-h-[38px] sm:min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold text-slate-100 transition hover:border-sky-400/50 hover:bg-white/10 active:scale-[0.98] whitespace-nowrap sm:flex-none"
            >
              <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-sky-300" />
              <span>{isTouchUI ? 'Beli Ulang' : '[F4] Beli Ulang'}</span>
            </button>
            <button
              type="button"
              onClick={() => onBuy('autobuy')}
              className="flex min-h-[38px] sm:min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/20 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-extrabold text-amber-200 transition hover:bg-amber-500/30 active:scale-[0.98] whitespace-nowrap sm:flex-none"
            >
              <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-300" />
              <span>{isTouchUI ? 'Auto Beli' : '[F3] Auto Beli'}</span>
            </button>
            {!isTouchUI && (
              <button
                type="button"
                onClick={onToggleSpectator}
                className="hidden min-h-[40px] items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25 whitespace-nowrap lg:flex"
              >
                <Eye className="h-3.5 w-3.5 text-cyan-300" />
                <span>{hud.isSpectating ? 'Keluar Spectator' : 'Spectator'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-1 items-center justify-end gap-1.5 sm:gap-2 sm:flex-none">
            {hud.freezeTimeSec > 0 && (
              <button
                type="button"
                onClick={onSkipFreeze}
                className="flex min-h-[38px] sm:min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-black tracking-wide text-slate-950 transition hover:bg-emerald-400 active:scale-[0.98] whitespace-nowrap sm:flex-none"
              >
                <Play className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
                <span>Siap · Mulai</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[38px] sm:min-h-[44px] items-center justify-center rounded-lg border border-white/15 bg-white/10 px-3.5 sm:px-4 py-1.5 text-[11px] sm:text-xs font-bold text-white transition hover:bg-white/15 active:scale-[0.98] whitespace-nowrap"
            >
              {isTouchUI ? 'Tutup' : '[ESC / B] Tutup'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
