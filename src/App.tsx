import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { RotateCcw, Swords } from 'lucide-react';
import { BattleHud } from './components/BattleHud';
import { CharacterSelect } from './components/CharacterSelect';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FighterPortrait } from './components/FighterPortrait';
import { TitleScreen } from './components/TitleScreen';
import { FIGHTERS } from './game/characters';
import { FightingGameEngine, type MatchSummary } from './game/engine';
import { soundEngine } from './game/sound';
import type {
  CpuDifficulty,
  FighterId,
  GameMode,
  HudSnapshot,
  ScreenPhase,
} from './game/types';
import {
  auth,
  isOwnerUser,
  loadMatchHistory,
  saveMatchRecord,
  signInWithGoogle,
  signOutAccount,
  verifyOwnerAccessWithServer,
  type StoredMatchRecord,
} from './lib/firebase';

const INITIAL_HUD: HudSnapshot = {
  mode: 'cpu',
  phase: 'intro',
  round: 1,
  timerSec: 99,
  announcement: 'ROUND 1',
  announcementSub: '',
  squadEnemies: [],
  p1: {
    id: 'gojo',
    name: 'Satoru Gojo',
    hp: 1620,
    maxHp: 1620,
    ce: 35,
    maxCe: 100,
    roundsWon: 0,
    comboCount: 0,
    immortal: false,
    domainReady: false,
    blocking: false,
    domainActive: false,
    counterActive: false,
    counterName: 'Falling Blossom Emotion',
    counterTimer: 0,
    domainAmpActive: false,
    domainAmpTimer: 0,
    domainAmpCooldown: 0,
    domainAmpEfficiency: 65,
    infinityActive: true,
    redCooldown: 0,
    mahoragaActive: false,
    mahoragaDestroyed: false,
    mahoragaHp: 0,
    mahoragaMaxHp: 0,
    mahoragaAdaptations: [],
    activeShadow: null,
    stolenTechnique: null,
    stolenReady: false,
    stolenCooldown: 0,
    worldCutReady: false,
    worldCutUsed: false,
    fugaReady: false,
    shadowHideActive: false,
    shadowHideTimer: 0,
    shadowCooldown: 0,
    rabbitCooldown: 0,
    telekinesisCooldown: 0,
    telekinesisActive: false,
    infinityDisabledTimer: 0,
    agitoActive: false,
    agitoDestroyed: false,
    agitoHp: 0,
    agitoMaxHp: 0,
    rikaActive: false,
    rikaDestroyed: false,
    rikaHp: 0,
    rikaMaxHp: 0,
    potentialPct: 0,
    surpassedGojo: false,
    blackFlashCount: 0,
    zoneTimer: 0,
    rctSurgeTimer: 0,
    unlimitedPurpleReady: false,
    unlimitedPurpleUsed: false,
    unlimitedPurpleCharging: false,
  },
  p2: {
    id: 'yuji',
    name: 'Yuji Itadori',
    hp: 1120,
    maxHp: 1120,
    ce: 35,
    maxCe: 100,
    roundsWon: 0,
    comboCount: 0,
    immortal: false,
    domainReady: false,
    blocking: false,
    domainActive: false,
    counterActive: false,
    counterName: 'Simple Domain',
    counterTimer: 0,
    domainAmpActive: false,
    domainAmpTimer: 0,
    domainAmpCooldown: 0,
    domainAmpEfficiency: 34,
    infinityActive: false,
    redCooldown: 0,
    mahoragaActive: false,
    mahoragaDestroyed: false,
    mahoragaHp: 0,
    mahoragaMaxHp: 0,
    mahoragaAdaptations: [],
    activeShadow: null,
    stolenTechnique: null,
    stolenReady: false,
    stolenCooldown: 0,
    worldCutReady: false,
    worldCutUsed: false,
    fugaReady: false,
    shadowHideActive: false,
    shadowHideTimer: 0,
    shadowCooldown: 0,
    rabbitCooldown: 0,
    telekinesisCooldown: 0,
    telekinesisActive: false,
    infinityDisabledTimer: 0,
    agitoActive: false,
    agitoDestroyed: false,
    agitoHp: 0,
    agitoMaxHp: 0,
    rikaActive: false,
    rikaDestroyed: false,
    rikaHp: 0,
    rikaMaxHp: 0,
    potentialPct: 0,
    surpassedGojo: false,
    blackFlashCount: 0,
    zoneTimer: 0,
    rctSurgeTimer: 0,
    unlimitedPurpleReady: false,
    unlimitedPurpleUsed: false,
    unlimitedPurpleCharging: false,
  },
  activeDomainOwner: null,
  activeDomainName: '',
  winnerSide: null,
  matchDurationSec: 0,
  domainsCast: 0,
};

function GameShell() {
  const [screen, setScreen] = useState<ScreenPhase>('title');
  const [mode, setMode] = useState<GameMode>('cpu');
  const [difficulty, setDifficulty] = useState<CpuDifficulty>('grade1');
  const [p1Id, setP1Id] = useState<FighterId>('gojo');
  const [p2Id, setP2Id] = useState<FighterId>('yuji');
  const [squadIds, setSquadIds] = useState<FighterId[]>(['gojo', 'yuji', 'megumi']);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  const [user, setUser] = useState<User | null>(null);
  const [ownerVerified, setOwnerVerified] = useState<boolean>(false);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');
  const [matchHistory, setMatchHistory] = useState<StoredMatchRecord[]>([]);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lastMatch, setLastMatch] = useState<MatchSummary | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FightingGameEngine | null>(null);
  const userRef = useRef<User | null>(null);
  const ownerVerifiedRef = useRef<boolean>(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    ownerVerifiedRef.current = ownerVerified;
  }, [ownerVerified]);

  // Listen to Firebase Auth and strictly verify owner claim with Firestore rules
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError('');
      if (!nextUser) {
        setOwnerVerified(false);
        setMatchHistory([]);
        setP1Id((prev) => (prev === 'sukuna' ? 'gojo' : prev));
        return;
      }

      if (isOwnerUser(nextUser)) {
        const verified = await verifyOwnerAccessWithServer(nextUser);
        setOwnerVerified(verified);
      } else {
        setOwnerVerified(false);
        setP1Id((prev) => (prev === 'sukuna' ? 'gojo' : prev));
      }

      try {
        const hist = await loadMatchHistory(nextUser);
        setMatchHistory(hist);
      } catch {
        // Non-blocking history fetch
      }
    });
    return unsubscribe;
  }, []);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Google sign-in was canceled.',
      );
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutAccount();
    setOwnerVerified(false);
    setP1Id((prev) => (prev === 'sukuna' ? 'gojo' : prev));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted(soundEngine.toggleMute());
  }, []);

  const handleMatchComplete = useCallback(async (summary: MatchSummary) => {
    setLastMatch(summary);
    setScreen('gameover');
    const currentUser = userRef.current;
    if (currentUser && summary.p2Fighter !== 'sukuna') {
      try {
        await saveMatchRecord(currentUser, {
          mode: summary.mode === 'local' ? 'local' : 'cpu',
          p1Fighter: summary.p1Fighter,
          p2Fighter: summary.p2Fighter as Exclude<FighterId, 'sukuna'>,
          winnerSide: summary.winnerSide,
          winnerFighter: summary.winnerFighter,
          p1Rounds: summary.p1Rounds,
          p2Rounds: summary.p2Rounds,
          durationSec: summary.durationSec,
          domainsCast: summary.domainsCast,
        });
        const hist = await loadMatchHistory(currentUser);
        setMatchHistory(hist);
      } catch {
        // Ignore save failure so match summary remains smooth
      }
    }
  }, []);

  // Create isolated 60fps canvas engine once mounted for playing/paused/gameover
  useEffect(() => {
    if (screen === 'title' || screen === 'select') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new FightingGameEngine(
      canvas,
      (snap) => setHud(snap),
      (summary) => void handleMatchComplete(summary),
    );
    engineRef.current = engine;

    const updateSize = () => {
      engine.resize(window.innerWidth, window.innerHeight);
    };
    updateSize();
    window.addEventListener('resize', updateSize);

    // Guard: ensure Sukuna cannot be started unless owner is verified
    const safeP1: FighterId =
      p1Id === 'sukuna' && !ownerVerifiedRef.current ? 'gojo' : p1Id;
    const safeP2: FighterId = p2Id === 'sukuna' ? 'gojo' : p2Id;
    const safeSquad: FighterId[] = squadIds.map((id) => (id === 'sukuna' ? 'gojo' : id));
    engine.startMatch(mode, safeP1, safeP2, difficulty, safeSquad);

    return () => {
      window.removeEventListener('resize', updateSize);
      engine.stop();
      engineRef.current = null;
    };
    // Start fresh only when entering play screen or changing matchup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen === 'title' || screen === 'select']);

  // Keep engine pause state synced
  useEffect(() => {
    engineRef.current?.setPaused(screen === 'paused');
  }, [screen]);

  // Global keyboard shortcuts (Enter on title, Esc to pause/resume)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        soundEngine.unlock();
        soundEngine.playUiSelect();
        setScreen('select');
      } else if (screen === 'playing' && e.code === 'Escape') {
        setScreen('paused');
      } else if (screen === 'paused' && e.code === 'Escape') {
        setScreen('playing');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  const handleRematch = () => {
    soundEngine.playUiSelect();
    const safeP1: FighterId = p1Id === 'sukuna' && !ownerVerified ? 'gojo' : p1Id;
    const safeP2: FighterId = p2Id === 'sukuna' ? 'gojo' : p2Id;
    const safeSquad: FighterId[] = squadIds.map((id) => (id === 'sukuna' ? 'gojo' : id));
    setLastMatch(null);
    setScreen('playing');
    engineRef.current?.startMatch(mode, safeP1, safeP2, difficulty, safeSquad);
  };

  if (screen === 'title') {
    return (
      <TitleScreen
        onStart={() => {
          soundEngine.unlock();
          soundEngine.playUiSelect();
          setScreen('select');
        }}
        muted={muted}
        onToggleMute={handleToggleMute}
        user={user}
        ownerVerified={ownerVerified}
        authBusy={authBusy}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  if (screen === 'select') {
    return (
      <CharacterSelect
        mode={mode}
        setMode={setMode}
        difficulty={difficulty}
        setDifficulty={setDifficulty}
        p1Id={p1Id}
        p2Id={p2Id}
        squadIds={squadIds}
        onSelectP1={(id) => {
          if (id === 'sukuna' && !ownerVerified) return;
          setP1Id(id);
        }}
        onSelectP2={(id) => {
          if (id === 'sukuna') return;
          setP2Id(id);
        }}
        onSelectSquadSlot={(slotIndex, id) => {
          if (id === 'sukuna') return;
          setSquadIds((prev) => {
            const next = [...prev];
            next[slotIndex] = id;
            return next;
          });
        }}
        onStartFight={() => {
          soundEngine.unlock();
          soundEngine.playUiSelect();
          setScreen('playing');
        }}
        onBack={() => setScreen('title')}
        user={user}
        ownerVerified={ownerVerified}
        authError={authError}
        authBusy={authBusy}
        onSignIn={() => void handleSignIn()}
        matchHistory={matchHistory}
      />
    );
  }

  const winnerSpec =
    lastMatch && lastMatch.winnerFighter !== 'draw'
      ? FIGHTERS[lastMatch.winnerFighter]
      : null;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#07090e]">
      {/* Isolated full-viewport game canvas */}
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Low-occlusion HUD overlay */}
      <BattleHud
        hud={hud}
        muted={muted}
        onToggleMute={handleToggleMute}
        onPause={() => setScreen('paused')}
      />

      {/* Pause Modal */}
      {screen === 'paused' && (
        <div className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-6">
          <div className="max-w-sm w-full bg-[#10141e] border border-slate-700/80 rounded-lg p-7 text-center">
            <h2 className="font-display text-3xl font-bold text-white mb-6 tracking-wide">
              Paused
            </h2>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setScreen('playing')}
                className="w-full py-3 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-md transition-colors cursor-pointer"
              >
                Resume Duel
              </button>
              <button
                type="button"
                onClick={handleRematch}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-semibold rounded-md transition-colors cursor-pointer"
              >
                Restart Match
              </button>
              <button
                type="button"
                onClick={() => setScreen('select')}
                className="w-full py-3 border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white text-sm font-semibold rounded-md transition-colors cursor-pointer"
              >
                Character Select
              </button>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-800 text-left text-[11px] font-mono text-slate-400 space-y-1">
              <div className="text-slate-200 font-semibold">P1 Controls</div>
              <div>WASD Move/Jump/Block · F/G/H H2H/Heavy/Special</div>
              <div>T Red (Gojo) / Steal (Sukuna) / Copy (Yuta) / Dismantle (Modulo Yuji)</div>
              <div>V TK (Gojo) / Agito (Sukuna) / Rika (Yuta) · Y Maho · Z Shadow (10s) · B Rabbits</div>
              <div>X World Cut (Sukuna) / Unlimited Hollow Purple (Gojo) · H Fuga (Domain)</div>
              <div>Q Counter · C Amp · R Domain · Shift Dash · All fighters can proc Black Flash!</div>
              <div className="text-slate-200 font-semibold pt-2">P2 Controls</div>
              <div>Arrows Move · J/K/L Attacks · N Red/Copy · , TK/Rika · U Counter · M Amp · I Domain</div>
            </div>
          </div>
        </div>
      )}

      {/* Match Victory / Game Over Modal */}
      {screen === 'gameover' && lastMatch && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#10141e] border border-slate-700 rounded-lg p-8 text-center">
            <div className="text-xs font-mono tracking-[0.2em] uppercase text-red-400 mb-2">
              {lastMatch.winnerSide === 'p1' && lastMatch.p1Fighter === 'sukuna'
                ? 'King of Curses Reigns'
                : 'Match Complete'}
            </div>

            {winnerSpec && (
              <div className="mx-auto h-28 w-28 rounded-lg overflow-hidden border-2 mb-4" style={{ borderColor: winnerSpec.primaryColor }}>
                <FighterPortrait id={winnerSpec.id} />
              </div>
            )}

            <h2 className="font-display text-3xl font-bold text-white mb-1">
              {lastMatch.mode === 'duo' || lastMatch.mode === 'squad'
                ? lastMatch.winnerSide === 'p1'
                  ? `${FIGHTERS[lastMatch.p1Fighter].name} Cleared the Squad`
                  : 'Enemy Squad Wins'
                : winnerSpec
                ? `${winnerSpec.name} Wins`
                : 'Draw'}
            </h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums mb-6">
              Score {lastMatch.p1Rounds}–{lastMatch.p2Rounds} · {lastMatch.durationSec}s · {lastMatch.domainsCast} Domain{lastMatch.domainsCast === 1 ? '' : 's'}
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleRematch}
                className="flex-1 flex items-center justify-center gap-2 py-3 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => setScreen('select')}
                className="flex-1 flex items-center justify-center gap-2 py-3 bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Swords className="h-4 w-4" />
                <span>Fighters</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameShell />
    </ErrorBoundary>
  );
}
