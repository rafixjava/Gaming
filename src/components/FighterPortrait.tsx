import React from 'react';
import { FIGHTERS } from '../game/characters';
import type { FighterId } from '../game/types';

interface FighterPortraitProps {
  id: FighterId;
  className?: string;
}

const KANJI_GLYPH: Record<FighterId, string> = {
  gojo: '無',
  yuji: '閃',
  megumi: '影',
  sukuna: '儺',
  yuta: '愛',
  nanami: '七',
  toji: '呪',
  jogo: '炎',
  dabura: '光',
  yorozu: '球',
  kenjaku: '脳',
  kashimo: '雷',
  hakari: '賭',
  modulo_yuji: '虎',
};

export const FighterPortrait: React.FC<FighterPortraitProps> = ({ id, className = '' }) => {
  const f = FIGHTERS[id];

  if (f.portraitUrl) {
    return (
      <img
        src={f.portraitUrl}
        alt={f.name}
        referrerPolicy="no-referrer"
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  // Bespoke inline sumi-e SVG emblem card for expanded roster slots
  const glyph = KANJI_GLYPH[id];
  return (
    <div
      className={`h-full w-full flex items-center justify-center relative overflow-hidden ${className}`}
      style={{
        background: `radial-gradient(circle at 50% 38%, ${f.glowColor}, #0b0e16 74%)`,
      }}
    >
      <svg viewBox="0 0 180 180" className="h-full w-full" aria-label={f.name}>
        <defs>
          <linearGradient id={`grad-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={f.secondaryColor} />
            <stop offset="100%" stopColor={f.primaryColor} />
          </linearGradient>
        </defs>
        {/* Ink slash brush rings */}
        <circle
          cx="90"
          cy="86"
          r="56"
          fill="none"
          stroke={f.primaryColor}
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeDasharray="12 7"
        />
        <line
          x1="22"
          y1="128"
          x2="158"
          y2="46"
          stroke={f.primaryColor}
          strokeOpacity="0.35"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <text
          x="90"
          y="108"
          textAnchor="middle"
          fill={`url(#grad-${id})`}
          fontFamily="Cinzel, Georgia, serif"
          fontSize="68"
          fontWeight="700"
        >
          {glyph}
        </text>
      </svg>
    </div>
  );
};
