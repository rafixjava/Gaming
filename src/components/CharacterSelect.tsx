import React, { useState } from 'react';
import { ArrowLeft, Crown, History, Lock, ShieldAlert, Swords, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { FIGHTER_ORDER, FIGHTERS, TITLE_KEY_ART_URL } from '../game/characters';
import type { CpuDifficulty, FighterId, GameMode } from '../game/types';
import type { StoredMatchRecord } from '../lib/firebase';
import { soundEngine } from '../game/sound';
import { FighterPortrait } from './FighterPortrait';

interface CharacterSelectProps {
  mode: GameMode;
  setMode: (mode: GameMode) => void;
  difficulty: CpuDifficulty;
  setDifficulty: (diff: CpuDifficulty) => void;
  p1Id: FighterId;
  p2Id: FighterId;
  squadIds: FighterId[];
  onSelectP1: (id: FighterId) => void;
  onSelectP2: (id: FighterId) => void;
  onSelectSquadSlot: (slotIndex: number, id: FighterId) => void;
  onStartFight: () => void;
  onBack: () => void;
  user: User | null;
  ownerVerified: boolean;
  authError: string;
  authBusy: boolean;
  onSignIn: () => void;
  matchHistory: StoredMatchRecord[];
}

export const CharacterSelect: React.FC<CharacterSelectProps> = ({
  mode,
  setMode,
  difficulty,
  setDifficulty,
  p1Id,
  p2Id,
  squadIds,
  onSelectP1,
  onSelectP2,
  onSelectSquadSlot,
  onStartFight,
  onBack,
  user,
  ownerVerified,
  authError,
  authBusy,
  onSignIn,
  matchHistory,
}) => {
  const [activeSlot, setActiveSlot] = useState<'p1' | 'e0' | 'e1' | 'e2'>('p1');
  const [showLockModal, setShowLockModal] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const isSquadMode = mode === 'duo' || mode === 'squad';
  const squadSize = mode === 'duo' ? 2 : 3;
  const p1 = FIGHTERS[p1Id];
  const p2 = FIGHTERS[isSquadMode ? squadIds[0] : p2Id];

  const handleModeChange = (nextMode: GameMode) => {
    soundEngine.playUiSelect();
    setMode(nextMode);
    if (nextMode === 'duo' && activeSlot === 'e2') setActiveSlot('e1');
    if ((nextMode === 'local' || nextMode === 'cpu') && (activeSlot === 'e1' || activeSlot === 'e2')) {
      setActiveSlot('e0');
    }
  };

  const handleCardClick = (id: FighterId) => {
    soundEngine.unlock();
    if (id === 'sukuna') {
      if (!ownerVerified) {
        setShowLockModal(true);
        return;
      }
      soundEngine.playUiSelect();
      setActiveSlot('p1');
      onSelectP1('sukuna');
      return;
    }

    soundEngine.playUiSelect();
    if (activeSlot === 'p1') {
      onSelectP1(id);
      if (mode === 'local' || isSquadMode) setActiveSlot('e0');
    } else if (isSquadMode) {
      const idx = activeSlot === 'e0' ? 0 : activeSlot === 'e1' ? 1 : 2;
      onSelectSquadSlot(idx, id);
      if (idx + 1 < squadSize) {
        setActiveSlot((idx + 1 === 1 ? 'e1' : 'e2'));
      }
    } else {
      onSelectP2(id);
    }
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#080a0f] flex flex-col">
      {/* Subtle dimmed backdrop */}
      <img
        src={TITLE_KEY_ART_URL}
        alt=""
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-20"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#080a0f]/85 via-[#080a0f]/80 to-[#080a0f]/95" />

      {/* Header bar */}
      <div className="relative z-10 flex items-center justify-between px-8 py-4 border-b border-slate-800/80">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Title</span>
          </button>
          <span className="text-slate-700">|</span>
          <h1 className="font-display text-lg font-bold tracking-wider text-white whitespace-nowrap shrink-0">
            Select Fighters
          </h1>
        </div>

        {/* Mode Segmented Control */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#11151f] border border-slate-800 rounded-md">
            {(
              [
                { id: 'local', label: '2P Local' },
                { id: 'cpu', label: '1P vs CPU' },
                { id: 'duo', label: '1 vs 2' },
                { id: 'squad', label: 'Solo vs Squad' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeChange(m.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  mode === m.id
                    ? 'bg-slate-200 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {mode !== 'local' && (
            <div className="flex items-center gap-1 p-1 bg-[#11151f] border border-slate-800 rounded-md">
              {(
                [
                  { id: 'grade2', label: 'Grade 2' },
                  { id: 'grade1', label: 'Grade 1' },
                  { id: 'special', label: 'Special' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    difficulty === d.id
                      ? 'bg-red-600/90 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          )}

          {user && (
            <button
              type="button"
              onClick={() => setShowHistory(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white border border-slate-800 bg-[#11151f] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <History className="h-3.5 w-3.5" />
              <span>History</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Selection Layout */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-between px-8 py-5 max-w-[1380px] w-full mx-auto">
        {/* Selected Matchup Preview */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-6 mb-5 min-h-0 flex-1 max-h-[250px]">
          {/* P1 Card */}
          <button
            type="button"
            onClick={() => setActiveSlot('p1')}
            className={`text-left flex items-center gap-5 p-4 rounded-lg border transition-all cursor-pointer bg-[#10141e]/90 ${
              activeSlot === 'p1'
                ? 'border-sky-400 ring-1 ring-sky-400/50'
                : 'border-slate-800 hover:border-slate-600'
            }`}
          >
            <div className="h-32 w-32 shrink-0 rounded-md overflow-hidden bg-slate-900 border border-slate-700/70">
              <FighterPortrait id={p1.id} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-sky-400 font-mono mb-1">
                <span>Player 1</span>
                {p1.id === 'sukuna' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-red-400 font-semibold">Apex Tier</span>
                  </>
                )}
              </div>
              <div className="font-display text-2xl font-bold text-white truncate">
                {p1.name}
              </div>
              <div className="text-xs text-slate-400 mb-3">{p1.epithet}</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <div className="text-slate-400">
                  Special: <span className="text-slate-100">{p1.moveSpecial}</span>
                </div>
                <div className="text-slate-400">
                  Heavy: <span className="text-slate-100">{p1.moveHeavy}</span>
                </div>
                {p1.moveAlt && (
                  <div className="col-span-2 text-slate-400">
                    Extra [T]: <span className="text-red-300 font-medium">{p1.moveAlt}</span>
                  </div>
                )}
                <div className="col-span-2 text-slate-400">
                  Counter: <span className="text-slate-100">{p1.domainCounterName}</span>
                </div>
                <div className="col-span-2 text-slate-400 mt-0.5">
                  Domain:{' '}
                  <span style={{ color: p1.primaryColor }} className="font-semibold">
                    {p1.domainName} ({p1.domainKanji})
                  </span>
                </div>
              </div>
            </div>
          </button>

          {/* Center VS lockup */}
          <div className="flex flex-col items-center justify-center px-2">
            <Swords className="h-6 w-6 text-slate-500 mb-1" />
            <span className="font-display text-2xl font-bold text-slate-200 tracking-widest">
              VS
            </span>
          </div>

          {/* P2 / CPU / Squad Card */}
          {isSquadMode ? (
            <div className="flex flex-col justify-between gap-2 p-3.5 rounded-lg border border-slate-800 bg-[#10141e]/90">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-mono text-red-400">
                  {mode === 'duo' ? 'Enemy Duo (1v2)' : 'Enemy Squad (1v3)'}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  Click slot to assign
                </span>
              </div>
              <div className={`grid gap-2.5 flex-1 ${squadSize === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                {Array.from({ length: squadSize }, (_, idx) => {
                  const slotKey = (idx === 0 ? 'e0' : idx === 1 ? 'e1' : 'e2') as 'e0' | 'e1' | 'e2';
                  const member = FIGHTERS[squadIds[idx] ?? 'yuji'];
                  const selected = activeSlot === slotKey;
                  return (
                    <button
                      key={slotKey}
                      type="button"
                      onClick={() => setActiveSlot(slotKey)}
                      className={`flex flex-col items-center justify-between p-2.5 rounded-md border transition-all cursor-pointer bg-[#0a0e16] ${
                        selected
                          ? 'border-red-500 ring-1 ring-red-500/60'
                          : 'border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="h-20 w-20 rounded overflow-hidden border border-slate-700/80 mb-1.5">
                        <FighterPortrait id={member.id} />
                      </div>
                      <div className="w-full text-center min-w-0">
                        <div className="text-[10px] font-mono text-red-400 font-semibold">
                          CPU {idx + 1}
                        </div>
                        <div className="font-display text-sm font-bold text-white truncate">
                          {member.name}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setActiveSlot('e0')}
              className={`text-left flex flex-row-reverse items-center gap-5 p-4 rounded-lg border transition-all cursor-pointer bg-[#10141e]/90 ${
                activeSlot === 'e0'
                  ? 'border-red-500 ring-1 ring-red-500/50'
                  : 'border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="h-32 w-32 shrink-0 rounded-md overflow-hidden bg-slate-900 border border-slate-700/70">
                <FighterPortrait id={p2.id} />
              </div>
              <div className="min-w-0 flex-1 text-right">
                <div className="text-xs text-red-400 font-mono mb-1">
                  {mode === 'cpu' ? 'CPU Opponent' : 'Player 2'}
                </div>
                <div className="font-display text-2xl font-bold text-white truncate">
                  {p2.name}
                </div>
                <div className="text-xs text-slate-400 mb-3">{p2.epithet}</div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  <div className="text-slate-400">
                    Special: <span className="text-slate-100">{p2.moveSpecial}</span>
                  </div>
                  <div className="text-slate-400">
                    Heavy: <span className="text-slate-100">{p2.moveHeavy}</span>
                  </div>
                  {p2.moveAlt && (
                    <div className="col-span-2 text-slate-400">
                      Extra [N]: <span className="text-red-300 font-medium">{p2.moveAlt}</span>
                    </div>
                  )}
                  <div className="col-span-2 text-slate-400">
                    Counter: <span className="text-slate-100">{p2.domainCounterName}</span>
                  </div>
                  <div className="col-span-2 text-slate-400 mt-0.5">
                    Domain:{' '}
                    <span style={{ color: p2.primaryColor }} className="font-semibold">
                      {p2.domainName} ({p2.domainKanji})
                    </span>
                  </div>
                </div>
              </div>
            </button>
          )}
        </div>

        {/* Roster Grid (13 Fighters) */}
        <div className="grid grid-cols-5 gap-2.5 mb-4">
          {FIGHTER_ORDER.map((id) => {
            const f = FIGHTERS[id];
            const isLocked = f.ownerOnly && !ownerVerified;
            const isP1 = p1Id === id;
            const enemySlots = isSquadMode
              ? squadIds.slice(0, squadSize).reduce<string[]>((acc, sId, i) => {
                  if (sId === id) acc.push(`E${i + 1}`);
                  return acc;
                }, [])
              : p2Id === id
              ? [mode === 'cpu' ? 'CPU' : 'P2']
              : [];
            const isEnemy = enemySlots.length > 0;
            const badgeText = [isP1 ? 'P1' : '', ...enemySlots].filter(Boolean).join(' / ');

            return (
              <button
                key={id}
                type="button"
                onClick={() => handleCardClick(id)}
                className={`group relative h-[96px] rounded-lg overflow-hidden border text-left transition-all cursor-pointer bg-[#0e121a] ${
                  isP1
                    ? 'border-sky-400 ring-2 ring-sky-400/40'
                    : isEnemy
                    ? 'border-red-500 ring-2 ring-red-500/40'
                    : f.ownerOnly
                    ? 'border-red-900/70 hover:border-red-600'
                    : 'border-slate-800 hover:border-slate-500'
                }`}
              >
                <FighterPortrait
                  id={id}
                  className={`transition-transform duration-300 group-hover:scale-105 ${
                    isLocked ? 'grayscale contrast-125 brightness-50' : ''
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/30 to-transparent" />

                {/* Selection label */}
                <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between text-xs font-mono">
                  <span className="font-bold text-white drop-shadow">
                    {badgeText}
                  </span>
                  {f.ownerOnly && (
                    <span className="flex items-center gap-1 text-red-400 font-semibold">
                      {ownerVerified ? (
                        <>
                          <Crown className="h-3.5 w-3.5" />
                          <span>Owner</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>Sealed</span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                {/* Locked Cursed Seal Overlay */}
                {isLocked && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35">
                    <div className="h-12 w-12 rounded-full border border-red-500/70 bg-red-950/80 flex items-center justify-center mb-2">
                      <Lock className="h-5 w-5 text-red-400" />
                    </div>
                    <span className="font-condensed text-xs tracking-[0.2em] uppercase text-red-300 font-bold">
                      Owner Sealed
                    </span>
                  </div>
                )}

                <div className="absolute bottom-3 left-3.5 right-3.5">
                  <div className="font-display text-lg font-bold text-white leading-tight">
                    {f.name}
                  </div>
                  <div className="text-xs text-slate-300 truncate">
                    {f.japaneseName} · {f.ownerOnly ? 'Apex Tier' : f.domainName}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer action bar */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-800/80">
          <div className="text-xs text-slate-400 font-mono">
            Picking for:{' '}
            <span className={activeSlot === 'p1' ? 'text-sky-400 font-semibold' : 'text-red-400 font-semibold'}>
              {activeSlot === 'p1'
                ? 'Player 1'
                : isSquadMode
                ? `Enemy Slot ${activeSlot === 'e0' ? '1' : activeSlot === 'e1' ? '2' : '3'}`
                : mode === 'cpu'
                ? 'CPU Opponent'
                : 'Player 2'}
            </span>
            <span className="mx-2 text-slate-700">·</span>
            <span>Best of 3 Rounds</span>
          </div>

          <button
            type="button"
            onClick={onStartFight}
            className="px-10 py-3 bg-red-600 hover:bg-red-500 text-white font-condensed text-xl font-bold tracking-wider uppercase rounded-md transition-colors cursor-pointer shadow-[0_0_24px_rgba(220,38,38,0.35)] whitespace-nowrap shrink-0"
          >
            Enter Arena
          </button>
        </div>
      </div>

      {/* Sukuna Owner Seal Modal */}
      {showLockModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#11131a] border border-red-900/70 rounded-lg p-7">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-md bg-red-950/90 border border-red-700/60 flex items-center justify-center">
                  <ShieldAlert className="h-5 w-5 text-red-400" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Ryomen Sukuna Sealed
                  </h2>
                  <p className="text-xs text-red-400">Owner-only apex character</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLockModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {ownerVerified ? (
              <p className="text-sm text-slate-300 leading-relaxed mb-6">
                Your verified owner account has exclusive access to Sukuna. Select the{' '}
                <strong className="text-sky-400">Player 1</strong> slot to unleash him — Player 2 and the CPU can never wield the King of Curses.
              </p>
            ) : (
              <>
                <p className="text-sm text-slate-300 leading-relaxed mb-4">
                  Only the arena owner&apos;s verified Google account can break this seal and command the unbeatable King of Curses.
                </p>
                {user && !ownerVerified && (
                  <div className="mb-4 p-3 rounded-md bg-red-950/40 border border-red-800/60 text-xs text-red-200">
                    Signed in as <strong>{user.email}</strong>. This account is not authorized to unlock Sukuna.
                  </div>
                )}
                {authError && (
                  <div className="mb-4 p-3 rounded-md bg-red-950/40 border border-red-800/60 text-xs text-red-200">
                    {authError}
                  </div>
                )}
              </>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowLockModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Close
              </button>
              {!ownerVerified && (
                <button
                  type="button"
                  onClick={() => {
                    onSignIn();
                    setShowLockModal(false);
                  }}
                  disabled={authBusy}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  {authBusy ? 'Verifying...' : 'Sign In as Owner'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Match History Slide-over */}
      {showHistory && (
        <div className="fixed inset-0 z-50 bg-black/65 flex justify-end">
          <div className="w-full max-w-md h-full bg-[#0e121a] border-l border-slate-800 p-6 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <h2 className="font-display text-xl font-bold text-white">Match History</h2>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close history"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {matchHistory.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                  No duels recorded yet. Finish a match to save your history.
                </p>
              ) : (
                matchHistory.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-md bg-[#141926] border border-slate-800 text-xs"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-semibold text-white">
                        {FIGHTERS[m.p1Fighter].name} vs {FIGHTERS[m.p2Fighter].name}
                      </span>
                      <span
                        className={`font-mono font-semibold ${
                          m.winnerSide === 'p1' ? 'text-sky-400' : 'text-red-400'
                        }`}
                      >
                        {m.p1Rounds}-{m.p2Rounds}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-400 tabular-nums">
                      <span>{m.mode === 'cpu' ? '1P vs CPU' : '2P Local'}</span>
                      <span>·</span>
                      <span>{m.durationSec}s</span>
                      <span>·</span>
                      <span>{m.domainsCast} domains</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
