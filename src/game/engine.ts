import { FIGHTERS, TEN_SHADOWS_CYCLE } from './characters';
import { ArenaRenderer } from './renderer';
import { soundEngine } from './sound';
import type {
  CpuDifficulty,
  DomainCollapseState,
  DomainState,
  FighterEntity,
  FighterId,
  FloatingCallout,
  FugaApocalypseState,
  GameMode,
  HudSnapshot,
  MahoragaState,
  Particle,
  PhenomenonKind,
  Projectile,
  SlashEffect,
  StealBeamEffect,
  WorldCutState,
} from './types';

const STAGE_WIDTH = 1280;
const STAGE_HEIGHT = 720;
const GROUND_Y = 602;
const WALL_PAD = 68;
const GRAVITY = 1950;
const ROUND_TIME_SEC = 99;
const ROUNDS_TO_WIN = 2;

const PHENOMENON_LABEL: Record<PhenomenonKind, string> = {
  melee: 'Physical Strikes',
  slash: 'Slashes',
  purple: 'Hollow Purple',
  blue: 'Lapse Blue',
  red: 'Reversal Red',
  fire: 'Divine Flame',
  black_flash: 'Black Flash',
  shadow: 'Ten Shadows',
  domain: 'Domain Expansion',
  void: 'Unlimited Void',
};

const MAHORAGA_REQUIRED_HITS: Record<PhenomenonKind, number> = {
  melee: 3,
  slash: 4,
  shadow: 4,
  domain: 4,
  fire: 5,
  black_flash: 5,
  // Gojo's complex Limitless techniques are far harder for Mahoraga to adapt to
  blue: 7,
  red: 8,
  void: 9,
  purple: 10,
};

const LIMITLESS_PHENOMENA = new Set<PhenomenonKind>(['blue', 'red', 'purple', 'void']);

function hasAdaptedInfinity(m: MahoragaState): boolean {
  return (
    (m.adaptations.blue ?? 0) >= 2 ||
    (m.adaptations.red ?? 0) >= 2 ||
    (m.adaptations.purple ?? 0) >= 2 ||
    (m.adaptations.void ?? 0) >= 2
  );
}

export interface MatchSummary {
  mode: GameMode;
  p1Fighter: FighterId;
  p2Fighter: FighterId;
  winnerSide: 'p1' | 'p2' | 'draw';
  winnerFighter: FighterId | 'draw';
  p1Rounds: number;
  p2Rounds: number;
  durationSec: number;
  domainsCast: number;
}

interface InputFrame {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  lightPressed: boolean;
  heavyPressed: boolean;
  specialPressed: boolean;
  domainPressed: boolean;
  dashPressed: boolean;
  counterPressed: boolean;
  ampPressed: boolean;
  stealPressed: boolean;
  redPressed: boolean;
  summonPressed: boolean;
  worldCutPressed: boolean;
  upPressed: boolean;
}

function createFighter(side: 'p1' | 'p2', id: FighterId, roundsWon = 0): FighterEntity {
  const spec = FIGHTERS[id];
  return {
    side,
    id,
    spec,
    x: side === 'p1' ? 360 : STAGE_WIDTH - 360,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing: side === 'p1' ? 1 : -1,
    grounded: true,
    hp: spec.maxHp,
    ce: id === 'sukuna' ? 50 : 35,
    state: 'idle',
    attackVariant: 'neutral',
    stateTimer: 0,
    stateDuration: 0,
    hitConfirmed: false,
    hitFlashTimer: 0,
    invulnTimer: 0,
    dashCooldown: 0,
    counterTimer: 0,
    counterCooldown: 0,
    domainAmpTimer: 0,
    domainAmpCooldown: 0,
    infinityFlashTimer: 0,
    redCooldown: 0,
    comboCount: 0,
    comboTimer: 0,
    comboBuffer: null,
    comboBufferTimer: 0,
    coyoteTimer: 0,
    squashX: 1,
    squashY: 1,
    roundsWon,
    animTime: Math.random() * 5,
    rctSparkTimer: 0,
    shrugTextTimer: 0,
    shrugLabel: '',
    shadowIndex: 0,
    mahoraga: null,
    mahoragaDestroyed: false,
    stolen: null,
    worldCutUsed: false,
    afterimages: [],
  };
}

function createMahoraga(owner: FighterEntity): MahoragaState {
  return {
    active: true,
    x: Math.max(WALL_PAD + 40, Math.min(STAGE_WIDTH - WALL_PAD - 40, owner.x + owner.facing * 120)),
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing: owner.facing,
    hp: 1460, // Close 3rd right behind Gojo (1620) & Sukuna (1850)
    maxHp: 1460,
    wheelAngle: 0,
    wheelSpinVel: 14,
    attackTimer: 0,
    attackCooldown: 0.45,
    comboStep: 0,
    state: 'summon',
    hitConfirmed: false,
    hitFlashTimer: 0,
    adaptations: {},
    adaptationHits: {},
    lastAdaptedLabel: '',
    adaptBannerTimer: 1.5,
    summonTimer: 0.6,
  };
}

export class FightingGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new ArenaRenderer();

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private time = 0;
  private paused = false;
  private running = false;

  private mode: GameMode = 'cpu';
  private difficulty: CpuDifficulty = 'grade1';
  private p1Id: FighterId = 'gojo';
  private p2Id: FighterId = 'yuji';
  private squadIds: FighterId[] = ['gojo', 'yuji', 'megumi'];

  private p1: FighterEntity;
  private p2: FighterEntity;
  private extraEnemies: FighterEntity[] = [];
  private projectiles: Projectile[] = [];
  private slashes: SlashEffect[] = [];
  private stealBeams: StealBeamEffect[] = [];
  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private nextProjectileId = 1;
  private domain: DomainState | null = null;
  private domainCollapse: DomainCollapseState | null = null;
  private worldCut: WorldCutState | null = null;
  private fugaApocalypse: FugaApocalypseState | null = null;
  private arenaInfernoTimer = 0;
  private infernoTickCooldown = 0;
  private infernoOwner: 'p1' | 'p2' = 'p1';

  private phase: HudSnapshot['phase'] = 'intro';
  private phaseTimer = 1.4;
  private round = 1;
  private roundTimer = ROUND_TIME_SEC;
  private announcement = 'ROUND 1';
  private announcementSub = 'CURSED ENERGY ENGAGED';
  private winnerSide: 'p1' | 'p2' | 'draw' | null = null;
  private matchDuration = 0;
  private domainsCast = 0;

  private hitstopTimer = 0;
  private hitstopFlashTimer = 0;
  private blackFlashTimer = 0;
  private voidKoFlashTimer = 0;
  private shakeIntensity = 0;
  private cameraX = STAGE_WIDTH * 0.5;
  private cameraY = STAGE_HEIGHT * 0.5;
  private cameraZoom = 1;

  private heldKeys = new Set<string>();
  private pressedKeys = new Set<string>();

  private hudAccumulator = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onMatchComplete: (summary: MatchSummary) => void;

  private enemyCpuTimers: number[] = [0.22, 0.36, 0.5];
  private enemyCpuActions: Array<'idle' | 'approach' | 'retreat' | 'block'> = ['approach', 'approach', 'retreat'];

  private keyDownBound: (e: KeyboardEvent) => void;
  private keyUpBound: (e: KeyboardEvent) => void;
  private blurBound: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    onMatchComplete: (summary: MatchSummary) => void,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;
    this.onMatchComplete = onMatchComplete;

    this.p1 = createFighter('p1', this.p1Id);
    this.p2 = createFighter('p2', this.p2Id);

    this.keyDownBound = this.handleKeyDown.bind(this);
    this.keyUpBound = this.handleKeyUp.bind(this);
    this.blurBound = this.handleBlur.bind(this);
  }

  private isSquadMode(): boolean {
    return this.mode === 'duo' || this.mode === 'squad';
  }

  private getEnemyHpScale(): number {
    if (this.mode === 'duo') return 0.85;
    if (this.mode === 'squad') return 0.74;
    return 1;
  }

  private getEnemies(): FighterEntity[] {
    return [this.p2, ...this.extraEnemies];
  }

  private getLivingEnemies(): FighterEntity[] {
    return this.getEnemies().filter((e) => e.hp > 0);
  }

  private getClosestLivingEnemy(): FighterEntity {
    const living = this.getLivingEnemies();
    if (living.length === 0) return this.p2;
    let best = living[0];
    let bestDist = Math.abs(best.x - this.p1.x);
    for (let i = 1; i < living.length; i++) {
      const d = Math.abs(living[i].x - this.p1.x);
      if (d < bestDist) {
        best = living[i];
        bestDist = d;
      }
    }
    return best;
  }

  public startMatch(
    mode: GameMode,
    p1Id: FighterId,
    p2Id: FighterId,
    difficulty: CpuDifficulty,
    squadIds?: FighterId[],
  ): void {
    this.mode = mode;
    this.difficulty = difficulty;
    this.p1Id = p1Id;
    const sanitizedP2: FighterId = p2Id === 'sukuna' ? 'gojo' : p2Id;
    const fallbackSquad: FighterId[] = [sanitizedP2, 'yuji', 'megumi'];
    const rawSquad = squadIds && squadIds.length > 0 ? squadIds : fallbackSquad;
    this.squadIds = [0, 1, 2].map((i) => {
      const pick = rawSquad[i] ?? fallbackSquad[i];
      return pick === 'sukuna' ? 'gojo' : pick;
    });
    this.p2Id = this.isSquadMode() ? this.squadIds[0] : sanitizedP2;
    this.round = 1;
    this.matchDuration = 0;
    this.domainsCast = 0;
    this.winnerSide = null;
    this.p1 = createFighter('p1', this.p1Id, 0);
    this.p2 = createFighter('p2', this.p2Id, 0);
    this.extraEnemies = [];
    this.resetRoundEntities();

    this.phase = 'intro';
    this.phaseTimer = 1.45;
    this.announcement = 'ROUND 1';
    this.announcementSub =
      p1Id === 'sukuna'
        ? 'THE KING OF CURSES DESCENDS'
        : this.mode === 'duo'
        ? '1 VS 2 DUEL'
        : this.mode === 'squad'
        ? 'SOLO VS SQUAD'
        : 'FIGHT';
    this.paused = false;

    this.attachListeners();
    soundEngine.unlock();
    soundEngine.playRoundGong();

    if (!this.running) {
      this.running = true;
      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.heldKeys.clear();
      this.pressedKeys.clear();
    }
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.detachListeners();
  }

  public resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private resetRoundEntities(): void {
    const p1Wins = this.p1.roundsWon;
    const p2Wins = this.p2.roundsWon;
    const hpScale = this.getEnemyHpScale();
    this.p1 = createFighter('p1', this.p1Id, p1Wins);
    this.p2 = createFighter('p2', this.p2Id, p2Wins);
    if (this.isSquadMode()) {
      this.p2.hp = Math.round(this.p2.spec.maxHp * hpScale);
      const count = this.mode === 'duo' ? 2 : 3;
      const spawns = count === 2 ? [890, 1065] : [855, 1005, 1145];
      this.p2.x = spawns[0];
      this.extraEnemies = [];
      for (let i = 1; i < count; i++) {
        const extra = createFighter('p2', this.squadIds[i], 0);
        extra.x = spawns[i];
        extra.hp = Math.round(extra.spec.maxHp * hpScale);
        extra.ce = 25;
        this.extraEnemies.push(extra);
      }
      this.p1.x = 270;
    } else {
      this.extraEnemies = [];
    }
    this.enemyCpuTimers = [0.18, 0.34, 0.5];
    this.enemyCpuActions = ['approach', 'approach', 'retreat'];
    this.projectiles = [];
    this.slashes = [];
    this.stealBeams = [];
    this.particles = [];
    this.callouts = [];
    this.domain = null;
    this.domainCollapse = null;
    this.worldCut = null;
    this.fugaApocalypse = null;
    this.arenaInfernoTimer = 0;
    this.infernoTickCooldown = 0;
    this.roundTimer = ROUND_TIME_SEC;
    this.hitstopTimer = 0;
    this.blackFlashTimer = 0;
    this.voidKoFlashTimer = 0;
    this.shakeIntensity = 0;
  }

  private attachListeners(): void {
    window.addEventListener('keydown', this.keyDownBound);
    window.addEventListener('keyup', this.keyUpBound);
    window.addEventListener('blur', this.blurBound);
  }

  private detachListeners(): void {
    window.removeEventListener('keydown', this.keyDownBound);
    window.removeEventListener('keyup', this.keyUpBound);
    window.removeEventListener('blur', this.blurBound);
  }

  private handleBlur(): void {
    this.heldKeys.clear();
    this.pressedKeys.clear();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (!this.heldKeys.has(code)) {
      this.pressedKeys.add(code);
    }
    this.heldKeys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.code);
  }

  private consumePressed(codes: string[]): boolean {
    for (const c of codes) {
      if (this.pressedKeys.has(c)) return true;
    }
    return false;
  }

  private readP1Input(): InputFrame {
    return {
      left: this.heldKeys.has('KeyA'),
      right: this.heldKeys.has('KeyD'),
      up: this.heldKeys.has('KeyW'),
      down: this.heldKeys.has('KeyS'),
      upPressed: this.consumePressed(['KeyW']),
      lightPressed: this.consumePressed(['KeyF']),
      heavyPressed: this.consumePressed(['KeyG']),
      specialPressed: this.consumePressed(['KeyH']),
      domainPressed: this.consumePressed(['KeyR']),
      dashPressed: this.consumePressed(['ShiftLeft', 'KeyE']),
      counterPressed: this.consumePressed(['KeyQ']),
      ampPressed: this.consumePressed(['KeyC']),
      stealPressed: this.consumePressed(['KeyT']),
      redPressed: this.consumePressed(['KeyT']),
      summonPressed: this.consumePressed(['KeyY']),
      worldCutPressed: this.consumePressed(['KeyX']),
    };
  }

  private readP2Input(): InputFrame {
    if (this.mode !== 'local') {
      return this.computeCpuInputFor(this.p2, this.p1, 0);
    }
    return {
      left: this.heldKeys.has('ArrowLeft'),
      right: this.heldKeys.has('ArrowRight'),
      up: this.heldKeys.has('ArrowUp'),
      down: this.heldKeys.has('ArrowDown'),
      upPressed: this.consumePressed(['ArrowUp']),
      lightPressed: this.consumePressed(['KeyJ', 'Numpad1']),
      heavyPressed: this.consumePressed(['KeyK', 'Numpad2']),
      specialPressed: this.consumePressed(['KeyL', 'Numpad3']),
      domainPressed: this.consumePressed(['KeyI', 'Numpad5']),
      dashPressed: this.consumePressed(['ShiftRight', 'Slash', 'KeyO']),
      counterPressed: this.consumePressed(['KeyU', 'Numpad4']),
      ampPressed: this.consumePressed(['KeyM', 'Numpad6']),
      stealPressed: false,
      redPressed: this.consumePressed(['KeyN', 'Numpad7']),
      summonPressed: false,
      worldCutPressed: this.consumePressed(['Period', 'Numpad9']),
    };
  }

  private computeCpuInputFor(enemy: FighterEntity, target: FighterEntity, slotIdx: number): InputFrame {
    const f: InputFrame = {
      left: false,
      right: false,
      up: false,
      down: false,
      upPressed: false,
      lightPressed: false,
      heavyPressed: false,
      specialPressed: false,
      domainPressed: false,
      dashPressed: false,
      counterPressed: false,
      ampPressed: false,
      stealPressed: false,
      redPressed: false,
      summonPressed: false,
      worldCutPressed: false,
    };

    const dist = Math.abs(target.x - enemy.x);
    const dirToTarget = target.x > enemy.x ? 1 : -1;
    const baseAggro = this.difficulty === 'special' ? 0.94 : this.difficulty === 'grade1' ? 0.72 : 0.45;
    // Slight stagger in squad matches so enemies coordinate fairly rather than deleting P1 on frame 1
    const aggro = this.isSquadMode() ? baseAggro * (slotIdx === 0 ? 0.8 : slotIdx === 1 ? 0.66 : 0.56) : baseAggro;

    // CPU reacts to active opposing Domain with its Domain Counter!
    if (
      this.domain &&
      this.domain.owner === 'p1' &&
      enemy.counterTimer <= 0 &&
      enemy.ce >= enemy.spec.domainCounterCost &&
      Math.random() < aggro * 0.16
    ) {
      f.counterPressed = true;
    }

    // CPU attempts Domain Amplification against Gojo's 24/7 Infinity!
    if (
      target.id === 'gojo' &&
      enemy.domainAmpTimer <= 0 &&
      enemy.domainAmpCooldown <= 0 &&
      enemy.ce >= enemy.spec.domainAmpCost &&
      dist < 240 &&
      Math.random() < aggro * 0.045
    ) {
      f.ampPressed = true;
    }

    if ((this.enemyCpuTimers[slotIdx] ?? 0) <= 0) {
      this.enemyCpuTimers[slotIdx] =
        (this.difficulty === 'special' ? 0.16 : 0.25 + Math.random() * 0.24) + slotIdx * 0.04;
      const r = Math.random();
      const preferredSpacing = this.isSquadMode() ? 95 + slotIdx * 78 : 0;
      if (target.state === 'special' || target.state === 'heavy') {
        this.enemyCpuActions[slotIdx] = r < aggro * 0.7 ? 'block' : 'retreat';
      } else if (dist > 250 + preferredSpacing) {
        this.enemyCpuActions[slotIdx] = r < 0.82 ? 'approach' : 'idle';
      } else if (dist < 115 + preferredSpacing * 0.35 && r < (this.isSquadMode() && slotIdx > 0 ? 0.42 : 0.2)) {
        this.enemyCpuActions[slotIdx] = 'retreat';
      } else {
        this.enemyCpuActions[slotIdx] = r < 0.65 ? 'approach' : 'idle';
      }
    }

    const action = this.enemyCpuActions[slotIdx] ?? 'approach';
    if (action === 'approach') {
      if (dirToTarget > 0) f.right = true;
      else f.left = true;
      if (dist > 340 && Math.random() < aggro * 0.09) f.dashPressed = true;
    } else if (action === 'retreat') {
      if (dirToTarget > 0) f.left = true;
      else f.right = true;
    } else if (action === 'block') {
      f.down = true;
    }

    if (enemy.ce >= 100 && (!this.domain || this.domain.owner === 'p1') && Math.random() < aggro * 0.05) {
      f.domainPressed = true;
    } else if (
      enemy.id === 'gojo' &&
      enemy.redCooldown <= 0 &&
      enemy.ce >= 18 &&
      dist > 140 &&
      dist < 520 &&
      Math.random() < aggro * 0.052
    ) {
      f.redPressed = true;
    } else if (
      enemy.id === 'megumi' &&
      !enemy.mahoraga?.active &&
      !enemy.mahoragaDestroyed &&
      enemy.ce >= enemy.spec.specialCost &&
      Math.random() < aggro * 0.055
    ) {
      f.specialPressed = true;
    } else if (dist > 220 && enemy.ce >= enemy.spec.specialCost && Math.random() < aggro * 0.036) {
      f.specialPressed = true;
    } else if (dist < 250 && Math.random() < aggro * 0.046) {
      f.heavyPressed = true;
    } else if (dist < 138 && Math.random() < aggro * 0.095) {
      f.lightPressed = true;
    } else if (enemy.grounded && Math.random() < 0.009) {
      f.upPressed = true;
    }

    return f;
  }

  private loop = (timestamp: number): void => {
    if (!this.running) return;
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    if (!this.paused) {
      this.step(dt);
    }

    this.draw();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private step(dt: number): void {
    this.time += dt;
    for (let i = 0; i < this.enemyCpuTimers.length; i++) {
      this.enemyCpuTimers[i] -= dt;
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 52);
    this.hitstopFlashTimer = Math.max(0, this.hitstopFlashTimer - dt);
    this.blackFlashTimer = Math.max(0, this.blackFlashTimer - dt);
    this.voidKoFlashTimer = Math.max(0, this.voidKoFlashTimer - dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.pressedKeys.clear();
      return;
    }

    if (this.domainCollapse) {
      this.domainCollapse.timer -= dt;
      // Dramatic suspense slow-motion shatter!
      this.updateParticles(dt * 0.35);
      this.updateSlashes(dt * 0.4);
      this.updateStealBeams(dt);
      this.updateCallouts(dt * 0.65);
      this.pressedKeys.clear();
      if (this.domainCollapse.timer <= 0) {
        const col = this.domainCollapse;
        this.domainCollapse = null;
        this.domain = {
          owner: col.winnerSide,
          fighterId: col.winnerFighterId,
          timer: col.winnerFighterId === 'sukuna' ? 6.8 : 5.4,
          duration: col.winnerFighterId === 'sukuna' ? 6.8 : 5.4,
          tickCooldown: 0.35,
          cutinTimer: 0.95,
          sureHitResolved: false,
        };
        this.phase = 'domain_cutin';
        soundEngine.playDomainExpansion(col.winnerFighterId === 'sukuna');
        this.emitHud();
      } else {
        this.hudAccumulator += dt;
        if (this.hudAccumulator >= 0.05) {
          this.hudAccumulator = 0;
          this.emitHud();
        }
      }
      return;
    }

    if (this.worldCut) {
      const wc = this.worldCut;
      wc.timer -= dt;
      const attacker = wc.owner === 'p1' ? this.p1 : this.p2;
      const target = wc.targetSide === 'p1' ? this.p1 : this.p2;
      this.pressedKeys.clear();

      // Track target slightly during chant so the 5D cut locks cleanly onto their existence
      if (!wc.severed) {
        wc.targetX = target.x;
        wc.targetY = target.y - 84;
        // Dramatic slow camera pull toward Sukuna & victim
        const midX = (attacker.x + target.x) * 0.5;
        this.cameraX += (midX - this.cameraX) * Math.min(1, dt * 6);
        this.cameraZoom += (1.14 - this.cameraZoom) * Math.min(1, dt * 5);
        this.shakeIntensity = Math.max(this.shakeIntensity, 4 + (1 - wc.timer / wc.duration) * 18);

        if (wc.timer <= wc.duration * 0.52) {
          // 5D SEVER MOMENT — slices through spacetime, Infinity, blocks, and Mahoraga!
          wc.severed = true;
          soundEngine.playWorldCutSever();
          this.shakeIntensity = 52;
          this.hitstopFlashTimer = 0.38;
          this.voidKoFlashTimer = 0.42;

          // Shatter reality shards along the entire diagonal cut line
          for (let i = 0; i < 48; i++) {
            const frac = (i / 47) * 2 - 1;
            const px = wc.targetX + Math.cos(wc.angle) * frac * 760;
            const py = wc.targetY + Math.sin(wc.angle) * frac * 760;
            const perp = wc.angle + Math.PI * 0.5 * (i % 2 === 0 ? 1 : -1);
            const spd = 120 + Math.random() * 440;
            wc.shards.push({
              x: px,
              y: py,
              vx: Math.cos(perp) * spd + (Math.random() - 0.5) * 90,
              vy: Math.sin(perp) * spd + (Math.random() - 0.5) * 90,
              size: 10 + Math.random() * 24,
              rot: Math.random() * Math.PI * 2,
              color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ef4444' : '#06b6d4',
            });
          }

          // Destroy any opposing domain & sever every target (whole squad when cast by P1!)
          if (this.domain && this.domain.owner !== wc.owner) {
            this.domain = null;
          }
          const targets = wc.owner === 'p1' ? this.getLivingEnemies() : [this.p1];
          for (const t of targets) {
            if (t.mahoraga?.active) {
              t.mahoraga.hp = 0;
              t.mahoraga.active = false;
              t.mahoragaDestroyed = true;
              this.spawnCallout(t.mahoraga.x, t.mahoraga.y - 230, 'MAHORAGA SEVERED FROM EXISTENCE', '#ef4444', 28);
            }
            // One-shot ANY target bypassing Gojo's Infinity, block, counters, and invulnerability!
            t.hp = 0;
            t.counterTimer = 0;
            t.invulnTimer = 0;
            t.state = 'ko';
            this.spawnRing(t.x, t.y - 84, 150, '#ffffff');
            this.spawnBurst(t.x, t.y - 84, '#ef4444', 36, 620);
          }
          this.spawnCallout(
            target.x,
            target.y - 196,
            targets.length > 1 ? 'SQUAD SEVERED · 5D ONE-SHOT' : 'SPACETIME SEVERED · ONE-SHOT',
            '#ffffff',
            34,
          );
          soundEngine.playKo();
          this.emitHud();
        }
      } else {
        // Drift severed spacetime glass shards in eerie slow-mo
        for (const s of wc.shards) {
          s.x += s.vx * dt * 0.45;
          s.y += s.vy * dt * 0.45;
          s.rot += dt * 1.4;
        }
        this.cameraZoom += (1.0 - this.cameraZoom) * Math.min(1, dt * 2.5);
        this.updateParticles(dt * 0.35);
      }

      this.updateCallouts(dt * 0.7);
      this.hudAccumulator += dt;
      if (this.hudAccumulator >= 0.05) {
        this.hudAccumulator = 0;
        this.emitHud();
      }
      if (wc.timer <= 0) {
        this.worldCut = null;
        this.finishRound();
      }
      return;
    }

    if (this.fugaApocalypse) {
      const fg = this.fugaApocalypse;
      fg.timer -= dt;
      this.pressedKeys.clear();
      const progress = 1 - fg.timer / fg.duration;

      if (!fg.detonated) {
        // Build tension: pull camera slightly toward the blazing furnace arrow!
        this.cameraX += (fg.originX - this.cameraX) * Math.min(1, dt * 4.5);
        this.cameraZoom += (1.08 - this.cameraZoom) * Math.min(1, dt * 4);
        this.shakeIntensity = Math.max(this.shakeIntensity, 4 + progress * 20);
        if (Math.random() < 0.85) {
          const ang = Math.random() * Math.PI * 2;
          const r = 80 + Math.random() * 210;
          this.spawnParticle(
            fg.originX + Math.cos(ang) * r,
            fg.originY + Math.sin(ang) * r,
            -Math.cos(ang) * 280,
            -Math.sin(ang) * 280,
            3 + Math.random() * 4,
            Math.random() < 0.5 ? '#fef08a' : '#f97316',
            0.28,
            0,
            'ember',
          );
        }

        if (fg.timer <= fg.duration * 0.56) {
          // END-OF-THE-WORLD THERMOBARIC DETONATION!
          fg.detonated = true;
          soundEngine.playFugaExplosion();
          this.shakeIntensity = 58;
          this.hitstopFlashTimer = 0.48;
          this.voidKoFlashTimer = 0.28;
          this.arenaInfernoTimer = 9.5;
          this.infernoOwner = fg.owner;
          this.infernoTickCooldown = 0.45;

          // Build fiery blast pillars across the entire arena floor
          for (let i = 0; i < 16; i++) {
            fg.firePillars.push({
              x: (i / 15) * STAGE_WIDTH,
              height: 280 + Math.random() * 340,
              width: 90 + Math.random() * 110,
              phase: Math.random() * Math.PI * 2,
              speed: 4 + Math.random() * 5,
            });
          }
          for (let i = 0; i < 64; i++) {
            const ang = -Math.PI * (0.05 + Math.random() * 0.9);
            const spd = 240 + Math.random() * 680;
            fg.debris.push({
              x: fg.blastX + (Math.random() - 0.5) * 180,
              y: fg.blastY + (Math.random() - 0.5) * 80,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              size: 6 + Math.random() * 18,
              color: i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#f97316' : '#1c1917',
            });
          }

          const attacker = fg.owner === 'p1' ? this.p1 : this.p2;
          const targets = fg.owner === 'p1' ? this.getLivingEnemies() : [this.p1];
          for (const t of targets) {
            if (t.mahoraga?.active) {
              const mult = this.adaptMahoragaTo(t.mahoraga, 'fire');
              const mahoDmg = Math.round(780 * mult);
              this.damageMahoraga(t, mahoDmg, t.mahoraga.x, t.mahoraga.y - 115);
            }
            const rawDmg = t.id === 'gojo' ? 610 : 760;
            // Inside Malevolent Shrine, Fuga is a sure-hit thermobaric shockwave that bypasses Infinity & block!
            this.applyHit(
              attacker,
              t,
              rawDmg,
              Math.sign(t.x - fg.originX || attacker.facing) * 620,
              -420,
              true,
              true,
              'fire',
              true,
              true,
            );
            this.spawnBurst(t.x, t.y - 90, '#f97316', 32, 580);
            this.spawnRing(t.x, t.y - 90, 110, '#fef08a');
          }
          this.spawnCallout(fg.blastX, 240, 'OPEN · DIVINE FLAME FURNACE', '#fef08a', 38);
          this.spawnCallout(fg.blastX, 286, 'ARENA IGNITED', '#fb923c', 26);
          this.emitHud();
        }
      } else {
        // Pull camera back wide to witness the entire burning wasteland!
        this.cameraX += (STAGE_WIDTH * 0.5 - this.cameraX) * Math.min(1, dt * 4.2);
        this.cameraZoom += (0.94 - this.cameraZoom) * Math.min(1, dt * 3.5);
        for (const d of fg.debris) {
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.vy += 680 * dt;
        }
        this.updateParticles(dt * 0.65);
      }

      this.updateCallouts(dt * 0.75);
      this.hudAccumulator += dt;
      if (this.hudAccumulator >= 0.05) {
        this.hudAccumulator = 0;
        this.emitHud();
      }
      if (fg.timer <= 0) {
        this.fugaApocalypse = null;
        if (this.p1.hp <= 0 || this.getLivingEnemies().length === 0) {
          this.finishRound();
        }
      }
      return;
    }

    if (this.domain && this.domain.cutinTimer > 0) {
      this.domain.cutinTimer -= dt;
      // Allow players to trigger Domain Counter RIGHT during the cut-in react window!
      if (this.pressedKeys.has('KeyQ')) {
        this.activateDomainCounter(this.p1);
      }
      if (this.mode === 'local' && (this.pressedKeys.has('KeyU') || this.pressedKeys.has('Numpad4'))) {
        this.activateDomainCounter(this.p2);
      }
      // Allow Mahoraga users (Sukuna [Y] / Megumi [H or L]) to summon Mahoraga right after being trapped in a domain!
      if (this.p1.id === 'sukuna' && this.pressedKeys.has('KeyY')) {
        this.summonMahoragaFor(this.p1);
      } else if (this.p1.id === 'megumi' && this.pressedKeys.has('KeyH')) {
        this.summonMahoragaFor(this.p1);
      }
      if (this.mode === 'local' && this.p2.id === 'megumi' && (this.pressedKeys.has('KeyL') || this.pressedKeys.has('Numpad3'))) {
        this.summonMahoragaFor(this.p2);
      }
      this.updateParticles(dt * 0.45);
      this.pressedKeys.clear();
      if (!this.domain) {
        this.phase = 'fighting';
        this.emitHud();
        return;
      }
      if (this.domain.cutinTimer <= 0) {
        this.phase = 'fighting';
        this.resolveDomainInstantEffects();
      }
      this.hudAccumulator += dt;
      if (this.hudAccumulator >= 0.05) {
        this.hudAccumulator = 0;
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'intro') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0.45 && this.announcement !== 'FIGHT!') {
        this.announcement = 'FIGHT!';
        this.announcementSub = '';
        this.emitHud();
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.announcement = '';
        this.emitHud();
      }
      this.updateFighterPassive(this.p1, dt);
      for (const e of this.getEnemies()) {
        this.updateFighterPassive(e, dt);
      }
      this.pressedKeys.clear();
      this.updateCamera(dt);
      return;
    }

    if (this.phase === 'round_over') {
      this.phaseTimer -= dt;
      this.updateParticles(dt);
      this.updateSlashes(dt);
      this.updateCallouts(dt);
      this.pressedKeys.clear();
      this.updateCamera(dt);
      if (this.phaseTimer <= 0) {
        if (this.p1.roundsWon >= ROUNDS_TO_WIN || this.p2.roundsWon >= ROUNDS_TO_WIN) {
          this.phase = 'match_over';
          this.winnerSide = this.p1.roundsWon > this.p2.roundsWon ? 'p1' : 'p2';
          this.emitHud();
          this.onMatchComplete({
            mode: this.mode,
            p1Fighter: this.p1Id,
            p2Fighter: this.p2Id,
            winnerSide: this.winnerSide,
            winnerFighter: this.winnerSide === 'p1' ? this.p1Id : this.p2Id,
            p1Rounds: this.p1.roundsWon,
            p2Rounds: this.p2.roundsWon,
            durationSec: Math.round(this.matchDuration),
            domainsCast: this.domainsCast,
          });
        } else {
          this.round += 1;
          this.resetRoundEntities();
          this.phase = 'intro';
          this.phaseTimer = 1.4;
          this.announcement = `ROUND ${this.round}`;
          this.announcementSub = '';
          soundEngine.playRoundGong();
          this.emitHud();
        }
      }
      return;
    }

    if (this.phase === 'match_over') {
      this.updateParticles(dt);
      this.updateCallouts(dt);
      this.pressedKeys.clear();
      return;
    }

    this.matchDuration += dt;
    this.roundTimer = Math.max(0, this.roundTimer - dt);

    const p1In = this.readP1Input();
    const p2In = this.readP2Input();
    this.pressedKeys.clear();

    const primaryTarget = this.getClosestLivingEnemy();
    this.updateFighter(this.p1, primaryTarget, p1In, dt);

    const enemies = this.getEnemies();
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (enemy.hp <= 0) {
        enemy.state = 'ko';
        this.updateFighterPassive(enemy, dt);
        this.applyPhysics(enemy, dt);
        if (enemy.mahoraga?.active) {
          enemy.mahoraga.active = false;
        }
        continue;
      }
      const input = i === 0 ? p2In : this.computeCpuInputFor(enemy, this.p1, i);
      this.updateFighter(enemy, this.p1, input, dt);
    }

    this.updateMahoraga(this.p1, primaryTarget, dt);
    for (const enemy of enemies) {
      if (enemy.hp > 0) {
        this.updateMahoraga(enemy, this.p1, dt);
      }
    }

    this.resolvePushbox();
    this.updateProjectiles(dt);
    this.updateDomain(dt);

    // Persistent burning arena inferno ignited by Sukuna's Fuga detonation!
    if (this.arenaInfernoTimer > 0) {
      this.arenaInfernoTimer = Math.max(0, this.arenaInfernoTimer - dt);
      if (Math.random() < 0.75) {
        this.spawnParticle(
          Math.random() * STAGE_WIDTH,
          GROUND_Y - Math.random() * 18,
          (Math.random() - 0.5) * 65,
          -140 - Math.random() * 240,
          2.8 + Math.random() * 4.2,
          Math.random() < 0.4 ? '#fef08a' : Math.random() < 0.8 ? '#f97316' : '#dc2626',
          0.45 + Math.random() * 0.45,
          -120,
          'ember',
        );
      }
      this.infernoTickCooldown -= dt;
      if (this.infernoTickCooldown <= 0) {
        this.infernoTickCooldown = 0.5;
        const burnTargets = this.infernoOwner === 'p1' ? this.getLivingEnemies() : [this.p1];
        for (const bt of burnTargets) {
          if (bt.id === 'sukuna') continue;
          const burnDmg = bt.id === 'gojo' ? 14 : 18;
          bt.hp = Math.max(0, bt.hp - burnDmg);
          bt.hitFlashTimer = Math.max(bt.hitFlashTimer, 0.06);
          this.spawnBurst(bt.x, bt.y - 24, '#f97316', 5, 160);
          this.spawnCallout(bt.x, bt.y - 128, `-${burnDmg} BURN`, '#fb923c', 15);
        }
      }
    }

    this.updateSlashes(dt);
    this.updateStealBeams(dt);
    this.updateParticles(dt);
    this.updateCallouts(dt);
    this.updateCamera(dt);

    if (this.p1.hp <= 0 || this.getLivingEnemies().length === 0 || this.roundTimer <= 0) {
      this.finishRound();
    }

    this.hudAccumulator += dt;
    if (this.hudAccumulator >= 0.045) {
      this.hudAccumulator = 0;
      this.emitHud();
    }
  }

  private updateFighterPassive(f: FighterEntity, dt: number): void {
    f.animTime += dt;
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.dashCooldown = Math.max(0, f.dashCooldown - dt);
    f.counterTimer = Math.max(0, f.counterTimer - dt);
    f.counterCooldown = Math.max(0, f.counterCooldown - dt);
    f.domainAmpTimer = Math.max(0, f.domainAmpTimer - dt);
    f.domainAmpCooldown = Math.max(0, f.domainAmpCooldown - dt);
    f.infinityFlashTimer = Math.max(0, f.infinityFlashTimer - dt);
    f.redCooldown = Math.max(0, f.redCooldown - dt);
    f.shrugTextTimer = Math.max(0, f.shrugTextTimer - dt);
    if (f.stolen && f.stolen.cooldown > 0) {
      f.stolen.cooldown = Math.max(0, f.stolen.cooldown - dt);
    }

    f.squashX += (1 - f.squashX) * Math.min(1, dt * 16);
    f.squashY += (1 - f.squashY) * Math.min(1, dt * 16);

    for (let i = f.afterimages.length - 1; i >= 0; i--) {
      f.afterimages[i].alpha -= dt * 4.5;
      if (f.afterimages[i].alpha <= 0) f.afterimages.splice(i, 1);
    }

    // Subtle Reverse Cursed Technique (RCT) regen for Sukuna — killable, yet sustains the King of Curses slightly!
    if (f.id === 'sukuna' && f.hp > 0 && f.hp < f.spec.maxHp) {
      f.hp = Math.min(f.spec.maxHp, f.hp + 12 * dt);
      f.rctSparkTimer -= dt;
      if (f.rctSparkTimer <= 0) {
        f.rctSparkTimer = 0.24;
        this.spawnParticle(
          f.x + (Math.random() - 0.5) * 40,
          f.y - 44 - Math.random() * 82,
          (Math.random() - 0.5) * 24,
          -65 - Math.random() * 35,
          3.0,
          '#fef08a',
          0.3,
          -35,
          'ember',
        );
      }
    }
    if (f.spec.infiniteCe) {
      f.ce = 100;
    } else {
      f.ce = Math.min(100, f.ce + f.spec.ceRegenPerSec * dt);
    }
  }

  private activateDomainCounter(f: FighterEntity): boolean {
    if (f.counterCooldown > 0 || f.ce < f.spec.domainCounterCost) return false;
    if (!f.spec.infiniteCe) f.ce -= f.spec.domainCounterCost;
    f.counterTimer = f.id === 'sukuna' ? 4.0 : 2.8;
    f.counterCooldown = f.id === 'sukuna' ? 0.5 : 3.8;
    f.state = 'counter';
    f.stateTimer = 0;
    f.stateDuration = 0.28;

    const kind = f.id === 'sukuna' ? 'wicker' : f.id === 'gojo' ? 'blossom' : 'simple';
    soundEngine.playDomainCounter(kind);
    this.spawnRing(f.x, f.y - 80, 32, f.spec.primaryColor);
    this.spawnCallout(f.x, f.y - 168, f.spec.domainCounterName.toUpperCase(), f.spec.secondaryColor, 20);
    return true;
  }

  private activateDomainAmp(f: FighterEntity): boolean {
    if (f.domainAmpCooldown > 0 || f.ce < f.spec.domainAmpCost) return false;
    if (!f.spec.infiniteCe) f.ce -= f.spec.domainAmpCost;
    f.domainAmpTimer = f.spec.domainAmpDuration;
    f.domainAmpCooldown = f.spec.domainAmpCooldown;
    soundEngine.playDomainAmp(f.id === 'sukuna');
    this.spawnRing(f.x, f.y - 84, 38, f.id === 'sukuna' ? '#ef4444' : '#f59e0b');
    const effPct = Math.round(f.spec.domainAmpEfficiency * 100);
    this.spawnCallout(
      f.x,
      f.y - 182,
      f.id === 'sukuna' ? 'DOMAIN AMP · 100% NULLIFY' : `DOMAIN AMP · ${effPct}%`,
      f.id === 'sukuna' ? '#fca5a5' : '#fde68a',
      20,
    );
    this.emitHud();
    return true;
  }

  private summonMahoragaFor(f: FighterEntity): boolean {
    if (f.id !== 'megumi' && f.id !== 'sukuna') return false;
    if (f.mahoraga?.active) {
      this.spawnCallout(f.x, f.y - 182, 'MAHORAGA ALREADY ACTIVE', '#fde047', 18);
      return false;
    }
    if (f.mahoragaDestroyed) {
      this.spawnCallout(f.x, f.y - 182, 'MAHORAGA DESTROYED', '#f87171', 18);
      return false;
    }
    const cost = f.id === 'sukuna' ? 45 : f.spec.specialCost;
    if (f.ce < cost) {
      this.spawnCallout(f.x, f.y - 182, `NEED ${cost} CE FOR MAHORAGA`, '#fca5a5', 17);
      return false;
    }
    if (!f.spec.infiniteCe) f.ce -= cost;
    f.mahoraga = createMahoraga(f);
    soundEngine.playMahoragaWheelTurn();
    soundEngine.playDomainExpansion(false);
    this.shakeIntensity = Math.max(this.shakeIntensity, 26);
    this.spawnCallout(
      f.x,
      f.y - 196,
      f.id === 'sukuna' ? 'TEN SHADOWS · ADAPTATION' : 'WITH THIS TREASURE, I SUMMON',
      f.id === 'sukuna' ? '#fca5a5' : '#fde047',
      22,
    );
    this.spawnCallout(f.mahoraga.x, f.mahoraga.y - 295, 'DIVINE GENERAL MAHORAGA', '#ffffff', 28);
    this.spawnRing(f.mahoraga.x, f.mahoraga.y - 120, 72, '#facc15');
    this.spawnBurst(f.mahoraga.x, f.mahoraga.y - 110, '#facc15', 22, 340);

    // If summoned while trapped inside an opposing Domain Expansion:
    // Mahoraga shatters ANY closed-barrier domain — EXCEPT Sukuna's open-barrier Malevolent Shrine!
    if (this.domain && this.domain.owner !== f.side) {
      if (this.domain.fighterId === 'sukuna') {
        f.mahoraga.wheelSpinVel = 16;
        this.spawnCallout(f.mahoraga.x, f.mahoraga.y - 255, 'OPEN BARRIER · CANNOT SHATTER!', '#fca5a5', 24);
        this.spawnCallout(STAGE_WIDTH * 0.5, 245, 'MALEVOLENT SHRINE HAS NO BARRIER', '#ef4444', 22);
      } else {
        const brokenSpec = FIGHTERS[this.domain.fighterId];
        const mx = f.mahoraga.x;
        const my = f.mahoraga.y - 120;
        f.mahoraga.wheelSpinVel = 24;
        f.invulnTimer = Math.max(f.invulnTimer, 0.75);
        f.state = 'idle';
        f.stateTimer = 0;

        soundEngine.playDomainCollapse();
        soundEngine.playMahoragaWheelTurn();
        this.shakeIntensity = 38;
        this.hitstopFlashTimer = 0.28;
        this.spawnRing(mx, my, 128, '#fef08a');
        this.spawnRing(mx, my, 178, brokenSpec.primaryColor);
        for (let i = 0; i < 36; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 220 + Math.random() * 520;
          this.spawnParticle(
            mx + (Math.random() - 0.5) * 90,
            my + (Math.random() - 0.5) * 110,
            Math.cos(ang) * spd,
            Math.sin(ang) * spd - 140,
            6 + Math.random() * 9,
            i % 3 === 0 ? '#fde047' : i % 3 === 1 ? brokenSpec.primaryColor : '#f8fafc',
            0.9 + Math.random() * 0.5,
            520,
            'shard',
          );
        }
        this.spawnCallout(mx, my - 150, `MAHORAGA SHATTERS ${brokenSpec.domainName.toUpperCase()}!`, '#fde047', 30);
        this.spawnCallout(STAGE_WIDTH * 0.5, 245, 'CLOSED BARRIER BROKEN', '#ffffff', 24);
        this.domain = null;
        this.phase = 'fighting';
      }
    }

    this.emitHud();
    return true;
  }

  private damageMahoraga(target: FighterEntity, rawDamage: number, impactX?: number, impactY?: number): void {
    const m = target.mahoraga;
    if (!m || !m.active) return;
    const dmg = Math.max(0, Math.round(rawDamage));
    if (dmg <= 0) return;

    m.hp = Math.max(0, m.hp - dmg);
    m.hitFlashTimer = 0.14;
    if (impactX !== undefined && impactY !== undefined) {
      this.spawnBurst(impactX, impactY, '#fef08a', 8, 220);
    }

    if (m.hp <= 0) {
      const mx = m.x;
      const my = m.y;
      m.active = false;
      target.mahoraga = null;
      target.mahoragaDestroyed = true;
      soundEngine.playDomainCollapse();
      this.shakeIntensity = 34;
      this.hitstopTimer = 0.085;
      this.hitstopFlashTimer = 0.2;
      this.spawnRing(mx, my - 120, 95, '#fef08a');
      this.spawnRing(mx, my - 120, 56, '#ffffff');
      for (let i = 0; i < 36; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 200 + Math.random() * 520;
        this.spawnParticle(
          mx + (Math.random() - 0.5) * 60,
          my - 110 + (Math.random() - 0.5) * 110,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd - 140,
          5 + Math.random() * 7,
          i % 3 === 0 ? '#facc15' : '#f8fafc',
          0.9 + Math.random() * 0.5,
          520,
          'shard',
        );
      }
      this.spawnCallout(mx, my - 260, 'MAHORAGA DESTROYED!', '#fef08a', 34);
      this.spawnCallout(target.x, target.y - 185, 'SHIKIGAMI SHATTERED', '#fca5a5', 22);
      this.emitHud();
    }
  }

  private triggerReversalRed(f: FighterEntity, opp: FighterEntity): boolean {
    if (f.id !== 'gojo') return false;
    if (f.redCooldown > 0) {
      this.spawnCallout(f.x, f.y - 178, `REVERSAL RED · ${f.redCooldown.toFixed(1)}s`, '#fca5a5', 18);
      return false;
    }
    if (f.ce < 18) {
      this.spawnCallout(f.x, f.y - 178, 'LOW CE (18 NEEDED)', '#fca5a5', 17);
      return false;
    }
    f.ce -= 18;
    f.redCooldown = 1.6;
    f.state = 'special';
    f.stateTimer = 0;
    f.stateDuration = 0.36;
    f.hitConfirmed = true; // Projectile fires immediately for snappy Blue -> Red -> Purple combos!
    f.facing = opp.x >= f.x ? 1 : -1;

    soundEngine.playReversalRed();
    this.shakeIntensity = Math.max(this.shakeIntensity, 20);
    this.spawnRing(f.x + f.facing * 56, f.y - 92, 42, '#ef4444');
    this.spawnCallout(f.x, f.y - 176, 'REVERSAL: RED', '#f87171', 25);

    this.spawnProjectile({
      owner: f.side,
      fighterId: 'gojo',
      kind: 'red',
      phenomenon: 'red',
      x: f.x + f.facing * 78,
      y: f.y - 92,
      vx: f.facing * 880,
      vy: 0,
      radius: 62,
      width: 124,
      height: 124,
      damage: 235,
      knockbackX: f.facing * 820,
      knockbackY: -360,
      life: 1.25,
      maxLife: 1.25,
      color: '#ef4444',
      secondaryColor: '#ffffff',
      angle: 0,
    });
    this.emitHud();
    return true;
  }

  private triggerTechniqueSteal(f: FighterEntity, opp: FighterEntity): void {
    if (f.id !== 'sukuna') return;

    // Already holds a stolen technique: fire it if ready, or show clear recharge timer!
    if (f.stolen) {
      if (f.stolen.cooldown > 0) {
        this.spawnCallout(
          f.x,
          f.y - 182,
          `${f.stolen.name.toUpperCase()} · ${f.stolen.cooldown.toFixed(1)}s`,
          '#fda4af',
          19,
        );
        return;
      }

      const stolen = f.stolen;
      stolen.cooldown = stolen.maxCooldown;
      f.state = 'steal';
      f.stateTimer = 0;
      f.stateDuration = 0.48;
      f.facing = opp.x >= f.x ? 1 : -1;

      if (stolen.kind === 'purple' || stolen.kind === 'pure_love') {
        soundEngine.playHollowPurple();
        this.shakeIntensity = 24;
        this.spawnCallout(f.x, f.y - 180, `STOLEN: ${stolen.name.toUpperCase()}`, stolen.color, 26);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: stolen.kind === 'pure_love' ? 'pure_love' : 'stolen_purple',
          phenomenon: 'purple',
          x: f.x + f.facing * 92,
          y: f.y - 96,
          vx: f.facing * 790,
          vy: 0,
          radius: 86,
          width: stolen.kind === 'pure_love' ? 210 : 165,
          height: stolen.kind === 'pure_love' ? 130 : 165,
          damage: 340,
          knockbackX: f.facing * 780,
          knockbackY: -380,
          life: 1.6,
          maxLife: 1.6,
          color: stolen.kind === 'pure_love' ? '#8b5cf6' : '#dc2626',
          secondaryColor: '#e879f9',
          angle: f.facing === 1 ? 0 : Math.PI,
          bypassInfinity: false,
        });
      } else if (stolen.kind === 'black_flash') {
        soundEngine.playBlackFlash();
        this.blackFlashTimer = 0.24;
        this.shakeIntensity = 26;
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: BLACK FLASH', '#ff1f40', 26);
        f.x = Math.max(WALL_PAD, Math.min(STAGE_WIDTH - WALL_PAD, opp.x - opp.facing * 78));
        f.facing = opp.x >= f.x ? 1 : -1;
        this.applyHit(f, opp, 320, f.facing * 760, -340, true, true, 'black_flash', false, false);
        this.spawnSlash(opp.x, opp.y - 82, 0.1, 260, 15, '#000', '#ff1f40');
      } else if (stolen.kind === 'ratio') {
        soundEngine.playSukunaSlash('cleave');
        this.shakeIntensity = 20;
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: 7:3 RATIO CUT', '#facc15', 25);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: 'ratio_cut',
          phenomenon: 'slash',
          x: f.x + f.facing * 90,
          y: f.y - 82,
          vx: f.facing * 840,
          vy: 0,
          radius: 72,
          width: 140,
          height: 110,
          damage: 270,
          knockbackX: f.facing * 620,
          knockbackY: -280,
          life: 0.72,
          maxLife: 0.72,
          color: '#eab308',
          secondaryColor: '#fef9c3',
          angle: f.facing === 1 ? 0 : Math.PI,
        });
      } else if (stolen.kind === 'spear') {
        soundEngine.playSukunaSlash('dismantle');
        this.shakeIntensity = 20;
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: INVERTED SPEAR', '#e2e8f0', 25);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: 'spear_slash',
          phenomenon: 'slash',
          x: f.x + f.facing * 92,
          y: f.y - 84,
          vx: f.facing * 960,
          vy: 0,
          radius: 64,
          width: 124,
          height: 82,
          damage: 260,
          knockbackX: f.facing * 580,
          knockbackY: -260,
          life: 0.7,
          maxLife: 0.7,
          color: '#94a3b8',
          secondaryColor: '#ffffff',
          angle: f.facing === 1 ? 0 : Math.PI,
        });
      } else if (stolen.kind === 'meteor') {
        soundEngine.playDivineFlame();
        this.shakeIntensity = 26;
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: MAXIMUM METEOR', '#fb923c', 26);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: 'meteor',
          phenomenon: 'fire',
          x: f.x + f.facing * 96,
          y: f.y - 110,
          vx: f.facing * 680,
          vy: 60,
          radius: 92,
          width: 175,
          height: 175,
          damage: 295,
          knockbackX: f.facing * 720,
          knockbackY: -360,
          life: 1.4,
          maxLife: 1.4,
          color: '#ea580c',
          secondaryColor: '#fef08a',
          angle: 0,
        });
      } else if (stolen.kind === 'elephant') {
        soundEngine.playDivineFlame();
        this.shakeIntensity = 18;
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: MAX ELEPHANT', '#38bdf8', 24);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: 'elephant_jet',
          phenomenon: 'shadow',
          x: f.x + f.facing * 96,
          y: f.y - 84,
          vx: f.facing * 820,
          vy: 0,
          radius: 68,
          width: 180,
          height: 80,
          damage: 250,
          knockbackX: f.facing * 640,
          knockbackY: -220,
          life: 1.1,
          maxLife: 1.1,
          color: '#0ea5e9',
          secondaryColor: '#e0f2fe',
          angle: f.facing === 1 ? 0 : Math.PI,
        });
      } else if (stolen.kind === 'light_lance') {
        soundEngine.playLightLance();
        this.shakeIntensity = 26;
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: HARD-LIGHT LANCE', '#fde047', 25);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: 'light_lance',
          phenomenon: 'fire',
          x: f.x + f.facing * 98,
          y: f.y - 90,
          vx: f.facing * 1800,
          vy: 0,
          radius: 74,
          width: 280,
          height: 84,
          damage: 315,
          knockbackX: f.facing * 740,
          knockbackY: -340,
          life: 0.78,
          maxLife: 0.78,
          color: '#f59e0b',
          secondaryColor: '#ffffff',
          angle: f.facing === 1 ? 0 : Math.PI,
        });
      } else if (stolen.kind === 'perfect_sphere') {
        soundEngine.playHollowPurple();
        this.shakeIntensity = 24;
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: PERFECT SPHERE', '#f472b6', 25);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: 'perfect_sphere',
          phenomenon: 'purple',
          x: f.x + f.facing * 94,
          y: f.y - 94,
          vx: f.facing * 690,
          vy: 0,
          radius: 82,
          width: 158,
          height: 158,
          damage: 310,
          knockbackX: f.facing * 760,
          knockbackY: -360,
          life: 1.5,
          maxLife: 1.5,
          color: '#ec4899',
          secondaryColor: '#09090b',
          angle: 0,
        });
      } else if (stolen.kind === 'uzumaki') {
        soundEngine.playHollowPurple();
        this.shakeIntensity = 22;
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: MAXIMUM UZUMAKI', '#818cf8', 25);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: 'uzumaki',
          phenomenon: 'shadow',
          x: f.x + f.facing * 94,
          y: f.y - 90,
          vx: f.facing * 760,
          vy: 0,
          radius: 84,
          width: 168,
          height: 168,
          damage: 300,
          knockbackX: f.facing * 720,
          knockbackY: -350,
          life: 1.4,
          maxLife: 1.4,
          color: '#6366f1',
          secondaryColor: '#c7d2fe',
          angle: 0,
        });
      } else if (stolen.kind === 'lightning_bolt') {
        soundEngine.playBlackFlash();
        this.shakeIntensity = 22;
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: SURE-HIT LIGHTNING', '#22d3ee', 25);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: 'lightning_bolt',
          phenomenon: 'fire',
          x: opp.x,
          y: GROUND_Y - 76,
          vx: 0,
          vy: 0,
          radius: 78,
          width: 120,
          height: 280,
          damage: 295,
          knockbackX: f.facing * 520,
          knockbackY: -340,
          life: 0.36,
          maxLife: 0.36,
          color: '#06b6d4',
          secondaryColor: '#ffffff',
          angle: 0,
        });
      } else if (stolen.kind === 'shutter_doors') {
        soundEngine.playHit(true);
        this.shakeIntensity = 20;
        f.hp = Math.min(f.spec.maxHp, f.hp + 100);
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: JACKPOT SHUTTER · +100 HP', '#4ade80', 24);
        this.spawnProjectile({
          owner: f.side,
          fighterId: 'sukuna',
          kind: 'shutter_doors',
          phenomenon: 'melee',
          x: opp.x,
          y: GROUND_Y - 82,
          vx: 0,
          vy: 0,
          radius: 76,
          width: 140,
          height: 160,
          damage: 275,
          knockbackX: f.facing * 580,
          knockbackY: -300,
          life: 0.42,
          maxLife: 0.42,
          color: '#22c55e',
          secondaryColor: '#fef08a',
          angle: 0,
        });
      } else {
        soundEngine.playMahoragaWheelTurn();
        this.spawnCallout(f.x, f.y - 180, 'STOLEN: WHEEL SURGE', '#facc15', 24);
        this.spawnRing(f.x, f.y - 84, 58, '#facc15');
        this.applyHit(f, opp, 240, f.facing * 420, -280, true, false, 'slash', true, true);
      }
      this.emitHud();
      return;
    }

    // Siphon opponent's signature technique with dramatic crimson lightning beam!
    soundEngine.playTechniqueSteal();
    f.state = 'steal';
    f.stateTimer = 0;
    f.stateDuration = 0.34;
    f.facing = opp.x >= f.x ? 1 : -1;
    this.shakeIntensity = Math.max(this.shakeIntensity, 14);
    this.stealBeams.push({
      fromX: opp.x,
      fromY: opp.y - 88,
      toX: f.x + f.facing * 36,
      toY: f.y - 102,
      color: opp.spec.primaryColor,
      life: 0.45,
      maxLife: 0.45,
    });
    this.spawnRing(opp.x, opp.y - 82, 54, '#dc2626');
    this.spawnBurst(opp.x, opp.y - 82, '#ef4444', 20, 300);

    if (opp.id === 'gojo') {
      f.stolen = { sourceFighter: 'gojo', name: 'Hollow Purple', kind: 'purple', color: '#e879f9', cooldown: 0.18, maxCooldown: 2.4 };
    } else if (opp.id === 'yuji') {
      f.stolen = { sourceFighter: 'yuji', name: 'Black Flash', kind: 'black_flash', color: '#ff1f40', cooldown: 0.18, maxCooldown: 2.1 };
    } else if (opp.id === 'yuta') {
      f.stolen = { sourceFighter: 'yuta', name: 'Pure Love Beam', kind: 'pure_love', color: '#a78bfa', cooldown: 0.18, maxCooldown: 2.3 };
    } else if (opp.id === 'nanami') {
      f.stolen = { sourceFighter: 'nanami', name: '7:3 Ratio Cut', kind: 'ratio', color: '#eab308', cooldown: 0.18, maxCooldown: 1.9 };
    } else if (opp.id === 'toji') {
      f.stolen = { sourceFighter: 'toji', name: 'Inverted Spear', kind: 'spear', color: '#e2e8f0', cooldown: 0.18, maxCooldown: 1.9 };
    } else if (opp.id === 'jogo') {
      f.stolen = { sourceFighter: 'jogo', name: 'Maximum Meteor', kind: 'meteor', color: '#f97316', cooldown: 0.18, maxCooldown: 2.2 };
    } else if (opp.id === 'dabura') {
      f.stolen = { sourceFighter: 'dabura', name: 'Hard-Light Lance', kind: 'light_lance', color: '#f59e0b', cooldown: 0.18, maxCooldown: 2.3 };
    } else if (opp.id === 'yorozu') {
      f.stolen = { sourceFighter: 'yorozu', name: 'Perfect Sphere', kind: 'perfect_sphere', color: '#ec4899', cooldown: 0.18, maxCooldown: 2.2 };
    } else if (opp.id === 'kenjaku') {
      f.stolen = { sourceFighter: 'kenjaku', name: 'Maximum Uzumaki', kind: 'uzumaki', color: '#6366f1', cooldown: 0.18, maxCooldown: 2.2 };
    } else if (opp.id === 'kashimo') {
      f.stolen = { sourceFighter: 'kashimo', name: 'Sure-Hit Lightning', kind: 'lightning_bolt', color: '#06b6d4', cooldown: 0.18, maxCooldown: 2.0 };
    } else if (opp.id === 'hakari') {
      f.stolen = { sourceFighter: 'hakari', name: 'Jackpot Shutter', kind: 'shutter_doors', color: '#22c55e', cooldown: 0.18, maxCooldown: 2.0 };
    } else if (opp.mahoraga?.active) {
      f.stolen = { sourceFighter: 'megumi', name: 'Wheel Surge', kind: 'adapt_surge', color: '#facc15', cooldown: 0.18, maxCooldown: 2.0 };
    } else {
      f.stolen = { sourceFighter: 'megumi', name: 'Max Elephant', kind: 'elephant', color: '#38bdf8', cooldown: 0.18, maxCooldown: 2.0 };
    }
    this.spawnCallout(f.x, f.y - 186, `STOLE ${f.stolen.name.toUpperCase()} · PRESS [T]`, '#fca5a5', 25);
    this.emitHud();
  }

  private updateFighter(f: FighterEntity, opp: FighterEntity, input: InputFrame, dt: number): void {
    this.updateFighterPassive(f, dt);

    if (f.comboTimer > 0) {
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) f.comboCount = 0;
    }

    if (f.comboBufferTimer > 0) {
      f.comboBufferTimer -= dt;
      if (f.comboBufferTimer <= 0) f.comboBuffer = null;
    }

    if (input.counterPressed) {
      this.activateDomainCounter(f);
    }

    if (input.ampPressed) {
      this.activateDomainAmp(f);
    }

    if (input.worldCutPressed && f.id === 'sukuna') {
      f.comboBuffer = 'world_cut';
      f.comboBufferTimer = 0.16;
      if (['idle', 'run', 'jump', 'block', 'dash', 'light1', 'light2', 'light3'].includes(f.state)) {
        f.comboBuffer = null;
        this.triggerWorldCuttingSlash(f, opp);
        return;
      }
    } else if (input.summonPressed && f.id === 'sukuna') {
      f.comboBuffer = 'summon';
      f.comboBufferTimer = 0.14;
      if (['idle', 'run', 'jump', 'block', 'dash'].includes(f.state)) {
        f.comboBuffer = null;
        this.summonMahoragaFor(f);
      }
    } else if (input.redPressed && f.id === 'gojo') {
      f.comboBuffer = 'red';
      f.comboBufferTimer = 0.14;
      if (['idle', 'run', 'jump', 'block', 'dash'].includes(f.state)) {
        f.comboBuffer = null;
        this.triggerReversalRed(f, opp);
      }
    } else if (input.stealPressed && f.id === 'sukuna') {
      f.comboBuffer = 'steal';
      f.comboBufferTimer = 0.14;
      // Allow Sukuna to steal/fire responsively without sluggish waiting
      if (['idle', 'run', 'jump', 'block', 'dash'].includes(f.state)) {
        f.comboBuffer = null;
        this.triggerTechniqueSteal(f, opp);
      }
    } else if (input.domainPressed) {
      f.comboBuffer = 'domain';
      f.comboBufferTimer = 0.14;
    } else if (input.specialPressed) {
      f.comboBuffer = 'special';
      f.comboBufferTimer = 0.13;
    } else if (input.heavyPressed) {
      f.comboBuffer = 'heavy';
      f.comboBufferTimer = 0.13;
    } else if (input.lightPressed) {
      f.comboBuffer = 'light';
      f.comboBufferTimer = 0.13;
    } else if (input.dashPressed) {
      f.comboBuffer = 'dash';
      f.comboBufferTimer = 0.11;
    }

    if (['idle', 'run', 'block', 'jump'].includes(f.state)) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }

    const trappedInVoid =
      this.domain &&
      this.domain.fighterId === 'gojo' &&
      this.domain.owner !== 'clash' &&
      this.domain.owner !== f.side &&
      !f.spec.superArmor &&
      f.counterTimer <= 0 &&
      !f.mahoraga?.active;

    if (trappedInVoid) {
      // Even while frozen inside Unlimited Void, Mahoraga users can summon Mahoraga to shatter the barrier!
      if (f.id === 'sukuna' && input.summonPressed && this.summonMahoragaFor(f)) {
        this.applyPhysics(f, dt);
        return;
      }
      if (f.id === 'megumi' && input.specialPressed && this.summonMahoragaFor(f)) {
        this.applyPhysics(f, dt);
        return;
      }
      f.state = 'hurt';
      f.vx *= 0.85;
      this.applyPhysics(f, dt);
      return;
    }

    if (!['idle', 'run', 'jump', 'block'].includes(f.state)) {
      f.stateTimer += dt;
      this.processActiveAttack(f, opp);

      if (f.comboBuffer && f.hitConfirmed && ['light1', 'light2', 'light3'].includes(f.state) && f.stateTimer >= f.stateDuration * 0.48) {
        this.tryExecuteBufferedAction(f, opp);
      }

      if (f.stateTimer >= f.stateDuration) {
        f.state = f.grounded ? 'idle' : 'jump';
        f.stateTimer = 0;
        f.hitConfirmed = false;
      }
    } else {
      const canBlock = f.grounded && input.down;
      if (canBlock) {
        f.state = 'block';
        f.vx *= 0.72;
      } else {
        const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const shadowSlow =
          this.domain &&
          this.domain.fighterId === 'megumi' &&
          this.domain.owner !== 'clash' &&
          this.domain.owner !== f.side &&
          !f.spec.superArmor &&
          f.counterTimer <= 0
            ? 0.62
            : 1;
        f.vx = moveDir * f.spec.moveSpeed * shadowSlow;
        if (f.grounded) {
          f.state = moveDir !== 0 ? 'run' : 'idle';
        }
      }

      if (f.grounded) f.coyoteTimer = 0.08;
      else f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);

      if (input.upPressed && f.coyoteTimer > 0) {
        f.vy = -f.spec.jumpForce;
        f.grounded = false;
        f.coyoteTimer = 0;
        f.state = 'jump';
        f.squashX = 0.86;
        f.squashY = 1.18;
        this.spawnBurst(f.x, GROUND_Y, '#cbd5e1', 5, 110);
      }

      if (f.comboBuffer) {
        this.tryExecuteBufferedAction(f, opp);
      }
    }

    if (f.id === 'dabura') {
      const movingFast = Math.abs(f.vx) > 220 || f.state === 'dash' || f.state === 'jump' || f.state === 'light1' || f.state === 'light2' || f.state === 'light3' || f.state === 'heavy' || f.state === 'special';
      if (movingFast) {
        if (Math.random() < (f.state === 'dash' ? 0.98 : 0.72)) {
          f.afterimages.push({
            x: f.x,
            y: f.y,
            facing: f.facing,
            alpha: f.state === 'dash' ? 0.95 : 0.62,
            color: Math.random() < 0.35 ? '#fef9c3' : Math.random() < 0.65 ? '#f59e0b' : '#18181b',
          });
        }
        if (Math.random() < 0.85) {
          this.spawnParticle(
            f.x - f.facing * (10 + Math.random() * 24),
            f.y - 24 - Math.random() * 126,
            -f.vx * 0.32 - f.facing * (140 + Math.random() * 180),
            (Math.random() - 0.5) * 40,
            2.2 + Math.random() * 2.2,
            Math.random() < 0.5 ? '#fef9c3' : '#f59e0b',
            0.16 + Math.random() * 0.1,
            0,
            'spark',
          );
        }
      }
    } else if (f.state === 'dash' || (f.id === 'sukuna' && f.state === 'heavy' && f.stateTimer < 0.16)) {
      if (Math.random() < 0.75) {
        f.afterimages.push({
          x: f.x,
          y: f.y,
          facing: f.facing,
          alpha: 0.7,
          color: f.spec.primaryColor,
        });
      }
    }

    this.applyPhysics(f, dt);
  }

  private tryExecuteBufferedAction(f: FighterEntity, opp: FighterEntity): void {
    const action = f.comboBuffer;
    if (!action) return;

    if (action === 'world_cut' && f.id === 'sukuna') {
      f.comboBuffer = null;
      this.triggerWorldCuttingSlash(f, opp);
      return;
    }

    if (action === 'summon' && f.id === 'sukuna') {
      f.comboBuffer = null;
      this.summonMahoragaFor(f);
      return;
    }

    if (action === 'red' && f.id === 'gojo') {
      f.comboBuffer = null;
      this.triggerReversalRed(f, opp);
      return;
    }

    if (action === 'steal' && f.id === 'sukuna') {
      f.comboBuffer = null;
      this.triggerTechniqueSteal(f, opp);
      return;
    }

    if (action === 'dash' && f.dashCooldown <= 0) {
      f.comboBuffer = null;
      f.state = 'dash';
      f.stateTimer = 0;
      if (f.id === 'dabura') {
        f.stateDuration = 0.16;
        f.dashCooldown = 0.22;
        f.invulnTimer = 0.18;
        f.afterimages.push(
          { x: f.x, y: f.y, facing: f.facing, alpha: 0.96, color: '#fef9c3' },
          { x: f.x + f.facing * 26, y: f.y, facing: f.facing, alpha: 0.8, color: '#f59e0b' },
        );
        f.vx = f.facing * 1680;
        soundEngine.playLightDash();
        this.spawnRing(f.x, f.y - 76, 44, '#fef9c3');
        this.spawnBurst(f.x, f.y - 72, '#f59e0b', 14, 340);
      } else {
        f.stateDuration = 0.2;
        f.dashCooldown = 0.38;
        f.invulnTimer = 0.15;
        f.vx = f.facing * (f.id === 'sukuna' ? 1120 : 880);
        soundEngine.playDash();
        this.spawnBurst(f.x, f.y - 60, f.spec.primaryColor, 7, 160);
      }
      return;
    }

    if (action === 'domain') {
      if (f.ce >= f.spec.domainCost && (!this.domain || this.domain.owner !== f.side)) {
        f.comboBuffer = null;
        this.triggerDomainExpansion(f);
      }
      return;
    }

    if (action === 'special') {
      if (f.id === 'sukuna') {
        const inOwnDomain =
          Boolean(this.domain) &&
          this.domain?.owner === f.side &&
          this.domain?.fighterId === 'sukuna';
        if (!inOwnDomain) {
          f.comboBuffer = null;
          this.spawnCallout(f.x, f.y - 205, 'FUGA REQUIRES MALEVOLENT SHRINE [R]', '#fb923c', 20);
          return;
        }
      }
      if (f.ce >= f.spec.specialCost) {
        f.comboBuffer = null;
        if (!f.spec.infiniteCe) f.ce -= f.spec.specialCost;
        if (f.id === 'sukuna') {
          this.triggerFugaApocalypse(f, opp);
          return;
        }
        f.state = 'special';
        f.stateTimer = 0;
        f.stateDuration = f.id === 'dabura' ? 0.46 : 0.62;
        f.hitConfirmed = false;
        f.vx *= 0.2;
        f.facing = opp.x >= f.x ? 1 : -1;
        this.spawnBurst(f.x, f.y - 80, f.spec.primaryColor, 12, 220);
      }
      return;
    }

    if (action === 'heavy') {
      f.comboBuffer = null;
      f.state = 'heavy';
      f.stateTimer = 0;
      f.stateDuration = f.id === 'dabura' ? 0.26 : f.id === 'sukuna' ? 0.34 : 0.46;
      f.hitConfirmed = false;
      f.facing = opp.x >= f.x ? 1 : -1;
      if (f.id === 'sukuna') {
        f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, alpha: 0.9, color: '#dc2626' });
        const targetX = opp.x - opp.facing * 86;
        f.x = Math.max(WALL_PAD, Math.min(STAGE_WIDTH - WALL_PAD, targetX));
        f.facing = opp.x >= f.x ? 1 : -1;
        soundEngine.playDash();
      } else if (f.id === 'dabura') {
        f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, alpha: 0.92, color: '#fef9c3' });
        f.vx = f.facing * 520;
        soundEngine.playLightDash();
      } else {
        f.vx = f.facing * 260;
      }
      return;
    }

    if (action === 'light') {
      f.comboBuffer = null;
      const pressingForward = (f.facing === 1 && this.heldKeys.has(f.side === 'p1' ? 'KeyD' : 'ArrowRight')) ||
        (f.facing === -1 && this.heldKeys.has(f.side === 'p1' ? 'KeyA' : 'ArrowLeft'));
      const pressingDown = this.heldKeys.has(f.side === 'p1' ? 'KeyS' : 'ArrowDown');

      if (!f.grounded) f.attackVariant = 'air';
      else if (pressingDown) f.attackVariant = 'sweep';
      else if (pressingForward) f.attackVariant = 'step';
      else f.attackVariant = 'neutral';

      if (f.state === 'light1') f.state = 'light2';
      else if (f.state === 'light2') f.state = 'light3';
      else f.state = 'light1';

      // Gojo, Sukuna & Dabura share elite S-tier H2H — Dabura has the sharpest light-speed burst!
      const isEliteH2h = f.id === 'gojo' || f.id === 'sukuna' || f.id === 'dabura';
      f.stateTimer = 0;
      f.stateDuration =
        f.id === 'dabura'
          ? f.state === 'light3'
            ? 0.23
            : 0.16
          : f.state === 'light3'
          ? isEliteH2h
            ? 0.27
            : 0.31
          : isEliteH2h
          ? 0.19
          : 0.22;
      f.hitConfirmed = false;
      const lungeSpeed =
        f.id === 'dabura'
          ? f.attackVariant === 'step'
            ? 540
            : f.attackVariant === 'sweep'
            ? 360
            : 410
          : f.attackVariant === 'step'
          ? isEliteH2h ? 340 : 285
          : f.attackVariant === 'sweep'
          ? 240
          : isEliteH2h
          ? 245
          : f.id === 'yuji'
          ? 250
          : 195;
      f.vx = f.facing * lungeSpeed;
      if (f.id === 'dabura') {
        f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, alpha: 0.65, color: '#f59e0b' });
      }
      f.facing = opp.x >= f.x ? 1 : -1;
    }
  }

  private processActiveAttack(f: FighterEntity, opp: FighterEntity): void {
    const t = f.stateTimer;

    if (f.state === 'light1' || f.state === 'light2' || f.state === 'light3') {
      if (!f.hitConfirmed && t >= 0.05 && t <= 0.16) {
        const dx = (opp.x - f.x) * f.facing;
        const dy = Math.abs(opp.y - f.y);
        const oppSwinging = ['light1', 'light2', 'light3'].includes(opp.state);

        // Skill-based H2H Clash when two fighters strike simultaneously at close range!
        if (oppSwinging && !opp.hitConfirmed && Math.abs(opp.x - f.x) < 138 && dy < 105) {
          f.hitConfirmed = true;
          opp.hitConfirmed = true;
          const midX = (f.x + opp.x) * 0.5;
          const midY = Math.min(f.y, opp.y) - 88;
          f.vx = -f.facing * 260;
          opp.vx = -opp.facing * 260;
          this.hitstopTimer = 0.065;
          this.shakeIntensity = Math.max(this.shakeIntensity, 16);
          soundEngine.playBlock();
          soundEngine.playSlash();
          this.spawnRing(midX, midY, 38, '#fef08a');
          this.spawnBurst(midX, midY, '#ffffff', 16, 360);
          this.spawnCallout(midX, midY - 46, 'H2H CLASH!', '#fef08a', 26);
          return;
        }

        const isEliteH2h = f.id === 'gojo' || f.id === 'sukuna' || f.id === 'dabura';
        // Close-range Sukuna trades pure H2H kicks/strikes on equal footing with Gojo!
        if (f.id === 'sukuna' && Math.abs(opp.x - f.x) >= 150) {
          f.hitConfirmed = true;
          soundEngine.playSukunaSlash('dismantle');
          this.spawnProjectile({
            owner: f.side,
            fighterId: f.id,
            kind: 'dismantle',
            phenomenon: 'slash',
            x: f.x + f.facing * 52,
            y: f.y - 82 + (f.state === 'light2' ? -18 : f.state === 'light3' ? 12 : 0),
            vx: f.facing * 1080,
            vy: 0,
            radius: 62,
            width: 86,
            height: 102,
            damage: 112,
            knockbackX: f.facing * 420,
            knockbackY: f.state === 'light3' ? -280 : -55,
            life: 0.78,
            maxLife: 0.78,
            color: '#ef4444',
            secondaryColor: '#ffffff',
            angle: f.facing === 1 ? 0 : Math.PI,
            bypassInfinity: false,
          });
          this.spawnSlash(f.x + f.facing * 72, f.y - 84, (Math.random() - 0.5) * 0.9, 155, 11, '#ef4444', '#fff');
        } else {
          const baseReach = isEliteH2h ? 136 : f.id === 'megumi' || f.id === 'toji' ? 132 : 120;
          const reach = f.attackVariant === 'step' ? baseReach + 22 : f.attackVariant === 'sweep' ? baseReach + 18 : baseReach;
          const hitTargets =
            f.side === 'p1' && this.isSquadMode()
              ? this.getLivingEnemies().filter((e) => {
                  const edx = (e.x - f.x) * f.facing;
                  const edy = Math.abs(e.y - f.y);
                  return edx > -18 && edx < reach && edy < 115;
                })
              : dx > -18 && dx < reach && dy < 115
              ? [opp]
              : [];
          if (hitTargets.length > 0) {
            f.hitConfirmed = true;
            const tierBonus = f.id === 'sukuna' ? 24 : f.id === 'gojo' || f.id === 'dabura' ? 22 : 0;
            const dmg =
              (f.state === 'light3' ? 86 : f.state === 'light2' ? 62 : 50) +
              (f.attackVariant === 'sweep' ? 12 : 0) +
              tierBonus;
            const kbX = f.facing * (f.state === 'light3' ? 420 : f.attackVariant === 'sweep' ? 280 : 155);
            const kbY = f.state === 'light3' ? -260 : f.attackVariant === 'sweep' ? -210 : -30;
            for (const ht of hitTargets) {
              this.applyHit(f, ht, dmg, kbX, kbY, f.state === 'light3' || f.attackVariant === 'sweep', false, 'melee', false, false);
              this.spawnSlash(
                ht.x,
                f.attackVariant === 'sweep' ? ht.y - 26 : ht.y - 84,
                f.attackVariant === 'sweep' ? 0.08 : (Math.random() - 0.5) * 1.1,
                135,
                8,
                f.spec.primaryColor,
                '#ffffff',
              );
            }
            if (f.id === 'sukuna') soundEngine.playSukunaSlash('dismantle');
          } else if (opp.mahoraga?.active) {
            const mdx = (opp.mahoraga.x - f.x) * f.facing;
            const mdy = Math.abs(opp.mahoraga.y - f.y);
            if (mdx > -24 && mdx < reach + 24 && mdy < 130) {
              f.hitConfirmed = true;
              const tierBonus = f.id === 'sukuna' ? 24 : f.id === 'gojo' || f.id === 'dabura' ? 22 : 0;
              const rawDmg =
                (f.state === 'light3' ? 86 : f.state === 'light2' ? 62 : 50) +
                (f.attackVariant === 'sweep' ? 12 : 0) +
                tierBonus;
              const mult = this.adaptMahoragaTo(opp.mahoraga, 'melee');
              const dmg = Math.round(rawDmg * mult);
              soundEngine.playHit(f.state === 'light3');
              if (f.id === 'sukuna') soundEngine.playSukunaSlash('dismantle');
              this.spawnSlash(opp.mahoraga.x, opp.mahoraga.y - 108, (Math.random() - 0.5) * 0.9, 155, 9, f.spec.primaryColor, '#ffffff');
              this.spawnCallout(opp.mahoraga.x, opp.mahoraga.y - 235, `-${dmg}`, '#fef08a', 19);
              this.damageMahoraga(opp, dmg, opp.mahoraga.x, opp.mahoraga.y - 110);
            } else if (t > 0.07 && Math.abs(t - 0.08) < 0.02) {
              soundEngine.playSlash();
            }
          } else if (t > 0.07 && Math.abs(t - 0.08) < 0.02) {
            soundEngine.playSlash();
          }
        }
      }
      return;
    }

    if (f.state === 'heavy') {
      if (!f.hitConfirmed && t >= 0.13) {
        f.hitConfirmed = true;
        if (f.id === 'sukuna') {
          soundEngine.playSukunaSlash('cleave');
          this.spawnProjectile({
            owner: f.side,
            fighterId: f.id,
            kind: 'cleave_grid',
            phenomenon: 'slash',
            x: opp.x,
            y: opp.y - 78,
            vx: 0,
            vy: 0,
            radius: 108,
            width: 190,
            height: 190,
            damage: 220,
            knockbackX: f.facing * 540,
            knockbackY: -340,
            life: 0.36,
            maxLife: 0.36,
            color: '#dc2626',
            secondaryColor: '#ffffff',
            angle: 0,
            bypassInfinity: false,
          });
          this.shakeIntensity = Math.max(this.shakeIntensity, 20);
          for (let i = 0; i < 8; i++) {
            this.spawnSlash(opp.x + (Math.random() - 0.5) * 90, opp.y - 80 + (Math.random() - 0.5) * 90, Math.random() * Math.PI, 240, 11, '#dc2626', '#fff');
          }
        } else if (f.id === 'gojo') {
          soundEngine.playDash();
          this.spawnProjectile({
            owner: f.side,
            fighterId: f.id,
            kind: 'blue',
            phenomenon: 'blue',
            x: f.x + f.facing * 88,
            y: f.y - 88,
            vx: f.facing * 380,
            vy: 0,
            radius: 54,
            width: 108,
            height: 108,
            damage: 145,
            knockbackX: -f.facing * 180,
            knockbackY: -220,
            life: 1.15,
            maxLife: 1.15,
            color: '#0ea5e9',
            secondaryColor: '#e0f2fe',
            angle: 0,
            pullStrength: 860,
          });
        } else if (f.id === 'yuji') {
          soundEngine.playHit(true);
          this.spawnProjectile({
            owner: f.side,
            fighterId: f.id,
            kind: 'divergent_burst',
            phenomenon: 'melee',
            x: f.x + f.facing * 88,
            y: f.y - 82,
            vx: f.facing * 220,
            vy: 0,
            radius: 60,
            width: 120,
            height: 120,
            damage: 132,
            knockbackX: f.facing * 430,
            knockbackY: -260,
            life: 0.28,
            maxLife: 0.28,
            color: '#f43f5e',
            secondaryColor: '#fbbf24',
            angle: 0,
          });
        } else if (f.id === 'yuta') {
          soundEngine.playSlash();
          this.spawnCallout(f.x, f.y - 160, 'RIKA CRUSH', '#c4b5fd', 22);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'yuta',
            kind: 'pure_love',
            phenomenon: 'melee',
            x: f.x + f.facing * 92,
            y: f.y - 84,
            vx: f.facing * 520,
            vy: 0,
            radius: 56,
            width: 112,
            height: 112,
            damage: 148,
            knockbackX: f.facing * 480,
            knockbackY: -280,
            life: 0.48,
            maxLife: 0.48,
            color: '#a78bfa',
            secondaryColor: '#ffffff',
            angle: 0,
          });
        } else if (f.id === 'nanami') {
          soundEngine.playSukunaSlash('dismantle');
          this.spawnCallout(f.x, f.y - 160, '7:3 CRITICAL', '#fde047', 22);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'nanami',
            kind: 'ratio_cut',
            phenomenon: 'slash',
            x: f.x + f.facing * 88,
            y: f.y - 80,
            vx: f.facing * 720,
            vy: 0,
            radius: 54,
            width: 108,
            height: 84,
            damage: 162,
            knockbackX: f.facing * 520,
            knockbackY: -220,
            life: 0.42,
            maxLife: 0.42,
            color: '#eab308',
            secondaryColor: '#fef9c3',
            angle: f.facing === 1 ? 0 : Math.PI,
          });
        } else if (f.id === 'toji') {
          // Inverted Spear of Heaven bypasses Gojo's Infinity!
          soundEngine.playSukunaSlash('dismantle');
          this.spawnCallout(f.x, f.y - 160, 'INVERTED SPEAR', '#e2e8f0', 22);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'toji',
            kind: 'spear_slash',
            phenomenon: 'slash',
            x: f.x + f.facing * 94,
            y: f.y - 84,
            vx: f.facing * 920,
            vy: 0,
            radius: 54,
            width: 112,
            height: 76,
            damage: 158,
            knockbackX: f.facing * 460,
            knockbackY: -240,
            life: 0.46,
            maxLife: 0.46,
            color: '#94a3b8',
            secondaryColor: '#ffffff',
            angle: f.facing === 1 ? 0 : Math.PI,
            bypassInfinity: false,
          });
        } else if (f.id === 'jogo') {
          soundEngine.playDivineFlame();
          this.spawnCallout(f.x, f.y - 160, 'VOLCANIC VENT', '#fb923c', 22);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'jogo',
            kind: 'meteor',
            phenomenon: 'fire',
            x: opp.x,
            y: GROUND_Y - 72,
            vx: 0,
            vy: 0,
            radius: 66,
            width: 120,
            height: 150,
            damage: 154,
            knockbackX: f.facing * 380,
            knockbackY: -360,
            life: 0.45,
            maxLife: 0.45,
            color: '#f97316',
            secondaryColor: '#fef08a',
            angle: 0,
          });
        } else if (f.id === 'dabura') {
          soundEngine.playLightLance();
          this.shakeIntensity = Math.max(this.shakeIntensity, 24);
          this.spawnCallout(f.x, f.y - 168, 'KILLING INTENT LANCE', '#fde047', 24);
          this.spawnRing(f.x + f.facing * 94, f.y - 90, 42, '#fef9c3');
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'dabura',
            kind: 'light_lance',
            phenomenon: 'fire',
            x: f.x + f.facing * 102,
            y: f.y - 90,
            vx: f.facing * 1920,
            vy: 0,
            radius: 70,
            width: 280,
            height: 82,
            damage: 225,
            knockbackX: f.facing * 680,
            knockbackY: -300,
            life: 0.72,
            maxLife: 0.72,
            color: '#f59e0b',
            secondaryColor: '#ffffff',
            angle: f.facing === 1 ? 0 : Math.PI,
          });
        } else if (f.id === 'yorozu') {
          soundEngine.playSukunaSlash('dismantle');
          this.spawnCallout(f.x, f.y - 160, 'BUG ARMOR SPEAR', '#f472b6', 22);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'yorozu',
            kind: 'metal_spear',
            phenomenon: 'slash',
            x: f.x + f.facing * 96,
            y: f.y - 84,
            vx: f.facing * 940,
            vy: 0,
            radius: 56,
            width: 145,
            height: 52,
            damage: 168,
            knockbackX: f.facing * 500,
            knockbackY: -220,
            life: 0.65,
            maxLife: 0.65,
            color: '#ec4899',
            secondaryColor: '#fce7f3',
            angle: f.facing === 1 ? 0 : Math.PI,
          });
        } else if (f.id === 'kenjaku') {
          soundEngine.playHit(true);
          this.shakeIntensity = Math.max(this.shakeIntensity, 18);
          this.spawnCallout(f.x, f.y - 162, 'ANTIGRAVITY CRUSH', '#818cf8', 22);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'kenjaku',
            kind: 'gravity_crush',
            phenomenon: 'melee',
            x: opp.x,
            y: GROUND_Y - 78,
            vx: 0,
            vy: 0,
            radius: 82,
            width: 164,
            height: 120,
            damage: 178,
            knockbackX: f.facing * 220,
            knockbackY: -340,
            life: 0.42,
            maxLife: 0.42,
            color: '#6366f1',
            secondaryColor: '#c7d2fe',
            angle: 0,
          });
        } else if (f.id === 'kashimo') {
          soundEngine.playBlackFlash();
          this.shakeIntensity = Math.max(this.shakeIntensity, 20);
          this.spawnCallout(f.x, f.y - 164, 'SURE-HIT LIGHTNING', '#22d3ee', 23);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'kashimo',
            kind: 'lightning_bolt',
            phenomenon: 'fire',
            x: opp.x,
            y: GROUND_Y - 76,
            vx: 0,
            vy: 0,
            radius: 68,
            width: 108,
            height: 270,
            damage: 188,
            knockbackX: f.facing * 420,
            knockbackY: -280,
            life: 0.34,
            maxLife: 0.34,
            color: '#06b6d4',
            secondaryColor: '#ffffff',
            angle: 0,
          });
        } else if (f.id === 'hakari') {
          soundEngine.playHit(true);
          this.spawnCallout(f.x, f.y - 160, 'SHUTTER DOORS', '#4ade80', 22);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'hakari',
            kind: 'shutter_doors',
            phenomenon: 'melee',
            x: opp.x,
            y: GROUND_Y - 82,
            vx: 0,
            vy: 0,
            radius: 70,
            width: 132,
            height: 152,
            damage: 166,
            knockbackX: f.facing * 460,
            knockbackY: -240,
            life: 0.42,
            maxLife: 0.42,
            color: '#22c55e',
            secondaryColor: '#fef08a',
            angle: 0,
          });
        } else {
          this.castNextTenShadow(f, opp);
        }
      }
      return;
    }

    if (f.state === 'special') {
      if (!f.hitConfirmed && t >= 0.2) {
        f.hitConfirmed = true;
        if (f.id === 'gojo') {
          // Buffed Hollow Technique: Purple!
          soundEngine.playHollowPurple();
          this.shakeIntensity = Math.max(this.shakeIntensity, 24);
          this.spawnCallout(f.x, f.y - 168, 'HOLLOW PURPLE', '#e879f9', 26);
          this.spawnProjectile({
            owner: f.side,
            fighterId: f.id,
            kind: 'purple',
            phenomenon: 'purple',
            x: f.x + f.facing * 92,
            y: f.y - 96,
            vx: f.facing * 780,
            vy: 0,
            radius: 90,
            width: 168,
            height: 168,
            damage: 340,
            knockbackX: f.facing * 760,
            knockbackY: -380,
            life: 1.65,
            maxLife: 1.65,
            color: '#a855f7',
            secondaryColor: '#38bdf8',
            angle: 0,
          });
        } else if (f.id === 'yuji') {
          soundEngine.playBlackFlash();
          this.blackFlashTimer = 0.22;
          this.shakeIntensity = Math.max(this.shakeIntensity, 24);
          this.spawnCallout(f.x, f.y - 165, 'BLACK FLASH', '#ff1f40', 26);
          f.vx = f.facing * 940;
          if (Math.abs(opp.x - f.x) < 295) {
            this.applyHit(f, opp, 250, f.facing * 720, -340, true, true, 'black_flash');
          }
          this.spawnSlash(f.x + f.facing * 120, f.y - 82, 0.1, 240, 14, '#000000', '#ff1f40');
        } else if (f.id === 'megumi') {
          // Summon the 10th Shadow: Mahoraga!
          if (!f.mahoraga?.active && !f.mahoragaDestroyed) {
            f.ce += f.spec.specialCost; // refund pre-deducted cost so summonMahoragaFor checks cleanly once
            this.summonMahoragaFor(f);
          } else if (f.mahoragaDestroyed) {
            f.ce = Math.min(100, f.ce + f.spec.specialCost);
            this.spawnCallout(f.x, f.y - 182, 'MAHORAGA DESTROYED', '#f87171', 18);
          } else {
            f.ce = Math.min(100, f.ce + f.spec.specialCost);
            this.spawnCallout(f.x, f.y - 182, 'MAHORAGA ALREADY ACTIVE', '#fde047', 18);
          }
        } else if (f.id === 'yuta') {
          soundEngine.playHollowPurple();
          this.shakeIntensity = Math.max(this.shakeIntensity, 22);
          this.spawnCallout(f.x, f.y - 170, 'PURE LOVE BEAM', '#c4b5fd', 26);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'yuta',
            kind: 'pure_love',
            phenomenon: 'purple',
            x: f.x + f.facing * 98,
            y: f.y - 88,
            vx: f.facing * 820,
            vy: 0,
            radius: 82,
            width: 210,
            height: 130,
            damage: 270,
            knockbackX: f.facing * 720,
            knockbackY: -340,
            life: 1.35,
            maxLife: 1.35,
            color: '#8b5cf6',
            secondaryColor: '#f5f3ff',
            angle: f.facing === 1 ? 0 : Math.PI,
          });
        } else if (f.id === 'nanami') {
          soundEngine.playBlackFlash();
          this.shakeIntensity = Math.max(this.shakeIntensity, 20);
          this.spawnCallout(f.x, f.y - 170, 'COLLAPSE · OVERTIME', '#facc15', 26);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'nanami',
            kind: 'ratio_cut',
            phenomenon: 'slash',
            x: opp.x,
            y: opp.y - 78,
            vx: 0,
            vy: 0,
            radius: 105,
            width: 185,
            height: 160,
            damage: 245,
            knockbackX: f.facing * 600,
            knockbackY: -380,
            life: 0.42,
            maxLife: 0.42,
            color: '#eab308',
            secondaryColor: '#fef9c3',
            angle: 0,
          });
        } else if (f.id === 'toji') {
          soundEngine.playSukunaSlash('cleave');
          this.shakeIntensity = Math.max(this.shakeIntensity, 20);
          this.spawnCallout(f.x, f.y - 170, 'CHAIN OF 1000 MILES', '#e2e8f0', 26);
          f.x = Math.max(WALL_PAD, Math.min(STAGE_WIDTH - WALL_PAD, opp.x - opp.facing * 80));
          this.applyHit(f, opp, 255, f.facing * 640, -320, true, false, 'slash', false, false);
          this.spawnSlash(opp.x, opp.y - 84, -0.35, 250, 13, '#e2e8f0', '#38bdf8');
        } else if (f.id === 'jogo') {
          soundEngine.playDivineFlame();
          this.shakeIntensity = Math.max(this.shakeIntensity, 26);
          this.spawnCallout(f.x, f.y - 170, 'MAXIMUM: METEOR', '#fb923c', 28);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'jogo',
            kind: 'meteor',
            phenomenon: 'fire',
            x: f.x + f.facing * 92,
            y: f.y - 120,
            vx: f.facing * 620,
            vy: 90,
            radius: 96,
            width: 180,
            height: 180,
            damage: 265,
            knockbackX: f.facing * 720,
            knockbackY: -390,
            life: 1.4,
            maxLife: 1.4,
            color: '#ea580c',
            secondaryColor: '#fef08a',
            angle: 0,
          });
        } else if (f.id === 'sukuna') {
          this.triggerFugaApocalypse(f, opp);
        } else if (f.id === 'dabura') {
          // Light-speed forward blink before unleashing the black-sun photon nova!
          const startX = f.x;
          const blinkDist = Math.min(260, Math.max(0, Math.abs(opp.x - f.x) - 180));
          const targetX = Math.max(WALL_PAD, Math.min(STAGE_WIDTH - WALL_PAD, f.x + f.facing * blinkDist));
          for (let g = 0; g < 3; g++) {
            const frac = g / 3;
            f.afterimages.push({
              x: startX + (targetX - startX) * frac,
              y: f.y,
              facing: f.facing,
              alpha: 0.95 - frac * 0.2,
              color: g % 2 === 0 ? '#fef9c3' : '#f59e0b',
            });
          }
          f.x = targetX;
          f.facing = opp.x >= f.x ? 1 : -1;
          soundEngine.playLightLance();
          soundEngine.playHollowPurple();
          this.shakeIntensity = Math.max(this.shakeIntensity, 30);
          this.spawnRing(f.x + f.facing * 72, f.y - 96, 62, '#fef9c3');
          this.spawnCallout(f.x, f.y - 178, 'MANIFEST: LIGHT NOVA', '#fde047', 28);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'dabura',
            kind: 'dabura_nova',
            phenomenon: 'purple',
            x: f.x + f.facing * 102,
            y: f.y - 96,
            vx: f.facing * 1480,
            vy: 0,
            radius: 102,
            width: 204,
            height: 204,
            damage: 345,
            knockbackX: f.facing * 820,
            knockbackY: -410,
            life: 1.15,
            maxLife: 1.15,
            color: '#f59e0b',
            secondaryColor: '#09090b',
            angle: 0,
          });
        } else if (f.id === 'yorozu') {
          soundEngine.playHollowPurple();
          this.shakeIntensity = Math.max(this.shakeIntensity, 24);
          this.spawnCallout(f.x, f.y - 172, 'PERFECT SPHERE', '#f472b6', 27);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'yorozu',
            kind: 'perfect_sphere',
            phenomenon: 'purple',
            x: f.x + f.facing * 94,
            y: f.y - 94,
            vx: f.facing * 640,
            vy: 0,
            radius: 82,
            width: 160,
            height: 160,
            damage: 290,
            knockbackX: f.facing * 760,
            knockbackY: -360,
            life: 1.5,
            maxLife: 1.5,
            color: '#ec4899',
            secondaryColor: '#09090b',
            angle: 0,
          });
        } else if (f.id === 'kenjaku') {
          soundEngine.playHollowPurple();
          this.shakeIntensity = Math.max(this.shakeIntensity, 24);
          this.spawnCallout(f.x, f.y - 172, 'MAXIMUM: UZUMAKI', '#818cf8', 27);
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'kenjaku',
            kind: 'uzumaki',
            phenomenon: 'shadow',
            x: f.x + f.facing * 96,
            y: f.y - 92,
            vx: f.facing * 740,
            vy: 0,
            radius: 86,
            width: 172,
            height: 172,
            damage: 285,
            knockbackX: f.facing * 720,
            knockbackY: -350,
            life: 1.45,
            maxLife: 1.45,
            color: '#6366f1',
            secondaryColor: '#c7d2fe',
            angle: 0,
          });
        } else if (f.id === 'kashimo') {
          soundEngine.playBlackFlash();
          this.shakeIntensity = Math.max(this.shakeIntensity, 26);
          this.spawnCallout(f.x, f.y - 172, 'MYTHICAL BEAST AMBER', '#22d3ee', 27);
          f.vx = f.facing * 760;
          this.spawnProjectile({
            owner: f.side,
            fighterId: 'kashimo',
            kind: 'amber_beam',
            phenomenon: 'fire',
            x: f.x + f.facing * 102,
            y: f.y - 90,
            vx: f.facing * 1050,
            vy: 0,
            radius: 78,
            width: 230,
            height: 112,
            damage: 295,
            knockbackX: f.facing * 740,
            knockbackY: -360,
            life: 1.15,
            maxLife: 1.15,
            color: '#06b6d4',
            secondaryColor: '#fef08a',
            angle: f.facing === 1 ? 0 : Math.PI,
          });
        } else if (f.id === 'hakari') {
          soundEngine.playBlackFlash();
          this.shakeIntensity = Math.max(this.shakeIntensity, 22);
          f.hp = Math.min(f.spec.maxHp, f.hp + 120);
          f.vx = f.facing * 920;
          this.spawnRing(f.x, f.y - 84, 56, '#4ade80');
          this.spawnCallout(f.x, f.y - 174, 'JACKPOT RUSH · +120 HP', '#fef08a', 26);
          if (Math.abs(opp.x - f.x) < 320) {
            this.applyHit(f, opp, 240, f.facing * 680, -320, true, true, 'melee');
          }
          this.spawnBurst(f.x, f.y - 84, '#22c55e', 20, 320);
        }
      }
    }
  }

  private castNextTenShadow(f: FighterEntity, opp: FighterEntity): void {
    const shadow = TEN_SHADOWS_CYCLE[f.shadowIndex % TEN_SHADOWS_CYCLE.length];
    f.shadowIndex = (f.shadowIndex + 1) % TEN_SHADOWS_CYCLE.length;
    this.spawnCallout(f.x, f.y - 165, `TEN SHADOWS: ${shadow.toUpperCase()}`, '#6ee7b7', 21);

    if (shadow === 'Divine Dog') {
      soundEngine.playSlash();
      this.spawnProjectile({
        owner: f.side,
        fighterId: 'megumi',
        kind: 'shadow_wave',
        phenomenon: 'shadow',
        x: f.x + f.facing * 68,
        y: GROUND_Y - 40,
        vx: f.facing * 700,
        vy: 0,
        radius: 50,
        width: 100,
        height: 92,
        damage: 135,
        knockbackX: f.facing * 420,
        knockbackY: -240,
        life: 0.85,
        maxLife: 0.85,
        color: '#05080d',
        secondaryColor: '#34d399',
        angle: 0,
      });
    } else if (shadow === 'Nue') {
      soundEngine.playHollowPurple();
      this.spawnProjectile({
        owner: f.side,
        fighterId: 'megumi',
        kind: 'nue',
        phenomenon: 'shadow',
        x: opp.x,
        y: GROUND_Y - 72,
        vx: 0,
        vy: 0,
        radius: 66,
        width: 110,
        height: 220,
        damage: 165,
        knockbackX: f.facing * 260,
        knockbackY: -380,
        life: 0.4,
        maxLife: 0.4,
        color: '#34d399',
        secondaryColor: '#ecfdf5',
        angle: 0,
      });
    } else if (shadow === 'Toad') {
      soundEngine.playDash();
      this.spawnProjectile({
        owner: f.side,
        fighterId: 'megumi',
        kind: 'toad_tongue',
        phenomenon: 'shadow',
        x: f.x + f.facing * 120,
        y: f.y - 78,
        vx: f.facing * 620,
        vy: 0,
        radius: 54,
        width: 120,
        height: 44,
        damage: 118,
        knockbackX: -f.facing * 460,
        knockbackY: -120,
        life: 0.52,
        maxLife: 0.52,
        color: '#10b981',
        secondaryColor: '#a7f3d0',
        angle: f.facing === 1 ? 0 : Math.PI,
      });
    } else if (shadow === 'Max Elephant') {
      soundEngine.playDivineFlame();
      this.spawnProjectile({
        owner: f.side,
        fighterId: 'megumi',
        kind: 'elephant_jet',
        phenomenon: 'shadow',
        x: f.x + f.facing * 92,
        y: f.y - 80,
        vx: f.facing * 760,
        vy: 0,
        radius: 62,
        width: 150,
        height: 70,
        damage: 175,
        knockbackX: f.facing * 580,
        knockbackY: -200,
        life: 1.0,
        maxLife: 1.0,
        color: '#0ea5e9',
        secondaryColor: '#e0f2fe',
        angle: f.facing === 1 ? 0 : Math.PI,
      });
    } else if (shadow === 'Rabbit Escape') {
      soundEngine.playDash();
      this.spawnProjectile({
        owner: f.side,
        fighterId: 'megumi',
        kind: 'rabbit_swarm',
        phenomenon: 'shadow',
        x: f.x + f.facing * 70,
        y: f.y - 68,
        vx: f.facing * 540,
        vy: 0,
        radius: 64,
        width: 128,
        height: 96,
        damage: 125,
        knockbackX: f.facing * 260,
        knockbackY: -180,
        life: 1.15,
        maxLife: 1.15,
        color: '#e2e8f0',
        secondaryColor: '#34d399',
        angle: 0,
      });
    } else {
      // Piercing Ox
      soundEngine.playHit(true);
      this.spawnProjectile({
        owner: f.side,
        fighterId: 'megumi',
        kind: 'ox_charge',
        phenomenon: 'shadow',
        x: f.x + f.facing * 80,
        y: GROUND_Y - 48,
        vx: f.facing * 820,
        vy: 0,
        radius: 56,
        width: 120,
        height: 80,
        damage: 215,
        knockbackX: f.facing * 680,
        knockbackY: -340,
        life: 0.9,
        maxLife: 0.9,
        color: '#090d16',
        secondaryColor: '#34d399',
        angle: f.facing === 1 ? 0 : Math.PI,
      });
    }
  }

  private updateMahoraga(owner: FighterEntity, opp: FighterEntity, dt: number): void {
    const m = owner.mahoraga;
    if (!m || !m.active) return;

    m.wheelAngle += m.wheelSpinVel * dt;
    m.wheelSpinVel = Math.max(0.45, m.wheelSpinVel - dt * 10);
    m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dt);
    m.adaptBannerTimer = Math.max(0, m.adaptBannerTimer - dt);
    m.attackCooldown = Math.max(0, m.attackCooldown - dt);

    if (m.summonTimer > 0) {
      m.summonTimer -= dt;
      return;
    }

    // Flank opposite side of opponent relative to Megumi for true 2v1 pressure!
    const flankSide = owner.x <= opp.x ? 1 : -1;
    const flankTargetX = Math.max(WALL_PAD + 30, Math.min(STAGE_WIDTH - WALL_PAD - 30, opp.x + flankSide * 112));
    const dxOpp = opp.x - m.x;
    const distOpp = Math.abs(dxOpp);
    m.facing = dxOpp >= 0 ? 1 : -1;

    if (m.state === 'punch' || m.state === 'kick' || m.state === 'slash') {
      m.attackTimer -= dt;
      // Active H2H hitframe on Mahoraga's martial arts strikes (on par with Gojo & Sukuna!)
      if (!m.hitConfirmed && m.attackTimer <= 0.19 && m.attackTimer >= 0.06) {
        if (m.state === 'punch' || m.state === 'kick') {
          if (distOpp < 168 && Math.abs(opp.y - m.y) < 130) {
            m.hitConfirmed = true;
            const dmg = m.state === 'kick' ? 102 : 80;
            this.applyHit(
              owner,
              opp,
              dmg,
              m.facing * (m.state === 'kick' ? 460 : 240),
              m.state === 'kick' ? -270 : -60,
              m.state === 'kick',
              false,
              'melee',
              false,
              hasAdaptedInfinity(m),
            );
            this.spawnSlash(
              opp.x,
              m.state === 'kick' ? opp.y - 72 : opp.y - 96,
              m.state === 'kick' ? -0.2 : 0.15,
              175,
              10,
              '#facc15',
              '#ffffff',
            );
          }
        }
      }
      if (m.attackTimer <= 0) {
        m.state = 'idle';
        m.hitConfirmed = false;
      }
      return;
    }

    // Agile S-tier rush footwork flanking alongside Megumi (close 3rd behind Gojo & Sukuna)
    const moveTargetX = distOpp > 160 ? opp.x - m.facing * 105 : flankTargetX;
    const dxMove = moveTargetX - m.x;
    if (Math.abs(dxMove) > 22) {
      m.x += Math.sign(dxMove) * 425 * dt;
      m.state = 'rush';
    } else {
      m.state = 'idle';
    }

    // Full 3-hit Shadow Fight H2H + Extermination Slash combo rotation!
    if (m.attackCooldown <= 0) {
      const step = m.comboStep % 3;
      m.comboStep += 1;
      m.hitConfirmed = false;

      if (distOpp < 178 && step < 2) {
        m.state = step === 0 ? 'punch' : 'kick';
        m.attackTimer = step === 0 ? 0.24 : 0.3;
        m.attackCooldown = step === 0 ? 0.38 : 0.56;
        m.x += m.facing * 32;
        soundEngine.playSlash();
      } else {
        m.state = 'slash';
        m.attackTimer = 0.32;
        m.attackCooldown = 0.92;
        soundEngine.playSukunaSlash('dismantle');
        this.shakeIntensity = Math.max(this.shakeIntensity, 10);
        this.spawnProjectile({
          owner: owner.side,
          fighterId: owner.id,
          kind: 'mahoraga_slash',
          phenomenon: 'slash',
          x: m.x + m.facing * 78,
          y: m.y - 108,
          vx: m.facing * 940,
          vy: 0,
          radius: 72,
          width: 118,
          height: 128,
          damage: 172,
          knockbackX: m.facing * 510,
          knockbackY: -270,
          life: 0.72,
          maxLife: 0.72,
          color: '#f59e0b',
          secondaryColor: '#fefce8',
          angle: m.facing === 1 ? 0 : Math.PI,
          bypassInfinity: hasAdaptedInfinity(m),
        });
        this.spawnSlash(m.x + m.facing * 86, m.y - 106, (Math.random() - 0.5) * 0.6, 195, 11, '#f59e0b', '#fefce8');
      }
    }

    m.x = Math.max(WALL_PAD + 20, Math.min(STAGE_WIDTH - WALL_PAD - 20, m.x));
  }

  private adaptMahoragaTo(m: MahoragaState, phenomenon: PhenomenonKind): number {
    const req = MAHORAGA_REQUIRED_HITS[phenomenon];
    const isComplex = LIMITLESS_PHENOMENA.has(phenomenon);
    const hadInfinityBypass = hasAdaptedInfinity(m);

    const prevHits = m.adaptationHits[phenomenon] ?? 0;
    const nextHits = Math.min(req, prevHits + 1);
    m.adaptationHits[phenomenon] = nextHits;

    const ratio = nextHits / req;
    const prevStage = m.adaptations[phenomenon] ?? 0;
    const nextStage = Math.min(3, Math.floor(ratio * 3));
    m.adaptations[phenomenon] = nextStage;

    // Wheel struggles slower on Gojo's complex Limitless vs rapid spins on simple techniques
    m.wheelSpinVel = isComplex ? 9.5 : 18;
    m.lastAdaptedLabel = PHENOMENON_LABEL[phenomenon];
    m.adaptBannerTimer = 1.9;
    soundEngine.playMahoragaWheelTurn();
    this.spawnRing(m.x, m.y - 246, isComplex ? 30 : 44, isComplex ? '#fbbf24' : '#facc15');

    if (!hadInfinityBypass && hasAdaptedInfinity(m)) {
      this.spawnCallout(m.x, m.y - 295, 'MAHORAGA ADAPTED TO INFINITY!', '#fde047', 24);
    } else if (isComplex && nextStage < 3) {
      this.spawnCallout(
        m.x,
        m.y - 270,
        `WHEEL STRUGGLES · ${PHENOMENON_LABEL[phenomenon].toUpperCase()} ${nextHits}/${req}`,
        '#7dd3fc',
        18,
      );
    } else if (nextStage > prevStage) {
      this.spawnCallout(
        m.x,
        m.y - 270,
        `ADAPTED · ${PHENOMENON_LABEL[phenomenon].toUpperCase()} ${nextStage}/3`,
        '#fde047',
        19,
      );
    }

    // Complex Limitless techniques stay highly lethal far longer than simple moves!
    if (isComplex) {
      if (ratio >= 1) return 0.08;
      return Math.max(0.18, 1 - ratio * 0.78);
    }
    if (nextStage === 0) return 0.68;
    if (nextStage === 1) return 0.34;
    if (nextStage === 2) return 0.14;
    return 0.05;
  }

  private generateCollapseCracks(ox: number, oy: number) {
    const cracks: DomainCollapseState['cracks'] = [];
    const spokes = 14;
    for (let i = 0; i < spokes; i++) {
      const baseAng = (i / spokes) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      let cx = ox;
      let cy = oy;
      let curAng = baseAng;
      for (let seg = 0; seg < 4; seg++) {
        const len = 110 + seg * 120 + Math.random() * 90;
        curAng += (Math.random() - 0.5) * 0.34;
        const nx = cx + Math.cos(curAng) * len;
        const ny = cy + Math.sin(curAng) * len;
        cracks.push({ x1: cx, y1: cy, x2: nx, y2: ny, width: Math.max(1.2, 5.2 - seg * 1.1) });
        if (seg >= 1 && Math.random() < 0.72) {
          const bAng = curAng + (Math.random() < 0.5 ? 0.55 : -0.55);
          const bLen = 85 + Math.random() * 140;
          cracks.push({
            x1: nx,
            y1: ny,
            x2: nx + Math.cos(bAng) * bLen,
            y2: ny + Math.sin(bAng) * bLen,
            width: Math.max(1, 2.8 - seg * 0.5),
          });
        }
        cx = nx;
        cy = ny;
      }
    }
    return cracks;
  }

  private startDomainCollapse(loser: FighterEntity, winner: FighterEntity): void {
    soundEngine.playDomainCollapse();
    this.shakeIntensity = 36;
    this.hitstopFlashTimer = 0.22;
    loser.state = 'hurt';
    loser.stateTimer = 0;
    loser.stateDuration = 1.65;
    loser.counterTimer = 0;
    loser.vx = -loser.facing * 220;

    // Shattering crystalline shards erupt across the stage!
    for (let i = 0; i < 42; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 220 + Math.random() * 520;
      this.spawnParticle(
        loser.x + (Math.random() - 0.5) * 80,
        loser.y - 84 + (Math.random() - 0.5) * 90,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 120,
        5 + Math.random() * 8,
        i % 2 === 0 ? loser.spec.primaryColor : '#f8fafc',
        0.95 + Math.random() * 0.55,
        560,
        'shard',
      );
    }
    this.spawnRing(loser.x, loser.y - 84, 96, winner.spec.primaryColor);
    this.spawnCallout(loser.x, loser.y - 196, `${loser.spec.domainName.toUpperCase()} SHATTERED!`, '#ef4444', 32);
    this.spawnCallout(STAGE_WIDTH * 0.5, 250, 'BARRIER COLLAPSED · OVERWHELMED', '#fef08a', 26);

    this.domain = null;
    this.domainCollapse = {
      loserSide: loser.side,
      loserFighterId: loser.id,
      winnerSide: winner.side,
      winnerFighterId: winner.id,
      loserDomainName: loser.spec.domainName,
      winnerDomainName: winner.spec.domainName,
      originX: loser.x,
      originY: loser.y - 86,
      timer: 1.65,
      duration: 1.65,
      cracks: this.generateCollapseCracks(loser.x, loser.y - 86),
    };
    this.phase = 'domain_collapse';
    this.emitHud();
  }

  private triggerDomainExpansion(f: FighterEntity): void {
    if (!f.spec.infiniteCe) f.ce = 0;
    f.state = 'domain';
    f.stateTimer = 0;
    f.stateDuration = 0.65;
    f.invulnTimer = 0.9;
    this.domainsCast += 1;

    const opp = f.side === 'p1' ? this.p2 : this.p1;

    if (this.domain && this.domain.owner !== f.side && this.domain.owner !== 'clash') {
      const oppTier = FIGHTERS[this.domain.fighterId].domainTier;
      const myTier = f.spec.domainTier;

      if (myTier > oppTier) {
        // Stronger domain instantly shatters the weaker active domain!
        this.startDomainCollapse(opp, f);
        return;
      }
      if (myTier < oppTier) {
        // Weaker character tried to open a domain inside a stronger one — instant collapse!
        this.startDomainCollapse(f, opp);
        return;
      }

      // Same power level tier (e.g. Gojo vs Sukuna [3 vs 3], Yuta vs Megumi vs Jogo [2 vs 2]) => CLASH!
      soundEngine.playDomainExpansion(f.id === 'sukuna');
      this.shakeIntensity = 26;
      this.domain = {
        owner: 'clash',
        fighterId: f.id,
        timer: 2.4,
        duration: 2.4,
        tickCooldown: 0.5,
        cutinTimer: 0.55,
        sureHitResolved: true,
      };
      this.spawnCallout(STAGE_WIDTH * 0.5, 220, 'DOMAIN CLASH', '#ffffff', 36);
    } else {
      soundEngine.playDomainExpansion(f.id === 'sukuna');
      this.shakeIntensity = 24;
      this.domain = {
        owner: f.side,
        fighterId: f.id,
        timer: f.id === 'sukuna' ? 6.8 : 5.4,
        duration: f.id === 'sukuna' ? 6.8 : 5.4,
        tickCooldown: 0.35,
        cutinTimer: 0.95,
        sureHitResolved: false,
      };
    }
    this.emitHud();
  }

  /**
   * Resolves Gojo's Unlimited Void INSTANT SURE-HIT KO!
   * Only Sukuna (Hollow Wicker Basket / Shrine Supremacy), Mahoraga (Adaptation),
   * or a fighter holding an active Domain Counter survives!
   */
  private resolveDomainInstantEffects(): void {
    if (!this.domain || this.domain.sureHitResolved || this.domain.owner === 'clash') return;
    this.domain.sureHitResolved = true;

    const targets = this.domain.owner === 'p1' ? this.getLivingEnemies() : [this.p1];

    // Malevolent Shrine: UNSURVIVABLE shredding execution for every uncountered target inside!
    if (this.domain.fighterId === 'sukuna') {
      let playedShrine = false;
      for (const target of targets) {
        if (target.mahoraga?.active) {
          const mult = this.adaptMahoragaTo(target.mahoraga, 'domain');
          const shrineMahoDmg = Math.round(520 * mult);
          this.spawnCallout(
            target.mahoraga.x,
            target.mahoraga.y - 220,
            mult <= 0.2 ? 'MAHORAGA ENDURES THE SHRINE' : `SHRINE SHREDS MAHORAGA · -${shrineMahoDmg}`,
            '#fde047',
            24,
          );
          this.damageMahoraga(target, shrineMahoDmg, target.mahoraga.x, target.mahoraga.y - 115);
          continue;
        }
        if (target.counterTimer > 0) {
          soundEngine.playDomainCounter('simple');
          this.spawnCallout(target.x, target.y - 185, `${target.spec.domainCounterName.toUpperCase()} · BARELY HOLDS`, '#fca5a5', 24);
          continue;
        }
        if (!playedShrine) {
          playedShrine = true;
          soundEngine.playSukunaSlash('cleave');
          this.shakeIntensity = 38;
          this.hitstopFlashTimer = 0.25;
        }
        for (let i = 0; i < 12; i++) {
          this.spawnSlash(
            target.x + (Math.random() - 0.5) * 200,
            target.y - 80 + (Math.random() - 0.5) * 160,
            Math.random() * Math.PI,
            280 + Math.random() * 140,
            12 + Math.random() * 6,
            '#dc2626',
            '#ffffff',
          );
        }
        this.spawnBurst(target.x, target.y - 84, '#dc2626', 28, 520);
        this.spawnRing(target.x, target.y - 84, 72, '#ef4444');
        if (target.id === 'gojo') {
          target.hp = Math.max(0, target.hp - 720);
          this.spawnCallout(target.x, target.y - 195, 'MALEVOLENT SHRINE · SHREDDED!', '#ef4444', 30);
          if (target.hp <= 0) {
            soundEngine.playKo();
            target.state = 'ko';
          }
          continue;
        }
        soundEngine.playKo();
        target.hp = 0;
        target.state = 'ko';
        this.spawnCallout(target.x, target.y - 195, 'TORN TO PIECES · MALEVOLENT SHRINE', '#ef4444', 32);
      }
      if (this.p1.hp <= 0 || this.getLivingEnemies().length === 0) {
        this.finishRound();
      }
      return;
    }

    // Dabura's Tier 3 Reverse Crossing: Gojo-tier light/darkness domain!
    if (this.domain.fighterId === 'dabura') {
      let playedCrossing = false;
      for (const target of targets) {
        if (target.mahoraga?.active) {
          const mult = this.adaptMahoragaTo(target.mahoraga, 'domain');
          const hit = Math.round(580 * mult);
          this.spawnCallout(target.mahoraga.x, target.mahoraga.y - 220, mult <= 0.2 ? 'MAHORAGA ENDURES LIGHT' : `CROSSING SHATTERS · -${hit}`, '#fde047', 25);
          this.damageMahoraga(target, hit, target.mahoraga.x, target.mahoraga.y - 115);
          continue;
        }
        if (target.counterTimer > 0) {
          soundEngine.playDomainCounter('simple');
          this.spawnCallout(target.x, target.y - 185, `${target.spec.domainCounterName.toUpperCase()} · HELD`, '#fef08a', 24);
          continue;
        }
        if (!playedCrossing) {
          playedCrossing = true;
          soundEngine.playUnlimitedVoidKo();
          soundEngine.playLightLance();
          this.shakeIntensity = 38;
          this.hitstopFlashTimer = 0.26;
        }
        this.spawnBurst(target.x, target.y - 86, '#fef9c3', 28, 520);
        this.spawnRing(target.x, target.y - 86, 98, '#fef9c3');
        this.spawnSlash(target.x, target.y - 88, 0.42, 420, 14, '#f59e0b', '#ffffff');
        this.spawnSlash(target.x, target.y - 88, -0.42, 420, 14, '#f59e0b', '#ffffff');
        if (target.id === 'gojo' || target.id === 'sukuna') {
          target.hp = Math.max(0, target.hp - 800);
          this.spawnCallout(target.x, target.y - 195, 'REVERSE CROSSING · -800!', '#fde047', 31);
          if (target.hp <= 0) {
            soundEngine.playKo();
            target.state = 'ko';
          }
          continue;
        }
        soundEngine.playKo();
        target.hp = 0;
        target.state = 'ko';
        this.spawnCallout(target.x, target.y - 195, 'ERASED · REVERSE CROSSING', '#fde047', 33);
      }
      if (this.p1.hp <= 0 || this.getLivingEnemies().length === 0) {
        this.finishRound();
      }
      return;
    }

    if (this.domain.fighterId !== 'gojo') return;

    let playedVoid = false;
    for (const target of targets) {
      if (target.mahoraga?.active) {
        const mult = this.adaptMahoragaTo(target.mahoraga, 'void');
        const mahoVoidDmg = Math.round(560 * mult);
        const userVoidDmg = Math.round(mahoVoidDmg * 0.42);
        target.hp = Math.max(0, target.hp - userVoidDmg);
        this.spawnCallout(
          target.x,
          target.y - 205,
          mult <= 0.2 ? 'MAHORAGA ADAPTED · VOID NULLIFIED' : `VOID SHATTERS MAHORAGA · -${mahoVoidDmg}`,
          '#fde047',
          24,
        );
        this.damageMahoraga(target, mahoVoidDmg, target.mahoraga.x, target.mahoraga.y - 120);
        if (target.hp <= 0) {
          soundEngine.playKo();
          target.state = 'ko';
        }
        continue;
      }

      if (target.counterTimer > 0) {
        soundEngine.playDomainCounter('simple');
        this.spawnCallout(target.x, target.y - 185, `${target.spec.domainCounterName.toUpperCase()} · HELD`, '#bae6fd', 24);
        continue;
      }

      if (!playedVoid) {
        playedVoid = true;
        soundEngine.playUnlimitedVoidKo();
        this.voidKoFlashTimer = 0.55;
        this.shakeIntensity = 34;
      }

      if (target.id === 'sukuna') {
        target.hp = Math.max(0, target.hp - 820);
        target.state = 'hurt';
        target.stateTimer = 0;
        target.stateDuration = 0.9;
        this.spawnCallout(target.x, target.y - 190, 'UNLIMITED VOID · -820!', '#e0f2fe', 30);
        if (target.hp <= 0) {
          soundEngine.playKo();
          target.state = 'ko';
        }
        continue;
      }

      target.hp = 0;
      target.state = 'ko';
      this.spawnCallout(target.x, target.y - 190, 'UNLIMITED VOID · INSTANT KO', '#e0f2fe', 30);
    }
    if (this.p1.hp <= 0 || this.getLivingEnemies().length === 0) {
      this.finishRound();
    }
  }

  private updateDomain(dt: number): void {
    if (!this.domain) return;
    this.domain.timer -= dt;
    this.domain.tickCooldown -= dt;

    if (this.domain.owner !== 'clash' && this.domain.tickCooldown <= 0) {
      const attacker = this.domain.owner === 'p1' ? this.p1 : this.p2;
      const targets = this.domain.owner === 'p1' ? this.getLivingEnemies() : [this.p1];
      const primary = targets[0] ?? this.p2;

      if (this.domain.fighterId === 'sukuna') {
        this.domain.tickCooldown = 0.2;
        for (let i = 0; i < 6; i++) {
          this.spawnSlash(
            Math.random() * STAGE_WIDTH,
            160 + Math.random() * 460,
            (Math.random() - 0.5) * Math.PI,
            280 + Math.random() * 220,
            8 + Math.random() * 6,
            '#dc2626',
            '#ffffff',
          );
        }
        soundEngine.playSukunaSlash('shrine');
        for (const target of targets) {
          const shredDmg = target.counterTimer > 0 ? 48 : target.id === 'gojo' ? 115 : 220;
          this.applyHit(attacker, target, shredDmg, (Math.random() - 0.5) * 260, -60, true, false, 'domain', false, true);
          if (target.counterTimer <= 0 && !target.mahoraga?.active) {
            this.spawnBurst(target.x, target.y - 80, '#dc2626', 14, 340);
          }
        }
      } else if (this.domain.fighterId === 'gojo') {
        this.domain.tickCooldown = 0.6;
        for (const target of targets) {
          this.applyHit(attacker, target, 62, 0, 0, false, false, 'void', true);
          this.spawnBurst(target.x, target.y - 80, '#bae6fd', 8, 190);
        }
      } else if (this.domain.fighterId === 'yuji') {
        this.domain.tickCooldown = 0.55;
        this.blackFlashTimer = 0.08;
        soundEngine.playHit(true);
        for (const target of targets) {
          this.applyHit(attacker, target, 54, attacker.facing * 120, -40, false, false, 'domain', true);
          this.spawnSlash(target.x, target.y - 76, Math.random() * Math.PI, 180, 9, '#000', '#ff1f40');
        }
      } else if (this.domain.fighterId === 'megumi') {
        this.domain.tickCooldown = 0.62;
        this.spawnProjectile({
          owner: attacker.side,
          fighterId: 'megumi',
          kind: 'shadow_wave',
          phenomenon: 'domain',
          x: primary.x - attacker.facing * 110,
          y: GROUND_Y - 36,
          vx: attacker.facing * 520,
          vy: 0,
          radius: 42,
          width: 84,
          height: 82,
          damage: 44,
          knockbackX: attacker.facing * 180,
          knockbackY: -120,
          life: 0.48,
          maxLife: 0.48,
          color: '#05080d',
          secondaryColor: '#34d399',
          angle: 0,
        });
      } else if (this.domain.fighterId === 'yuta') {
        this.domain.tickCooldown = 0.5;
        soundEngine.playSlash();
        for (const target of targets) {
          this.applyHit(attacker, target, 62, attacker.facing * 140, -40, false, false, 'domain', true);
          this.spawnSlash(target.x, target.y - 80, Math.random() * Math.PI, 200, 9, '#a78bfa', '#fff');
        }
      } else if (this.domain.fighterId === 'nanami') {
        this.domain.tickCooldown = 0.55;
        soundEngine.playSukunaSlash('dismantle');
        for (const target of targets) {
          this.applyHit(attacker, target, 68, attacker.facing * 180, -60, true, false, 'domain', true);
        }
      } else if (this.domain.fighterId === 'toji') {
        this.domain.tickCooldown = 0.45;
        soundEngine.playDash();
        for (const target of targets) {
          this.applyHit(attacker, target, 64, attacker.facing * 200, -40, false, false, 'domain', true, true);
        }
      } else if (this.domain.fighterId === 'jogo') {
        this.domain.tickCooldown = 0.52;
        soundEngine.playDivineFlame();
        for (const target of targets) {
          this.applyHit(attacker, target, 66, 0, -90, true, false, 'domain', true);
          this.spawnBurst(target.x, target.y - 70, '#f97316', 14, 260);
        }
      } else if (this.domain.fighterId === 'dabura') {
        this.domain.tickCooldown = 0.24;
        soundEngine.playLightLance();
        for (const target of targets) {
          this.applyHit(attacker, target, 104, attacker.facing * 200, -75, true, false, 'domain', true);
          const ang = Math.random() * Math.PI;
          this.spawnSlash(target.x, target.y - 84, ang, 310, 12, '#f59e0b', '#ffffff');
          this.spawnSlash(target.x, target.y - 84, ang + Math.PI * 0.5, 290, 9, '#fef9c3', '#ffffff');
        }
      } else if (this.domain.fighterId === 'yorozu') {
        this.domain.tickCooldown = 0.52;
        soundEngine.playSlash();
        for (const target of targets) {
          this.applyHit(attacker, target, 68, attacker.facing * 140, -50, true, false, 'domain', true);
          this.spawnBurst(target.x, target.y - 80, '#ec4899', 12, 240);
        }
      } else if (this.domain.fighterId === 'kenjaku') {
        this.domain.tickCooldown = 0.5;
        soundEngine.playHit(true);
        for (const target of targets) {
          this.applyHit(attacker, target, 72, 0, 120, true, false, 'domain', true);
          this.spawnRing(target.x, target.y - 76, 48, '#6366f1');
        }
      } else if (this.domain.fighterId === 'kashimo') {
        this.domain.tickCooldown = 0.44;
        soundEngine.playBlackFlash();
        for (const target of targets) {
          this.applyHit(attacker, target, 68, attacker.facing * 160, -60, true, false, 'domain', true);
          this.spawnSlash(target.x, target.y - 82, -Math.PI * 0.5, 280, 10, '#06b6d4', '#ffffff');
        }
      } else if (this.domain.fighterId === 'hakari') {
        this.domain.tickCooldown = 0.5;
        soundEngine.playUiSelect();
        attacker.hp = Math.min(attacker.spec.maxHp, attacker.hp + 55);
        this.spawnProjectile({
          owner: attacker.side,
          fighterId: 'hakari',
          kind: 'pachinko_ball',
          phenomenon: 'domain',
          x: attacker.x + attacker.facing * 72,
          y: attacker.y - 96,
          vx: attacker.facing * 760,
          vy: (Math.random() - 0.5) * 90,
          radius: 26,
          width: 52,
          height: 52,
          damage: 56,
          knockbackX: attacker.facing * 260,
          knockbackY: -120,
          life: 0.72,
          maxLife: 0.72,
          color: '#22c55e',
          secondaryColor: '#fef08a',
          angle: 0,
        });
      }
    }

    if (this.domain.timer <= 0) {
      this.domain = null;
      this.emitHud();
    }
  }

  private applyHit(
    attacker: FighterEntity,
    target: FighterEntity,
    rawDamage: number,
    kbX: number,
    kbY: number,
    heavy: boolean,
    isBlackFlash: boolean,
    phenomenon: PhenomenonKind = 'melee',
    ignoreBlock = false,
    bypassInfinity = false,
  ): void {
    if (target.invulnTimer > 0 && !ignoreBlock) return;

    // Domain Counter blocks Domain sure-hit ticks!
    if ((phenomenon === 'domain' || phenomenon === 'void') && target.counterTimer > 0) {
      this.spawnBurst(target.x, target.y - 84, target.spec.primaryColor, 6, 140);
      target.shrugTextTimer = 0.45;
      target.shrugLabel = 'COUNTERED';
      return;
    }

    let dmg = rawDamage;

    // Gojo's 24/7 INFINITY: stops ALL non-domain attacks unless bypassed by Domain Amplification!
    if (target.id === 'gojo' && phenomenon !== 'domain' && phenomenon !== 'void' && !bypassInfinity) {
      if (attacker.domainAmpTimer > 0) {
        const eff = attacker.spec.domainAmpEfficiency;
        dmg = Math.round(dmg * eff);
        target.infinityFlashTimer = 0.22;
        if (attacker.id === 'sukuna') {
          target.shrugTextTimer = 0.4;
          target.shrugLabel = 'AMP · NULLIFIED';
          this.spawnBurst(target.x, target.y - 84, '#ef4444', 10, 240);
        } else {
          // Non-Sukuna DA is far less efficient — partial leak, they struggle in H2H!
          target.shrugTextTimer = 0.45;
          target.shrugLabel = `AMP LEAK ${Math.round(eff * 100)}%`;
          this.spawnBurst(target.x, target.y - 84, '#fbbf24', 7, 160);
        }
      } else {
        // Complete Infinity stop — 0 damage!
        target.infinityFlashTimer = 0.28;
        target.shrugTextTimer = 0.48;
        target.shrugLabel = 'INFINITY · STOPPED';
        soundEngine.playInfinityStop();
        this.spawnRing(target.x - attacker.facing * 26, target.y - 84, 34, '#38bdf8');
        this.spawnCallout(target.x, target.y - 165, 'INFINITY [DA NEEDED]', '#7dd3fc', 17);
        return;
      }
    }

    // Mahoraga shields/absorbs damage for its summoner & can be destroyed BEFORE the user if focused!
    if (target.mahoraga?.active) {
      const adaptMult = this.adaptMahoragaTo(target.mahoraga, phenomenon);
      const adaptedDmg = Math.round(dmg * adaptMult);
      const mahoTaken = Math.round(adaptedDmg * 0.95);
      dmg = Math.round(adaptedDmg * 0.62);
      if (adaptMult <= 0.15) {
        this.spawnCallout(target.mahoraga.x, target.mahoraga.y - 280, 'ADAPTED · NULLIFIED', '#fde047', 20);
      }
      this.damageMahoraga(target, mahoTaken, target.mahoraga.x, target.mahoraga.y - 110);
    }

    const blocking = target.state === 'block' && !ignoreBlock;
    const finalDmg = Math.round(blocking ? dmg * 0.22 : dmg);

    target.hp = Math.max(0, target.hp - finalDmg);
    target.hitFlashTimer = 0.1;

    if (!attacker.spec.infiniteCe) {
      attacker.ce = Math.min(100, attacker.ce + (blocking ? 5 : heavy ? 14 : 9));
    }
    if (!target.spec.infiniteCe) {
      target.ce = Math.min(100, target.ce + 6);
    }

    if (blocking) {
      soundEngine.playBlock();
      target.vx = kbX * 0.35;
      this.spawnBurst(target.x - target.facing * 18, target.y - 78, target.spec.primaryColor, 8, 170);
      this.spawnCallout(target.x, target.y - 135, 'GUARD', '#bae6fd', 18);
      return;
    }

    attacker.comboCount += 1;
    attacker.comboTimer = 1.65;

    target.vx = kbX;
    if (kbY < 0 && !target.spec.superArmor && !target.mahoraga?.active) {
      target.vy = kbY;
      target.grounded = false;
    }

    if (!target.spec.superArmor) {
      target.state = 'hurt';
      target.stateTimer = 0;
      target.stateDuration = heavy ? 0.36 : 0.22;
    }

    target.squashX = 1.18;
    target.squashY = 0.86;

    if (isBlackFlash) {
      this.hitstopTimer = 0.085;
      this.shakeIntensity = Math.max(this.shakeIntensity, 26);
    } else if (heavy) {
      this.hitstopTimer = 0.055;
      this.hitstopFlashTimer = 0.09;
      this.shakeIntensity = Math.max(this.shakeIntensity, 14);
      soundEngine.playHit(true);
    } else {
      this.hitstopTimer = 0.03;
      this.shakeIntensity = Math.max(this.shakeIntensity, 6);
      soundEngine.playHit(false);
    }

    this.spawnRing(target.x, target.y - 80, heavy ? 28 : 18, isBlackFlash ? '#ff1f40' : attacker.spec.primaryColor);
    this.spawnBurst(target.x, target.y - 80, isBlackFlash ? '#ff1f40' : attacker.spec.primaryColor, heavy ? 16 : 9, heavy ? 340 : 220);
    this.spawnCallout(
      target.x + (Math.random() - 0.5) * 28,
      target.y - 140,
      `${finalDmg}`,
      isBlackFlash ? '#fef08a' : heavy ? '#ffffff' : '#e2e8f0',
      isBlackFlash ? 30 : heavy ? 24 : 18,
    );
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.kind === 'light_lance') {
        this.spawnParticle(
          p.x - Math.sign(p.vx || 1) * (40 + Math.random() * 80),
          p.y + (Math.random() - 0.5) * 32,
          -p.vx * 0.22,
          (Math.random() - 0.5) * 36,
          2.6 + Math.random() * 2.4,
          Math.random() < 0.5 ? '#ffffff' : '#fde047',
          0.14,
          0,
          'spark',
        );
      } else if (p.kind === 'dabura_nova' && Math.random() < 0.9) {
        this.spawnParticle(
          p.x + (Math.random() - 0.5) * p.radius * 1.4,
          p.y + (Math.random() - 0.5) * p.radius * 1.4,
          -p.vx * 0.18 + (Math.random() - 0.5) * 140,
          (Math.random() - 0.5) * 140,
          3.2 + Math.random() * 3.0,
          Math.random() < 0.4 ? '#fef9c3' : Math.random() < 0.75 ? '#f59e0b' : '#18181b',
          0.2,
          0,
          'ember',
        );
      }

      const attacker = p.owner === 'p1' ? this.p1 : this.p2;
      const targets = p.owner === 'p1' ? this.getLivingEnemies() : [this.p1];

      let stoppedByInfinity = false;
      for (let ti = 0; ti < targets.length; ti++) {
        const target = targets[ti];
        const targetKey = p.owner === 'p1' ? `e_${ti}_${target.id}` : 'p1';

        if (p.pullStrength && !target.spec.superArmor) {
          const dx = p.x - target.x;
          const dist = Math.abs(dx);
          if (dist < 340 && dist > 16) {
            target.vx += Math.sign(dx) * p.pullStrength * dt * 2.2;
          }
        }

        // Gojo's 24/7 Infinity freezes non-amplified projectiles mid-air!
        const distX = Math.abs(p.x - target.x);
        const distY = Math.abs(p.y - (target.y - 76));
        if (
          target.id === 'gojo' &&
          p.phenomenon !== 'domain' &&
          p.phenomenon !== 'void' &&
          !p.bypassInfinity &&
          attacker.domainAmpTimer <= 0 &&
          distX < p.radius + 78 &&
          distY < Math.max(p.radius, p.height * 0.5) + 64
        ) {
          p.vx *= 0.1;
          p.vy *= 0.1;
          p.life = Math.min(p.life, 0.08);
          if (!p.hitTargets.has(`inf_${targetKey}`)) {
            p.hitTargets.add(`inf_${targetKey}`);
            target.infinityFlashTimer = 0.28;
            soundEngine.playInfinityStop();
            this.spawnRing(p.x, p.y, 32, '#38bdf8');
            this.spawnCallout(target.x, target.y - 172, 'INFINITY · STOPPED', '#bae6fd', 18);
          }
          stoppedByInfinity = true;
          break;
        }

        if (!p.hitTargets.has(targetKey) && distX < p.radius + 32 && distY < Math.max(p.radius, p.height * 0.5) + 46) {
          p.hitTargets.add(targetKey);
          this.applyHit(
            attacker,
            target,
            p.damage,
            p.knockbackX,
            p.knockbackY,
            p.damage >= 115,
            p.kind === 'fuga' || p.kind === 'stolen_purple',
            p.phenomenon,
            false,
            Boolean(p.bypassInfinity),
          );
          if (p.kind === 'fuga') {
            this.spawnRing(target.x, target.y - 80, 68, '#fb923c');
            this.spawnBurst(target.x, target.y - 80, '#fb923c', 28, 490);
          }
        }

        // Direct hit against Mahoraga damages Mahoraga directly & spins the wheel
        if (target.mahoraga?.active && !p.hitTargets.has(`${targetKey}_maho`)) {
          const mdx = Math.abs(p.x - target.mahoraga.x);
          const mdy = Math.abs(p.y - (target.mahoraga.y - 115));
          if (mdx < p.radius + 54 && mdy < Math.max(p.radius, p.height * 0.5) + 115) {
            p.hitTargets.add(`${targetKey}_maho`);
            if (!p.hitTargets.has(targetKey)) {
              const mult = this.adaptMahoragaTo(target.mahoraga, p.phenomenon);
              const mahoDirectDmg = Math.round(p.damage * mult);
              this.spawnCallout(target.mahoraga.x, target.mahoraga.y - 245, `-${mahoDirectDmg}`, '#fef08a', 21);
              this.damageMahoraga(target, mahoDirectDmg, p.x, p.y);
            }
          }
        }
      }
      if (stoppedByInfinity) {
        continue;
      }

      if (p.kind === 'purple' || p.kind === 'stolen_purple' || p.kind === 'fuga' || p.kind === 'red') {
        this.spawnParticle(
          p.x + (Math.random() - 0.5) * p.radius,
          p.y + (Math.random() - 0.5) * p.radius,
          -p.vx * 0.12,
          (Math.random() - 0.5) * 90,
          4 + Math.random() * 4,
          p.color,
          0.26,
          0,
          'ember',
        );
      }

      if (p.life <= 0 || p.x < -220 || p.x > STAGE_WIDTH + 220) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private applyPhysics(f: FighterEntity, dt: number): void {
    f.x += f.vx * dt;
    f.vy += GRAVITY * dt;
    f.y += f.vy * dt;

    if (
      f.grounded &&
      ['idle', 'block', 'counter', 'hurt', 'light1', 'light2', 'light3', 'heavy', 'special', 'steal'].includes(f.state)
    ) {
      f.vx *= Math.pow(0.002, dt);
    }

    if (f.y >= GROUND_Y) {
      if (!f.grounded && f.vy > 280) {
        f.squashX = 1.16;
        f.squashY = 0.85;
        this.spawnBurst(f.x, GROUND_Y, '#94a3b8', 4, 90);
      }
      f.y = GROUND_Y;
      f.vy = 0;
      f.grounded = true;
      if (f.state === 'jump') f.state = 'idle';
    }

    f.x = Math.max(WALL_PAD, Math.min(STAGE_WIDTH - WALL_PAD, f.x));
  }

  private resolvePushbox(): void {
    const fighters = [this.p1, ...this.getLivingEnemies()];
    for (let i = 0; i < fighters.length; i++) {
      for (let j = i + 1; j < fighters.length; j++) {
        const a = fighters[i];
        const b = fighters[j];
        const minDist = a.side === b.side ? 76 : 64;
        const dx = b.x - a.x;
        const dy = Math.abs(b.y - a.y);
        if (dy < 110 && Math.abs(dx) < minDist) {
          const push = (minDist - Math.abs(dx)) * 0.5;
          const sign = dx === 0 ? 1 : Math.sign(dx);
          a.x = Math.max(WALL_PAD, Math.min(STAGE_WIDTH - WALL_PAD, a.x - sign * push));
          b.x = Math.max(WALL_PAD, Math.min(STAGE_WIDTH - WALL_PAD, b.x + sign * push));
        }
      }
    }
  }

  private finishRound(): void {
    if (this.phase === 'round_over' || this.phase === 'match_over') return;
    soundEngine.playKo();
    this.hitstopTimer = 0.08;
    this.shakeIntensity = 24;
    this.phase = 'round_over';
    this.phaseTimer = 2.05;

    const livingEnemies = this.getLivingEnemies();
    const totalEnemyHp = livingEnemies.reduce((sum, e) => sum + e.hp, 0);
    const p1Won = this.isSquadMode()
      ? livingEnemies.length === 0 || (this.p1.hp > 0 && this.p1.hp >= totalEnemyHp)
      : this.p1.hp >= this.p2.hp;

    if (p1Won) {
      this.p1.roundsWon += 1;
      this.p1.state = 'victory';
      for (const e of this.getEnemies()) e.state = 'ko';
      this.announcement =
        this.p1.id === 'sukuna'
          ? 'SUPREME VICTORY'
          : this.isSquadMode()
          ? 'SQUAD WIPED'
          : this.p1.id === 'gojo' && this.p2.id === 'sukuna'
          ? 'THE HONORED ONE'
          : 'K.O.';
      this.announcementSub = `${this.p1.spec.name.toUpperCase()} WINS ROUND ${this.round}`;
    } else {
      this.p2.roundsWon += 1;
      for (const e of livingEnemies) e.state = 'victory';
      this.p1.state = 'ko';
      this.announcement =
        this.p2.id === 'gojo' && this.p1.id === 'sukuna' ? 'THE HONORED ONE' : 'K.O.';
      this.announcementSub = this.isSquadMode()
        ? `ENEMY SQUAD WINS ROUND ${this.round}`
        : `${this.p2.spec.name.toUpperCase()} WINS ROUND ${this.round}`;
    }
    this.emitHud();
  }

  private updateCamera(dt: number): void {
    const active = [this.p1, ...this.getLivingEnemies()];
    let minX = active[0].x;
    let maxX = active[0].x;
    for (let i = 1; i < active.length; i++) {
      if (active[i].x < minX) minX = active[i].x;
      if (active[i].x > maxX) maxX = active[i].x;
    }
    const midX = (minX + maxX) * 0.5;
    const targetX = Math.max(STAGE_WIDTH * 0.42, Math.min(STAGE_WIDTH * 0.58, midX));
    const sep = maxX - minX;
    const targetZoom = this.isSquadMode()
      ? Math.max(0.92, Math.min(1.06, 1.12 - sep / 2100))
      : Math.max(1, Math.min(1.12, 1.18 - sep / 2400));

    this.cameraX += (targetX - this.cameraX) * Math.min(1, dt * 6);
    this.cameraZoom += (targetZoom - this.cameraZoom) * Math.min(1, dt * 4);
    this.cameraY = STAGE_HEIGHT * 0.54;
  }

  private spawnProjectile(p: Omit<Projectile, 'id' | 'hitTargets'>): void {
    this.projectiles.push({
      ...p,
      id: this.nextProjectileId++,
      hitTargets: new Set(),
    });
  }

  private spawnSlash(x: number, y: number, angle: number, length: number, thickness: number, color: string, coreColor: string): void {
    this.slashes.push({ x, y, angle, length, thickness, color, coreColor, life: 0.22, maxLife: 0.22 });
  }

  private spawnRing(x: number, y: number, size: number, color: string): void {
    if (this.particles.length > 180) return;
    this.particles.push({ x, y, vx: 0, vy: 0, size, color, alpha: 0.9, life: 0.28, maxLife: 0.28, gravity: 0, kind: 'ring' });
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxLife: number,
    gravity: number,
    kind: Particle['kind'],
  ): void {
    if (this.particles.length > 200) this.particles.shift();
    this.particles.push({ x, y, vx, vy, size, color, alpha: 1, life: maxLife, maxLife, gravity, kind });
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.7);
      this.spawnParticle(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, 2.5 + Math.random() * 3.5, color, 0.25 + Math.random() * 0.2, 420, 'spark');
    }
  }

  private spawnCallout(x: number, y: number, text: string, color: string, size: number): void {
    this.callouts.push({ x, y, vy: -52, text, color, size, life: 0.85, maxLife: 0.85 });
  }

  private updateSlashes(dt: number): void {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
  }

  private updateStealBeams(dt: number): void {
    for (let i = this.stealBeams.length - 1; i >= 0; i--) {
      this.stealBeams[i].life -= dt;
      if (this.stealBeams[i].life <= 0) this.stealBeams.splice(i, 1);
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  private updateCallouts(dt: number): void {
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y += c.vy * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  private buildFighterHud(f: FighterEntity) {
    const adaptList = f.mahoraga
      ? Object.entries(f.mahoraga.adaptations)
          .filter(([, v]) => (v ?? 0) > 0)
          .map(([k, v]) => `${PHENOMENON_LABEL[k as PhenomenonKind]} ${Math.min(3, v ?? 0)}/3`)
      : [];

    return {
      id: f.id,
      name: f.spec.name,
      hp: Math.ceil(f.hp),
      maxHp: f.spec.maxHp,
      ce: Math.floor(f.ce),
      maxCe: 100,
      roundsWon: f.roundsWon,
      comboCount: f.comboCount,
      immortal: f.spec.immortal,
      domainReady: f.ce >= f.spec.domainCost,
      blocking: f.state === 'block',
      domainActive: this.domain?.owner === f.side,
      counterActive: f.counterTimer > 0,
      counterName: f.spec.domainCounterName,
      counterTimer: f.counterTimer,
      domainAmpActive: f.domainAmpTimer > 0,
      domainAmpTimer: f.domainAmpTimer,
      domainAmpCooldown: f.domainAmpCooldown,
      domainAmpEfficiency: Math.round(f.spec.domainAmpEfficiency * 100),
      infinityActive: f.id === 'gojo',
      redCooldown: f.redCooldown,
      mahoragaActive: Boolean(f.mahoraga?.active),
      mahoragaDestroyed: f.mahoragaDestroyed,
      mahoragaHp: Math.ceil(f.mahoraga?.hp ?? 0),
      mahoragaMaxHp: f.mahoraga?.maxHp ?? 0,
      mahoragaAdaptations: adaptList,
      activeShadow: f.id === 'megumi' ? TEN_SHADOWS_CYCLE[f.shadowIndex % TEN_SHADOWS_CYCLE.length] : null,
      stolenTechnique: f.stolen?.name ?? null,
      stolenReady: Boolean(f.stolen && f.stolen.cooldown <= 0),
      stolenCooldown: f.stolen?.cooldown ?? 0,
      worldCutReady: f.id === 'sukuna' && !f.worldCutUsed && f.hp > 0 && f.hp <= f.spec.maxHp * 0.34,
      worldCutUsed: f.worldCutUsed,
      fugaReady:
        f.id === 'sukuna' &&
        Boolean(this.domain) &&
        this.domain?.owner === f.side &&
        this.domain?.fighterId === 'sukuna' &&
        f.ce >= f.spec.specialCost,
    };
  }

  private triggerFugaApocalypse(f: FighterEntity, opp: FighterEntity): void {
    if (f.id !== 'sukuna' || this.fugaApocalypse) return;
    const inOwnDomain =
      Boolean(this.domain) &&
      this.domain?.owner === f.side &&
      this.domain?.fighterId === 'sukuna';
    if (!inOwnDomain) {
      this.spawnCallout(f.x, f.y - 205, 'FUGA REQUIRES MALEVOLENT SHRINE [R]', '#fb923c', 20);
      return;
    }

    f.state = 'special';
    f.stateTimer = 0;
    f.stateDuration = 2.55;
    f.vx = 0;
    f.vy = 0;
    f.facing = opp.x >= f.x ? 1 : -1;
    f.invulnTimer = 2.6;

    this.fugaApocalypse = {
      owner: f.side,
      originX: f.x + f.facing * 56,
      originY: f.y - 120,
      blastX: STAGE_WIDTH * 0.5,
      blastY: GROUND_Y - 120,
      timer: 2.55,
      duration: 2.55,
      detonated: false,
      firePillars: [],
      debris: [],
    };
    soundEngine.playFugaCharge();
    this.spawnRing(f.x + f.facing * 56, f.y - 120, 64, '#f97316');
    this.spawnCallout(f.x, f.y - 235, '開 · FUGA — FURNACE', '#fef08a', 30);
    this.emitHud();
  }

  private triggerWorldCuttingSlash(f: FighterEntity, opp: FighterEntity): void {
    if (f.id !== 'sukuna' || this.worldCut) return;
    if (f.worldCutUsed) {
      this.spawnCallout(f.x, f.y - 205, 'WORLD CUT ALREADY SPENT', '#94a3b8', 18);
      return;
    }
    if (f.hp > f.spec.maxHp * 0.34) {
      const threshold = Math.round(f.spec.maxHp * 0.34);
      this.spawnCallout(f.x, f.y - 205, `NEEDS LOW HP (≤ ${threshold})`, '#fca5a5', 19);
      return;
    }

    f.worldCutUsed = true;
    f.state = 'world_cut';
    f.stateTimer = 0;
    f.stateDuration = 2.25;
    f.vx = 0;
    f.vy = 0;
    f.facing = opp.x >= f.x ? 1 : -1;
    f.invulnTimer = 2.4;

    const angle = f.facing === 1 ? -0.24 : Math.PI + 0.24;
    this.worldCut = {
      owner: f.side,
      targetSide: opp.side,
      originX: f.x + f.facing * 52,
      originY: f.y - 122,
      targetX: opp.x,
      targetY: opp.y - 84,
      angle,
      timer: 2.25,
      duration: 2.25,
      severed: false,
      shards: [],
    };
    soundEngine.playWorldCutChant();
    this.spawnRing(f.x, f.y - 110, 72, '#ef4444');
    this.spawnCallout(f.x, f.y - 235, 'DISMANTLE · THAT CUTS THE WORLD', '#ffffff', 28);
    this.emitHud();
  }

  private emitHud(): void {
    const hpScale = this.getEnemyHpScale();
    const squadEnemies = this.isSquadMode()
      ? this.getEnemies().map((e) => ({
          id: e.id,
          name: e.spec.name,
          hp: Math.max(0, Math.ceil(e.hp)),
          maxHp: Math.round(e.spec.maxHp * hpScale),
          alive: e.hp > 0,
          primaryColor: e.spec.primaryColor,
        }))
      : [];

    this.onHudUpdate({
      mode: this.mode,
      phase: this.domainCollapse
        ? 'domain_collapse'
        : this.domain && this.domain.cutinTimer > 0
        ? 'domain_cutin'
        : this.phase,
      round: this.round,
      timerSec: Math.ceil(this.roundTimer),
      announcement: this.announcement,
      announcementSub: this.announcementSub,
      p1: this.buildFighterHud(this.p1),
      p2: this.buildFighterHud(this.p2),
      squadEnemies,
      activeDomainOwner: this.domain ? this.domain.owner : null,
      activeDomainName: this.domain ? FIGHTERS[this.domain.fighterId].domainName : '',
      winnerSide: this.winnerSide,
      matchDurationSec: Math.round(this.matchDuration),
      domainsCast: this.domainsCast,
    });
  }

  private draw(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = this.canvas.width / dpr;
    const height = this.canvas.height / dpr;
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    this.renderer.render(this.ctx, width, height, {
      stageWidth: STAGE_WIDTH,
      stageHeight: STAGE_HEIGHT,
      groundY: GROUND_Y,
      time: this.time,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      cameraZoom: this.cameraZoom,
      shakeX,
      shakeY,
      blackFlashTimer: this.blackFlashTimer,
      hitstopFlashTimer: this.hitstopFlashTimer,
      voidKoFlashTimer: this.voidKoFlashTimer,
      p1: this.p1,
      p2: this.p2,
      extraEnemies: this.extraEnemies,
      projectiles: this.projectiles,
      slashes: this.slashes,
      stealBeams: this.stealBeams,
      particles: this.particles,
      callouts: this.callouts,
      domain: this.domain,
      domainCollapse: this.domainCollapse,
      worldCut: this.worldCut,
      fugaApocalypse: this.fugaApocalypse,
      arenaInfernoTimer: this.arenaInfernoTimer,
    });
  }
}
