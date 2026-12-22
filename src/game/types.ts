export type FighterId =
  | 'gojo'
  | 'yuji'
  | 'megumi'
  | 'sukuna'
  | 'yuta'
  | 'nanami'
  | 'toji'
  | 'jogo'
  | 'dabura'
  | 'yorozu'
  | 'kenjaku'
  | 'kashimo'
  | 'hakari'
  | 'modulo_yuji';
export type PublicFighterId = Exclude<FighterId, 'sukuna'>;
export type GameMode = 'local' | 'cpu' | 'duo' | 'squad';
export type CpuDifficulty = 'grade2' | 'grade1' | 'special';

export type ScreenPhase =
  | 'title'
  | 'select'
  | 'playing'
  | 'paused'
  | 'gameover';

export type ActionState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'dash'
  | 'block'
  | 'counter'
  | 'steal'
  | 'light1'
  | 'light2'
  | 'light3'
  | 'heavy'
  | 'special'
  | 'domain'
  | 'world_cut'
  | 'hurt'
  | 'ko'
  | 'victory';

export type PhenomenonKind =
  | 'melee'
  | 'slash'
  | 'purple'
  | 'blue'
  | 'red'
  | 'fire'
  | 'black_flash'
  | 'shadow'
  | 'domain'
  | 'void';

export type TenShadowName =
  | 'Divine Dog'
  | 'Nue'
  | 'Toad'
  | 'Max Elephant'
  | 'Rabbit Escape'
  | 'Piercing Ox';

export interface FighterSpec {
  id: FighterId;
  name: string;
  japaneseName: string;
  epithet: string;
  portraitUrl: string;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  domainName: string;
  domainKanji: string;
  domainCounterName: string;
  domainCounterCost: number;
  moveLight: string;
  moveHeavy: string;
  moveSpecial: string;
  moveAlt?: string;
  maxHp: number;
  moveSpeed: number;
  jumpForce: number;
  ownerOnly: boolean;
  immortal: boolean;
  infiniteCe: boolean;
  superArmor: boolean;
  specialCost: number;
  domainCost: number;
  domainTier: 1 | 2 | 3;
  domainAmpEfficiency: number; // 0..1 how strongly Domain Amplification pierces Gojo's Infinity
  domainAmpDuration: number;
  domainAmpCooldown: number;
  domainAmpCost: number;
  ceRegenPerSec: number;
}

export interface HudFighterSnapshot {
  id: FighterId;
  name: string;
  hp: number;
  maxHp: number;
  ce: number;
  maxCe: number;
  roundsWon: number;
  comboCount: number;
  immortal: boolean;
  domainReady: boolean;
  blocking: boolean;
  domainActive: boolean;
  counterActive: boolean;
  counterName: string;
  counterTimer: number;
  domainAmpActive: boolean;
  domainAmpTimer: number;
  domainAmpCooldown: number;
  domainAmpEfficiency: number;
  infinityActive: boolean;
  infinityDisabledTimer: number;
  redCooldown: number;
  mahoragaActive: boolean;
  mahoragaDestroyed: boolean;
  mahoragaHp: number;
  mahoragaMaxHp: number;
  mahoragaAdaptations: string[];
  agitoActive: boolean;
  agitoDestroyed: boolean;
  agitoHp: number;
  agitoMaxHp: number;
  rikaActive: boolean;
  rikaDestroyed: boolean;
  rikaHp: number;
  rikaMaxHp: number;
  potentialPct: number;
  surpassedGojo: boolean;
  blackFlashCount: number;
  zoneTimer: number;
  rctSurgeTimer: number;
  activeShadow: TenShadowName | null;
  stolenTechnique: string | null;
  stolenReady: boolean;
  stolenCooldown: number;
  worldCutReady: boolean;
  worldCutUsed: boolean;
  unlimitedPurpleReady: boolean;
  unlimitedPurpleUsed: boolean;
  unlimitedPurpleCharging: boolean;
  fugaReady: boolean;
  shadowHideActive: boolean;
  shadowHideTimer: number;
  shadowCooldown: number;
  rabbitCooldown: number;
  telekinesisCooldown: number;
  telekinesisActive: boolean;
}

export interface SquadEnemyHud {
  id: FighterId;
  name: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  primaryColor: string;
}

export interface HudSnapshot {
  mode: GameMode;
  phase: 'intro' | 'fighting' | 'domain_cutin' | 'domain_collapse' | 'round_over' | 'match_over';
  round: number;
  timerSec: number;
  announcement: string;
  announcementSub: string;
  p1: HudFighterSnapshot;
  p2: HudFighterSnapshot;
  squadEnemies: SquadEnemyHud[];
  activeDomainOwner: 'p1' | 'p2' | 'clash' | null;
  activeDomainName: string;
  winnerSide: 'p1' | 'p2' | 'draw' | null;
  matchDurationSec: number;
  domainsCast: number;
}

export interface MahoragaState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  wheelAngle: number;
  wheelSpinVel: number;
  attackTimer: number;
  attackCooldown: number;
  comboStep: number;
  state: 'summon' | 'idle' | 'rush' | 'slash' | 'punch' | 'kick' | 'adapt' | 'hurt';
  hitConfirmed: boolean;
  hitFlashTimer: number;
  adaptations: Partial<Record<PhenomenonKind, number>>; // 0..3 stages (3 = full immunity)
  adaptationHits: Partial<Record<PhenomenonKind, number>>; // cumulative hits/spins
  lastAdaptedLabel: string;
  adaptBannerTimer: number;
  summonTimer: number;
}

export interface AgitoState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  attackTimer: number;
  attackCooldown: number;
  comboStep: number;
  state: 'summon' | 'idle' | 'rush' | 'claw' | 'lightning' | 'elephant' | 'ox' | 'toad' | 'rabbit' | 'hurt';
  hitConfirmed: boolean;
  hitFlashTimer: number;
  healTickTimer: number;
  summonTimer: number;
}

export interface RikaState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  attackTimer: number;
  attackCooldown: number;
  comboStep: number;
  state: 'summon' | 'idle' | 'rush' | 'claw' | 'slam' | 'beam' | 'bite' | 'hurt';
  hitConfirmed: boolean;
  hitFlashTimer: number;
  summonTimer: number;
}

export interface UnlimitedPurpleState {
  owner: 'p1' | 'p2';
  originX: number;
  originY: number;
  timer: number;
  duration: number;
  chargeDuration: number;
  detonated: boolean;
  debris: Array<{ x: number; y: number; vx: number; vy: number; size: number; color: string }>;
}

export interface StolenTechniqueState {
  sourceFighter: FighterId;
  name: string;
  kind:
    | 'purple'
    | 'black_flash'
    | 'elephant'
    | 'nue'
    | 'adapt_surge'
    | 'ratio'
    | 'spear'
    | 'meteor'
    | 'pure_love'
    | 'light_lance'
    | 'perfect_sphere'
    | 'uzumaki'
    | 'lightning_bolt'
    | 'shutter_doors'
    | 'dismantle';
  color: string;
  cooldown: number;
  maxCooldown: number;
}

export type H2hVariant = 'neutral' | 'step' | 'sweep' | 'air';

export interface FighterEntity {
  side: 'p1' | 'p2';
  id: FighterId;
  spec: FighterSpec;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  hp: number;
  ce: number;
  state: ActionState;
  attackVariant: H2hVariant;
  stateTimer: number;
  stateDuration: number;
  hitConfirmed: boolean;
  hitFlashTimer: number;
  invulnTimer: number;
  dashCooldown: number;
  counterTimer: number;
  counterCooldown: number;
  domainAmpTimer: number;
  domainAmpCooldown: number;
  infinityFlashTimer: number;
  infinityDisabledTimer: number;
  redCooldown: number;
  comboCount: number;
  comboTimer: number;
  comboBuffer: 'light' | 'heavy' | 'special' | 'domain' | 'dash' | 'counter' | 'amp' | 'steal' | 'red' | 'summon' | 'summon_agito' | 'summon_rika' | 'world_cut' | 'unlimited_purple' | 'shadow_step' | 'rabbit_escape' | 'telekinesis' | null;
  comboBufferTimer: number;
  coyoteTimer: number;
  squashX: number;
  squashY: number;
  roundsWon: number;
  animTime: number;
  rctSparkTimer: number;
  shrugTextTimer: number;
  shrugLabel: string;
  shadowIndex: number;
  mahoraga: MahoragaState | null;
  mahoragaDestroyed: boolean;
  agito: AgitoState | null;
  agitoDestroyed: boolean;
  rika: RikaState | null;
  rikaDestroyed: boolean;
  potentialStacks: number;
  blackFlashCount: number;
  zoneTimer: number;
  rctSurgeTimer: number;
  stolen: StolenTechniqueState | null;
  worldCutUsed: boolean;
  unlimitedPurpleUsed: boolean;
  shadowHideTimer: number;
  shadowCooldown: number;
  rabbitCooldown: number;
  rabbitDistractTimer: number;
  telekinesisCooldown: number;
  dismantleCooldown: number;
  afterimages: Array<{ x: number; y: number; facing: 1 | -1; alpha: number; color: string }>;
}

export interface Projectile {
  id: number;
  owner: 'p1' | 'p2';
  fighterId: FighterId;
  kind:
    | 'blue'
    | 'red'
    | 'purple'
    | 'stolen_purple'
    | 'dismantle'
    | 'cleave_grid'
    | 'fuga'
    | 'nue'
    | 'shadow_wave'
    | 'elephant_jet'
    | 'rabbit_swarm'
    | 'ox_charge'
    | 'toad_tongue'
    | 'divergent_burst'
    | 'mahoraga_slash'
    | 'pure_love'
    | 'ratio_cut'
    | 'spear_slash'
    | 'meteor'
    | 'light_lance'
    | 'dabura_nova'
    | 'perfect_sphere'
    | 'metal_spear'
    | 'gravity_crush'
    | 'uzumaki'
    | 'lightning_bolt'
    | 'amber_beam'
    | 'shutter_doors'
    | 'pachinko_ball';
  phenomenon: PhenomenonKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  width: number;
  height: number;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  life: number;
  maxLife: number;
  hitTargets: Set<string>;
  color: string;
  secondaryColor: string;
  angle: number;
  pullStrength?: number;
  bypassInfinity?: boolean;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  length: number;
  thickness: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'ring' | 'ink' | 'ember' | 'shard' | 'lightning';
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface DomainState {
  owner: 'p1' | 'p2' | 'clash';
  fighterId: FighterId;
  timer: number;
  duration: number;
  tickCooldown: number;
  cutinTimer: number;
  sureHitResolved: boolean;
}

export interface StealBeamEffect {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface DomainCollapseState {
  loserSide: 'p1' | 'p2';
  loserFighterId: FighterId;
  winnerSide: 'p1' | 'p2';
  winnerFighterId: FighterId;
  loserDomainName: string;
  winnerDomainName: string;
  originX: number;
  originY: number;
  timer: number;
  duration: number;
  cracks: Array<{ x1: number; y1: number; x2: number; y2: number; width: number }>;
}

export interface WorldCutState {
  owner: 'p1' | 'p2';
  targetSide: 'p1' | 'p2';
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  angle: number;
  timer: number;
  duration: number;
  severed: boolean;
  shards: Array<{ x: number; y: number; vx: number; vy: number; size: number; rot: number; color: string }>;
}

export interface FugaApocalypseState {
  owner: 'p1' | 'p2';
  originX: number;
  originY: number;
  blastX: number;
  blastY: number;
  timer: number;
  duration: number;
  detonated: boolean;
  firePillars: Array<{ x: number; height: number; width: number; phase: number; speed: number }>;
  debris: Array<{ x: number; y: number; vx: number; vy: number; size: number; color: string }>;
}

export interface RabbitEntity {
  owner: 'p1' | 'p2';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  hopPhase: number;
  facing: 1 | -1;
  tint: 'white' | 'ink' | 'crimson';
  hitCooldown: number;
}

export interface TelekinesisState {
  owner: 'p1' | 'p2';
  targetSide: 'p1' | 'p2';
  timer: number;
  duration: number;
  slamDir: 1 | -1;
  holdHeight: number;
  slammed: boolean;
}
