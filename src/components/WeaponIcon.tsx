import React from 'react';
import type { WeaponId } from '../types/game';

interface WeaponIconProps {
  weaponId: WeaponId;
  className?: string;
  primaryColor?: string;
  accentColor?: string;
}

export type EquipmentIconId = 'kevlar' | 'kevlar_helmet' | 'defuse_kit';

export const EquipmentIcon: React.FC<{
  itemId: EquipmentIconId;
  className?: string;
  primaryColor?: string;
  accentColor?: string;
}> = ({
  itemId,
  className = 'h-7 w-12',
  primaryColor = 'currentColor',
  accentColor = '#38bdf8',
}) => {
  if (itemId === 'kevlar') {
    return (
      <svg viewBox="0 0 64 40" className={className} fill="none" aria-label="Kevlar Vest">
        <path
          d="M21 7H27L29 12H35L37 7H43L47 14L44 19V34H20V19L17 14L21 7Z"
          fill={primaryColor}
        />
        <rect x="24" y="21" width="16" height="8" rx="1" fill={accentColor} opacity="0.28" />
        <text
          x="32"
          y="27"
          textAnchor="middle"
          fontSize="6.5"
          fontWeight="800"
          fill="#0f172a"
          fontFamily="monospace"
        >
          100
        </text>
      </svg>
    );
  }

  if (itemId === 'kevlar_helmet') {
    return (
      <svg viewBox="0 0 72 40" className={className} fill="none" aria-label="Kevlar + Helmet">
        {/* Helmet on left */}
        <path
          d="M12 22C12 14 17 9 23 9C29 9 33 14 33 21L35 23H14L12 22Z"
          fill={primaryColor}
        />
        <path d="M16 23L19 30H22L20 23H16Z" fill={accentColor} opacity="0.85" />
        {/* Vest on right */}
        <path
          d="M40 7H45L47 11H52L54 7H59L63 14L60 19V34H38V19L35 14L40 7Z"
          fill={primaryColor}
        />
        <rect x="42" y="21" width="14" height="7.5" rx="1" fill={accentColor} opacity="0.28" />
        <text
          x="49"
          y="26.8"
          textAnchor="middle"
          fontSize="6"
          fontWeight="800"
          fill="#0f172a"
          fontFamily="monospace"
        >
          100
        </text>
      </svg>
    );
  }

  // defuse_kit (wire cutters)
  return (
    <svg viewBox="0 0 64 40" className={className} fill="none" aria-label="Defuse Kit">
      <path d="M26 7L32 18L29 19L22 10C22 8 24 7 26 7Z" fill={primaryColor} />
      <path d="M38 7L32 18L35 19L42 10C42 8 40 7 38 7Z" fill={primaryColor} />
      <circle cx="32" cy="18" r="3" fill={accentColor} />
      <path d="M30 20C25 25 22 29 20 34" stroke={primaryColor} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M34 20C39 25 42 29 44 34" stroke={primaryColor} strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
};

export const WeaponIcon: React.FC<WeaponIconProps> = ({
  weaponId,
  className = 'h-7 w-16',
  primaryColor = 'currentColor',
  accentColor = '#f59e0b',
}) => {
  switch (weaponId) {
    // === EQUIPMENT ===
    case 'zeus':
      return (
        <svg viewBox="0 0 80 40" className={className} fill="none" aria-label="Zeus x27">
          <path d="M18 11H58L60 19H33L28 33H17L21 19H18V11Z" fill={primaryColor} />
          <rect x="58" y="12.5" width="4" height="2" fill={accentColor} />
          <rect x="58" y="16" width="4" height="2" fill={accentColor} />
          <path d="M32 19H40L39 24H31" stroke={primaryColor} strokeWidth="2" />
          <path d="M40 13L36 16H41L37 19" stroke={accentColor} strokeWidth="1.6" />
        </svg>
      );

    // === PISTOLS ===
    case 'usps':
      return (
        <svg viewBox="0 0 92 40" className={className} fill="none" aria-label="USP-S">
          <rect x="14" y="12" width="38" height="6" rx="1" fill={primaryColor} />
          <rect x="52" y="12.5" width="28" height="5" rx="1" fill={accentColor} opacity="0.92" />
          <rect x="16" y="18" width="34" height="3" fill={primaryColor} opacity="0.85" />
          <path d="M27 21H34V25H28L27 21Z" stroke={primaryColor} strokeWidth="1.7" />
          <path d="M15 20H25L21 34H11L15 20Z" fill={primaryColor} />
        </svg>
      );

    case 'glock18':
      return (
        <svg viewBox="0 0 80 40" className={className} fill="none" aria-label="Glock-18">
          <rect x="18" y="12" width="42" height="6.5" rx="1" fill={primaryColor} />
          <rect x="20" y="18.5" width="38" height="3" fill={accentColor} opacity="0.85" />
          <path d="M34 21.5H42V26H35L34 21.5Z" stroke={primaryColor} strokeWidth="1.7" />
          <path d="M19 20H29L25 34H15L19 20Z" fill={primaryColor} />
        </svg>
      );

    case 'p250':
      return (
        <svg viewBox="0 0 80 40" className={className} fill="none" aria-label="P250">
          <path d="M18 12H59L61 18H18V12Z" fill={primaryColor} />
          <rect x="20" y="18" width="36" height="3" fill={accentColor} opacity="0.8" />
          <path d="M33 21H41V25.5H34L33 21Z" stroke={primaryColor} strokeWidth="1.7" />
          <path d="M19 19H29L25 34H15L19 19Z" fill={primaryColor} />
        </svg>
      );

    case 'dual_berettas':
      return (
        <svg viewBox="0 0 96 40" className={className} fill="none" aria-label="Dual Berettas">
          <g>
            <rect x="6" y="11" width="34" height="5.5" rx="1" fill={primaryColor} />
            <rect x="8" y="16.5" width="28" height="2.5" fill={accentColor} />
            <path d="M8 18H17L13 31H5L8 18Z" fill={primaryColor} />
            <path d="M20 19H27V23H21" stroke={primaryColor} strokeWidth="1.5" />
          </g>
          <g transform="translate(46, 0)">
            <rect x="6" y="11" width="34" height="5.5" rx="1" fill={primaryColor} />
            <rect x="8" y="16.5" width="28" height="2.5" fill={accentColor} />
            <path d="M8 18H17L13 31H5L8 18Z" fill={primaryColor} />
            <path d="M20 19H27V23H21" stroke={primaryColor} strokeWidth="1.5" />
          </g>
        </svg>
      );

    case 'fiveseven':
      return (
        <svg viewBox="0 0 80 40" className={className} fill="none" aria-label="Five-SeveN">
          <rect x="17" y="11.5" width="44" height="6" rx="1.2" fill={primaryColor} />
          <rect x="20" y="17.5" width="38" height="3" fill={accentColor} opacity="0.85" />
          <path d="M33 20.5H42V25H34L33 20.5Z" stroke={primaryColor} strokeWidth="1.7" />
          <path d="M18 19H28L25 34H15L18 19Z" fill={primaryColor} />
        </svg>
      );

    case 'tec9':
      return (
        <svg viewBox="0 0 88 40" className={className} fill="none" aria-label="Tec-9">
          <rect x="20" y="12" width="34" height="6.5" rx="1" fill={primaryColor} />
          <rect x="54" y="13" width="16" height="4.5" rx="1" fill={accentColor} />
          <rect x="40" y="18.5" width="8" height="14" rx="1" fill={primaryColor} />
          <path d="M22 18.5H31L27 32H18L22 18.5Z" fill={primaryColor} />
          <path d="M31 19H38V23H32" stroke={primaryColor} strokeWidth="1.6" />
        </svg>
      );

    case 'cz75':
      return (
        <svg viewBox="0 0 84 40" className={className} fill="none" aria-label="CZ75-Auto">
          <rect x="16" y="11.5" width="42" height="5.5" rx="1" fill={primaryColor} />
          <rect x="18" y="17" width="38" height="3" fill={accentColor} />
          <rect x="48" y="19" width="7" height="12" rx="1" fill={primaryColor} opacity="0.9" />
          <path d="M17 19H27L23 34H13L17 19Z" fill={primaryColor} />
          <path d="M32 20H40V24.5H33" stroke={primaryColor} strokeWidth="1.7" />
        </svg>
      );

    case 'r8':
      return (
        <svg viewBox="0 0 88 40" className={className} fill="none" aria-label="R8 Revolver">
          <rect x="33" y="10" width="38" height="5.5" rx="1" fill={primaryColor} />
          <rect x="44" y="15.5" width="24" height="3.5" fill={accentColor} />
          <rect x="25" y="11" width="14" height="10" rx="2" fill={accentColor} />
          <path d="M20 19L12 31L19 34L27 22H20V19Z" fill={primaryColor} />
          <path d="M30 21H39V26H31" stroke={primaryColor} strokeWidth="1.7" />
        </svg>
      );

    case 'deagle':
      return (
        <svg viewBox="0 0 80 40" className={className} fill="none" aria-label="Desert Eagle">
          <path d="M18 11H62L64 17H18V11Z" fill={primaryColor} />
          <rect x="22" y="17" width="36" height="4" fill={accentColor} />
          <path d="M34 21H43V26H35L34 21Z" stroke={primaryColor} strokeWidth="2" />
          <path d="M20 19H31L26 35H15L20 19Z" fill={primaryColor} />
          <rect x="58" y="8" width="4" height="3" fill={accentColor} />
        </svg>
      );

    // === SMGs ===
    case 'ump45':
      return (
        <svg viewBox="0 0 112 40" className={className} fill="none" aria-label="UMP-45">
          <path d="M10 13H28V18L13 24L10 13Z" fill={primaryColor} opacity="0.88" />
          <rect x="28" y="12" width="48" height="8" rx="1" fill={primaryColor} />
          <rect x="76" y="14" width="18" height="3.5" fill={accentColor} />
          <rect x="52" y="20" width="8" height="14" rx="1" fill={accentColor} />
          <path d="M32 20H40L37 31H29L32 20Z" fill={primaryColor} />
        </svg>
      );

    case 'mp9':
      return (
        <svg viewBox="0 0 100 40" className={className} fill="none" aria-label="MP9">
          <path d="M14 14L30 13V17L16 20L14 14Z" fill={primaryColor} opacity="0.82" />
          <rect x="30" y="12" width="40" height="8" rx="1" fill={primaryColor} />
          <rect x="70" y="14" width="12" height="3.5" fill={accentColor} />
          <rect x="44" y="20" width="7" height="15" rx="1" fill={accentColor} />
          <rect x="61" y="20" width="5" height="8" rx="1" fill={primaryColor} />
        </svg>
      );

    case 'mac10':
      return (
        <svg viewBox="0 0 92 40" className={className} fill="none" aria-label="MAC-10">
          <path d="M16 14H28V17H16V14Z" fill={accentColor} />
          <rect x="28" y="11" width="32" height="9" rx="1" fill={primaryColor} />
          <rect x="60" y="13.5" width="14" height="3.5" fill={accentColor} />
          <rect x="38" y="20" width="8" height="15" rx="1" fill={primaryColor} />
          <rect x="55" y="20" width="3" height="6" fill={accentColor} />
        </svg>
      );

    case 'ppbizon':
      return (
        <svg viewBox="0 0 112 40" className={className} fill="none" aria-label="PP-Bizon">
          <path d="M10 15L28 13V19L12 22L10 15Z" fill={primaryColor} opacity="0.85" />
          <rect x="28" y="12" width="46" height="6.5" rx="1" fill={primaryColor} />
          <rect x="74" y="13.5" width="22" height="3" fill={primaryColor} />
          <rect x="50" y="18.5" width="34" height="6.5" rx="3" fill={accentColor} />
          <path d="M33 18.5H40L37 30H30L33 18.5Z" fill={primaryColor} />
        </svg>
      );

    case 'mp7':
      return (
        <svg viewBox="0 0 104 40" className={className} fill="none" aria-label="MP7">
          <rect x="14" y="13" width="14" height="6" fill={primaryColor} opacity="0.8" />
          <rect x="28" y="11.5" width="44" height="8" rx="1" fill={primaryColor} />
          <rect x="72" y="14" width="16" height="3.5" fill={accentColor} />
          <rect x="44" y="19.5" width="8" height="15" rx="1" fill={accentColor} />
          <rect x="61" y="19.5" width="5" height="8" rx="1" fill={primaryColor} />
        </svg>
      );

    case 'mp5sd':
      return (
        <svg viewBox="0 0 116 40" className={className} fill="none" aria-label="MP5-SD">
          <rect x="12" y="13" width="18" height="6" fill={primaryColor} opacity="0.85" />
          <rect x="30" y="12" width="38" height="7" rx="1" fill={primaryColor} />
          <rect x="68" y="12.5" width="34" height="6" rx="2" fill={accentColor} opacity="0.92" />
          <path d="M51 19H58L61 33H54L51 19Z" fill={primaryColor} />
          <path d="M34 19H42L39 30H31L34 19Z" fill={primaryColor} />
        </svg>
      );

    case 'p90':
      return (
        <svg viewBox="0 0 112 40" className={className} fill="none" aria-label="P90">
          <rect x="34" y="10" width="40" height="3.5" rx="1" fill={accentColor} />
          <path
            d="M16 14H82L86 20L76 26H58L55 21H43L40 28H20L16 14Z"
            fill={primaryColor}
          />
          <rect x="82" y="15" width="14" height="3.5" fill={accentColor} />
        </svg>
      );

    // === MID-TIER ===
    case 'nova':
      return (
        <svg viewBox="0 0 124 40" className={className} fill="none" aria-label="Nova">
          <path d="M8 19L30 15V22L10 28L8 19Z" fill={primaryColor} opacity="0.9" />
          <rect x="30" y="14" width="36" height="6" rx="1" fill={primaryColor} />
          <rect x="66" y="14" width="46" height="3" fill={primaryColor} />
          <rect x="70" y="17.5" width="24" height="4" rx="1" fill={accentColor} />
        </svg>
      );

    case 'mag7':
      return (
        <svg viewBox="0 0 108 40" className={className} fill="none" aria-label="MAG-7">
          <rect x="20" y="12" width="44" height="9" rx="1" fill={primaryColor} />
          <rect x="64" y="14" width="26" height="4.5" fill={primaryColor} />
          <rect x="66" y="19" width="18" height="4" rx="1" fill={accentColor} />
          <path d="M24 21H34L30 34H20L24 21Z" fill={accentColor} />
        </svg>
      );

    case 'sawedoff':
      return (
        <svg viewBox="0 0 108 40" className={className} fill="none" aria-label="Sawed-Off">
          <path d="M12 22L28 16L33 21L18 29L12 22Z" fill={accentColor} />
          <rect x="28" y="14" width="26" height="6" rx="1" fill={primaryColor} />
          <rect x="54" y="14" width="38" height="3.5" fill={primaryColor} />
          <rect x="58" y="18" width="22" height="4" rx="1" fill={accentColor} />
        </svg>
      );

    case 'xm1014':
      return (
        <svg viewBox="0 0 124 40" className={className} fill="none" aria-label="XM1014">
          <path d="M10 15H28V24H14L10 26V15Z" fill={primaryColor} opacity="0.88" />
          <rect x="28" y="14" width="40" height="7" rx="1" fill={primaryColor} />
          <rect x="68" y="14" width="44" height="3" fill={primaryColor} />
          <rect x="68" y="18" width="26" height="3.5" rx="1" fill={accentColor} />
          <path d="M31 21H39L36 31H28L31 21Z" fill={primaryColor} />
        </svg>
      );

    case 'ssg08':
      return (
        <svg viewBox="0 0 132 40" className={className} fill="none" aria-label="SSG 08">
          <rect x="44" y="7" width="30" height="4.5" rx="2" fill={accentColor} />
          <rect x="49" y="11.5" width="3" height="3" fill={primaryColor} />
          <rect x="64" y="11.5" width="3" height="3" fill={primaryColor} />
          <path d="M10 16H78V21H42L38 27H32L35 21H12L10 16Z" fill={primaryColor} />
          <rect x="78" y="15" width="42" height="2.8" fill={primaryColor} />
          <rect x="52" y="21" width="9" height="5" rx="1" fill={accentColor} />
        </svg>
      );

    case 'negev':
      return (
        <svg viewBox="0 0 128 40" className={className} fill="none" aria-label="Negev">
          <rect x="8" y="14" width="20" height="7" rx="1" fill={primaryColor} opacity="0.85" />
          <rect x="28" y="12" width="48" height="9" rx="1" fill={primaryColor} />
          <rect x="76" y="13.5" width="38" height="3.5" fill={primaryColor} />
          <rect x="48" y="21" width="20" height="12" rx="2" fill={accentColor} />
          <path d="M32 21H39L36 31H29L32 21Z" fill={primaryColor} />
          <path d="M88 17L96 27" stroke={primaryColor} strokeWidth="2" />
        </svg>
      );

    case 'm249':
      return (
        <svg viewBox="0 0 128 40" className={className} fill="none" aria-label="M249">
          <path d="M8 14H26V22L10 24V14Z" fill={primaryColor} opacity="0.88" />
          <rect x="26" y="11" width="52" height="10" rx="1" fill={primaryColor} />
          <rect x="78" y="13" width="38" height="4" fill={primaryColor} />
          <rect x="46" y="21" width="24" height="13" rx="2" fill={accentColor} />
          <path d="M30 21H37L34 31H27L30 21Z" fill={primaryColor} />
          <path d="M86 17L98 28" stroke={primaryColor} strokeWidth="2.2" />
        </svg>
      );

    // === RIFLES & SNIPERS ===
    case 'famas':
      return (
        <svg viewBox="0 0 120 40" className={className} fill="none" aria-label="FAMAS">
          <path d="M36 9H78V13H36V9Z" fill={accentColor} />
          <rect x="18" y="13" width="66" height="8" rx="1.5" fill={primaryColor} />
          <rect x="84" y="15" width="24" height="3" fill={primaryColor} />
          <rect x="26" y="21" width="9" height="12" rx="1" fill={accentColor} />
          <path d="M52 21H59L57 31H50L52 21Z" fill={primaryColor} />
        </svg>
      );

    case 'galil':
      return (
        <svg viewBox="0 0 120 40" className={className} fill="none" aria-label="Galil AR">
          <path d="M10 15H28V20L12 24V15Z" fill={primaryColor} opacity="0.88" />
          <rect x="28" y="13" width="52" height="7" rx="1" fill={primaryColor} />
          <rect x="80" y="14.5" width="28" height="3" fill={primaryColor} />
          <path d="M54 20H62C63 27 66 32 70 35L62 36C57 32 55 26 54 20Z" fill={accentColor} />
          <path d="M34 20H41L38 31H31L34 20Z" fill={primaryColor} />
        </svg>
      );

    case 'm4a1':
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

    case 'm4a4':
      return (
        <svg viewBox="0 0 120 40" className={className} fill="none" aria-label="M4A4">
          <path d="M8 14H24V23H14L8 25V14Z" fill={primaryColor} opacity="0.88" />
          <rect x="24" y="15" width="8" height="4" fill={primaryColor} />
          <rect x="32" y="13" width="38" height="7" rx="1" fill={primaryColor} />
          <rect x="70" y="13.5" width="20" height="6" rx="1" fill={accentColor} />
          <rect x="90" y="15" width="20" height="3" fill={primaryColor} />
          <path d="M98 10H102V15H98V10Z" fill={primaryColor} />
          <path d="M36 20H42L39 31H33L36 20Z" fill={primaryColor} />
          <path d="M54 20H62L65 34H57L54 20Z" fill={accentColor} />
        </svg>
      );

    case 'ak47':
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

    case 'aug':
      return (
        <svg viewBox="0 0 120 40" className={className} fill="none" aria-label="AUG">
          <rect x="44" y="8" width="22" height="4.5" rx="1.5" fill={accentColor} />
          <path d="M16 14H82L85 20L68 23H50L47 30H39L42 22H18L16 14Z" fill={primaryColor} />
          <rect x="84" y="15" width="24" height="3" fill={primaryColor} />
          <rect x="24" y="21" width="9" height="13" rx="1" fill={accentColor} />
        </svg>
      );

    case 'sg553':
      return (
        <svg viewBox="0 0 120 40" className={className} fill="none" aria-label="SG 553">
          <rect x="44" y="8.5" width="20" height="4.5" rx="1.5" fill={accentColor} />
          <path d="M10 15H28V22L12 24V15Z" fill={primaryColor} opacity="0.88" />
          <rect x="28" y="13" width="52" height="7.5" rx="1" fill={primaryColor} />
          <rect x="80" y="15" width="26" height="3" fill={primaryColor} />
          <path d="M54 20.5H62L66 34H58L54 20.5Z" fill={accentColor} />
          <path d="M34 20.5H41L38 31H31L34 20.5Z" fill={primaryColor} />
        </svg>
      );

    case 'awp':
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

    case 'scar20':
      return (
        <svg viewBox="0 0 132 40" className={className} fill="none" aria-label="SCAR-20">
          <rect x="44" y="6.5" width="30" height="5" rx="2" fill={accentColor} />
          <path d="M10 14H28V23H14L10 25V14Z" fill={primaryColor} opacity="0.9" />
          <rect x="28" y="13" width="54" height="7.5" rx="1" fill={primaryColor} />
          <rect x="82" y="14.5" width="38" height="3.2" fill={primaryColor} />
          <rect x="55" y="20.5" width="10" height="12" rx="1" fill={accentColor} />
          <path d="M33 20.5H40L37 31H30L33 20.5Z" fill={primaryColor} />
          <path d="M88 18L98 28" stroke={primaryColor} strokeWidth="2" />
        </svg>
      );

    case 'g3sg1':
      return (
        <svg viewBox="0 0 132 40" className={className} fill="none" aria-label="G3SG1">
          <rect x="44" y="6.5" width="30" height="5" rx="2" fill={accentColor} />
          <path d="M10 15H28V22L12 24V15Z" fill={primaryColor} opacity="0.88" />
          <rect x="28" y="13" width="54" height="7" rx="1" fill={primaryColor} />
          <rect x="82" y="14.5" width="38" height="3" fill={primaryColor} />
          <rect x="56" y="20" width="9" height="11" rx="1" fill={accentColor} />
          <path d="M33 20H40L37 30H30L33 20Z" fill={primaryColor} />
        </svg>
      );

    // === GRENADES, C4 & KNIFE ===
    case 'hegrenade':
      return (
        <svg viewBox="0 0 48 40" className={className} fill="none" aria-label="HE Grenade">
          <rect x="20" y="6" width="8" height="5" rx="1" fill={accentColor} />
          <path d="M28 8H32C34 8 35 12 34 19" stroke={primaryColor} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="17" cy="9" r="3" stroke={accentColor} strokeWidth="1.8" />
          <ellipse cx="24" cy="23" rx="9" ry="11.5" fill={primaryColor} />
          <path d="M16 19H32M15.5 24H32.5M17 29H31M24 12V34" stroke={accentColor} strokeWidth="1.3" opacity="0.7" />
        </svg>
      );

    case 'flashbang':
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

    case 'smoke':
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

    case 'molotov':
      return (
        <svg viewBox="0 0 48 40" className={className} fill="none" aria-label="Molotov">
          <path d="M24 4C27 7 28 10 25.5 13C23.5 11 22.5 8 24 4Z" fill="#fb923c" />
          <rect x="21" y="11" width="6" height="6" rx="1" fill={accentColor} />
          <path d="M19 17L16 22V35H32V22L29 17H19Z" fill={primaryColor} />
          <rect x="17.5" y="24" width="13" height="9" rx="1" fill={accentColor} opacity="0.85" />
        </svg>
      );

    case 'incendiary':
      return (
        <svg viewBox="0 0 48 40" className={className} fill="none" aria-label="Incendiary Grenade">
          <rect x="19" y="5" width="10" height="4.5" rx="1" fill={accentColor} />
          <path d="M29 7.5H33V19" stroke={primaryColor} strokeWidth="2" strokeLinecap="round" />
          <rect x="17" y="10" width="14" height="25" rx="2.5" fill={primaryColor} />
          <path d="M24 16C26.5 19 27.5 22 26 25C25.2 26.5 22.8 26.5 22 25C20.5 22 21.5 19 24 16Z" fill="#fb923c" />
        </svg>
      );

    case 'decoy':
      return (
        <svg viewBox="0 0 48 40" className={className} fill="none" aria-label="Decoy Grenade">
          <rect x="20" y="5" width="8" height="4" rx="1" fill={accentColor} />
          <path d="M28 7H32V18" stroke={primaryColor} strokeWidth="1.8" strokeLinecap="round" />
          <rect x="18" y="9.5" width="12" height="25" rx="2.5" fill={primaryColor} />
          <path d="M12 18L15 20L12 22M36 18L33 20L36 22" stroke={accentColor} strokeWidth="1.8" strokeLinecap="round" />
          <rect x="18" y="16" width="12" height="3.5" fill={accentColor} opacity="0.85" />
        </svg>
      );

    case 'c4':
      return (
        <svg viewBox="0 0 64 40" className={className} fill="none" aria-label="C4 Bomb">
          <rect x="14" y="8" width="36" height="24" rx="3" fill={primaryColor} stroke={accentColor} strokeWidth="2" />
          <rect x="20" y="12" width="18" height="7" rx="1" fill="#111827" />
          <circle cx="44" cy="15.5" r="2.2" fill="#ef4444" />
          <rect x="20" y="22" width="24" height="6" rx="1" fill={accentColor} opacity="0.85" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 88 40" className={className} fill="none" aria-label="Combat Knife">
          <rect x="12" y="18" width="24" height="7" rx="2.5" fill={accentColor} />
          <rect x="35" y="14" width="4" height="15" rx="1" fill={primaryColor} />
          <path d="M39 16H74L80 21L68 24H39V16Z" fill={primaryColor} />
        </svg>
      );
  }
};
