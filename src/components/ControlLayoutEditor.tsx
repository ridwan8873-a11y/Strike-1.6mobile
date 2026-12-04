import React, { useRef, useState } from 'react';
import { ArrowUp, Crosshair, RotateCcw, RotateCw } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { CONTROL_LAYOUT_PRESETS } from '../data/gameData';
import type { ControlElementId, ControlLayoutConfig } from '../types/game';
import { WeaponIcon } from './WeaponIcon';

interface ControlLayoutEditorProps {
  layout: ControlLayoutConfig;
  onChange: (next: ControlLayoutConfig) => void;
}

const ELEMENT_LABELS: Record<ControlElementId, string> = {
  joystick: 'Analog Gerak',
  fire: 'Tombol Tembak',
  scope: 'Zoom Scope',
  reload: 'Reload',
  jump: 'Lompat',
  crouch: 'Jongkok',
  weapons: 'Bar Senjata',
  plant: 'Tanam / Jinakkan C4',
};

const ELEMENTS_ORDER: ControlElementId[] = [
  'joystick',
  'fire',
  'scope',
  'jump',
  'crouch',
  'reload',
  'weapons',
  'plant',
];

export const ControlLayoutEditor: React.FC<ControlLayoutEditorProps> = ({
  layout,
  onChange,
}) => {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<ControlElementId>('fire');
  const draggingRef = useRef<ControlElementId | null>(null);

  const applyPreset = (presetKey: '2finger' | '3finger' | '4finger') => {
    soundEngine.playUiClick();
    const base = CONTROL_LAYOUT_PRESETS[presetKey];
    onChange({
      preset: presetKey,
      elements: JSON.parse(JSON.stringify(base.elements)),
    });
  };

  const updateElementFromPointer = (clientX: number, clientY: number) => {
    const elId = draggingRef.current;
    const box = canvasRef.current;
    if (!elId || !box) return;

    const rect = box.getBoundingClientRect();
    const xPct = Math.round(Math.max(6, Math.min(94, ((clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.round(Math.max(12, Math.min(92, ((clientY - rect.top) / rect.height) * 100)));

    onChange({
      preset: 'custom',
      elements: {
        ...layout.elements,
        [elId]: {
          ...layout.elements[elId],
          xPct,
          yPct,
        },
      },
    });
  };

  const selectedCfg = layout.elements[selectedId];

  const updateSelectedProp = (prop: 'scale' | 'opacity', val: number) => {
    onChange({
      preset: 'custom',
      elements: {
        ...layout.elements,
        [selectedId]: {
          ...selectedCfg,
          [prop]: val,
        },
      },
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-[#171b17] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-white">
            Editor Tata Letak Kontrol Layar Miring
          </h3>
          <p className="text-xs text-stone-400">
            Geser tombol di layar pratinjau untuk atur posisi 2-jari, 3-jari Claw, atau 4-jari Pro.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['2finger', '2-Jari'],
              ['3finger', '3-Jari Claw'],
              ['4finger', '4-Jari Pro'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(key)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                layout.preset === key
                  ? 'bg-amber-500 text-stone-950'
                  : 'border border-white/10 bg-[#101310] text-stone-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => applyPreset('2finger')}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-stone-300 hover:bg-white/10"
            title="Reset ke 2-Jari"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Landscape Interactive Drag Preview */}
      <div
        ref={canvasRef}
        onPointerMove={(e) => {
          if (draggingRef.current) {
            updateElementFromPointer(e.clientX, e.clientY);
          }
        }}
        onPointerUp={() => {
          draggingRef.current = null;
        }}
        onPointerLeave={() => {
          draggingRef.current = null;
        }}
        className="game-surface-touch relative mx-auto aspect-video w-full max-w-2xl overflow-hidden rounded-xl border border-amber-500/25 bg-gradient-to-b from-[#1e2620] to-[#111512]"
      >
        {/* Simulated HUD landmarks (non-interactive) */}
        <div className="pointer-events-none absolute left-3 top-3 h-10 w-10 rounded-full border border-white/20 bg-black/40" />
        <div className="pointer-events-none absolute left-1/2 top-2.5 -translate-x-1/2 rounded border border-white/15 bg-black/45 px-3 py-0.5 font-mono-hud text-[10px] text-amber-400">
          CT 3 : 2 T
        </div>
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-emerald-400/50">
          +
        </div>

        {/* Draggable Control Elements */}
        {ELEMENTS_ORDER.map((elId) => {
          const cfg = layout.elements[elId];
          const isSelected = selectedId === elId;

          return (
            <div
              key={elId}
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                draggingRef.current = elId;
                setSelectedId(elId);
              }}
              style={{
                left: `${cfg.xPct}%`,
                top: `${cfg.yPct}%`,
                opacity: cfg.opacity,
                transform: `translate(-50%, -50%) scale(${cfg.scale})`,
              }}
              className={`absolute cursor-move select-none transition-shadow ${
                isSelected ? 'z-20 ring-2 ring-amber-400 ring-offset-1 ring-offset-black' : 'z-10'
              }`}
            >
              {elId === 'joystick' && (
                <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-slate-950/55 shadow-lg backdrop-blur-md">
                  <div className="pointer-events-none absolute inset-2 rounded-full border border-white/10" />
                  <div className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-200/80 bg-gradient-to-br from-amber-400/80 to-orange-500/80">
                    <div className="h-2 w-2 rounded-full bg-white/70" />
                  </div>
                </div>
              )}

              {elId === 'fire' && (
                <div className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-200/85 bg-gradient-to-br from-amber-400/90 to-orange-500/90 text-stone-950 shadow-lg">
                  <span className="pointer-events-none absolute inset-1 rounded-full border border-stone-950/20" />
                  <Crosshair className="h-5 w-5" />
                </div>
              )}

              {elId === 'weapons' && (
                <div className="flex items-center gap-1 rounded-2xl border border-white/15 bg-slate-950/65 px-2 py-1 backdrop-blur-md">
                  <WeaponIcon weaponId="ak47" className="h-3.5 w-8 text-sky-300" />
                  <WeaponIcon weaponId="deagle" className="h-3.5 w-6 text-stone-300" />
                  <WeaponIcon weaponId="knife" className="h-3.5 w-6 text-stone-300" />
                </div>
              )}

              {elId === 'plant' && (
                <div className="rounded-full border border-red-300/80 bg-gradient-to-r from-red-600/90 to-rose-500/90 px-3 py-1 text-[9px] font-extrabold text-white shadow whitespace-nowrap">
                  TANAM C4
                </div>
              )}

              {elId === 'scope' && (
                <div className="flex h-9 w-9 flex-col items-center justify-center rounded-full border border-amber-400/50 bg-slate-950/65 text-amber-300 shadow backdrop-blur-md">
                  <Crosshair className="h-3.5 w-3.5" />
                  <span className="text-[6px] font-extrabold leading-none">ZOOM</span>
                </div>
              )}

              {elId === 'jump' && (
                <div className="flex h-9 w-9 flex-col items-center justify-center rounded-full border border-white/25 bg-slate-950/65 text-stone-100 shadow backdrop-blur-md">
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span className="text-[6px] font-extrabold leading-none">LOMPAT</span>
                </div>
              )}

              {elId === 'crouch' && (
                <div className="flex h-9 w-9 flex-col items-center justify-center rounded-full border border-white/25 bg-slate-950/65 text-stone-100 shadow backdrop-blur-md">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current">
                    <circle cx="13" cy="5.5" r="2.2" />
                    <path d="M10.5 9.2c1.6 0 2.9 1.1 3.2 2.6l.5 2.4 3.3 1.4a1.2 1.2 0 1 1-.9 2.2l-4.2-1.8a1.3 1.3 0 0 1-.8-1l-.3-1.4-2.1 2.2v3.7a1.2 1.2 0 1 1-2.4 0v-4.3c0-.3.1-.6.3-.9l2.4-2.7-.2-.8-2.2 1.3a1.1 1.1 0 1 1-1.1-1.9l3.1-1.8c.4-.1.7-.2.9-.2z" />
                  </svg>
                  <span className="text-[6px] font-extrabold leading-none">JONGKOK</span>
                </div>
              )}

              {elId === 'reload' && (
                <div className="flex h-9 w-9 flex-col items-center justify-center rounded-full border border-white/25 bg-slate-950/65 text-stone-100 shadow backdrop-blur-md">
                  <RotateCw className="h-3.5 w-3.5" />
                  <span className="text-[6px] font-extrabold leading-none">RELOAD</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Element Fine-Tuning Sliders */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-white/10 bg-[#111411] p-3 sm:grid-cols-3 sm:items-center">
        <div>
          <div className="text-[11px] text-stone-400">Tombol Dipilih</div>
          <div className="font-display text-sm font-bold text-amber-400">
            {ELEMENT_LABELS[selectedId]}
          </div>
          <div className="font-mono-hud text-[10px] text-stone-400">
            X: {selectedCfg.xPct}% · Y: {selectedCfg.yPct}%
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs text-stone-300">
            <span>Ukuran</span>
            <span className="font-mono-hud text-amber-400">{selectedCfg.scale.toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min={0.7}
            max={1.45}
            step={0.05}
            value={selectedCfg.scale}
            onChange={(e) => updateSelectedProp('scale', Number(e.target.value))}
            className="mt-1.5 w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs text-stone-300">
            <span>Transparansi</span>
            <span className="font-mono-hud text-amber-400">
              {Math.round(selectedCfg.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.35}
            max={1}
            step={0.05}
            value={selectedCfg.opacity}
            onChange={(e) => updateSelectedProp('opacity', Number(e.target.value))}
            className="mt-1.5 w-full accent-amber-500"
          />
        </div>
      </div>
    </div>
  );
};
