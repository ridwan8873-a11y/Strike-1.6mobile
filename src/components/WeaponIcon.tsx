import React from 'react';
import type { WeaponId } from '../types/game';

interface WeaponIconProps {
  weaponId: WeaponId;
  className?: string;
  primaryColor?: string;
  accentColor?: string;
}

export const WeaponIcon: React.FC<WeaponIconProps> = ({
  weaponId,
  className = 'h-7 w-16',
  primaryColor = 'currentColor',
  accentColor = '#f59e0b',
}) => {
  if (weaponId === 'ak47') {
    return (
      <svg viewBox="0 0 120 40" className={className} fill="none" aria-label="AK-47">
        <path d="M8 17L28 15V22L10 26L8 17Z" fill={accentColor} opacity="0.9" />
        <path d="M28 14H78L82 18H28V14Z" fill={primaryColor} />
        <rect x="78" y="14" width="28" height="3" rx="1" fill={primaryColor} />
        <rect x="64" y="11" width="26" height="2.5" rx="1" fill={primaryColor} opacity="0.8" />
        <path d="M100 9H103V14H100V9Z" fill={primaryColor} />
        <path d="M36 18L42 18L39 30H33L36 18Z" fill={primaryColor} />
        <path d="M54 18H62C63 26 67 32 72 35L64 37C58 33 55 26 54 18Z" fill={accentColor} />
      </svg>
    );
  }

  if (weaponId === 'm4a1') {
    return (
      <svg viewBox="0 0 120 40" className={className} fill="none" aria-label="M4A1-S">
        <path d="M8 14H22V23H14L8 25V14Z" fill={primaryColor} opacity="0.85" />
        <rect x="22" y="15" width="8" height="4" fill={primaryColor} />
        <rect x="30" y="13" width="38" height="7" rx="1" fill={primaryColor} />
        <rect x="38" y="9" width="18" height="4" rx="1" fill={accentColor} />
        <rect x="68" y="13.5" width="20" height="6" rx="1" fill={accentColor} opacity="0.9" />
        <rect x="88" y="14" width="25" height="5" rx="1.5" fill={primaryColor} />
        <path d="M34 20H40L37 31H31L34 20Z" fill={primaryColor} />
        <path d="M52 20H60L62 34H54L52 20Z" fill={accentColor} />
      </svg>
    );
  }

  if (weaponId === 'awp') {
    return (
      <svg viewBox="0 0 132 40" className={className} fill="none" aria-label="AWP">
        <rect x="44" y="6" width="28" height="5" rx="2" fill={accentColor} />
        <rect x="40" y="5.5" width="7" height="6" rx="1" fill={primaryColor} />
        <rect x="70" y="5" width="10" height="7" rx="1" fill={primaryColor} />
        <rect x="49" y="11" width="3" height="3" fill={primaryColor} />
        <rect x="64" y="11" width="3" height="3" fill={primaryColor} />
        <path d="M10 16H78V22H42L38 28H31L34 22H12L10 16Z" fill={primaryColor} />
        <rect x="78" y="15" width="42" height="3" fill={primaryColor} />
        <rect x="118" y="14" width="8" height="5" rx="1" fill={accentColor} />
        <rect x="52" y="22" width="11" height="6" rx="1" fill={accentColor} />
      </svg>
    );
  }

  if (weaponId === 'deagle') {
    return (
      <svg viewBox="0 0 80 40" className={className} fill="none" aria-label="Desert Eagle">
        <path d="M18 11H62L64 17H18V11Z" fill={primaryColor} />
        <rect x="22" y="17" width="36" height="4" fill={accentColor} />
        <path d="M34 21H43V26H35L34 21Z" stroke={primaryColor} strokeWidth="2" />
        <path d="M20 19H31L26 35H15L20 19Z" fill={primaryColor} />
        <rect x="58" y="8" width="4" height="3" fill={accentColor} />
      </svg>
    );
  }

  if (weaponId === 'hegrenade') {
    return (
      <svg viewBox="0 0 48 40" className={className} fill="none" aria-label="HE Grenade">
        <rect x="20" y="6" width="8" height="5" rx="1" fill={accentColor} />
        <path d="M28 8H32C34 8 35 12 34 19" stroke={primaryColor} strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="17" cy="9" r="3" stroke={accentColor} strokeWidth="1.8" />
        <ellipse cx="24" cy="23" rx="9" ry="11.5" fill={primaryColor} />
        <path d="M16 19H32M15.5 24H32.5M17 29H31M24 12V34" stroke={accentColor} strokeWidth="1.3" opacity="0.7" />
      </svg>
    );
  }

  if (weaponId === 'flashbang') {
    return (
      <svg viewBox="0 0 48 40" className={className} fill="none" aria-label="Flashbang">
        <rect x="20" y="5" width="8" height="4.5" rx="1" fill={accentColor} />
        <path d="M28 7H32.5V20" stroke={primaryColor} strokeWidth="2" strokeLinecap="round" />
        <circle cx="17" cy="8" r="2.6" stroke={accentColor} strokeWidth="1.6" />
        <rect x="17" y="10" width="14" height="24" rx="2.5" fill={primaryColor} />
        <rect x="17" y="16" width="14" height="5" fill={accentColor} />
        <circle cx="21" cy="26" r="1.4" fill="#0f172a" />
        <circle cx="27" cy="26" r="1.4" fill="#0f172a" />
      </svg>
    );
  }

  if (weaponId === 'smoke') {
    return (
      <svg viewBox="0 0 48 40" className={className} fill="none" aria-label="Smoke Grenade">
        <rect x="19" y="5" width="10" height="4.5" rx="1" fill={accentColor} />
        <path d="M29 7.5H33V19" stroke={primaryColor} strokeWidth="2" strokeLinecap="round" />
        <circle cx="16.5" cy="8.5" r="2.6" stroke={accentColor} strokeWidth="1.6" />
        <rect x="16" y="10" width="16" height="25" rx="3" fill={primaryColor} />
        <rect x="16" y="14" width="16" height="3.5" fill={accentColor} />
        <rect x="16" y="25" width="16" height="3.5" fill={accentColor} opacity="0.75" />
      </svg>
    );
  }

  if (weaponId === 'molotov') {
    return (
      <svg viewBox="0 0 48 40" className={className} fill="none" aria-label="Molotov">
        <path d="M24 4C27 7 28 10 25.5 13C23.5 11 22.5 8 24 4Z" fill="#fb923c" />
        <rect x="21" y="11" width="6" height="6" rx="1" fill={accentColor} />
        <path d="M19 17L16 22V35H32V22L29 17H19Z" fill={primaryColor} />
        <rect x="17.5" y="24" width="13" height="9" rx="1" fill={accentColor} opacity="0.85" />
      </svg>
    );
  }

  if (weaponId === 'c4') {
    return (
      <svg viewBox="0 0 64 40" className={className} fill="none" aria-label="C4 Bomb">
        <rect x="14" y="8" width="36" height="24" rx="3" fill={primaryColor} stroke={accentColor} strokeWidth="2" />
        <rect x="20" y="12" width="18" height="7" rx="1" fill="#111827" />
        <circle cx="44" cy="15.5" r="2.2" fill="#ef4444" />
        <rect x="20" y="22" width="24" height="6" rx="1" fill={accentColor} opacity="0.85" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 88 40" className={className} fill="none" aria-label="Combat Knife">
      <rect x="12" y="18" width="24" height="7" rx="2.5" fill={accentColor} />
      <rect x="35" y="14" width="4" height="15" rx="1" fill={primaryColor} />
      <path d="M39 16H74L80 21L68 24H39V16Z" fill={primaryColor} />
    </svg>
  );
};
