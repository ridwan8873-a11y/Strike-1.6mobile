import React from 'react';
import { Skull } from 'lucide-react';
import type { ChristmasAvatarId, ScoreboardEntry } from '../types/game';
import { ChristmasAvatarBadge } from './WinterOpsComponents';

interface TeamProfileAvatarProps {
  entry: ScoreboardEntry;
  equippedAvatarId: ChristmasAvatarId;
  showC4?: boolean;
  size?: 'hud' | 'sm';
}

const AVATAR_PALETTES = [
  { bg: '#1e293b', fg: '#38bdf8', accent: '#f8fafc' },
  { bg: '#3f1d28', fg: '#fb7185', accent: '#fde047' },
  { bg: '#14332a', fg: '#34d399', accent: '#fef08a' },
  { bg: '#2e1f47', fg: '#c084fc', accent: '#f8fafc' },
  { bg: '#422006', fg: '#fbbf24', accent: '#ffffff' },
  { bg: '#172554', fg: '#60a5fa', accent: '#f59e0b' },
];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export const TeamProfileAvatar: React.FC<TeamProfileAvatarProps> = ({
  entry,
  equippedAvatarId,
  showC4 = false,
  size = 'hud',
}) => {
  const isCT = entry.team === 'CT';
  const ringClass = !entry.alive
    ? 'border-white/15'
    : entry.isPlayer
      ? 'border-white ring-1 ring-amber-300/90'
      : isCT
        ? 'border-sky-400/75'
        : 'border-amber-400/75';

  const dimClass = size === 'sm' ? 'h-6 w-6 rounded' : 'h-7 w-7 sm:h-8 sm:w-8 rounded-[5px]';

  if (entry.isPlayer) {
    return (
      <div
        className={`relative shrink-0 ${!entry.alive ? 'opacity-40 grayscale' : ''}`}
        title={`${entry.name} (Anda)`}
      >
        <ChristmasAvatarBadge
          avatarId={equippedAvatarId}
          size={size === 'sm' ? 'hud' : 'hud'}
          className={`${dimClass} border ${ringClass}`}
        />
        {!entry.alive && (
          <div className="absolute inset-0 flex items-center justify-center rounded-[5px] bg-black/55">
            <Skull className="h-3.5 w-3.5 text-red-400" />
          </div>
        )}
        {showC4 && entry.hasC4 && entry.alive && (
          <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-black bg-amber-400" />
        )}
      </div>
    );
  }

  const h = hashString(`${entry.id}:${entry.name}`);
  const variant = h % 6;
  const palette = AVATAR_PALETTES[(h >> 3) % AVATAR_PALETTES.length];

  return (
    <div
      className={`${dimClass} relative flex shrink-0 items-center justify-center overflow-hidden border shadow-sm ${ringClass} ${
        !entry.alive ? 'opacity-35 grayscale' : ''
      }`}
      style={{ backgroundColor: palette.bg }}
      title={`${entry.name} (${entry.team})`}
    >
      <svg viewBox="0 0 36 36" className="h-full w-full" aria-label={entry.name}>
        {variant === 0 && (
          <>
            {/* Tactical Helmet + Visor */}
            <circle cx="18" cy="18" r="10" fill={isCT ? '#0f172a' : '#292524'} />
            <path d="M9 17 Q18 7 27 17 Z" fill={palette.fg} opacity="0.88" />
            <rect x="11" y="15" width="14" height="4.5" rx="1.5" fill={palette.accent} />
            <path d="M12 24 Q18 28 24 24" stroke={palette.fg} strokeWidth="2" fill="none" />
          </>
        )}
        {variant === 1 && (
          <>
            {/* Winged Rank Chevron */}
            <path d="M5 13 L14 19 L5 23 Z" fill={palette.fg} />
            <path d="M31 13 L22 19 L31 23 Z" fill={palette.fg} />
            <polygon points="18,9 23,18 18,27 13,18" fill={palette.accent} />
          </>
        )}
        {variant === 2 && (
          <>
            {/* Squad Clover / Bio Emblem */}
            <circle cx="18" cy="12" r="4.5" fill={palette.fg} />
            <circle cx="12.5" cy="22" r="4.5" fill={palette.fg} />
            <circle cx="23.5" cy="22" r="4.5" fill={palette.fg} />
            <circle cx="18" cy="18.5" r="2.5" fill={palette.accent} />
          </>
        )}
        {variant === 3 && (
          <>
            {/* Sniper Reticle Crest */}
            <circle cx="18" cy="18" r="9" fill="none" stroke={palette.fg} strokeWidth="2.2" />
            <line x1="18" y1="6" x2="18" y2="14" stroke={palette.accent} strokeWidth="2" />
            <line x1="18" y1="22" x2="18" y2="30" stroke={palette.accent} strokeWidth="2" />
            <line x1="6" y1="18" x2="14" y2="18" stroke={palette.accent} strokeWidth="2" />
            <line x1="22" y1="18" x2="30" y2="18" stroke={palette.accent} strokeWidth="2" />
            <circle cx="18" cy="18" r="2.2" fill={palette.fg} />
          </>
        )}
        {variant === 4 && (
          <>
            {/* Phoenix / Strike Shield */}
            <polygon points="18,6 28,12 25,25 18,30 11,25 8,12" fill={palette.fg} opacity="0.28" />
            <path d="M11 23 L18 9 L25 23 L18 19 Z" fill={palette.fg} />
            <circle cx="18" cy="23" r="2.4" fill={palette.accent} />
          </>
        )}
        {variant === 5 && (
          <>
            {/* Tactical Operator Mask */}
            <path d="M8 34 C9 26, 13 24, 18 24 C23 24, 27 26, 28 34 Z" fill={palette.fg} opacity="0.7" />
            <circle cx="18" cy="16" r="7.5" fill={palette.accent} opacity="0.92" />
            <rect x="12" y="13.5" width="12" height="3.6" rx="1.2" fill="#0f172a" />
            <circle cx="15" cy="15.3" r="1.1" fill={palette.fg} />
            <circle cx="21" cy="15.3" r="1.1" fill={palette.fg} />
          </>
        )}
      </svg>

      {!entry.alive && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/55">
          <Skull className="h-3.5 w-3.5 text-stone-300" />
        </div>
      )}

      {showC4 && entry.hasC4 && entry.alive && (
        <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-black bg-amber-400" />
      )}
    </div>
  );
};
