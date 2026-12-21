import React from 'react';
import { Crown, LogOut, Shield, Volume2, VolumeX } from 'lucide-react';
import type { User } from 'firebase/auth';
import { TITLE_KEY_ART_URL } from '../game/characters';

interface TitleScreenProps {
  onStart: () => void;
  muted: boolean;
  onToggleMute: () => void;
  user: User | null;
  ownerVerified: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const EMBERS = [
  { left: '12%', bottom: '8%', dur: '7s', delay: '0s', color: '#38bdf8', size: 4 },
  { left: '24%', bottom: '12%', dur: '8.5s', delay: '1.2s', color: '#7dd3fc', size: 3 },
  { left: '38%', bottom: '5%', dur: '9s', delay: '2.4s', color: '#e0f2fe', size: 3 },
  { left: '66%', bottom: '14%', dur: '6.8s', delay: '0.6s', color: '#ef4444', size: 4 },
  { left: '78%', bottom: '9%', dur: '7.6s', delay: '1.9s', color: '#dc2626', size: 5 },
  { left: '88%', bottom: '18%', dur: '8.2s', delay: '3.1s', color: '#f87171', size: 3 },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStart,
  muted,
  onToggleMute,
  user,
  ownerVerified,
  authBusy,
  onSignIn,
  onSignOut,
}) => {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#07090e]">
      {/* Key Art Backdrop with subtle cinematic drift */}
      <img
        src={TITLE_KEY_ART_URL}
        alt="Moonlit shrine gate split between cerulean infinity and crimson slashes"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover animate-slow-drift"
      />

      {/* Atmospheric contrast scrim for clean left-side title lockup */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#07090e]/92 via-[#07090e]/58 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#07090e]/90 via-transparent to-[#07090e]/35" />

      {/* Drifting cursed embers */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {EMBERS.map((e, i) => (
          <span
            key={i}
            className="absolute rounded-full animate-ember"
            style={{
              left: e.left,
              bottom: e.bottom,
              width: e.size,
              height: e.size,
              backgroundColor: e.color,
              boxShadow: `0 0 12px ${e.color}`,
              animationDuration: e.dur,
              animationDelay: e.delay,
            }}
          />
        ))}
      </div>

      {/* Minimal top-right account & audio controls */}
      <div className="absolute top-6 right-7 z-20 flex items-center gap-3">
        {user ? (
          <div className="flex items-center gap-3 bg-[#0c1018]/80 border border-slate-700/70 px-3.5 py-2 rounded-md text-xs text-slate-200">
            {ownerVerified ? (
              <Crown className="h-3.5 w-3.5 text-red-400 shrink-0" />
            ) : (
              <Shield className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            )}
            <span className="max-w-[180px] truncate font-medium">
              {ownerVerified ? 'Owner · Sukuna Unsealed' : user.displayName || user.email}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              className="text-slate-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            disabled={authBusy}
            className="px-4 py-2 text-xs font-semibold text-slate-100 bg-[#0c1018]/80 hover:bg-[#171e2c] border border-slate-700/80 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {authBusy ? 'Signing In...' : 'Sign In'}
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="h-9 w-9 flex items-center justify-center rounded-md bg-[#0c1018]/80 hover:bg-[#171e2c] border border-slate-700/80 text-slate-200 transition-colors cursor-pointer shrink-0"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Main Title Lockup over calm negative space */}
      <div className="relative z-10 flex h-full flex-col justify-center px-10 md:px-20 max-w-3xl">
        <div className="flex items-center gap-3 text-xs tracking-[0.22em] text-slate-300/90 uppercase font-condensed mb-4">
          <span>Jujutsu 1v1 Arena</span>
          <span aria-hidden="true">·</span>
          <span>領域展開</span>
        </div>

        {/* Bespoke inline SVG Title Lockup */}
        <svg
          viewBox="0 0 640 165"
          className="w-full max-w-[540px] h-auto mb-5"
          role="img"
          aria-label="Cursed Duel"
        >
          <defs>
            <linearGradient id="cdSlashGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <text
            x="2"
            y="82"
            fill="#f8fafc"
            fontFamily="Cinzel, Georgia, serif"
            fontSize="74"
            fontWeight="700"
            letterSpacing="6"
          >
            CURSED
          </text>
          {/* Crisp slash divider */}
          <polygon points="0,98 465,93 488,100 18,104" fill="url(#cdSlashGrad)" />
          <text
            x="6"
            y="156"
            fill="#ef4444"
            fontFamily="Cinzel, Georgia, serif"
            fontSize="58"
            fontWeight="700"
            letterSpacing="16"
          >
            DUEL
          </text>
        </svg>

        <p className="text-sm md:text-base text-slate-300/90 max-w-md leading-relaxed mb-9">
          Chain cursed energy combos, clash signature techniques, and shatter the arena with Domain Expansions in local 1v1 or solo duels.
        </p>

        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={onStart}
            className="px-9 py-3.5 bg-red-600 hover:bg-red-500 active:scale-[0.98] text-white font-condensed text-xl font-bold tracking-wider uppercase rounded-md transition-all cursor-pointer shadow-[0_0_28px_rgba(220,38,38,0.4)] whitespace-nowrap shrink-0"
          >
            Play Match
          </button>
          <span className="text-xs text-slate-400 font-mono">
            Press Enter to start
          </span>
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="absolute bottom-6 left-10 md:left-20 right-10 z-10 flex items-center justify-between text-xs text-slate-400/90 font-mono">
        <span>P1: WASD · F/G/H Attack · T Red/Steal · Y Mahoraga · Q Counter · C Amp · R Domain · Shift Dash</span>
        <span className="hidden md:inline">P2: Arrows · J/K/L Attack · N Red · U Counter · M Amp · I Domain · / Dash</span>
      </div>
    </div>
  );
};
