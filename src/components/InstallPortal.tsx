import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Gift,
  MoreVertical,
  Music,
  Play,
  Share,
  Snowflake,
  WifiOff,
} from 'lucide-react';
import { APP_ICON_URL, APP_VERSION, HERO_IMAGE_URL, MAPS, WEAPON_SKINS } from '../data/gameData';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { GameSettings } from '../types/game';
import { WeaponIcon } from './WeaponIcon';

interface InstallPortalProps {
  onLaunchGame: () => void;
  settings: GameSettings;
  onChangeSettings: (s: GameSettings) => void;
  onOpenWinterOps: () => void;
  claimableEventCount: number;
}

export const InstallPortal: React.FC<InstallPortalProps> = ({
  onLaunchGame,
  settings,
  onChangeSettings,
  onOpenWinterOps,
  claimableEventCount,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [installNote, setInstallNote] = useState<string | null>(null);

  const isInIframe =
    typeof window !== 'undefined' && window.self !== window.top;

  const handleDirectInstall = async () => {
    setInstallNote(null);
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstallNote(
          'Strike 1.6 Mobile sedang dipasang sebagai aplikasi Android mandiri (tunggu ikon muncul di layar utama HP).'
        );
      }
      return;
    }

    if (isIOS) {
      setInstallNote(
        'Di iPhone/iPad: buka lewat Safari, tap tombol Bagikan (Share), lalu pilih Tambah ke Layar Utama.'
      );
      return;
    }

    if (isInIframe) {
      setInstallNote(
        'Penting: Kamu masih di dalam halaman preview! Ketuk tombol "1. Buka di Tab Chrome Penuh" dulu. Kalau instal dari sini, yang terpasang hanya link Chrome.'
      );
      return;
    }

    setInstallNote(
      'Ketuk ikon titik tiga (⋮) di pojok kanan atas Chrome → "Tambahkan ke layar utama" → pilih "Instal" (JANGAN pilih "Buat pintasan" agar terbuka sebagai aplikasi tanpa bar Chrome). Jika sebelumnya sudah terpasang pintasan Chrome, hapus dulu ikon lamanya.'
    );
  };

  const featuredSkins = WEAPON_SKINS.filter((s) =>
    ['ak_candy_cane', 'm4_winter_frost', 'awp_north_pole', 'knife_icicle'].includes(s.id)
  );

  return (
    <div className="min-h-screen bg-[#0e1513] text-[#f1f5f2]">
      {/* Strict 3-Zone Top Bar with Winter Ops 2026 Trim */}
      <header className="sticky top-0 z-30 border-b border-amber-400/25 bg-gradient-to-r from-[#3f1114] via-[#10291b] to-[#11191d] px-5 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <Snowflake className="h-4 w-4 text-amber-300" />
            <span>Strike 1.6 Mobile</span>
            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-hud text-[10px] font-bold text-sky-300">
              v{APP_VERSION}
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-200">
            <a href="#instal" className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0">
              Instal Android
            </a>
            <a href="#cara" className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0">
              Cara Pasang
            </a>
            <a href="#map" className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0">
              Map & Skin Natal
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWinterOps}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-300/60 bg-red-800/80 px-3 py-2 text-xs font-bold text-white transition hover:bg-red-700 whitespace-nowrap shrink-0"
            >
              <Gift className="h-3.5 w-3.5 text-amber-300" />
              <span>WINTER OPS 2026</span>
              {claimableEventCount > 0 && (
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 tabular-nums">
                  {claimableEventCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onLaunchGame}
              className="min-h-[40px] rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-stone-950 transition hover:bg-amber-300 whitespace-nowrap shrink-0"
            >
              Main Sekarang
            </button>
          </div>
        </div>
      </header>

      {/* Seasonal Winter Ops 2026 Strip */}
      <div className="border-b border-emerald-500/25 bg-gradient-to-r from-red-950/75 via-emerald-950/75 to-[#101815] px-5 py-2 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-semibold text-amber-200">
            WINTER OPS 2026 — CHRISTMAS EVENT · Dekorasi Natal di Sandstorm, Kasbah, Jade Ruins &amp; Frostbite
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeSettings({ ...settings, snowEnabled: !settings.snowEnabled })}
              className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap ${
                settings.snowEnabled
                  ? 'border-sky-300/60 bg-sky-500/20 text-white'
                  : 'border-white/15 bg-black/30 text-stone-300'
              }`}
            >
              <Snowflake className="h-3 w-3" />
              <span>Salju: {settings.snowEnabled ? 'Aktif' : 'Mati'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeSettings({
                  ...settings,
                  christmasMusicEnabled: !settings.christmasMusicEnabled,
                })
              }
              className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap ${
                settings.christmasMusicEnabled
                  ? 'border-emerald-300/60 bg-emerald-600/30 text-white'
                  : 'border-white/15 bg-black/30 text-stone-300'
              }`}
            >
              <Music className="h-3 w-3" />
              <span>Musik Natal: {settings.christmasMusicEnabled ? 'Aktif' : 'Mati'}</span>
            </button>
          </div>
        </div>
      </div>

      {!isOnline && (
        <div className="border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-center text-xs font-medium text-amber-200">
          <WifiOff className="mr-1.5 inline h-3.5 w-3.5" />
          Mode Offline aktif — Game tetap dapat dimainkan tanpa koneksi internet.
        </div>
      )}

      {/* Hero: Direct Install Right on This Website */}
      <section id="instal" className="mx-auto max-w-6xl px-5 pt-10 pb-12 sm:px-8 lg:pt-14">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="text-xs font-semibold text-amber-300">
                WINTER OPS 2026 · Mode Landscape · Mode Bom C4 · 4 Map Bertema Natal
              </p>
              <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-white [text-wrap:balance] sm:text-5xl">
                CS 1.6 Classic Android — Edisi Winter Ops 2026
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-stone-200 sm:text-base">
                Rayakan Natal di medan tempur taktis Sandstorm Bazaar, Oasis Kasbah, Jade Ruins,
                dan Frostbite Outpost. Pasang sebagai aplikasi Android mandiri atau klaim hadiah,
                misi harian, serta skin senjata Natal sekarang.
              </p>
            </div>

            <div className="mt-7 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {isInstalled ? (
                  <div className="flex min-h-[48px] items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-5 py-3 text-sm font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Aplikasi Sudah Terpasang
                  </div>
                ) : isInIframe ? (
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-stone-950 transition hover:bg-amber-400 whitespace-nowrap"
                  >
                    <ExternalLink className="h-4 w-4" />
                    1. Buka di Tab Chrome Penuh (Untuk Instal App)
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleDirectInstall}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-stone-950 transition hover:bg-amber-400 whitespace-nowrap"
                  >
                    <Download className="h-4 w-4" />
                    {isInstallable ? 'Install Aplikasi Strike 1.6' : 'Cara Instal Jadi Aplikasi'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onLaunchGame}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#1a1f1b] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#232a24] whitespace-nowrap"
                >
                  <Play className="h-4 w-4 text-amber-400" />
                  Mainkan Langsung
                </button>
              </div>

              {!isInstalled && isInIframe && (
                <p className="text-xs leading-relaxed text-amber-300">
                  Jangan instal langsung saat masih di dalam frame preview karena akan menjadi
                  pintasan browser. Buka dulu lewat tombol kuning di atas lalu ketuk tombol{' '}
                  <strong>Install Aplikasi Strike 1.6</strong>.
                </p>
              )}

              {installNote && (
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
                  {installNote}
                </div>
              )}
            </div>
          </div>

          <div className="relative min-h-[260px] overflow-hidden rounded-xl border border-white/10 bg-[#181d19] lg:col-span-6">
            <img
              src={HERO_IMAGE_URL}
              alt="Cuplikan arena taktis Strike 1.6 Mobile Sandstorm Bazaar"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3.5">
              <img
                src={APP_ICON_URL}
                alt="Ikon Aplikasi Strike 1.6 Mobile"
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-xl border border-white/20 object-cover"
              />
              <div>
                <div className="font-display text-base font-bold text-white">
                  Strike 1.6 Mobile
                </div>
                <div className="text-xs text-stone-300">
                  Otomatis Layar Miring · Mode Bom C4 · Offline Ready
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section: Cara Pasang Langsung di Website */}
      <section id="cara" className="border-t border-white/10 bg-[#151915] py-12">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <h2 className="font-display text-2xl font-bold text-white">
            Cara Instal Jadi Aplikasi (Bukan Pintasan Chrome)
          </h2>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-[#1a1f1b] p-5">
              <div className="font-mono-hud text-xs font-bold text-amber-400">01. BUKA TAB PENUH</div>
              <h3 className="mt-2 font-display text-base font-bold text-white">
                Keluar dari Preview ke Chrome
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                Jika membuka dari Google AI Studio, ketuk dulu{' '}
                <strong>Buka di Tab Chrome Penuh</strong> agar halaman terbuka langsung di aplikasi
                Chrome Android.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#1a1f1b] p-5">
              <div className="font-mono-hud text-xs font-bold text-amber-400">02. PILIH &ldquo;INSTAL&rdquo;</div>
              <h3 className="mt-2 font-display text-base font-bold text-white">
                Bukan &ldquo;Buat Pintasan&rdquo;
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                Ketuk tombol <strong>Install Aplikasi Strike 1.6</strong>, atau menu{' '}
                <MoreVertical className="inline h-3.5 w-3.5 text-amber-400" /> →{' '}
                <strong>Tambahkan ke layar utama</strong> → pilih <strong>Instal</strong> (bukan
                Buat pintasan). iOS: Safari → <Share className="inline h-3.5 w-3.5 text-amber-400" />{' '}
                Tambah ke Layar Utama.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#1a1f1b] p-5">
              <div className="font-mono-hud text-xs font-bold text-amber-400">03. BUKA DARI MENU HP</div>
              <h3 className="mt-2 font-display text-base font-bold text-white">
                Otomatis Fullscreen Tanpa Chrome
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                Tunggu beberapa detik hingga muncul notifikasi pemasangan. Setelah terpasang, buka
                ikon Strike 1.6 dari laci aplikasi HP agar langsung masuk ke Lobby tanpa bar
                address Chrome.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section: Map Klasik & Skin Senjata Natal */}
      <section id="map" className="border-t border-white/10 py-12">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                Map Klasik Winter Ops & Skin Natal
              </h2>
              <p className="mt-1 text-sm text-stone-300">
                Empat arena klasik dengan dekorasi Natal tematik dan skin senjata edisi Winter Ops 2026.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenWinterOps}
                className="min-h-[40px] rounded-lg border border-red-400/50 bg-red-900/60 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-red-800/80 whitespace-nowrap"
              >
                Buka Event Natal →
              </button>
              <button
                type="button"
                onClick={onLaunchGame}
                className="min-h-[40px] rounded-lg border border-white/15 bg-[#15221a] px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-[#1c2e23] whitespace-nowrap"
              >
                Masuk Lobby Game →
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {MAPS.map((map) => (
              <div
                key={map.id}
                className="overflow-hidden rounded-xl border border-white/10 bg-[#171b17]"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-stone-900">
                  <img
                    src={map.image}
                    alt={map.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute bottom-2.5 left-3.5 font-display text-base font-bold text-white">
                    {map.name}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-xs font-medium text-amber-400">
                    {map.title} · {map.environment}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                    {map.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {featuredSkins.map((skin) => (
              <div
                key={skin.id}
                className="flex flex-col items-start rounded-xl border border-white/10 bg-[#171b17] p-4"
              >
                <WeaponIcon
                  weaponId={skin.weaponId}
                  className="mb-2 h-8 w-20 text-stone-100"
                  primaryColor={
                    skin.primaryColor === '#18181b' || skin.primaryColor === '#1a1c1e'
                      ? '#d4d4d8'
                      : skin.primaryColor
                  }
                  accentColor={skin.accentColor}
                />
                <div className="font-display text-sm font-bold text-white">{skin.name}</div>
                <div className="mt-0.5 text-xs text-stone-400">
                  {skin.weaponId.toUpperCase()} · {skin.rarity}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 px-5 py-6 text-center text-xs text-stone-400">
        Strike 1.6 Mobile v{APP_VERSION} · Tactical FPS Klasik Mode Landscape untuk Android
      </footer>
    </div>
  );
};
