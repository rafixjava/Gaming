import { ARENA_BG_URL, FIGHTERS } from './characters';
import type {
  AgitoState,
  DomainCollapseState,
  DomainState,
  FighterEntity,
  FloatingCallout,
  FugaApocalypseState,
  MahoragaState,
  Particle,
  Projectile,
  RabbitEntity,
  RikaState,
  SlashEffect,
  StealBeamEffect,
  TelekinesisState,
  UnlimitedPurpleState,
  WorldCutState,
} from './types';

export interface RenderContextState {
  stageWidth: number;
  stageHeight: number;
  groundY: number;
  time: number;
  cameraX: number;
  cameraY: number;
  cameraZoom: number;
  shakeX: number;
  shakeY: number;
  blackFlashTimer: number;
  hitstopFlashTimer: number;
  voidKoFlashTimer: number;
  p1: FighterEntity;
  p2: FighterEntity;
  extraEnemies: FighterEntity[];
  projectiles: Projectile[];
  slashes: SlashEffect[];
  stealBeams: StealBeamEffect[];
  particles: Particle[];
  callouts: FloatingCallout[];
  domain: DomainState | null;
  domainCollapse: DomainCollapseState | null;
  worldCut: WorldCutState | null;
  fugaApocalypse: FugaApocalypseState | null;
  unlimitedPurple: UnlimitedPurpleState | null;
  arenaInfernoTimer: number;
  rabbits: RabbitEntity[];
  telekinesis: TelekinesisState | null;
}

export class ArenaRenderer {
  private bgImage: HTMLImageElement | null = null;
  private bgLoaded = false;
  private portraitImages: Record<string, HTMLImageElement> = {};
  private rainDrops: Array<{ x: number; y: number; len: number; speed: number; alpha: number }> = [];

  constructor() {
    this.loadAssets();
    for (let i = 0; i < 65; i++) {
      this.rainDrops.push({
        x: Math.random() * 1400,
        y: Math.random() * 800,
        len: 14 + Math.random() * 20,
        speed: 480 + Math.random() * 340,
        alpha: 0.08 + Math.random() * 0.16,
      });
    }
  }

  private loadAssets(): void {
    if (typeof Image === 'undefined') return;
    const bg = new Image();
    bg.crossOrigin = 'anonymous';
    bg.onload = () => {
      this.bgLoaded = true;
    };
    bg.src = ARENA_BG_URL;
    this.bgImage = bg;

    Object.values(FIGHTERS).forEach((f) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = f.portraitUrl;
      this.portraitImages[f.id] = img;
    });
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderContextState): void {
    ctx.save();

    const scaleX = width / state.stageWidth;
    const scaleY = height / state.stageHeight;
    const baseScale = Math.max(scaleX, scaleY);
    const offsetX = (width - state.stageWidth * baseScale) * 0.5;
    const offsetY = (height - state.stageHeight * baseScale) * 0.5;

    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, width, height);

    ctx.translate(offsetX, offsetY);
    ctx.scale(baseScale, baseScale);

    ctx.save();
    ctx.translate(state.stageWidth * 0.5 + state.shakeX, state.stageHeight * 0.55 + state.shakeY);
    ctx.scale(state.cameraZoom, state.cameraZoom);
    ctx.translate(-state.cameraX, -state.cameraY);

    // 1. Background stage or active Domain Expansion environment
    this.drawStage(ctx, state);

    // 2. Domain floor aura / reflections
    this.drawGroundAtmosphere(ctx, state);

    // 2.5. Entire fighting arena engulfed in roaring flames after Sukuna's Divine Flame!
    if (state.arenaInfernoTimer > 0) {
      this.drawArenaInferno(ctx, state);
    }

    // 3. Summoned Mahoraga, Merged Beast Agito & Queen of Curses Rika Shikigami
    if (state.p1.mahoraga?.active) {
      this.drawMahoraga(ctx, state.p1.mahoraga, state.groundY, state.time);
    }
    if (state.p1.agito?.active) {
      this.drawAgito(ctx, state.p1.agito, state.groundY, state.time);
    }
    if (state.p1.rika?.active) {
      this.drawRika(ctx, state.p1.rika, state.groundY, state.time);
    }
    if (state.p2.mahoraga?.active) {
      this.drawMahoraga(ctx, state.p2.mahoraga, state.groundY, state.time);
    }
    if (state.p2.agito?.active) {
      this.drawAgito(ctx, state.p2.agito, state.groundY, state.time);
    }
    if (state.p2.rika?.active) {
      this.drawRika(ctx, state.p2.rika, state.groundY, state.time);
    }
    for (const extra of state.extraEnemies) {
      if (extra.mahoraga?.active) {
        this.drawMahoraga(ctx, extra.mahoraga, state.groundY, state.time);
      }
      if (extra.agito?.active) {
        this.drawAgito(ctx, extra.agito, state.groundY, state.time);
      }
      if (extra.rika?.active) {
        this.drawRika(ctx, extra.rika, state.groundY, state.time);
      }
    }

    // 4. Fighters (KO'd squad members rendered first in the back, active attackers on top)
    const domainClashActive = state.domain?.owner === 'clash';
    const allFighters: FighterEntity[] = [state.p1, state.p2, ...state.extraEnemies];
    const attackingStates = new Set(['light1', 'light2', 'light3', 'heavy', 'special', 'domain', 'world_cut']);
    allFighters.sort((a, b) => {
      const aDead = a.hp <= 0 ? 0 : 1;
      const bDead = b.hp <= 0 ? 0 : 1;
      if (aDead !== bDead) return aDead - bDead;
      const aAtk = attackingStates.has(a.state) ? 1 : 0;
      const bAtk = attackingStates.has(b.state) ? 1 : 0;
      if (aAtk !== bAtk) return aAtk - bAtk;
      return a.side === 'p1' ? 1 : b.side === 'p1' ? -1 : 0;
    });
    for (const f of allFighters) {
      this.drawFighter(ctx, f, state.groundY, state.time, domainClashActive);
    }

    // 4.5. Sukuna's Rabbit Escape swarm & Gojo's Limitless Telekinesis tether/rings
    if (state.rabbits.length > 0) {
      this.drawRabbits(ctx, state.rabbits, state.groundY, state.time);
    }
    if (state.telekinesis) {
      this.drawTelekinesisOverlay(ctx, state);
    }

    // 5. Projectiles & Cursed Techniques
    this.drawProjectiles(ctx, state.projectiles, state.time);

    // 6. Razor Slashes & Technique Steal Siphon Beams
    this.drawSlashes(ctx, state.slashes);
    this.drawStealBeams(ctx, state.stealBeams, state.time);

    // 7. Particles
    this.drawParticles(ctx, state.particles);

    // 8. Ambient rain
    if (!state.domain || state.domain.fighterId !== 'gojo') {
      this.drawRain(ctx, state.stageWidth, state.stageHeight, state.time, state.domain?.fighterId === 'sukuna');
    }

    // 9. Callouts
    this.drawCallouts(ctx, state.callouts);

    ctx.restore();

    // 10. Unlimited Void Instant KO cosmic flash
    if (state.voidKoFlashTimer > 0) {
      const a = Math.min(1, state.voidKoFlashTimer / 0.55);
      ctx.fillStyle = `rgba(224, 242, 254, ${a * 0.72})`;
      ctx.fillRect(0, 0, state.stageWidth, state.stageHeight);
    } else if (state.blackFlashTimer > 0) {
      const a = Math.min(1, state.blackFlashTimer / 0.14);
      ctx.fillStyle = state.blackFlashTimer > 0.08 ? `rgba(10, 0, 4, ${a * 0.85})` : `rgba(220, 38, 38, ${a * 0.55})`;
      ctx.fillRect(0, 0, state.stageWidth, state.stageHeight);
      ctx.strokeStyle = '#ff1f40';
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        const cx = (state.p1.x + state.p2.x) * 0.5;
        const cy = state.groundY - 90;
        const ang = (i / 6) * Math.PI * 2 + state.time * 12;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang + 0.15) * 180, cy + Math.sin(ang + 0.15) * 180);
        ctx.lineTo(cx + Math.cos(ang - 0.1) * 420, cy + Math.sin(ang - 0.1) * 420);
        ctx.stroke();
      }
    } else if (state.hitstopFlashTimer > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.22, state.hitstopFlashTimer * 2.5)})`;
      ctx.fillRect(0, 0, state.stageWidth, state.stageHeight);
    }

    // 10.5. Suspenseful Domain Collapse shatter web + danger vignette
    if (state.domainCollapse) {
      this.drawDomainCollapseOverlay(ctx, state.stageWidth, state.stageHeight, state.domainCollapse, state.time);
    }

    // 11. Domain Expansion Cut-in Banner
    if (state.domain && state.domain.cutinTimer > 0) {
      this.drawDomainCutin(ctx, state.stageWidth, state.stageHeight, state.domain);
    }

    // 11.5. Sukuna's 5D World Cutting Slash — reality-tearing overlay!
    if (state.worldCut) {
      this.drawWorldCutOverlay(ctx, state.stageWidth, state.stageHeight, state.worldCut, state.time, state);
    }

    // 11.6. Sukuna's End-of-the-World Divine Flame: Fuga thermobaric detonation!
    if (state.fugaApocalypse) {
      this.drawFugaApocalypseOverlay(ctx, state.stageWidth, state.stageHeight, state.fugaApocalypse, state.time, state.groundY);
    }

    // 11.7. Gojo's Unlimited Hollow Purple — interruptible Red + Blue nuclear self-blast!
    if (state.unlimitedPurple) {
      this.drawUnlimitedPurpleOverlay(ctx, state.stageWidth, state.stageHeight, state.unlimitedPurple, state.time, state.groundY);
    }

    // 12. Subtle Shadow Fight cinematic framing vignette (focuses contrast on silhouetted combatants)
    const vig = ctx.createRadialGradient(
      state.stageWidth * 0.5,
      state.stageHeight * 0.5,
      state.stageWidth * 0.34,
      state.stageWidth * 0.5,
      state.stageHeight * 0.5,
      state.stageWidth * 0.72,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(2, 4, 9, 0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, state.stageWidth, state.stageHeight);

    ctx.restore();
  }

  private drawStage(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const w = state.stageWidth;
    const h = state.stageHeight;
    const parallaxX = (state.cameraX - w * 0.5) * -0.15;

    if (this.bgLoaded && this.bgImage) {
      ctx.drawImage(this.bgImage, -120 + parallaxX, -60, w + 240, h + 120);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0c1220');
      grad.addColorStop(0.75, '#19141d');
      grad.addColorStop(1, '#090b10');
      ctx.fillStyle = grad;
      ctx.fillRect(-140, -80, w + 280, h + 160);
    }

    ctx.fillStyle = 'rgba(6, 9, 15, 0.46)';
    ctx.fillRect(-160, -80, w + 320, h + 160);

    // Shadow Fight-style volumetric mist backlight behind the combatants so silhouettes cut sharply!
    if (!state.domain) {
      const midX = (state.p1.x + state.p2.x) * 0.5;
      const rimGlow = ctx.createRadialGradient(midX, state.groundY - 170, 30, midX, state.groundY - 140, 560);
      rimGlow.addColorStop(0, 'rgba(226, 232, 240, 0.24)');
      rimGlow.addColorStop(0.45, 'rgba(148, 163, 184, 0.11)');
      rimGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = rimGlow;
      ctx.fillRect(-180, -80, w + 360, state.groundY + 110);

      // Low horizon ground fog band
      const fogGrad = ctx.createLinearGradient(0, state.groundY - 175, 0, state.groundY);
      fogGrad.addColorStop(0, 'rgba(148, 163, 184, 0)');
      fogGrad.addColorStop(0.72, 'rgba(203, 213, 225, 0.11)');
      fogGrad.addColorStop(1, 'rgba(241, 245, 249, 0.20)');
      ctx.fillStyle = fogGrad;
      ctx.fillRect(-180, state.groundY - 175, w + 360, 175);
    }

    if (state.domain) {
      this.drawDomainEnvironment(ctx, state, w, h);
    }

    const floorGrad = ctx.createLinearGradient(0, state.groundY, 0, h + 100);
    floorGrad.addColorStop(0, 'rgba(14, 19, 28, 0.74)');
    floorGrad.addColorStop(0.18, 'rgba(6, 9, 14, 0.92)');
    floorGrad.addColorStop(1, 'rgba(2, 3, 6, 0.99)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(-180, state.groundY, w + 360, h + 180 - state.groundY);

    ctx.strokeStyle =
      state.domain?.fighterId === 'sukuna'
        ? 'rgba(239, 68, 68, 0.62)'
        : state.domain?.fighterId === 'gojo'
        ? 'rgba(125, 211, 252, 0.75)'
        : state.domain?.fighterId === 'dabura'
        ? 'rgba(253, 224, 71, 0.72)'
        : state.domain?.fighterId === 'megumi'
        ? 'rgba(52, 211, 153, 0.56)'
        : 'rgba(226, 232, 240, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-180, state.groundY);
    ctx.lineTo(w + 180, state.groundY);
    ctx.stroke();
  }

  private drawDomainEnvironment(ctx: CanvasRenderingContext2D, state: RenderContextState, w: number, h: number): void {
    const domain = state.domain!;
    const t = state.time;

    if (domain.owner === 'clash') {
      const leftGrad = ctx.createLinearGradient(0, 0, w * 0.5, 0);
      leftGrad.addColorStop(0, 'rgba(12, 74, 110, 0.78)');
      leftGrad.addColorStop(1, 'rgba(255, 255, 255, 0.15)');
      ctx.fillStyle = leftGrad;
      ctx.fillRect(-160, -80, w * 0.5 + 160, h + 160);
      const rightGrad = ctx.createLinearGradient(w * 0.5, 0, w, 0);
      rightGrad.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
      rightGrad.addColorStop(1, 'rgba(127, 29, 29, 0.85)');
      ctx.fillStyle = rightGrad;
      ctx.fillRect(w * 0.5, -80, w * 0.5 + 160, h + 160);
      return;
    }

    if (domain.fighterId === 'sukuna') {
      const grad = ctx.createLinearGradient(0, -60, 0, state.groundY);
      grad.addColorStop(0, 'rgba(35, 3, 6, 0.9)');
      grad.addColorStop(0.55, 'rgba(120, 12, 18, 0.8)');
      grad.addColorStop(1, 'rgba(24, 4, 8, 0.88)');
      ctx.fillStyle = grad;
      ctx.fillRect(-160, -80, w + 320, h + 160);

      const cx = w * 0.5;
      const by = state.groundY;
      ctx.save();
      ctx.translate(cx, by);
      ctx.fillStyle = '#0d0204';
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.6)';
      ctx.lineWidth = 2;

      ctx.fillRect(-200, -34, 400, 34);
      for (const px of [-130, -58, 58, 130]) {
        ctx.fillRect(px - 10, -160, 20, 126);
      }
      ctx.beginPath();
      ctx.arc(0, -78, 42, Math.PI, 0);
      ctx.lineTo(42, -34);
      ctx.lineTo(-42, -34);
      ctx.closePath();
      ctx.fillStyle = '#7f1d1d';
      ctx.fill();

      ctx.fillStyle = '#0d0204';
      ctx.beginPath();
      ctx.moveTo(-245, -148);
      ctx.quadraticCurveTo(-130, -182, 0, -210);
      ctx.quadraticCurveTo(130, -182, 245, -148);
      ctx.lineTo(185, -135);
      ctx.lineTo(-185, -135);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-195, -245);
      ctx.quadraticCurveTo(-90, -290, 0, -330);
      ctx.quadraticCurveTo(90, -290, 195, -245);
      ctx.lineTo(145, -230);
      ctx.lineTo(-145, -230);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.globalCompositeOperation = 'screen';
      const halo = ctx.createRadialGradient(0, -200, 40, 0, -200, 290);
      halo.addColorStop(0, 'rgba(220, 38, 38, 0.58)');
      halo.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, -200, 290, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = `rgba(185, 28, 28, ${0.15 + Math.sin(t * 7) * 0.05})`;
      ctx.fillRect(-160, state.groundY, w + 320, 120);
      return;
    }

    if (domain.fighterId === 'gojo') {
      const grad = ctx.createRadialGradient(w * 0.5, state.groundY - 220, 40, w * 0.5, state.groundY - 220, 820);
      grad.addColorStop(0, 'rgba(224, 242, 254, 0.94)');
      grad.addColorStop(0.16, 'rgba(14, 165, 233, 0.86)');
      grad.addColorStop(0.45, 'rgba(12, 18, 42, 0.95)');
      grad.addColorStop(1, 'rgba(2, 4, 10, 0.98)');
      ctx.fillStyle = grad;
      ctx.fillRect(-160, -80, w + 320, h + 160);

      ctx.save();
      ctx.translate(w * 0.5, state.groundY - 210);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 128 + Math.sin(t * 6) * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#03050a';
      ctx.beginPath();
      ctx.arc(0, 0, 118, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 28; i++) {
        const ang = t * 1.6 + (i / 28) * Math.PI * 2;
        const r = 165 + (i % 5) * 48;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(125, 211, 252, 0.58)' : 'rgba(240, 249, 255, 0.36)';
        ctx.lineWidth = 1.5 + (i % 3);
        ctx.beginPath();
        ctx.arc(0, 0, r, ang, ang + 0.35);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (domain.fighterId === 'yuji') {
      const grad = ctx.createLinearGradient(0, -60, 0, state.groundY);
      grad.addColorStop(0, 'rgba(24, 5, 10, 0.9)');
      grad.addColorStop(0.55, 'rgba(159, 18, 57, 0.72)');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0.35)');
      ctx.fillStyle = grad;
      ctx.fillRect(-160, -80, w + 320, h + 160);

      ctx.strokeStyle = `rgba(251, 191, 36, ${0.25 + Math.sin(t * 9) * 0.1})`;
      ctx.lineWidth = 3;
      for (let i = 0; i < 7; i++) {
        const rx = w * 0.5 + (i - 3) * 145;
        ctx.beginPath();
        ctx.moveTo(rx, state.groundY);
        ctx.lineTo(rx + Math.sin(t * 14 + i) * 18, state.groundY - 400);
        ctx.stroke();
      }
      return;
    }

    if (domain.fighterId === 'modulo_yuji') {
      const grad = ctx.createLinearGradient(0, -80, 0, state.groundY);
      grad.addColorStop(0, 'rgba(10, 2, 6, 0.96)');
      grad.addColorStop(0.45, 'rgba(127, 29, 29, 0.78)');
      grad.addColorStop(0.85, 'rgba(185, 28, 28, 0.42)');
      grad.addColorStop(1, 'rgba(9, 9, 11, 0.95)');
      ctx.fillStyle = grad;
      ctx.fillRect(-160, -80, w + 320, h + 160);

      // Crimson eclipse moon hanging overhead
      const mx = w * 0.5;
      const my = 185;
      const moonGlow = ctx.createRadialGradient(mx, my, 48, mx, my, 210);
      moonGlow.addColorStop(0, 'rgba(225, 29, 72, 0.7)');
      moonGlow.addColorStop(0.55, 'rgba(220, 38, 38, 0.25)');
      moonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(mx, my, 210, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(mx, my, 76, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Fractured dark torii silhouettes
      ctx.fillStyle = 'rgba(9, 9, 11, 0.85)';
      ctx.fillRect(mx - 220, state.groundY - 260, 22, 260);
      ctx.fillRect(mx + 198, state.groundY - 260, 22, 260);
      ctx.fillRect(mx - 265, state.groundY - 252, 530, 18);
      ctx.fillRect(mx - 240, state.groundY - 216, 480, 12);

      // Glowing crimson & gold soul-cutting threads slicing across the sky
      for (let i = 0; i < 10; i++) {
        const yOff = 120 + i * 48 + Math.sin(t * 7 + i * 1.1) * 14;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(253, 224, 71, 0.42)' : 'rgba(244, 63, 94, 0.5)';
        ctx.lineWidth = i % 2 === 0 ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(-120, yOff);
        ctx.lineTo(w + 120, yOff + Math.cos(t * 5 + i) * 32);
        ctx.stroke();
      }
      return;
    }

    if (domain.fighterId === 'megumi') {
      const grad = ctx.createLinearGradient(0, -60, 0, state.groundY);
      grad.addColorStop(0, 'rgba(2, 6, 12, 0.92)');
      grad.addColorStop(0.65, 'rgba(6, 44, 38, 0.82)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.96)');
      ctx.fillStyle = grad;
      ctx.fillRect(-160, -80, w + 320, h + 160);

      ctx.fillStyle = '#030406';
      for (let i = 0; i < 9; i++) {
        const px = 90 + i * 135;
        const height = 160 + Math.sin(t * 3 + i * 1.4) * 28;
        ctx.beginPath();
        ctx.moveTo(px - 24, state.groundY);
        ctx.quadraticCurveTo(px - 10, state.groundY - height, px + 8, state.groundY - height - 20);
        ctx.quadraticCurveTo(px + 20, state.groundY - height * 0.6, px + 26, state.groundY);
        ctx.closePath();
        ctx.fill();
      }
      return;
    }

    if (domain.fighterId === 'yuta') {
      const grad = ctx.createLinearGradient(0, -60, 0, state.groundY);
      grad.addColorStop(0, 'rgba(30, 18, 60, 0.9)');
      grad.addColorStop(0.6, 'rgba(109, 40, 217, 0.6)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
      ctx.fillStyle = grad;
      ctx.fillRect(-160, -80, w + 320, h + 160);
      // Planted katanas field silhouette
      ctx.strokeStyle = 'rgba(237, 233, 254, 0.45)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        const kx = 80 + i * 105;
        ctx.beginPath();
        ctx.moveTo(kx, state.groundY);
        ctx.lineTo(kx + (i % 2 === 0 ? 12 : -12), state.groundY - 110 - (i % 3) * 25);
        ctx.stroke();
      }
      return;
    }

    if (domain.fighterId === 'jogo') {
      const grad = ctx.createLinearGradient(0, -60, 0, state.groundY);
      grad.addColorStop(0, 'rgba(67, 20, 7, 0.92)');
      grad.addColorStop(0.6, 'rgba(194, 65, 12, 0.78)');
      grad.addColorStop(1, 'rgba(251, 146, 60, 0.45)');
      ctx.fillStyle = grad;
      ctx.fillRect(-160, -80, w + 320, h + 160);
      return;
    }

    if (domain.fighterId === 'dabura') {
      // Menacing Reverse Crossing: pitch-obsidian abyss split by blazing golden-white horizon light beams & falling photon blades
      const grad = ctx.createLinearGradient(0, -80, 0, state.groundY);
      grad.addColorStop(0, 'rgba(6, 5, 10, 0.97)');
      grad.addColorStop(0.5, 'rgba(24, 16, 4, 0.92)');
      grad.addColorStop(0.84, 'rgba(180, 83, 9, 0.65)');
      grad.addColorStop(1, 'rgba(254, 249, 195, 0.34)');
      ctx.fillStyle = grad;
      ctx.fillRect(-160, -80, w + 320, h + 160);

      // Pulsing dark-gold eclipse singularity in the sky
      const ex = w * 0.5;
      const ey = state.groundY * 0.38;
      const pulse = 1 + Math.sin(t * 7) * 0.06;
      const corona = ctx.createRadialGradient(ex, ey, 46, ex, ey, 290 * pulse);
      corona.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
      corona.addColorStop(0.28, 'rgba(245, 158, 11, 0.52)');
      corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(ex, ey, 290 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#050507';
      ctx.beginPath();
      ctx.arc(ex, ey, 74 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Blazing horizontal horizon light beams splitting reality
      ctx.fillStyle = 'rgba(254, 249, 195, 0.65)';
      ctx.fillRect(-160, ey - 2, w + 320, 4);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.fillRect(-160, ey - 16, w + 320, 32);

      // Diagonal slicing photon blades streaking across the abyss
      ctx.save();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 10; i++) {
        const bx = ((i * 190 + t * 420) % (w + 380)) - 190;
        const by = ((i * 97 + t * 240) % (state.groundY + 120)) - 60;
        ctx.beginPath();
        ctx.moveTo(bx - 120, by + 65);
        ctx.lineTo(bx + 120, by - 65);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (domain.fighterId === 'nanami' || domain.fighterId === 'toji') {
      const col = domain.fighterId === 'nanami' ? 'rgba(113, 63, 18, 0.72)' : 'rgba(15, 23, 42, 0.85)';
      ctx.fillStyle = col;
      ctx.fillRect(-160, -80, w + 320, h + 160);
    }
  }

  private drawGroundAtmosphere(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const midX = (state.p1.x + state.p2.x) * 0.5;
    for (const f of [state.p1, state.p2, ...state.extraEnemies]) {
      const distFromGround = Math.max(0, state.groundY - f.y);
      const shadowScale = Math.max(0.32, 1 - distFromGround / 420);
      const castDir = f.x >= midX ? 1 : -1;
      ctx.save();
      ctx.translate(f.x, state.groundY + 3);

      // Subtle glossy wet-temple silhouette reflection below each warrior (Shadow Fight vibe!)
      if (distFromGround < 130) {
        ctx.save();
        ctx.globalAlpha = 0.16 * (1 - distFromGround / 130);
        ctx.translate(0, distFromGround * 0.18 + 8);
        ctx.scale(f.facing, -0.44);
        const reflGrad = ctx.createLinearGradient(0, -145, 0, 0);
        reflGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        reflGrad.addColorStop(0.6, f.spec.primaryColor);
        reflGrad.addColorStop(1, '#020408');
        ctx.fillStyle = reflGrad;
        ctx.beginPath();
        ctx.ellipse(0, -68, 22, 68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.scale(shadowScale, shadowScale);

      const refGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 74);
      refGrad.addColorStop(0, f.spec.glowColor);
      refGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = refGrad;
      ctx.beginPath();
      ctx.ellipse(0, 2, 74, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Long directional cast shadow away from center backlight
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.ellipse(castDir * 24, 4, 62, 8.5, castDir * 0.04, 0, Math.PI * 2);
      ctx.fill();

      // Tight grounded contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 38, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Draws a tapered, shaded muscular limb segment with smooth round joint caps
   * and optional rim lighting for 3D Shadow Fight-style silhouette volume.
   */
  private drawLimbSegment(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    r1: number,
    r2: number,
    baseColor: string,
    shadeColor: string,
    rimColor?: string,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    const grad = ctx.createLinearGradient(
      (x1 + x2) * 0.5 + nx * Math.max(r1, r2),
      (y1 + y2) * 0.5 + ny * Math.max(r1, r2),
      (x1 + x2) * 0.5 - nx * Math.max(r1, r2),
      (y1 + y2) * 0.5 - ny * Math.max(r1, r2),
    );
    grad.addColorStop(0, rimColor ? this.blendHint(baseColor, rimColor, 0.25) : baseColor);
    grad.addColorStop(0.52, baseColor);
    grad.addColorStop(1, shadeColor);

    ctx.fillStyle = grad;
    ctx.beginPath();
    const ang = Math.atan2(dy, dx);
    ctx.arc(x1, y1, r1, ang + Math.PI * 0.5, ang - Math.PI * 0.5, false);
    ctx.arc(x2, y2, r2, ang - Math.PI * 0.5, ang + Math.PI * 0.5, false);
    ctx.closePath();
    ctx.fill();

    // Crisp Shadow Fight ink silhouette contour so limbs pop razor-sharply against mist & effects
    ctx.save();
    ctx.strokeStyle = 'rgba(2, 4, 9, 0.72)';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.restore();

    if (rimColor) {
      ctx.save();
      ctx.strokeStyle = rimColor;
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1 + nx * (r1 * 0.88), y1 + ny * (r1 * 0.88));
      ctx.lineTo(x2 + nx * (r2 * 0.88), y2 + ny * (r2 * 0.88));
      ctx.stroke();
      ctx.restore();
    }
  }

  private blendHint(hexA: string, hexB: string, t: number): string {
    if (!hexA.startsWith('#') || !hexB.startsWith('#') || hexA.length !== 7 || hexB.length !== 7) {
      return hexA;
    }
    const aR = parseInt(hexA.slice(1, 3), 16);
    const aG = parseInt(hexA.slice(3, 5), 16);
    const aB = parseInt(hexA.slice(5, 7), 16);
    const bR = parseInt(hexB.slice(1, 3), 16);
    const bG = parseInt(hexB.slice(3, 5), 16);
    const bB = parseInt(hexB.slice(5, 7), 16);
    const r = Math.round(aR + (bR - aR) * t);
    const g = Math.round(aG + (bG - aG) * t);
    const b = Math.round(aB + (bB - aB) * t);
    return `rgb(${r},${g},${b})`;
  }

  /**
   * Draws a razor-sharp crescent smear arc for Shadow Fight-style strike clarity.
   */
  private drawMotionSmear(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    startAng: number,
    endAng: number,
    thickness: number,
    color: string,
    coreColor: string,
    alpha: number,
  ): void {
    if (alpha <= 0.02) return;
    const steps = 18;
    ctx.save();

    // Wide outer cursed-energy glow ribbon
    ctx.globalAlpha = alpha * 0.42;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = startAng + (endAng - startAng) * u;
      const w = Math.pow(Math.sin(u * Math.PI), 0.75) * thickness * 1.38;
      const px = cx + Math.cos(a) * (radius + w * 0.62);
      const py = cy + Math.sin(a) * (radius + w * 0.62);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = steps; i >= 0; i--) {
      const u = i / steps;
      const a = startAng + (endAng - startAng) * u;
      const w = Math.pow(Math.sin(u * Math.PI), 0.75) * thickness * 1.38;
      ctx.lineTo(cx + Math.cos(a) * (radius - w * 0.78), cy + Math.sin(a) * (radius - w * 0.78));
    }
    ctx.closePath();
    ctx.fill();

    // Crisp colored slash crescent
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = startAng + (endAng - startAng) * u;
      const w = Math.sin(u * Math.PI) * thickness;
      const px = cx + Math.cos(a) * (radius + w * 0.55);
      const py = cy + Math.sin(a) * (radius + w * 0.55);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = steps; i >= 0; i--) {
      const u = i / steps;
      const a = startAng + (endAng - startAng) * u;
      const w = Math.sin(u * Math.PI) * thickness;
      ctx.lineTo(cx + Math.cos(a) * (radius - w * 0.72), cy + Math.sin(a) * (radius - w * 0.72));
    }
    ctx.closePath();
    ctx.fill();

    // Razor ink-black speed line slicing inside the smear (MAPPA / Shadow Fight signature!)
    ctx.globalAlpha = alpha * 0.78;
    ctx.strokeStyle = '#05070c';
    ctx.lineWidth = Math.max(1.5, thickness * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 2; i <= steps - 1; i++) {
      const u = i / steps;
      const a = startAng + (endAng - startAng) * u;
      const r = radius - thickness * 0.24 * Math.sin(u * Math.PI);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 2) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Blinding white-hot leading blade edge
    ctx.globalAlpha = Math.min(1, alpha * 1.18);
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = startAng + (endAng - startAng) * u;
      const w = Math.sin(u * Math.PI) * thickness * 0.36;
      const px = cx + Math.cos(a) * (radius + w * 0.58);
      const py = cy + Math.sin(a) * (radius + w * 0.58);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = steps; i >= 0; i--) {
      const u = i / steps;
      const a = startAng + (endAng - startAng) * u;
      const w = Math.sin(u * Math.PI) * thickness * 0.36;
      ctx.lineTo(cx + Math.cos(a) * (radius - w * 0.18), cy + Math.sin(a) * (radius - w * 0.18));
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /**
   * Towering 10th Shadow: Eight-Handled Sword Divergent Sila Divine General Mahoraga
   * Articulated muscular alabaster anatomy matching Gojo & Sukuna's S-tier H2H presence.
   */
  private drawMahoraga(ctx: CanvasRenderingContext2D, m: MahoragaState, groundY: number, time: number): void {
    ctx.save();
    ctx.translate(m.x, m.y);

    // Shadow puddle beneath Mahoraga
    const isSummoning = m.state === 'summon';
    const puddleR = isSummoning ? 84 : 66;
    ctx.fillStyle = 'rgba(2, 6, 12, 0.8)';
    ctx.beginPath();
    ctx.ellipse(0, groundY - m.y + 4, puddleR, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Divine golden-white aura
    const aura = ctx.createRadialGradient(0, -124, 24, 0, -124, 158);
    aura.addColorStop(0, m.adaptBannerTimer > 0 ? 'rgba(250, 204, 21, 0.56)' : 'rgba(226, 232, 240, 0.28)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, -124, 148, 162, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(m.facing, 1);

    const flash = m.hitFlashTimer > 0;
    const bodyWhite = flash ? '#fef08a' : '#f1f5f9';
    const bodyShade = flash ? '#facc15' : '#94a3b8';
    const rimGold = m.adaptBannerTimer > 0 ? '#fde047' : '#e2e8f0';
    const darkCloth = '#0b1120';
    const clothShade = '#020617';
    const bob = m.state === 'idle' ? Math.sin(time * 4.2) * 3.5 : m.state === 'rush' ? Math.abs(Math.sin(time * 16)) * -6 : 0;

    // Articulated pose kinematics
    let hipX = 0;
    let hipY = -98 + bob;
    let torsoLean = 0.06;
    let fKnee = { x: 24, y: -52 + bob * 0.5 };
    let fFoot = { x: 34, y: -4 };
    let bKnee = { x: -22, y: -50 + bob * 0.5 };
    let bFoot = { x: -34, y: -4 };
    let fElbow = { x: 38, y: -116 + bob };
    let fHand = { x: 56, y: -96 + bob };
    let bElbow = { x: -26, y: -116 + bob };
    let bHand = { x: -12, y: -136 + bob };
    let swordAng = -0.35 + Math.sin(time * 3.5) * 0.05;
    let smearType: 'none' | 'punch' | 'kick' | 'slash' = 'none';
    let smearProgress = 0;

    if (m.state === 'summon') {
      const p = Math.min(1, Math.max(0, 1 - m.attackTimer / 0.7));
      hipY = -58 - p * 40;
      torsoLean = 0.35 * (1 - p);
      fKnee = { x: 28, y: hipY + 34 };
      fFoot = { x: 34, y: -4 };
      bKnee = { x: -26, y: hipY + 32 };
      bFoot = { x: -32, y: -4 };
      fHand = { x: 44, y: hipY - 12 };
      bHand = { x: -36, y: hipY - 12 };
    } else if (m.state === 'rush') {
      const cyc = time * 16;
      torsoLean = 0.34;
      hipY = -94 + Math.abs(Math.sin(cyc)) * -8;
      fKnee = { x: 24 + Math.sin(cyc) * 26, y: -48 };
      fFoot = { x: 18 + Math.sin(cyc - 0.5) * 44, y: -6 - Math.max(0, Math.cos(cyc)) * 18 };
      bKnee = { x: -18 - Math.sin(cyc) * 26, y: -48 };
      bFoot = { x: -22 - Math.sin(cyc - 0.5) * 44, y: -6 - Math.max(0, -Math.cos(cyc)) * 18 };
      fElbow = { x: 24, y: -124 };
      fHand = { x: 10, y: -102 };
      bElbow = { x: -38, y: -116 };
      bHand = { x: -56, y: -130 };
      swordAng = 0.72;
    } else if (m.state === 'punch') {
      const p = 1 - Math.max(0, m.attackTimer) / 0.28;
      const ext = p < 0.3 ? p / 0.3 : p > 0.75 ? (1 - p) / 0.25 : 1;
      torsoLean = 0.24 * ext;
      hipX = 12 * ext;
      fKnee = { x: 36, y: -50 };
      fFoot = { x: 48, y: -4 };
      bKnee = { x: -26, y: -54 };
      bFoot = { x: -46, y: -4 };
      // Left devastating hook/straight punch
      bElbow = { x: 12 + ext * 38, y: -146 + ext * 4 };
      bHand = { x: 24 + ext * 84, y: -152 + ext * 10 };
      // Right arm pulled back guarding with blade
      fElbow = { x: -16, y: -124 };
      fHand = { x: -34, y: -110 };
      swordAng = 1.05;
      if (p >= 0.2 && p <= 0.78) {
        smearType = 'punch';
        smearProgress = (p - 0.2) / 0.58;
      }
    } else if (m.state === 'kick') {
      const p = 1 - Math.max(0, m.attackTimer) / 0.34;
      const ext = p < 0.28 ? p / 0.28 : p > 0.78 ? (1 - p) / 0.22 : 1;
      torsoLean = -0.34 * ext;
      hipY = -104;
      // Planted back leg
      bKnee = { x: -12, y: -52 };
      bFoot = { x: -22, y: -4 };
      // Towering high roundhouse kick!
      fKnee = { x: 24 + ext * 34, y: -96 - ext * 34 };
      fFoot = { x: 34 + ext * 82, y: -64 - ext * 86 };
      fElbow = { x: 22, y: -118 };
      fHand = { x: 30, y: -94 };
      bElbow = { x: -34, y: -134 };
      bHand = { x: -56, y: -116 };
      swordAng = 0.85;
      if (p >= 0.2 && p <= 0.8) {
        smearType = 'kick';
        smearProgress = (p - 0.2) / 0.6;
      }
    } else if (m.state === 'slash') {
      const p = 1 - Math.max(0, m.attackTimer) / 0.4;
      const swing = p < 0.35 ? -1.45 + (p / 0.35) * -0.45 : -1.9 + ((p - 0.35) / 0.65) * 2.95;
      torsoLean = p < 0.35 ? -0.18 : 0.34;
      hipX = p < 0.35 ? -6 : 16;
      fKnee = { x: 36, y: -52 };
      fFoot = { x: 52, y: -4 };
      bKnee = { x: -28, y: -54 };
      bFoot = { x: -48, y: -4 };
      fElbow = { x: 30 + Math.cos(swing) * 24, y: -146 + Math.sin(swing) * 24 };
      fHand = { x: 34 + Math.cos(swing) * 58, y: -148 + Math.sin(swing) * 58 };
      bElbow = { x: -26, y: -124 };
      bHand = { x: -16, y: -102 };
      swordAng = swing * 0.65;
      if (p >= 0.3 && p <= 0.88) {
        smearType = 'slash';
        smearProgress = (p - 0.3) / 0.58;
      }
    }

    // Back leg
    this.drawLimbSegment(ctx, hipX - 10, hipY, bKnee.x, bKnee.y, 16, 12, bodyShade, '#475569');
    this.drawLimbSegment(ctx, bKnee.x, bKnee.y, bFoot.x, bFoot.y, 12, 9, bodyShade, '#475569');
    ctx.fillStyle = bodyShade;
    ctx.beginPath();
    ctx.ellipse(bFoot.x + 7, bFoot.y + 1, 14, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Front leg
    this.drawLimbSegment(ctx, hipX + 10, hipY, fKnee.x, fKnee.y, 17, 13, bodyWhite, bodyShade, rimGold);
    this.drawLimbSegment(ctx, fKnee.x, fKnee.y, fFoot.x, fFoot.y, 13, 9.5, bodyWhite, bodyShade, rimGold);
    ctx.fillStyle = bodyWhite;
    ctx.beginPath();
    ctx.ellipse(fFoot.x + 7, fFoot.y + 1, 15, 7, m.state === 'kick' ? -0.45 : 0, 0, Math.PI * 2);
    ctx.fill();

    // Ceremonial pleated dark hakama skirt wrap
    const hkSway = Math.sin(time * 5.2) * 5;
    const hakGrad = ctx.createLinearGradient(hipX - 40, hipY, hipX + 40, hipY + 56);
    hakGrad.addColorStop(0, '#1e293b');
    hakGrad.addColorStop(0.5, darkCloth);
    hakGrad.addColorStop(1, clothShade);
    ctx.fillStyle = hakGrad;
    ctx.beginPath();
    ctx.moveTo(hipX - 30, hipY - 6);
    ctx.lineTo(hipX + 30, hipY - 6);
    ctx.lineTo(hipX + (m.state === 'kick' ? 18 : 42) + hkSway * 0.4, hipY + 48);
    ctx.lineTo(hipX + 4, hipY + 42);
    ctx.lineTo(hipX - 42 - hkSway * 0.4, hipY + 52);
    ctx.closePath();
    ctx.fill();
    // Pleat lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hipX - 10, hipY + 4);
    ctx.lineTo(hipX - 18, hipY + 48);
    ctx.moveTo(hipX + 12, hipY + 4);
    ctx.lineTo(hipX + 18, hipY + 44);
    ctx.stroke();

    // Waist gold-trimmed belt sash
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(hipX - 30, hipY - 9, 60, 10);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(hipX - 30, hipY - 1, 60, 2.5);

    // Back arm (punching arm in 'punch' combo)
    this.drawLimbSegment(ctx, hipX - 18, hipY - 68, bElbow.x, bElbow.y, 13, 10, bodyShade, '#475569');
    this.drawLimbSegment(ctx, bElbow.x, bElbow.y, bHand.x, bHand.y, 11, 9, m.state === 'punch' ? bodyWhite : bodyShade, '#475569', m.state === 'punch' ? '#fde047' : undefined);
    ctx.fillStyle = m.state === 'punch' ? '#fef9c3' : bodyShade;
    ctx.beginPath();
    ctx.arc(bHand.x, bHand.y, 10, 0, Math.PI * 2);
    ctx.fill();

    // Torso (rotated by torsoLean)
    ctx.save();
    ctx.translate(hipX, hipY - 4);
    ctx.rotate(torsoLean);

    // Sculpted V-tapered alabaster muscular torso
    const torsoGrad = ctx.createLinearGradient(-42, -80, 42, 0);
    torsoGrad.addColorStop(0, bodyShade);
    torsoGrad.addColorStop(0.55, bodyWhite);
    torsoGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = torsoGrad;
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-36, -72);
    ctx.quadraticCurveTo(0, -84, 38, -72);
    ctx.quadraticCurveTo(44, -46, 26, 2);
    ctx.lineTo(-26, 2);
    ctx.quadraticCurveTo(-44, -46, -36, -72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Anatomical pec/ab shading lines
    if (!flash) {
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-24, -48);
      ctx.quadraticCurveTo(-4, -42, 0, -52);
      ctx.quadraticCurveTo(6, -42, 26, -48);
      ctx.moveTo(2, -46);
      ctx.lineTo(2, -6);
      ctx.moveTo(-10, -28);
      ctx.lineTo(14, -28);
      ctx.moveTo(-8, -16);
      ctx.lineTo(12, -16);
      ctx.stroke();
    }

    // Neck & trapezius
    this.drawLimbSegment(ctx, -2, -74, 4, -92, 13, 10, bodyWhite, bodyShade);

    // Head with sculpted jawline
    ctx.fillStyle = torsoGrad;
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(6, -104, 18, 22, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Long curved ceremonial crest horn sweeping back
    const crestGrad = ctx.createLinearGradient(-10, -124, -84, -76);
    crestGrad.addColorStop(0, bodyWhite);
    crestGrad.addColorStop(1, bodyShade);
    ctx.fillStyle = crestGrad;
    ctx.beginPath();
    ctx.moveTo(-4, -120);
    ctx.quadraticCurveTo(-56, -142, -88, -74);
    ctx.quadraticCurveTo(-60, -96, -34, -94);
    ctx.quadraticCurveTo(-18, -100, -4, -98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Signature winged eye fins covering Mahoraga's eyes
    ctx.fillStyle = bodyWhite;
    ctx.beginPath();
    ctx.moveTo(6, -108);
    ctx.lineTo(38, -122);
    ctx.lineTo(28, -98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = bodyShade;
    ctx.beginPath();
    ctx.moveTo(4, -104);
    ctx.lineTo(-18, -122);
    ctx.lineTo(-18, -98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted jaw teeth / grin line
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(6, -90);
    ctx.lineTo(20, -91);
    ctx.stroke();

    // Iconic Eight-Handled Golden Dharma Wheel floating above head!
    ctx.save();
    ctx.translate(0, -172);
    ctx.rotate(m.wheelAngle);
    const wheelColor = m.adaptBannerTimer > 0 ? '#fef08a' : '#eab308';
    ctx.strokeStyle = wheelColor;
    ctx.fillStyle = wheelColor;
    if (m.adaptBannerTimer > 0) {
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 24;
    }
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(0, 0, 35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 33, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.strokeStyle = wheelColor;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 45, Math.sin(a) * 45);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 47, Math.sin(a) * 47, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.restore();

    ctx.restore(); // end torso

    // Front arm + Sword of Extermination
    this.drawLimbSegment(ctx, hipX + 24, hipY - 68, fElbow.x, fElbow.y, 14, 11, bodyWhite, bodyShade, rimGold);
    this.drawLimbSegment(ctx, fElbow.x, fElbow.y, fHand.x, fHand.y, 12, 9.5, bodyWhite, bodyShade, rimGold);

    // Radiant Sword of Extermination strapped along front forearm
    ctx.save();
    ctx.translate(fHand.x, fHand.y);
    ctx.rotate(swordAng);
    const bladeGrad = ctx.createLinearGradient(0, 0, 112, 0);
    bladeGrad.addColorStop(0, '#f59e0b');
    bladeGrad.addColorStop(0.25, '#fefce8');
    bladeGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = bladeGrad;
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.lineTo(108, -2);
    ctx.lineTo(124, 4);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Motion smears for Mahoraga's S-tier H2H combo
    if (smearType === 'punch') {
      this.drawMotionSmear(ctx, hipX + 26, hipY - 46, 88, -0.55, 0.35, 22, '#f59e0b', '#fefce8', 0.85 * (1 - smearProgress * 0.6));
    } else if (smearType === 'kick') {
      this.drawMotionSmear(ctx, hipX + 12, hipY - 8, 114, -1.25, 0.15, 28, '#eab308', '#fefce8', 0.9 * (1 - smearProgress * 0.55));
    } else if (smearType === 'slash') {
      this.drawMotionSmear(ctx, hipX + 28, hipY - 44, 138, -1.35, 0.72, 34, '#f59e0b', '#ffffff', 0.92 * (1 - smearProgress * 0.5));
    }

    ctx.restore();

    // Adaptation notification right above Mahoraga
    if (m.adaptBannerTimer > 0 && m.lastAdaptedLabel) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, m.adaptBannerTimer * 1.4);
      ctx.font = '700 18px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090b10';
      ctx.fillText(`WHEEL TURNS · ADAPTED: ${m.lastAdaptedLabel.toUpperCase()}`, m.x + 1, m.y - 324);
      ctx.fillStyle = '#fde047';
      ctx.fillText(`WHEEL TURNS · ADAPTED: ${m.lastAdaptedLabel.toUpperCase()}`, m.x, m.y - 325);
      ctx.restore();
    }
  }

  private drawAgito(ctx: CanvasRenderingContext2D, a: AgitoState, groundY: number, time: number): void {
    const bob = Math.sin(time * 5.6) * 5;
    const flap = Math.sin(time * 12) * 0.24;
    const flash = a.hitFlashTimer > 0;
    const bodyBase = flash ? '#fef08a' : '#f1f5f9';
    const bodyShade = flash ? '#f59e0b' : '#1e1b2e';
    const accentGold = '#facc15';
    const auraCol = a.state === 'lightning' ? 'rgba(250, 204, 21, 0.55)' : a.state === 'elephant' ? 'rgba(56, 189, 248, 0.45)' : 'rgba(139, 92, 246, 0.38)';

    ctx.save();
    ctx.translate(a.x, a.y + bob);
    if (a.summonTimer > 0) {
      const s = 1 - Math.min(1, a.summonTimer / 0.45) * 0.35;
      ctx.scale(s, s);
    }

    // Grounded contact shadow + crackling shadow pool
    ctx.save();
    ctx.translate(0, groundY - (a.y + bob));
    const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 68);
    g.addColorStop(0, 'rgba(6, 4, 14, 0.88)');
    g.addColorStop(0.7, 'rgba(88, 28, 135, 0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 2, 68, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Chimera spirit aura
    const aura = ctx.createRadialGradient(0, -108, 18, 0, -108, 118);
    aura.addColorStop(0, auraCol);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, -108, 108, 128, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(a.facing, 1);

    // Undulating Great Serpent tail
    ctx.save();
    ctx.strokeStyle = bodyShade;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -64);
    ctx.bezierCurveTo(
      -58,
      -42 + Math.sin(time * 7) * 18,
      -96,
      -96 + Math.cos(time * 6) * 16,
      -126,
      -68 + Math.sin(time * 8) * 18,
    );
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Serpent head tip
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(-128, -68 + Math.sin(time * 8) * 18, 10, 6, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentGold;
    ctx.beginPath();
    ctx.arc(-132, -70 + Math.sin(time * 8) * 18, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Twin towering Nue lightning wings
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 12, -138);
      ctx.rotate(side * (-0.38 + flap));
      const wg = ctx.createLinearGradient(0, 0, side * 98, -76);
      wg.addColorStop(0, '#1e1b2e');
      wg.addColorStop(0.55, '#4c1d95');
      wg.addColorStop(1, '#facc15');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * 58, -78, side * 112, -32);
      ctx.lineTo(side * 86, 12);
      ctx.lineTo(side * 54, 4);
      ctx.lineTo(side * 28, 34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // Agile muscular chimeric legs (Divine Dog + Tiger)
    this.drawLimbSegment(ctx, -12, -76, -24, -36, 15, 11, bodyShade, '#090b10');
    this.drawLimbSegment(ctx, -24, -36, -34, -4, 11, 8, bodyShade, '#090b10');
    this.drawLimbSegment(ctx, 12, -76, 28, -36, 16, 12, bodyBase, bodyShade, accentGold);
    this.drawLimbSegment(ctx, 28, -36, 38, -4, 12, 8.5, bodyBase, bodyShade, accentGold);

    // Torso — white/obsidian tiger stripes
    const tg = ctx.createLinearGradient(-28, -162, 28, -68);
    tg.addColorStop(0, bodyBase);
    tg.addColorStop(0.65, '#cbd5e1');
    tg.addColorStop(1, '#334155');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-28, -152);
    ctx.lineTo(28, -152);
    ctx.lineTo(20, -72);
    ctx.lineTo(-20, -72);
    ctx.closePath();
    ctx.fill();
    // Dark stripes
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    for (let s = 0; s < 3; s++) {
      const sy = -136 + s * 20;
      ctx.beginPath();
      ctx.moveTo(-22, sy);
      ctx.lineTo(6, sy + 6);
      ctx.stroke();
    }

    // Clawed arms (lunge forward on claw/ox/rush attacks)
    const reach = a.state === 'claw' || a.state === 'rush' || a.state === 'ox' ? 38 : 10;
    this.drawLimbSegment(ctx, -20, -142, -32, -108, 12, 9, bodyShade, '#090b10');
    this.drawLimbSegment(ctx, -32, -108, -18 + reach * 0.4, -88, 10, 7.5, bodyShade, '#090b10');
    this.drawLimbSegment(ctx, 20, -142, 34 + reach * 0.5, -118, 13, 9.5, bodyBase, bodyShade, accentGold);
    this.drawLimbSegment(ctx, 34 + reach * 0.5, -118, 46 + reach, -102, 11, 8, bodyBase, bodyShade, accentGold);

    // Fierce beast head with Round Deer antlers!
    ctx.fillStyle = bodyBase;
    ctx.beginPath();
    ctx.ellipse(2, -172, 22, 20, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(12, -166, 12, 9, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Glowing golden eyes
    ctx.fillStyle = accentGold;
    ctx.beginPath();
    ctx.ellipse(9, -176, 4.5, 2.5, -0.18, 0, Math.PI * 2);
    ctx.ellipse(18, -174, 3.8, 2.2, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Twin branching Round Deer antlers (signifying RCT regeneration!)
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 8, -188);
      ctx.quadraticCurveTo(dir * 24, -214, dir * 18, -234);
      ctx.moveTo(dir * 16, -206);
      ctx.lineTo(dir * 32, -218);
      ctx.moveTo(dir * 20, -218);
      ctx.lineTo(dir * 8, -228);
      ctx.stroke();
    }

    // Active attack sparks
    if (a.state === 'lightning') {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(20, -138);
        ctx.lineTo(54 + Math.random() * 24, -120 + (Math.random() - 0.5) * 44);
        ctx.lineTo(88 + Math.random() * 28, -108 + (Math.random() - 0.5) * 52);
        ctx.stroke();
      }
    } else if (a.state === 'elephant') {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(24, -148);
      ctx.lineTo(130, -136);
      ctx.stroke();
    }

    // Overhead compact HP bar & label
    ctx.restore();
    const hpPct = Math.max(0, a.hp / a.maxHp);
    const barW = 78;
    const bx = a.x - barW * 0.5;
    const by = a.y - 252 + bob;
    ctx.save();
    ctx.fillStyle = 'rgba(9, 12, 18, 0.9)';
    ctx.fillRect(bx, by, barW, 6);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(bx, by, barW * hpPct, 6);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, barW, 6);
    ctx.font = '700 11px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('AGITO · CHIMERA BEAST', a.x, by - 5);
    ctx.restore();
  }

  private drawRika(ctx: CanvasRenderingContext2D, r: RikaState, groundY: number, time: number): void {
    const hover = Math.sin(time * 4.4) * 9 - 14;
    const flash = r.hitFlashTimer > 0;
    const mainCol = flash ? '#fef08a' : '#f5f3ff';
    const shadeCol = flash ? '#c084fc' : '#2e1065';
    const eyeCol = '#fb7185';
    const isAttacking = r.state === 'claw' || r.state === 'slam' || r.state === 'bite' || r.state === 'beam';

    ctx.save();
    ctx.translate(r.x, r.y + hover);
    if (r.summonTimer > 0) {
      const s = 1 - Math.min(1, r.summonTimer / 0.5) * 0.4;
      ctx.scale(s, s);
    }

    // Grounded spectral pool
    ctx.save();
    ctx.translate(0, groundY - (r.y + hover));
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 74);
    g.addColorStop(0, 'rgba(30, 11, 56, 0.85)');
    g.addColorStop(0.65, 'rgba(167, 139, 250, 0.42)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 2, 74, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Boundless lavender cursed energy shroud
    const aura = ctx.createRadialGradient(0, -118, 22, 0, -118, 132);
    aura.addColorStop(0, r.state === 'beam' ? 'rgba(245, 208, 254, 0.72)' : 'rgba(167, 139, 250, 0.5)');
    aura.addColorStop(0.6, 'rgba(88, 28, 135, 0.28)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, -118, 118, 138, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(r.facing, 1);

    // Billowing ghostly spectral tail & dark flowing veil/hair
    ctx.fillStyle = shadeCol;
    ctx.beginPath();
    ctx.moveTo(-24, -182);
    ctx.bezierCurveTo(-84, -168, -118 + Math.sin(time * 6) * 14, -108, -102, -46);
    ctx.quadraticCurveTo(-56, -12, -10, -28);
    ctx.quadraticCurveTo(18, -58, 16, -118);
    ctx.closePath();
    ctx.fill();

    // Towering pale spectral torso
    const tg = ctx.createLinearGradient(-34, -172, 34, -46);
    tg.addColorStop(0, mainCol);
    tg.addColorStop(0.65, '#ddd6fe');
    tg.addColorStop(1, '#4c1d95');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-36, -164);
    ctx.quadraticCurveTo(0, -188, 38, -160);
    ctx.lineTo(28, -56);
    ctx.quadraticCurveTo(0, -24, -32, -52);
    ctx.closePath();
    ctx.fill();

    // Massive gnarled phantom arms reaching forward
    const reach = isAttacking ? 46 : 12;
    this.drawLimbSegment(ctx, -26, -152, -46, -104, 15, 11, '#4c1d95', shadeCol, '#c4b5fd');
    this.drawLimbSegment(ctx, -46, -104, -14 + reach * 0.45, -76, 13, 9, '#4c1d95', shadeCol, '#c4b5fd');
    this.drawLimbSegment(ctx, 26, -154, 48 + reach * 0.45, -120, 17, 13, mainCol, '#4c1d95', '#f5d0fe');
    this.drawLimbSegment(ctx, 48 + reach * 0.45, -120, 62 + reach, -96, 14, 10, mainCol, '#4c1d95', '#f5d0fe');

    // Sharp spectral claws on lead hand
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 2.6;
    for (let c = -1; c <= 1; c++) {
      ctx.beginPath();
      ctx.moveTo(62 + reach, -96 + c * 5);
      ctx.lineTo(80 + reach, -92 + c * 9);
      ctx.stroke();
    }

    // Haunting Queen of Curses head (elongated dark mask + gaping toothy maw + single crimson eye)
    ctx.fillStyle = '#0f071f';
    ctx.beginPath();
    ctx.ellipse(6, -186, 26, 28, 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c4b5fd';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Gaping pale jaw & jagged teeth
    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.moveTo(-4, -180);
    ctx.quadraticCurveTo(18, -172 + (r.state === 'bite' || r.state === 'beam' ? 12 : 0), 30, -184);
    ctx.lineTo(24, -162 + (r.state === 'bite' || r.state === 'beam' ? 10 : 0));
    ctx.quadraticCurveTo(6, -164, -6, -170);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 1.6;
    for (let t = 0; t < 4; t++) {
      const tx = 2 + t * 6;
      ctx.beginPath();
      ctx.moveTo(tx, -178);
      ctx.lineTo(tx + 2, -166);
      ctx.stroke();
    }

    // Single glowing crimson-gold eye inside the crown
    ctx.fillStyle = eyeCol;
    ctx.beginPath();
    ctx.arc(14, -196, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(15, -196, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Pure Love Beam charging flare!
    if (r.state === 'beam') {
      const flare = ctx.createRadialGradient(42, -168, 4, 42, -168, 62);
      flare.addColorStop(0, '#ffffff');
      flare.addColorStop(0.45, 'rgba(244, 114, 182, 0.85)');
      flare.addColorStop(1, 'rgba(167, 139, 250, 0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(42, -168, 62, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Overhead HP bar & label
    const hpPct = Math.max(0, r.hp / r.maxHp);
    const barW = 82;
    const bx = r.x - barW * 0.5;
    const by = r.y - 252 + hover;
    ctx.save();
    ctx.fillStyle = 'rgba(9, 12, 18, 0.9)';
    ctx.fillRect(bx, by, barW, 6);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(bx, by, barW * hpPct, 6);
    ctx.strokeStyle = 'rgba(233, 213, 255, 0.75)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, barW, 6);
    ctx.font = '700 11px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5d0fe';
    ctx.fillText('RIKA · QUEEN OF CURSES', r.x, by - 5);
    ctx.restore();
  }

  private drawFighter(ctx: CanvasRenderingContext2D, f: FighterEntity, groundY: number, time: number, domainClash = false): void {
    // Stylized silhouette afterimages (Dabura renders razor-sharp light-speed phantoms with photon streak wakes!)
    for (const img of f.afterimages) {
      ctx.save();
      ctx.globalAlpha = img.alpha * (f.id === 'dabura' ? 0.52 : 0.38);
      ctx.translate(img.x, img.y);
      if (f.id === 'dabura') {
        const streakGrad = ctx.createLinearGradient(0, -82, -img.facing * 120, -82);
        streakGrad.addColorStop(0, img.color);
        streakGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.strokeStyle = streakGrad;
        ctx.lineWidth = 3;
        for (const sy of [-128, -94, -56, -24]) {
          ctx.beginPath();
          ctx.moveTo(0, sy);
          ctx.lineTo(-img.facing * (70 + (sy % 30) * 1.6), sy);
          ctx.stroke();
        }
      }
      ctx.scale(img.facing, 1);
      ctx.fillStyle = img.color;
      ctx.beginPath();
      ctx.moveTo(-14, -138);
      ctx.lineTo(18, -138);
      ctx.lineTo(24, -84);
      ctx.lineTo(30, -8);
      ctx.lineTo(10, -8);
      ctx.lineTo(0, -56);
      ctx.lineTo(-14, -8);
      ctx.lineTo(-30, -8);
      ctx.lineTo(-22, -84);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Sukuna submerged inside the Ten Shadows ink pool — rippling black-crimson pool with peeking red eyes!
    if (f.shadowHideTimer > 0) {
      ctx.save();
      ctx.translate(f.x, groundY);
      const pulse = 1 + Math.sin(time * 16) * 0.08;
      const poolG = ctx.createRadialGradient(0, -4, 6, 0, -4, 68 * pulse);
      poolG.addColorStop(0, 'rgba(3, 3, 5, 0.98)');
      poolG.addColorStop(0.68, 'rgba(15, 10, 16, 0.92)');
      poolG.addColorStop(0.88, 'rgba(220, 38, 38, 0.62)');
      poolG.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = poolG;
      ctx.beginPath();
      ctx.ellipse(0, -2, 74 * pulse, 19 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -2, 52 * pulse, 11 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Subtle glowing crimson eyes peering from the shadow
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(-9, -4, 3.8, 1.8, -0.1, 0, Math.PI * 2);
      ctx.ellipse(9, -4, 3.8, 1.8, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-9, -4, 1.1, 0, Math.PI * 2);
      ctx.arc(9, -4, 1.1, 0, Math.PI * 2);
      ctx.fill();
      // Live remaining immunity countdown above the ink pool
      ctx.font = '700 13px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090b10';
      ctx.fillText(`SHADOW · ${f.shadowHideTimer.toFixed(1)}s`, 1, -30);
      ctx.fillStyle = '#e9d5ff';
      ctx.fillText(`SHADOW · ${f.shadowHideTimer.toFixed(1)}s`, 0, -31);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(f.x, f.y);

    // Universal Black Flash Zone ring (crimson-black sparks) & RCT Surge healing shimmer
    if (f.zoneTimer > 0) {
      ctx.save();
      ctx.translate(0, -82);
      ctx.strokeStyle = 'rgba(255, 31, 64, 0.75)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -time * 52;
      ctx.beginPath();
      ctx.ellipse(0, 0, 68, 98, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    if (f.rctSurgeTimer > 0) {
      ctx.save();
      ctx.translate(0, -82);
      const rctG = ctx.createRadialGradient(0, 0, 28, 0, 0, 72);
      rctG.addColorStop(0, 'rgba(74, 222, 128, 0)');
      rctG.addColorStop(0.75, 'rgba(74, 222, 128, 0.16)');
      rctG.addColorStop(1, 'rgba(254, 240, 138, 0.28)');
      ctx.fillStyle = rctG;
      ctx.beginPath();
      ctx.ellipse(0, 0, 64, 94, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Yuta's Awakened "Surpassed Gojo" radiant crown aura!
    if (f.id === 'yuta' && f.potentialStacks >= 100) {
      ctx.save();
      ctx.translate(0, -88);
      const yg = ctx.createRadialGradient(0, 0, 22, 0, 0, 118);
      yg.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
      yg.addColorStop(0.45, 'rgba(192, 132, 252, 0.42)');
      yg.addColorStop(1, 'rgba(167, 139, 250, 0)');
      ctx.fillStyle = yg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 96, 126, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Passive cursed energy aura
    const auraStrength =
      f.id === 'sukuna'
        ? 0.95
        : f.id === 'dabura'
        ? 0.9
        : f.id === 'gojo' || f.id === 'modulo_yuji'
        ? 0.78
        : f.ce >= 100
        ? 0.55
        : f.state === 'special' || f.state === 'domain'
        ? 0.72
        : 0;
    if (auraStrength > 0) {
      ctx.save();
      const pulse = 1 + Math.sin(time * (f.id === 'dabura' ? 18 : 12)) * 0.08;
      const auraGrad = ctx.createRadialGradient(0, -84, 16, 0, -84, (f.id === 'dabura' ? 114 : 102) * pulse);
      if (f.id === 'dabura') {
        auraGrad.addColorStop(0, 'rgba(15, 12, 4, 0.72)');
        auraGrad.addColorStop(0.42, 'rgba(245, 158, 11, 0.56)');
        auraGrad.addColorStop(0.75, 'rgba(254, 249, 195, 0.28)');
        auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        auraGrad.addColorStop(0, f.id === 'sukuna' ? 'rgba(220, 38, 38, 0.52)' : f.spec.glowColor);
        auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.ellipse(0, -82, (f.id === 'dabura' ? 104 : 92) * pulse, (f.id === 'dabura' ? 124 : 112) * pulse, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dabura's menacing orbiting photon shards & relativistic motion speed-lines
      if (f.id === 'dabura') {
        ctx.strokeStyle = 'rgba(254, 249, 195, 0.75)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          const ang = time * 6.5 + i * (Math.PI * 0.5);
          const ox = Math.cos(ang) * 58;
          const oy = -86 + Math.sin(ang) * 78;
          ctx.beginPath();
          ctx.moveTo(ox - 10, oy);
          ctx.lineTo(ox + 10, oy);
          ctx.stroke();
        }
        if (Math.abs(f.vx) > 260) {
          const dir = -Math.sign(f.vx);
          const speedRatio = Math.min(1.6, Math.abs(f.vx) / 680);
          const wakeLen = 140 * speedRatio;
          const wakeGrad = ctx.createLinearGradient(0, 0, dir * wakeLen, 0);
          wakeGrad.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
          wakeGrad.addColorStop(0.35, 'rgba(245, 158, 11, 0.72)');
          wakeGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.strokeStyle = wakeGrad;
          for (let s = 0; s < 6; s++) {
            const sy = -136 + s * 24 + Math.sin(time * 40 + s) * 3;
            const lenMul = 0.65 + (s % 3) * 0.25;
            ctx.lineWidth = s % 2 === 0 ? 3.2 : 1.8;
            ctx.beginPath();
            ctx.moveTo(dir * 12, sy);
            ctx.lineTo(dir * (wakeLen * lenMul), sy);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // Gojo's 24/7 shimmering Infinity spatial barrier (shattered/OFF during clash or domain burnout)
    if (f.id === 'gojo') {
      this.drawInfinityBarrier(ctx, f, time, domainClash);
    }

    // Active Domain Amplification aura (Sukuna 100% dense crimson shroud vs weaker flickering amber)
    if (f.domainAmpTimer > 0) {
      this.drawDomainAmpAura(ctx, f, time);
    }

    // Active Domain Counter visuals (Simple Domain / Hollow Wicker Basket / Falling Blossom Emotion)
    if (f.counterTimer > 0) {
      this.drawDomainCounterAura(ctx, f, groundY - f.y, time);
    }

    // Subtle fighter height/proportion differences for realism (True Form Heian Sukuna towers over all!)
    const heightScale =
      f.id === 'sukuna'
        ? 1.24
        : f.id === 'dabura'
        ? 1.11
        : f.id === 'gojo' || f.id === 'modulo_yuji'
        ? 1.04
        : f.id === 'toji'
        ? 1.03
        : f.id === 'nanami'
        ? 1.02
        : f.id === 'hakari'
        ? 1.02
        : f.id === 'kenjaku'
        ? 1.01
        : f.id === 'jogo'
        ? 0.92
        : 0.98;
    ctx.scale(f.facing * f.squashX * heightScale, f.squashY * heightScale);

    // Palette
    const isFlash = f.hitFlashTimer > 0;
    const outfitBase = isFlash
      ? '#ffffff'
      : f.id === 'dabura'
      ? '#1e1b24'
      : f.id === 'yorozu'
      ? '#3f162c'
      : f.id === 'kenjaku'
      ? '#272042'
      : f.id === 'kashimo'
      ? '#e0f2fe'
      : f.id === 'hakari'
      ? '#14532d'
      : f.id === 'sukuna'
      ? '#d6d3d1'
      : f.id === 'yuta'
      ? '#f1f5f9'
      : f.id === 'nanami'
      ? '#b8a88a'
      : f.id === 'jogo'
      ? '#3f3834'
      : f.id === 'toji'
      ? '#18181b'
      : f.id === 'gojo'
      ? '#0f172a'
      : f.id === 'megumi'
      ? '#111827'
      : f.id === 'modulo_yuji'
      ? '#18181b'
      : '#161b26';
    const outfitShade = isFlash
      ? '#e2e8f0'
      : f.id === 'dabura'
      ? '#0a080f'
      : f.id === 'yorozu'
      ? '#1f0b17'
      : f.id === 'kenjaku'
      ? '#0f0c20'
      : f.id === 'kashimo'
      ? '#38bdf8'
      : f.id === 'hakari'
      ? '#052e16'
      : f.id === 'sukuna'
      ? '#57534e'
      : f.id === 'yuta'
      ? '#94a3b8'
      : f.id === 'nanami'
      ? '#6b5f4a'
      : f.id === 'jogo'
      ? '#1c1917'
      : '#05080f';
    const pantsBase = isFlash
      ? '#ffffff'
      : f.id === 'toji'
      ? '#cbd5e1'
      : f.id === 'dabura'
      ? '#111019'
      : f.id === 'nanami'
      ? '#52525b'
      : f.id === 'sukuna'
      ? '#1c1917'
      : '#0d1321';
    const pantsShade = isFlash ? '#cbd5e1' : f.id === 'toji' ? '#64748b' : '#03050a';
    const trimColor = isFlash
      ? '#ffffff'
      : f.id === 'dabura'
      ? '#f59e0b'
      : f.id === 'yorozu'
      ? '#ec4899'
      : f.id === 'kenjaku'
      ? '#6366f1'
      : f.id === 'kashimo'
      ? '#06b6d4'
      : f.id === 'hakari'
      ? '#4ade80'
      : f.id === 'yuji' || f.id === 'modulo_yuji'
      ? '#dc2626'
      : f.id === 'sukuna'
      ? '#991b1b'
      : f.id === 'gojo'
      ? '#38bdf8'
      : f.id === 'yuta'
      ? '#8b5cf6'
      : f.id === 'nanami'
      ? '#eab308'
      : f.id === 'jogo'
      ? '#f97316'
      : f.id === 'toji'
      ? '#94a3b8'
      : '#34d399';
    const skinBase = isFlash
      ? '#ffffff'
      : f.id === 'dabura'
      ? '#9e8473'
      : f.id === 'jogo'
      ? '#6b6560'
      : '#f1cfb5';
    const skinShade = isFlash
      ? '#e2e8f0'
      : f.id === 'dabura'
      ? '#5e493d'
      : f.id === 'jogo'
      ? '#3d3834'
      : '#c6987a';
    const hairColor = isFlash
      ? '#ffffff'
      : f.id === 'dabura'
      ? '#18181b'
      : f.id === 'yorozu'
      ? '#1f1021'
      : f.id === 'kenjaku'
      ? '#09090b'
      : f.id === 'kashimo'
      ? '#22d3ee'
      : f.id === 'hakari'
      ? '#a855f7'
      : f.id === 'gojo'
      ? '#f1f5f9'
      : f.id === 'yuji' || f.id === 'modulo_yuji'
      ? '#fb7185'
      : f.id === 'sukuna'
      ? '#f472b6'
      : f.id === 'nanami'
      ? '#facc15'
      : f.id === 'jogo'
      ? '#292524'
      : '#0f172a';
    const rim = isFlash ? '#ffffff' : f.spec.primaryColor;

    // Articulated Shadow Fight-style kinematics (ground contact at y = 0)
    const p = f.stateTimer / Math.max(0.01, f.stateDuration);
    const v = f.attackVariant || 'neutral';
    const bob = f.state === 'idle' ? Math.sin(f.animTime * 4.5) * 2.5 : 0;

    let hipX = 0;
    let hipY = -78 + bob;
    let torsoLean = f.id === 'sukuna' ? -0.04 : 0.08;
    let headTilt = 0;

    // Default martial arts bladed fighting guard
    let fKnee = { x: 20, y: -42 + bob * 0.4 };
    let fFoot = { x: 24, y: -3 };
    let bKnee = { x: -16, y: -40 + bob * 0.4 };
    let bFoot = { x: -24, y: -3 };
    let fElbow = { x: 24, y: -102 + bob };
    let fHand = { x: 34, y: -124 + bob };
    let bElbow = { x: -10, y: -102 + bob };
    let bHand = { x: 14, y: -118 + bob };

    let smear: {
      cx: number;
      cy: number;
      r: number;
      a1: number;
      a2: number;
      t: number;
      col: string;
      alpha: number;
    } | null = null;
    let drawWeapon = false;
    let weaponAngle = -0.35;

    if (f.state === 'idle') {
      if (f.id === 'gojo') {
        // Iconic Gojo relaxed shifted-weight guard: back hand casual near pocket, lead palm loose
        torsoLean = -0.04;
        headTilt = 0.05;
        fKnee = { x: 22, y: -42 + bob * 0.4 };
        fFoot = { x: 28, y: -3 };
        bKnee = { x: -12, y: -40 + bob * 0.4 };
        bFoot = { x: -20, y: -3 };
        fElbow = { x: 20, y: -96 + bob };
        fHand = { x: 30, y: -120 + bob };
        bElbow = { x: -16, y: -94 + bob };
        bHand = { x: -6, y: -74 + bob };
      } else if (f.id === 'sukuna') {
        // Predatory King of Curses stance: chin tilted up, chest proud, claws coiled wide
        torsoLean = -0.07;
        headTilt = -0.1;
        fKnee = { x: 24, y: -40 + bob * 0.4 };
        fFoot = { x: 32, y: -3 };
        bKnee = { x: -20, y: -40 + bob * 0.4 };
        bFoot = { x: -30, y: -3 };
        fElbow = { x: 24, y: -98 + bob };
        fHand = { x: 38, y: -116 + bob };
        bElbow = { x: -26, y: -96 + bob };
        bHand = { x: -38, y: -108 + bob };
      } else if (f.id === 'dabura') {
        // Towering Deskunte warlord floating poise — weightless hover ready to blink at light speed!
        const hover = Math.sin(f.animTime * 3.8) * 5;
        hipY = -84 + hover;
        torsoLean = 0.1;
        fKnee = { x: 20, y: -44 + hover * 0.5 };
        fFoot = { x: 16, y: -8 + hover * 0.3 };
        bKnee = { x: -18, y: -48 + hover * 0.5 };
        bFoot = { x: -28, y: -14 + hover * 0.3 };
        fElbow = { x: 26, y: -106 + hover };
        fHand = { x: 40, y: -118 + hover };
        bElbow = { x: -24, y: -102 + hover };
        bHand = { x: -40, y: -94 + hover };
      } else if (f.id === 'yuji') {
        // Classic Itadori tight low boxing rhythm bounce
        const bounce = Math.abs(Math.sin(f.animTime * 7.5)) * 4;
        hipY = -72 - bounce;
        torsoLean = 0.16;
        fKnee = { x: 26, y: -38 };
        fFoot = { x: 32, y: -3 };
        bKnee = { x: -18, y: -38 };
        bFoot = { x: -26, y: -3 };
        fElbow = { x: 22, y: -96 - bounce };
        fHand = { x: 30, y: -128 - bounce };
        bElbow = { x: 6, y: -94 - bounce };
        bHand = { x: 18, y: -124 - bounce };
      } else if (f.id === 'modulo_yuji') {
        // Prime adult Yuji calm deadly stance with crackling Black Flash fist poise
        const breathe = Math.sin(f.animTime * 4.8) * 3;
        hipY = -76 + breathe;
        torsoLean = 0.12;
        fKnee = { x: 24, y: -40 };
        fFoot = { x: 30, y: -3 };
        bKnee = { x: -18, y: -40 };
        bFoot = { x: -28, y: -3 };
        fElbow = { x: 25, y: -102 + breathe };
        fHand = { x: 38, y: -120 + breathe };
        bElbow = { x: -12, y: -100 + breathe };
        bHand = { x: 12, y: -112 + breathe };
      } else if (f.id === 'toji') {
        // Predatory low assassin crouch with Inverted Spear ready
        hipY = -68 + bob * 0.6;
        torsoLean = 0.24;
        fKnee = { x: 30, y: -36 };
        fFoot = { x: 38, y: -3 };
        bKnee = { x: -22, y: -36 };
        bFoot = { x: -34, y: -3 };
        fElbow = { x: 18, y: -90 + bob };
        fHand = { x: 30, y: -84 + bob };
        bElbow = { x: -20, y: -92 + bob };
        bHand = { x: -34, y: -76 + bob };
        drawWeapon = true;
        weaponAngle = 2.4;
      } else if (f.id === 'megumi') {
        // Grounded Ten Shadows stance with subtle hand sign poise
        hipY = -74 + bob;
        torsoLean = 0.12;
        fElbow = { x: 22, y: -102 + bob };
        fHand = { x: 26, y: -120 + bob };
        bElbow = { x: -6, y: -102 + bob };
        bHand = { x: 18, y: -118 + bob };
      } else if (f.id === 'yuta') {
        // Calm iaijutsu kendo guard
        hipY = -76 + bob;
        torsoLean = 0.08;
        fElbow = { x: 22, y: -102 + bob };
        fHand = { x: 36, y: -110 + bob };
        bElbow = { x: -12, y: -100 + bob };
        bHand = { x: 12, y: -104 + bob };
        drawWeapon = true;
        weaponAngle = -0.25;
      } else if (f.id === 'kashimo') {
        // Aggressive lightning brawler crouch holding his Nyoi staff
        hipY = -73 + bob;
        torsoLean = 0.18;
        fElbow = { x: 24, y: -98 + bob };
        fHand = { x: 36, y: -112 + bob };
        bElbow = { x: -16, y: -100 + bob };
        bHand = { x: -2, y: -112 + bob };
        drawWeapon = true;
        weaponAngle = -0.9;
      } else if (f.id === 'kenjaku') {
        // Graceful flowing Wushu/Geto martial arts guard
        torsoLean = 0.02;
        fElbow = { x: 26, y: -104 + bob };
        fHand = { x: 42, y: -116 + bob };
        bElbow = { x: -18, y: -100 + bob };
        bHand = { x: -30, y: -120 + bob };
      } else if (f.id === 'hakari') {
        // Loose rhythmic jackpot street-fighter groove!
        const groove = Math.sin(f.animTime * 8.5) * 4;
        hipY = -76 + Math.abs(groove);
        torsoLean = 0.04 + Math.sin(f.animTime * 4.25) * 0.05;
        fElbow = { x: 24, y: -102 + groove };
        fHand = { x: 32, y: -122 + groove };
        bElbow = { x: -14, y: -100 - groove };
        bHand = { x: 12, y: -118 - groove };
      } else if (f.id === 'nanami') {
        // Composed poised Ratio stance with blunt cleaver vertical
        torsoLean = 0.04;
        fElbow = { x: 22, y: -98 + bob };
        fHand = { x: 32, y: -112 + bob };
        bElbow = { x: -14, y: -94 + bob };
        bHand = { x: -12, y: -76 + bob };
        drawWeapon = true;
        weaponAngle = -1.15;
      } else {
        const swayB = Math.sin(f.animTime * 4.5) * 3;
        fHand.y += swayB;
        bHand.y -= swayB * 0.6;
      }
    } else if (f.state === 'run') {
      const cyc = f.animTime * 15;
      hipY = -75 + Math.abs(Math.sin(cyc)) * -6;
      torsoLean = 0.28;
      fKnee = { x: 18 + Math.sin(cyc) * 20, y: -39 };
      fFoot = { x: 12 + Math.sin(cyc - 0.5) * 36, y: -4 - Math.max(0, Math.cos(cyc)) * 16 };
      bKnee = { x: -12 - Math.sin(cyc) * 20, y: -39 };
      bFoot = { x: -16 - Math.sin(cyc - 0.5) * 36, y: -4 - Math.max(0, -Math.cos(cyc)) * 16 };
      fElbow = { x: 16 - Math.sin(cyc) * 14, y: -104 };
      fHand = { x: 30 - Math.sin(cyc) * 18, y: -118 };
      bElbow = { x: -18 + Math.sin(cyc) * 14, y: -102 };
      bHand = { x: -4 + Math.sin(cyc) * 20, y: -114 };
    } else if (f.state === 'jump') {
      hipY = -82;
      torsoLean = 0.14;
      fKnee = { x: 26, y: -56 };
      fFoot = { x: 16, y: -22 };
      bKnee = { x: -16, y: -46 };
      bFoot = { x: -28, y: -12 };
      fElbow = { x: 22, y: -118 };
      fHand = { x: 34, y: -138 };
      bElbow = { x: -20, y: -112 };
      bHand = { x: -32, y: -102 };
    } else if (f.state === 'dash') {
      hipY = -72;
      torsoLean = 0.48;
      fKnee = { x: 30, y: -40 };
      fFoot = { x: 40, y: -6 };
      bKnee = { x: -24, y: -46 };
      bFoot = { x: -46, y: -18 };
      fElbow = { x: 12, y: -98 };
      fHand = { x: -18, y: -92 };
      bElbow = { x: -26, y: -104 };
      bHand = { x: -52, y: -94 };
    } else if (f.state === 'block') {
      hipY = -70;
      torsoLean = -0.1;
      fKnee = { x: 24, y: -38 };
      fFoot = { x: 28, y: -3 };
      bKnee = { x: -20, y: -38 };
      bFoot = { x: -28, y: -3 };
      fElbow = { x: 22, y: -98 };
      fHand = { x: 26, y: -130 };
      bElbow = { x: 10, y: -96 };
      bHand = { x: 20, y: -126 };
    } else if (f.state === 'counter') {
      hipY = -74;
      torsoLean = 0.02;
      fKnee = { x: 22, y: -40 };
      fFoot = { x: 28, y: -3 };
      bKnee = { x: -20, y: -40 };
      bFoot = { x: -28, y: -3 };
      fElbow = { x: 18, y: -102 };
      fHand = { x: 12, y: -124 };
      bElbow = { x: -12, y: -102 };
      bHand = { x: 8, y: -124 };
    } else if (f.state === 'light1') {
      const ext = p < 0.25 ? p / 0.25 : p > 0.72 ? (1 - p) / 0.28 : 1;
      if (v === 'air') {
        // Flying diagonal jump kick!
        torsoLean = -0.25 * ext;
        hipY = -86;
        bKnee = { x: -18, y: -62 };
        bFoot = { x: -28, y: -32 };
        fKnee = { x: 28 + ext * 16, y: -74 };
        fFoot = { x: 42 + ext * 44, y: -56 + ext * 8 };
        if (p >= 0.15 && p <= 0.75) {
          smear = { cx: 18, cy: -74, r: 74, a1: -0.35, a2: 0.45, t: 18, col: rim, alpha: 0.78 };
        }
      } else if (v === 'sweep') {
        // Crouched floor-skimming low sweep!
        hipY = -48;
        torsoLean = -0.32 * ext;
        bKnee = { x: -20, y: -26 };
        bFoot = { x: -24, y: -3 };
        fKnee = { x: 26 + ext * 14, y: -24 };
        fFoot = { x: 34 + ext * 50, y: -6 };
        fElbow = { x: -14, y: -58 };
        fHand = { x: -30, y: -14 };
        if (p >= 0.18 && p <= 0.78) {
          smear = { cx: 12, cy: -22, r: 76, a1: -0.18, a2: 0.26, t: 16, col: rim, alpha: 0.8 };
        }
      } else if (v === 'step') {
        // Forward lunging step-in palm/straight
        hipX = 12 * ext;
        torsoLean = 0.34 * ext;
        fKnee = { x: 34, y: -40 };
        fFoot = { x: 42, y: -3 };
        bKnee = { x: -18, y: -42 };
        bFoot = { x: -36, y: -3 };
        fElbow = { x: 26 + ext * 26, y: -116 };
        fHand = { x: 38 + ext * 52, y: -120 };
        bElbow = { x: -16, y: -102 };
        bHand = { x: 4, y: -118 };
        drawWeapon = true;
        weaponAngle = -0.05;
        if (p >= 0.18 && p <= 0.75) {
          smear = { cx: 28, cy: -118, r: 68, a1: -0.38, a2: 0.24, t: 15, col: rim, alpha: 0.82 };
        }
      } else {
        // Neutral snapping straight jab!
        hipX = 6 * ext;
        torsoLean = 0.22 * ext;
        fKnee = { x: 26, y: -42 };
        fFoot = { x: 34, y: -3 };
        bKnee = { x: -18, y: -42 };
        bFoot = { x: -30, y: -3 };
        fElbow = { x: 22 + ext * 22, y: -120 };
        fHand = { x: 34 + ext * 48, y: -124 };
        bElbow = { x: -8, y: -104 };
        bHand = { x: 10, y: -124 };
        drawWeapon = true;
        weaponAngle = -0.15;
        if (p >= 0.16 && p <= 0.72) {
          smear = { cx: 24, cy: -122, r: 64, a1: -0.4, a2: 0.15, t: 14, col: rim, alpha: 0.78 };
        }
      }
    } else if (f.state === 'light2') {
      const ext = p < 0.28 ? p / 0.28 : p > 0.75 ? (1 - p) / 0.25 : 1;
      if (v === 'air') {
        torsoLean = -0.18 * ext;
        hipY = -88;
        bKnee = { x: -20, y: -60 };
        bFoot = { x: -32, y: -28 };
        fKnee = { x: 26 + ext * 20, y: -82 };
        fFoot = { x: 38 + ext * 48, y: -50 };
        if (p >= 0.16 && p <= 0.78) {
          smear = { cx: 14, cy: -80, r: 78, a1: -0.6, a2: 0.35, t: 20, col: rim, alpha: 0.85 };
        }
      } else if (v === 'sweep') {
        hipY = -44;
        torsoLean = -0.38 * ext;
        fKnee = { x: -16, y: -24 };
        fFoot = { x: -22, y: -3 };
        bKnee = { x: 28 + ext * 16, y: -22 };
        bFoot = { x: 34 + ext * 54, y: -6 };
        bElbow = { x: -18, y: -56 };
        bHand = { x: -34, y: -12 };
        if (p >= 0.18 && p <= 0.78) {
          smear = { cx: 10, cy: -22, r: 80, a1: -0.22, a2: 0.32, t: 18, col: rim, alpha: 0.86 };
        }
      } else if (v === 'step') {
        // Rising knee strike / uppercut lunge!
        hipX = 14 * ext;
        torsoLean = 0.26 * ext;
        bKnee = { x: -18, y: -42 };
        bFoot = { x: -30, y: -3 };
        fKnee = { x: 24 + ext * 22, y: -74 - ext * 18 };
        fFoot = { x: 20 + ext * 14, y: -36 - ext * 18 };
        bElbow = { x: 24 + ext * 16, y: -116 };
        bHand = { x: 38 + ext * 26, y: -144 };
        drawWeapon = true;
        weaponAngle = -1.05;
        if (p >= 0.16 && p <= 0.76) {
          smear = { cx: 18, cy: -98, r: 68, a1: 0.45, a2: -0.95, t: 19, col: rim, alpha: 0.84 };
        }
      } else {
        // Neutral driving cross hook / elbow slash!
        hipX = 10 * ext;
        torsoLean = 0.3 * ext;
        fKnee = { x: 28, y: -42 };
        fFoot = { x: 38, y: -3 };
        bKnee = { x: -20, y: -44 };
        bFoot = { x: -34, y: -3 };
        bElbow = { x: 18 + ext * 26, y: -116 };
        bHand = { x: 26 + ext * 56, y: -120 };
        fElbow = { x: -14, y: -102 };
        fHand = { x: -28, y: -114 };
        drawWeapon = true;
        weaponAngle = 0.2;
        if (p >= 0.18 && p <= 0.76) {
          smear = { cx: 22, cy: -118, r: 72, a1: -0.82, a2: 0.32, t: 18, col: rim, alpha: 0.84 };
        }
      }
    } else if (f.state === 'light3') {
      const ext = p < 0.26 ? p / 0.26 : p > 0.76 ? (1 - p) / 0.24 : 1;
      if (v === 'sweep') {
        // Low sickle spin sweep!
        hipY = -42;
        torsoLean = -0.45 * ext;
        bKnee = { x: -14, y: -22 };
        bFoot = { x: -18, y: -3 };
        fKnee = { x: 30 + ext * 18, y: -22 };
        fFoot = { x: 40 + ext * 56, y: -8 };
        fElbow = { x: -22, y: -50 };
        fHand = { x: -38, y: -10 };
        if (p >= 0.15 && p <= 0.8) {
          smear = { cx: 10, cy: -18, r: 88, a1: -0.35, a2: 0.38, t: 22, col: rim, alpha: 0.92 };
        }
      } else if (v === 'air') {
        // Soaring flying side kick!
        hipY = -92;
        torsoLean = -0.42 * ext;
        bKnee = { x: -22, y: -68 };
        bFoot = { x: -38, y: -42 };
        fKnee = { x: 26 + ext * 22, y: -88 };
        fFoot = { x: 36 + ext * 58, y: -84 };
        if (p >= 0.14 && p <= 0.8) {
          smear = { cx: 16, cy: -86, r: 86, a1: -0.45, a2: 0.45, t: 24, col: rim, alpha: 0.92 };
        }
      } else if (f.id === 'yuji') {
        // Yuji's iconic anime Manji Kick — leaning back onto his hand while whipping his crimson heel straight up!
        hipX = 8 * ext;
        hipY = -66;
        torsoLean = -0.78 * ext;
        bKnee = { x: -10, y: -36 };
        bFoot = { x: -18, y: -3 };
        fKnee = { x: 18 + ext * 26, y: -84 - ext * 32 };
        fFoot = { x: 22 + ext * 54, y: -84 - ext * 70 };
        bElbow = { x: -26, y: -46 };
        bHand = { x: -42, y: -6 };
        fElbow = { x: 16, y: -96 };
        fHand = { x: 30, y: -86 };
        if (p >= 0.12 && p <= 0.84) {
          smear = { cx: 14, cy: -90, r: 96, a1: -1.42, a2: 0.18, t: 26, col: '#ef4444', alpha: 0.95 };
        }
      } else {
        // High spinning roundhouse kick (Shadow Fight signature finisher!)
        hipX = 4 * ext;
        hipY = -84;
        torsoLean = -0.42 * ext;
        bKnee = { x: -10, y: -42 };
        bFoot = { x: -18, y: -3 };
        fKnee = { x: 22 + ext * 22, y: -88 - ext * 22 };
        fFoot = { x: 26 + ext * 64, y: -64 - ext * 66 };
        fElbow = { x: 16, y: -104 };
        fHand = { x: 22, y: -82 };
        bElbow = { x: -26, y: -116 };
        bHand = { x: -46, y: -102 };
        drawWeapon = v === 'step' || f.id === 'kashimo';
        weaponAngle = -0.3;
        if (p >= 0.14 && p <= 0.82) {
          smear = { cx: 10, cy: -86, r: 88, a1: -1.15, a2: 0.25, t: 24, col: rim, alpha: 0.92 };
        }
      }
    } else if (f.state === 'heavy') {
      const coil = p < 0.34;
      const ext = coil ? -(p / 0.34) * 0.45 : Math.min(1, (p - 0.34) / 0.24);
      torsoLean = coil ? -0.26 * (p / 0.34) : 0.42 * ext;
      hipX = coil ? -6 : 16 * ext;
      fKnee = { x: 30, y: -42 };
      fFoot = { x: 42, y: -3 };
      bKnee = { x: -22, y: -44 };
      bFoot = { x: -38, y: -3 };
      fElbow = { x: coil ? -22 : -18 + 52 * ext, y: coil ? -136 : -134 + 20 * ext };
      fHand = { x: coil ? -34 : -26 + 100 * ext, y: coil ? -156 : -152 + 36 * ext };
      bElbow = { x: -20, y: -104 };
      bHand = { x: -34, y: -96 };
      drawWeapon = true;
      weaponAngle = coil ? -1.85 : -1.85 + 2.05 * ext;
      if (!coil && p <= 0.86) {
        smear = { cx: 22, cy: -114, r: 94, a1: -1.35, a2: 0.55, t: 26, col: rim, alpha: 0.92 * (1 - (p - 0.34) * 0.55) };
      }
    } else if (f.state === 'special' || f.state === 'steal') {
      const coil = p < 0.28;
      torsoLean = coil ? -0.2 : 0.34;
      fKnee = { x: 28, y: -42 };
      fFoot = { x: 38, y: -3 };
      bKnee = { x: -20, y: -42 };
      bFoot = { x: -34, y: -3 };
      if (f.id === 'gojo') {
        // Iconic Hollow Purple convergence pose (two fingers raised straight forward!)
        fElbow = { x: coil ? 4 : 36, y: -122 };
        fHand = { x: coil ? 18 : 74, y: -126 };
        bElbow = { x: coil ? -14 : 26, y: -120 };
        bHand = { x: coil ? -2 : 66, y: -124 };
      } else {
        fElbow = { x: coil ? -10 : 32, y: -114 };
        fHand = { x: coil ? -4 : 68, y: -120 };
        bElbow = { x: coil ? 18 : -16, y: -112 };
        bHand = { x: coil ? 34 : 18, y: -116 };
      }
      drawWeapon = true;
      weaponAngle = -0.15;
    } else if (f.state === 'domain') {
      hipY = -80;
      torsoLean = f.id === 'sukuna' ? -0.06 : -0.02;
      fKnee = { x: 18, y: -42 };
      fFoot = { x: 22, y: -3 };
      bKnee = { x: -16, y: -42 };
      bFoot = { x: -22, y: -3 };
      if (f.id === 'gojo') {
        // Iconic Unlimited Void single-hand crossed finger sign raised near chin!
        fElbow = { x: 22, y: -114 };
        fHand = { x: 26, y: -146 };
        bElbow = { x: -18, y: -96 };
        bHand = { x: -12, y: -74 };
      } else if (f.id === 'sukuna') {
        // Enma-ten Malevolent Shrine crossed-hand mudra at chest!
        fElbow = { x: 24, y: -108 };
        fHand = { x: 14, y: -124 };
        bElbow = { x: -22, y: -108 };
        bHand = { x: 12, y: -126 };
      } else if (f.id === 'megumi') {
        // Chimera Shadow Garden interlocked hand sign!
        fElbow = { x: 20, y: -104 };
        fHand = { x: 20, y: -118 };
        bElbow = { x: -6, y: -104 };
        bHand = { x: 18, y: -120 };
      } else {
        fElbow = { x: 20, y: -108 };
        fHand = { x: 16, y: -136 };
        bElbow = { x: -12, y: -108 };
        bHand = { x: 8, y: -134 };
      }
    } else if (f.state === 'world_cut') {
      // True Form Heian Sukuna: upper arms cast the Enma-ten chant, lower arms lock aim forward to cleave the world!
      const wcSevered = p >= 0.48;
      hipY = -82;
      torsoLean = wcSevered ? 0.3 : -0.1;
      headTilt = wcSevered ? 0.08 : -0.14;
      fKnee = { x: 24, y: -42 };
      fFoot = { x: 34, y: -3 };
      bKnee = { x: -20, y: -42 };
      bFoot = { x: -32, y: -3 };
      fElbow = wcSevered ? { x: 38, y: -116 } : { x: 26, y: -112 };
      fHand = wcSevered ? { x: 84, y: -128 } : { x: 18, y: -134 };
      bElbow = wcSevered ? { x: -26, y: -114 } : { x: -24, y: -112 };
      bHand = wcSevered ? { x: -42, y: -104 } : { x: 14, y: -134 };
    } else if (f.state === 'hurt') {
      hipY = -74;
      torsoLean = -0.34;
      headTilt = -0.28;
      fKnee = { x: 20, y: -40 };
      fFoot = { x: 26, y: -3 };
      bKnee = { x: -18, y: -40 };
      bFoot = { x: -32, y: -3 };
      fElbow = { x: 8, y: -96 };
      fHand = { x: -8, y: -76 };
      bElbow = { x: -26, y: -102 };
      bHand = { x: -42, y: -88 };
    } else if (f.state === 'ko') {
      ctx.rotate(-Math.PI * 0.48);
      ctx.translate(-34, 14);
    } else if (f.state === 'victory') {
      hipY = -80 + Math.sin(f.animTime * 3) * 2;
      torsoLean = -0.05;
      fKnee = { x: 18, y: -42 };
      fFoot = { x: 22, y: -3 };
      bKnee = { x: -16, y: -42 };
      bFoot = { x: -22, y: -3 };
      fElbow = { x: 20, y: -122 };
      fHand = { x: 26, y: -156 };
      bElbow = { x: -16, y: -102 };
      bHand = { x: -6, y: -84 };
    }

    // Dynamic velocity-reactive cloth tails & anime haori physics behind fighter!
    const velLag = Math.max(-44, Math.min(44, -(f.vx * f.facing) * 0.068));
    const sway = Math.sin(f.animTime * 8) * 7;
    const flowX = velLag + sway * 0.55;
    if (f.id === 'yuji') {
      ctx.fillStyle = isFlash ? '#fff' : '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(hipX - 10, hipY - 46);
      ctx.quadraticCurveTo(hipX - 34 + flowX * 0.6, hipY - 32 + sway * 0.4, hipX - 48 + flowX, hipY - 12 + sway);
      ctx.lineTo(hipX - 24 + flowX * 0.5, hipY - 14 + sway * 0.5);
      ctx.closePath();
      ctx.fill();
    } else if (f.id === 'sukuna') {
      const coatGrad = ctx.createLinearGradient(hipX - 60 + flowX, hipY, hipX, hipY + 60);
      coatGrad.addColorStop(0, isFlash ? '#fff' : '#7f1d1d');
      coatGrad.addColorStop(1, isFlash ? '#fff' : '#1a0404');
      ctx.fillStyle = coatGrad;
      ctx.beginPath();
      ctx.moveTo(hipX - 12, hipY - 14);
      ctx.quadraticCurveTo(hipX - 44 + flowX * 0.55, hipY + 14 + sway * 0.5, hipX - 62 + flowX, hipY + 62 + sway);
      ctx.lineTo(hipX - 14 + flowX * 0.35, hipY + 52 + sway * 0.4);
      ctx.closePath();
      ctx.fill();
    } else if (f.id === 'dabura') {
      // Sweeping dark-gold Deskunte warlord cape billowing with light-speed momentum!
      const mantleGrad = ctx.createLinearGradient(hipX - 68 + flowX * 1.15, hipY - 46, hipX, hipY + 64);
      mantleGrad.addColorStop(0, isFlash ? '#fff' : '#18141f');
      mantleGrad.addColorStop(0.7, isFlash ? '#fff' : '#09080c');
      mantleGrad.addColorStop(1, isFlash ? '#fff' : '#b45309');
      ctx.fillStyle = mantleGrad;
      ctx.beginPath();
      ctx.moveTo(hipX - 14, hipY - 46);
      ctx.quadraticCurveTo(hipX - 54 + flowX * 0.7, hipY + 6 + sway * 0.4, hipX - 78 + flowX * 1.25, hipY + 58 + sway);
      ctx.lineTo(hipX - 24 + flowX * 0.55, hipY + 52 + sway * 0.5);
      ctx.lineTo(hipX - 8, hipY - 6);
      ctx.closePath();
      ctx.fill();
    } else if (f.id === 'gojo' || f.id === 'kenjaku') {
      ctx.fillStyle = isFlash ? '#fff' : f.id === 'kenjaku' ? '#0f0c20' : '#090f1d';
      ctx.beginPath();
      ctx.moveTo(hipX - 12, hipY - 12);
      ctx.quadraticCurveTo(hipX - 32 + flowX * 0.55, hipY + 14 + sway * 0.4, hipX - 44 + flowX, hipY + 48 + sway * 0.7);
      ctx.lineTo(hipX + 8 + flowX * 0.3, hipY + 40);
      ctx.lineTo(hipX + 12, hipY - 8);
      ctx.closePath();
      ctx.fill();
    }

    // Back leg
    this.drawLimbSegment(ctx, hipX - 7, hipY, bKnee.x, bKnee.y, 10.5, 8, pantsBase, pantsShade);
    this.drawLimbSegment(ctx, bKnee.x, bKnee.y, bFoot.x, bFoot.y, 8.2, 6, pantsBase, pantsShade);
    ctx.fillStyle = isFlash ? '#fff' : f.id === 'yuji' ? '#dc2626' : f.id === 'sukuna' ? '#1c1917' : '#09090b';
    ctx.beginPath();
    ctx.ellipse(bFoot.x + 5, bFoot.y + 1, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Front leg
    this.drawLimbSegment(ctx, hipX + 7, hipY, fKnee.x, fKnee.y, 11, 8.5, pantsBase, pantsShade, rim);
    this.drawLimbSegment(ctx, fKnee.x, fKnee.y, fFoot.x, fFoot.y, 8.6, 6.2, pantsBase, pantsShade, rim);
    const footAng = (f.state === 'light3' && v !== 'sweep') || (f.state === 'light1' && v === 'air') ? -0.45 : 0;
    ctx.fillStyle = isFlash ? '#fff' : f.id === 'yuji' ? '#ef4444' : f.id === 'sukuna' ? '#1c1917' : '#09090b';
    ctx.beginPath();
    ctx.ellipse(fFoot.x + 5, fFoot.y + 1, 12, 5.5, footAng, 0, Math.PI * 2);
    ctx.fill();
    if (f.id === 'yuji' && !isFlash) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(fFoot.x - 4, fFoot.y + 2, 18, 2.5);
    }

    // True Form Heian Sukuna — Lower back arm (3rd arm!)
    if (f.id === 'sukuna') {
      const lowSw = Math.sin(f.animTime * 4.5) * 4;
      const bLowElbow =
        f.state === 'world_cut'
          ? { x: -28, y: hipY - 12 }
          : f.state === 'domain'
          ? { x: -26, y: hipY - 10 }
          : f.state === 'light1' || f.state === 'light2' || f.state === 'heavy'
          ? { x: -24, y: hipY - 18 }
          : { x: -28, y: hipY - 14 + lowSw * 0.5 };
      const bLowHand =
        f.state === 'world_cut'
          ? { x: 14, y: hipY - 26 }
          : f.state === 'domain'
          ? { x: 8, y: hipY - 24 }
          : f.state === 'light1' || f.state === 'light2' || f.state === 'heavy'
          ? { x: 22, y: hipY - 24 }
          : { x: -42, y: hipY + 4 + lowSw };
      this.drawLimbSegment(ctx, hipX - 14, hipY - 28, bLowElbow.x, bLowElbow.y, 7.8, 6.4, skinShade, '#05080f');
      this.drawLimbSegment(ctx, bLowElbow.x, bLowElbow.y, bLowHand.x, bLowHand.y, 6.6, 5.2, skinShade, '#05080f');
      if (!isFlash) {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(bLowElbow.x - 3, bLowElbow.y - 2);
        ctx.lineTo(bLowElbow.x + 3, bLowElbow.y + 3);
        ctx.stroke();
      }
      ctx.fillStyle = skinShade;
      ctx.beginPath();
      ctx.arc(bLowHand.x, bLowHand.y, 5.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Back arm (upper)
    const bArmBase = f.id === 'sukuna' ? skinShade : f.id === 'toji' ? '#111827' : outfitShade;
    this.drawLimbSegment(ctx, hipX - 10, hipY - 46, bElbow.x, bElbow.y, f.id === 'sukuna' ? 9.2 : 8, 6.5, bArmBase, '#05080f');
    this.drawLimbSegment(ctx, bElbow.x, bElbow.y, bHand.x, bHand.y, f.id === 'sukuna' ? 7.4 : 6.5, 5.2, f.id === 'sukuna' ? skinShade : bArmBase, '#05080f');
    if (f.id === 'sukuna' && !isFlash) {
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bElbow.x - 3, bElbow.y - 2);
      ctx.lineTo(bElbow.x + 3, bElbow.y + 2);
      ctx.stroke();
    }
    ctx.fillStyle = skinShade;
    ctx.beginPath();
    ctx.arc(bHand.x, bHand.y, f.id === 'sukuna' ? 6.6 : 5.8, 0, Math.PI * 2);
    ctx.fill();

    // Articulated Torso + Head pivot
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(torsoLean);

    // Yuta's katana scabbard slung across back when idle/moving
    if (f.id === 'yuta' && !drawWeapon && !isFlash) {
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-26, -66);
      ctx.lineTo(18, 8);
      ctx.stroke();
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-26, -66);
      ctx.lineTo(-18, -52);
      ctx.stroke();
    }

    // Athletic tapered torso (True Form Sukuna has a massive broad Heian Era torso!)
    const shoulderW = f.id === 'sukuna' ? 24.5 : f.id === 'toji' ? 21 : f.id === 'nanami' ? 19.5 : 17.5;
    const waistW = f.id === 'sukuna' ? 14.5 : f.id === 'jogo' ? 12 : 12.5;
    const tGrad = ctx.createLinearGradient(-shoulderW, -52, shoulderW, 0);
    tGrad.addColorStop(0, outfitShade);
    tGrad.addColorStop(0.55, outfitBase);
    tGrad.addColorStop(1, this.blendHint(outfitBase, rim, 0.2));

    ctx.fillStyle = f.id === 'sukuna' ? skinBase : tGrad;
    ctx.beginPath();
    ctx.moveTo(-shoulderW, -50);
    ctx.quadraticCurveTo(0, -56, shoulderW, -50);
    ctx.quadraticCurveTo(shoulderW * 0.92, -26, waistW, 4);
    ctx.lineTo(-waistW, 4);
    ctx.quadraticCurveTo(-shoulderW * 0.92, -26, -shoulderW, -50);
    ctx.closePath();
    ctx.fill();

    // Fighter-specific authentic clothing/anatomy overlays
    if (f.id === 'sukuna' && !isFlash) {
      // Sculpted bare-chested upper torso shading
      const pecGrad = ctx.createLinearGradient(-shoulderW, -48, shoulderW, -4);
      pecGrad.addColorStop(0, skinShade);
      pecGrad.addColorStop(0.5, skinBase);
      pecGrad.addColorStop(1, '#fce7d6');
      ctx.fillStyle = pecGrad;
      ctx.fill();
      // Pec / abs linework
      ctx.strokeStyle = 'rgba(120, 72, 48, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-14, -34);
      ctx.quadraticCurveTo(0, -29, 14, -34);
      ctx.moveTo(0, -32);
      ctx.lineTo(0, -6);
      ctx.stroke();
      // Signature black King of Curses tattoo bands!
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-22, -44);
      ctx.lineTo(-7, -34);
      ctx.moveTo(22, -44);
      ctx.lineTo(7, -34);
      ctx.moveTo(-14, -24);
      ctx.lineTo(14, -24);
      ctx.stroke();

      // True Form Heian Era gaping belly mouth with fangs!
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(2, -14, 11.5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      for (let tx = -6; tx <= 8; tx += 3.5) {
        ctx.fillRect(tx, -18.5, 2, 2.8);
        ctx.fillRect(tx, -12.3, 2, 2.5);
      }

      // Open dark kimono obi belt
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-waistW - 2, -6, waistW * 2 + 4, 12);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(-waistW - 2, -6, waistW * 2 + 4, 3);
    } else if (f.id === 'yuji' && !isFlash) {
      // Crimson hoodie collar
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.ellipse(2, -50, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (f.id === 'modulo_yuji' && !isFlash) {
      // Dark hooded cloak collar & flowing crimson battle scarf
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.moveTo(-22, -54);
      ctx.lineTo(18, -54);
      ctx.lineTo(22, -38);
      ctx.lineTo(-26, -34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.ellipse(2, -49, 20, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Flowing crimson scarf tail whipping behind
      const wave = Math.sin(time * 9) * 6;
      ctx.beginPath();
      ctx.moveTo(-14, -48);
      ctx.quadraticCurveTo(-36, -42 + wave, -52, -24 + wave * 1.4);
      ctx.lineTo(-42, -18 + wave * 1.2);
      ctx.quadraticCurveTo(-28, -34 + wave, -8, -44);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(2, -50);
      ctx.lineTo(2, 2);
      ctx.stroke();
    } else if (f.id === 'gojo' && !isFlash) {
      // High sleek Jujutsu collar & central zip seam
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-10, -58, 20, 10);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(4, -56);
      ctx.lineTo(4, 2);
      ctx.stroke();
    } else if (f.id === 'nanami' && !isFlash) {
      // White dress shirt V + iconic yellow-spotted blue tie
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-6, -52);
      ctx.lineTo(8, -52);
      ctx.lineTo(2, -22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(0, -50);
      ctx.lineTo(4, -50);
      ctx.lineTo(6, -18);
      ctx.lineTo(2, -12);
      ctx.lineTo(-2, -18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#eab308';
      ctx.fillRect(1, -38, 2.5, 2.5);
      ctx.fillRect(2, -26, 2.5, 2.5);
    } else if (f.id === 'toji' && !isFlash) {
      // Tight dark compression shirt showing athletic contours + weapon belt
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-14, -34);
      ctx.quadraticCurveTo(0, -29, 14, -34);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-waistW - 1, -2, waistW * 2 + 2, 7);
    } else if (f.id === 'yuta' && !isFlash) {
      // Dark collar accent on crisp white zip jacket
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-10, -56, 20, 8);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(4, -48);
      ctx.lineTo(4, 2);
      ctx.stroke();
    } else if (f.id === 'jogo' && !isFlash) {
      // Magma glow at collar
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-8, -52, 16, 4);
    } else if (!isFlash) {
      // Megumi sleek high collar + emerald trim
      ctx.fillStyle = trimColor;
      ctx.fillRect(-14, -52, 28, 3.5);
    }

    // Subtle rim light down leading edge of torso
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(shoulderW, -50);
    ctx.quadraticCurveTo(shoulderW * 0.92, -26, waistW, 4);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Neck + Head
    ctx.save();
    ctx.translate(2, -55);
    ctx.rotate(headTilt);
    this.drawLimbSegment(ctx, 0, 2, 1, -12, 6.2, 5.2, skinBase, skinShade);

    if (f.id === 'jogo' && !isFlash) {
      // Volcanic flat-top crater head with glowing magma vent & single fierce eye
      ctx.fillStyle = '#44403c';
      ctx.beginPath();
      ctx.moveTo(-15, -24);
      ctx.lineTo(-10, -34);
      ctx.lineTo(10, -34);
      ctx.lineTo(16, -24);
      ctx.quadraticCurveTo(17, -6, 0, -4);
      ctx.quadraticCurveTo(-16, -6, -15, -24);
      ctx.closePath();
      ctx.fill();
      // Lava glow at top crater
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(0, -34, 9, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cyclops eye
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(8, -16, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(9.5, -16, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sculpted human head & jawline
      ctx.fillStyle = skinBase;
      ctx.beginPath();
      ctx.ellipse(0, -17, 13.5, 16, 0.05, 0, Math.PI * 2);
      ctx.fill();

      if (f.id === 'gojo' && !isFlash) {
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.roundRect(-14, -24, 29, 10.5, 2.5);
        ctx.fill();
        // Subtle Six Eyes cyan shimmer
        ctx.fillStyle = 'rgba(125, 211, 252, 0.96)';
        ctx.fillRect(5, -19.5, 6, 2);
      } else if (f.id === 'sukuna' && !isFlash) {
        // Heian True Form stony right-side mask ridge covering two right eyes!
        ctx.fillStyle = '#a8a29e';
        ctx.strokeStyle = '#44403c';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(-2, -19, 8.5, 11.5, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Forehead & cheek curse tattoos
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(-4, -24);
        ctx.lineTo(4, -27);
        ctx.lineTo(11, -23);
        ctx.moveTo(2, -14);
        ctx.lineTo(12, -14);
        ctx.moveTo(4, -10);
        ctx.lineTo(10, -7);
        ctx.stroke();
        // Piercing 4 crimson eyes (both visible sets glowing fiercely!)
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(8, -19, 2.3, 0, Math.PI * 2);
        ctx.arc(9.5, -13.5, 1.5, 0, Math.PI * 2);
        ctx.arc(-1, -20.5, 1.9, 0, Math.PI * 2);
        ctx.arc(0.5, -14.5, 1.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.id === 'dabura' && !isFlash) {
        // Towering Deskunte warlord horns, glowing gold markings, long earlobe, and vertical slit eyes!
        ctx.fillStyle = '#e7e5e4';
        ctx.beginPath();
        ctx.moveTo(-10, -28);
        ctx.quadraticCurveTo(-20, -48, -8, -56);
        ctx.quadraticCurveTo(-4, -40, -1, -30);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(4, -29);
        ctx.quadraticCurveTo(18, -50, 20, -56);
        ctx.quadraticCurveTo(12, -38, 11, -27);
        ctx.closePath();
        ctx.fill();
        // Tribal gold forehead & cheek marks
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-3, -27);
        ctx.lineTo(8, -27);
        ctx.moveTo(2, -13);
        ctx.lineTo(10, -10);
        ctx.stroke();
        // Long Deskunte earlobe
        ctx.fillStyle = skinShade;
        ctx.beginPath();
        ctx.ellipse(-11, -13, 2.5, 7, 0.2, 0, Math.PI * 2);
        ctx.fill();
        // Glowing vertical slit eye
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.ellipse(8, -18, 3.2, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#09090b';
        ctx.fillRect(7.4, -20.5, 1.3, 5);
      } else if (f.id === 'kenjaku' && !isFlash) {
        // Iconic forehead brain-hop stitch scar!
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-12, -24);
        ctx.lineTo(12, -24);
        for (let sx = -9; sx <= 9; sx += 4.5) {
          ctx.moveTo(sx, -26.5);
          ctx.lineTo(sx, -21.5);
        }
        ctx.stroke();
        ctx.fillStyle = '#818cf8';
        ctx.beginPath();
        ctx.ellipse(7.5, -17.5, 2.2, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.id === 'kashimo' && !isFlash) {
        // Electric cyan twintail hair buns & lightning-spark eye
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(-13, -31, 6, 0, Math.PI * 2);
        ctx.arc(8, -34, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cffafe';
        ctx.beginPath();
        ctx.arc(7.5, -18, 2.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.id === 'nanami' && !isFlash) {
        // Green-tinted signature oval glasses
        ctx.fillStyle = '#34d399';
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(7.5, -18, 4.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (f.id === 'modulo_yuji' && !isFlash) {
        // Battle-hardened scar across bridge of nose & piercing golden-crimson eyes
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-2, -14);
        ctx.lineTo(11, -13);
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.ellipse(7.5, -18, 2.7, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(8.1, -18, 1.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (!isFlash) {
        ctx.fillStyle =
          f.id === 'megumi'
            ? '#10b981'
            : f.id === 'yorozu'
            ? '#ec4899'
            : f.id === 'hakari'
            ? '#4ade80'
            : '#0f172a';
        ctx.beginPath();
        ctx.ellipse(7.5, -18, 2.2, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stylized realistic layered hair
      ctx.fillStyle = hairColor;
      ctx.beginPath();
      if (f.id === 'gojo') {
        ctx.moveTo(-15, -20);
        ctx.lineTo(-20, -34);
        ctx.lineTo(-10, -30);
        ctx.lineTo(-4, -44);
        ctx.lineTo(4, -33);
        ctx.lineTo(13, -42);
        ctx.lineTo(16, -28);
        ctx.lineTo(22, -30);
        ctx.lineTo(14, -22);
        ctx.closePath();
      } else if (f.id === 'sukuna' || f.id === 'modulo_yuji') {
        ctx.moveTo(-15, -18);
        ctx.lineTo(-22, -31);
        ctx.lineTo(-12, -34);
        ctx.lineTo(-14, -42);
        ctx.lineTo(-2, -34);
        ctx.lineTo(7, -42);
        ctx.lineTo(13, -31);
        ctx.lineTo(19, -33);
        ctx.lineTo(12, -22);
        ctx.closePath();
      } else if (f.id === 'megumi') {
        ctx.moveTo(-16, -16);
        ctx.lineTo(-25, -28);
        ctx.lineTo(-13, -32);
        ctx.lineTo(-10, -45);
        ctx.lineTo(0, -34);
        ctx.lineTo(9, -43);
        ctx.lineTo(13, -30);
        ctx.lineTo(22, -28);
        ctx.lineTo(14, -20);
        ctx.closePath();
      } else if (f.id === 'nanami') {
        // Neat side-part blonde hair
        ctx.moveTo(-15, -18);
        ctx.quadraticCurveTo(-14, -36, 4, -36);
        ctx.lineTo(15, -28);
        ctx.lineTo(12, -22);
        ctx.lineTo(-2, -26);
        ctx.closePath();
      } else {
        ctx.moveTo(-15, -18);
        ctx.lineTo(-19, -30);
        ctx.lineTo(-7, -36);
        ctx.lineTo(0, -42);
        ctx.lineTo(9, -33);
        ctx.lineTo(18, -34);
        ctx.lineTo(14, -22);
        ctx.closePath();
      }
      ctx.fill();
    }
    ctx.restore(); // end head

    ctx.restore(); // end torso

    // True Form Heian Sukuna — Lower front arm (4th arm!)
    if (f.id === 'sukuna') {
      const lowSw = Math.cos(f.animTime * 4.5) * 4;
      const wcSever = f.state === 'world_cut' && p >= 0.48;
      const fLowElbow =
        f.state === 'world_cut'
          ? wcSever
            ? { x: 34, y: hipY - 12 }
            : { x: 26, y: hipY - 10 }
          : f.state === 'domain'
          ? { x: 28, y: hipY - 10 }
          : f.state === 'light1' || f.state === 'light2' || f.state === 'heavy'
          ? { x: 32, y: hipY - 16 }
          : { x: 26, y: hipY - 14 + lowSw * 0.5 };
      const fLowHand =
        f.state === 'world_cut'
          ? wcSever
            ? { x: 76, y: hipY - 18 }
            : { x: 14, y: hipY - 26 }
          : f.state === 'domain'
          ? { x: 14, y: hipY - 24 }
          : f.state === 'light1' || f.state === 'light2' || f.state === 'heavy'
          ? { x: 64, y: hipY - 20 }
          : { x: 42, y: hipY - 4 + lowSw };
      this.drawLimbSegment(ctx, hipX + 14, hipY - 28, fLowElbow.x, fLowElbow.y, 8.6, 6.8, skinBase, outfitShade, rim);
      this.drawLimbSegment(ctx, fLowElbow.x, fLowElbow.y, fLowHand.x, fLowHand.y, 7.2, 5.6, skinBase, outfitShade, rim);
      if (!isFlash) {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(fLowElbow.x - 3, fLowElbow.y - 2);
        ctx.lineTo(fLowElbow.x + 3, fLowElbow.y + 3);
        ctx.stroke();
      }
      ctx.fillStyle = skinBase;
      ctx.beginPath();
      ctx.arc(fLowHand.x, fLowHand.y, 6.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Front arm (upper)
    const fArmBase = f.id === 'sukuna' ? skinBase : f.id === 'toji' ? '#18181b' : outfitBase;
    this.drawLimbSegment(ctx, hipX + 12, hipY - 46, fElbow.x, fElbow.y, f.id === 'sukuna' ? 10.2 : 8.8, f.id === 'sukuna' ? 7.8 : 7, fArmBase, outfitShade, rim);
    this.drawLimbSegment(ctx, fElbow.x, fElbow.y, fHand.x, fHand.y, f.id === 'sukuna' ? 8.2 : 7.2, f.id === 'sukuna' ? 6.4 : 5.6, f.id === 'sukuna' ? skinBase : fArmBase, outfitShade, rim);

    // Sukuna wrist curse band
    if (f.id === 'sukuna' && !isFlash) {
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(fElbow.x - 3, fElbow.y - 2);
      ctx.lineTo(fElbow.x + 3, fElbow.y + 3);
      ctx.stroke();
    }

    // Active fighter weapon during attacks!
    if (drawWeapon && !isFlash) {
      ctx.save();
      ctx.translate(fHand.x, fHand.y);
      ctx.rotate(weaponAngle);
      if (f.id === 'yuta') {
        // Sleek violet-lit katana
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-10, -2, 14, 4);
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(4, -2.5);
        ctx.lineTo(66, -1.5);
        ctx.lineTo(74, 0.5);
        ctx.lineTo(4, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (f.id === 'nanami') {
        // Signature cloth-wrapped blunt ratio cleaver
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 1.5;
        ctx.fillRect(0, -6, 48, 12);
        ctx.strokeRect(0, -6, 48, 12);
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(16, 0, 2, 0, Math.PI * 2);
        ctx.arc(30, 0, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.id === 'toji') {
        // Inverted Spear of Heaven trident-dagger
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -2);
        ctx.lineTo(44, -2);
        ctx.lineTo(54, 0);
        ctx.lineTo(42, 3);
        ctx.lineTo(26, 3);
        ctx.lineTo(22, 11);
        ctx.lineTo(14, 3);
        ctx.lineTo(0, 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (f.id === 'kashimo') {
        // Charged Nyoi lightning staff crackling with cyan CE
        ctx.strokeStyle = '#0891b2';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.lineTo(64, 0);
        ctx.stroke();
        ctx.strokeStyle = '#ecfeff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.lineTo(64, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Glowing striking fist/hand on attacks
    const attacking = ['light1', 'light2', 'light3', 'heavy', 'special', 'domain', 'steal'].includes(f.state);
    if (attacking) {
      ctx.shadowColor = f.spec.primaryColor;
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = f.id === 'gojo' && f.state === 'idle' ? '#0f172a' : skinBase;
    ctx.beginPath();
    ctx.arc(fHand.x, fHand.y, attacking ? 7.2 : 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Shadow Fight crescent motion smear arc on strikes!
    if (smear) {
      this.drawMotionSmear(
        ctx,
        smear.cx,
        smear.cy,
        smear.r,
        smear.a1,
        smear.a2,
        smear.t,
        smear.col,
        '#ffffff',
        smear.alpha,
      );
    }

    // Guard barrier arc when blocking
    if (f.state === 'block') {
      ctx.save();
      ctx.strokeStyle = f.spec.primaryColor;
      ctx.fillStyle = f.spec.glowColor;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(24, -76, 46, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.globalAlpha = 0.14;
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    if (f.shrugTextTimer > 0 && f.shrugLabel) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.shrugTextTimer * 1.8);
      ctx.font = '700 14px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = f.id === 'gojo' ? '#bae6fd' : '#fecaca';
      ctx.fillText(f.shrugLabel, f.x, f.y - 188 - (1 - Math.min(1, f.shrugTextTimer)) * 14);
      ctx.restore();
    }
  }

  private drawDomainCounterAura(ctx: CanvasRenderingContext2D, f: FighterEntity, groundOffset: number, time: number): void {
    ctx.save();
    if (f.id === 'sukuna') {
      // Hollow Wicker Basket: woven crimson-gold rotating seal cage!
      ctx.translate(0, -82);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate(time * 2.2 + (i * Math.PI) / 4);
        ctx.beginPath();
        ctx.ellipse(0, 0, 74, 34, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.stroke();
    } else if (f.id === 'gojo') {
      // Falling Blossom Emotion: luminous cerulean-white counteraura petals
      ctx.translate(0, -80);
      for (let i = 0; i < 12; i++) {
        const a = time * 4 + (i / 12) * Math.PI * 2;
        const r = 64 + Math.sin(time * 8 + i) * 6;
        ctx.fillStyle = i % 2 === 0 ? '#e0f2fe' : '#38bdf8';
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r, Math.sin(a) * r, 8, 3.5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.7)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // New Shadow Style: Simple Domain inscribed ground ring + vertical shroud
      ctx.translate(0, groundOffset);
      const col = f.id === 'megumi' ? '#34d399' : '#facc15';
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 86, 18, 0, 0, Math.PI * 2);
      ctx.stroke();

      const grad = ctx.createLinearGradient(0, 0, 0, -165);
      grad.addColorStop(0, f.id === 'megumi' ? 'rgba(52, 211, 153, 0.34)' : 'rgba(250, 204, 21, 0.32)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(-86, -165, 172, 165);
    }
    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: Projectile[], time: number): void {
    for (const p of projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      const alpha = Math.min(1, p.life / Math.min(0.18, p.maxLife));
      ctx.globalAlpha = alpha;

      if (p.kind === 'purple' || p.kind === 'stolen_purple') {
        const isStolen = p.kind === 'stolen_purple';
        const outer = ctx.createRadialGradient(0, 0, p.radius * 0.18, 0, 0, p.radius * 1.48);
        outer.addColorStop(0, '#ffffff');
        outer.addColorStop(0.28, isStolen ? '#fb7185' : '#e879f9');
        outer.addColorStop(0.55, isStolen ? '#991b1b' : '#7e22ce');
        outer.addColorStop(0.85, isStolen ? 'rgba(220, 38, 38, 0.5)' : 'rgba(56, 189, 248, 0.5)');
        outer.addColorStop(1, 'rgba(126, 34, 206, 0)');
        ctx.fillStyle = outer;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.48, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isStolen ? '#fecaca' : '#f5d0fe';
        ctx.lineWidth = 4;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(0, 0, p.radius * (0.72 + Math.sin(time * 22 + i) * 0.12), i * 1.5 + time * 8, i * 1.5 + time * 8 + 1.1);
          ctx.stroke();
        }
      } else if (p.kind === 'blue') {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, p.radius * 1.35);
        g.addColorStop(0, '#e0f2fe');
        g.addColorStop(0.45, '#0ea5e9');
        g.addColorStop(1, 'rgba(14, 165, 233, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.85, time * 10, time * 10 + 4.4);
        ctx.stroke();
      } else if (p.kind === 'red') {
        // Cursed Technique Reversal: Red — blinding white-hot crimson repulsion blast
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, p.radius * 1.55);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.26, '#fecaca');
        g.addColorStop(0.52, '#ef4444');
        g.addColorStop(0.8, 'rgba(185, 28, 28, 0.55)');
        g.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.55, 0, Math.PI * 2);
        ctx.fill();

        // Outward repulsion shockwave rings
        ctx.strokeStyle = '#fef2f2';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * (0.65 + (Math.sin(time * 28) * 0.14)), 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 3; i++) {
          const ang = i * 2.1 + time * 14;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius * 1.08, ang, ang + 0.95);
          ctx.stroke();
        }
      } else if (p.kind === 'dismantle') {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-18, 0, p.radius * 0.95, -0.98, 0.98);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(-18, 0, p.radius * 0.95, -0.84, 0.84);
        ctx.stroke();
      } else if (p.kind === 'cleave_grid') {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 5;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(-p.radius, i * 24);
          ctx.lineTo(p.radius, i * 24 + 14);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(i * 24, -p.radius);
          ctx.lineTo(i * 24 - 14, p.radius);
          ctx.stroke();
        }
        ctx.strokeStyle = '#fef2f2';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-p.radius, -12);
        ctx.lineTo(p.radius, 12);
        ctx.moveTo(-12, p.radius);
        ctx.lineTo(12, -p.radius);
        ctx.stroke();
      } else if (p.kind === 'fuga') {
        const g = ctx.createRadialGradient(0, 0, 10, 0, 0, p.radius * 1.45);
        g.addColorStop(0, '#fef9c3');
        g.addColorStop(0.35, '#fb923c');
        g.addColorStop(0.7, '#dc2626');
        g.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 1.8, p.radius * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(p.radius * 1.45, 0);
        ctx.lineTo(-p.radius * 0.8, -14);
        ctx.lineTo(-p.radius * 0.5, 0);
        ctx.lineTo(-p.radius * 0.8, 14);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'nue') {
        ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
        ctx.fillRect(-p.radius * 0.55, -360, p.radius * 1.1, 430);
        ctx.strokeStyle = '#ecfdf5';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, -360);
        for (let y = -320; y <= 60; y += 40) {
          ctx.lineTo((Math.random() - 0.5) * 38, y);
        }
        ctx.stroke();
      } else if (p.kind === 'elephant_jet') {
        // Max Elephant roaring pressurized torrent
        const g = ctx.createLinearGradient(-p.radius * 2, 0, p.radius, 0);
        g.addColorStop(0, 'rgba(56, 189, 248, 0.2)');
        g.addColorStop(0.5, '#0ea5e9');
        g.addColorStop(1, '#e0f2fe');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 1.6, 26, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'rabbit_swarm') {
        for (let i = 0; i < 4; i++) {
          const rx = (i - 1.5) * 24;
          const ry = Math.sin(time * 24 + i) * 14;
          this.drawSingleRabbit(ctx, rx, ry, 0.9, 1, 'white', time * 16 + i);
        }
      } else if (p.kind === 'ox_charge') {
        ctx.fillStyle = '#090d16';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-p.radius, -34, p.radius * 2, 68, 12);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p.radius - 10, -24);
        ctx.lineTo(p.radius + 24, -40);
        ctx.moveTo(p.radius - 10, 24);
        ctx.lineTo(p.radius + 24, 34);
        ctx.stroke();
      } else if (p.kind === 'toad_tongue') {
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(-p.radius * 1.4, 0);
        ctx.lineTo(p.radius, 0);
        ctx.stroke();
        ctx.fillStyle = '#a7f3d0';
        ctx.beginPath();
        ctx.arc(p.radius, 0, 12, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'mahoraga_slash') {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-20, 0, p.radius, -0.9, 0.9);
        ctx.stroke();
        ctx.strokeStyle = '#fefce8';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(-20, 0, p.radius, -0.78, 0.78);
        ctx.stroke();
      } else if (p.kind === 'pure_love') {
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, p.radius * 1.4);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.4, '#c4b5fd');
        g.addColorStop(0.75, '#7c3aed');
        g.addColorStop(1, 'rgba(124, 58, 237, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 1.6, p.radius * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ratio_cut') {
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(-p.radius, -14);
        ctx.lineTo(p.radius, 14);
        ctx.stroke();
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-p.radius * 0.9, -12);
        ctx.lineTo(p.radius * 0.9, 12);
        ctx.stroke();
      } else if (p.kind === 'spear_slash') {
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(-16, 0, p.radius, -0.7, 0.7);
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-16, 0, p.radius * 0.88, -0.55, 0.55);
        ctx.stroke();
      } else if (p.kind === 'meteor') {
        const g = ctx.createRadialGradient(0, 0, 12, 0, 0, p.radius * 1.35);
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.45, '#f97316');
        g.addColorStop(0.8, '#9a3412');
        g.addColorStop(1, 'rgba(154, 52, 18, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.35, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'shadow_wave') {
        ctx.fillStyle = '#05080d';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-p.radius, 35);
        ctx.quadraticCurveTo(0, -p.radius * 1.3, p.radius, 35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'light_lance') {
        // Relativistic hard-light laser lance with trailing shockwave rings & blazing spearhead
        const outer = ctx.createLinearGradient(-p.radius * 3.1, 0, p.radius * 2.2, 0);
        outer.addColorStop(0, 'rgba(245, 158, 11, 0)');
        outer.addColorStop(0.45, 'rgba(245, 158, 11, 0.82)');
        outer.addColorStop(0.8, '#fef08a');
        outer.addColorStop(1, '#ffffff');
        ctx.fillStyle = outer;
        ctx.beginPath();
        ctx.moveTo(p.radius * 2.3, 0);
        ctx.lineTo(-p.radius * 2.9, -p.height * 0.36);
        ctx.lineTo(-p.radius * 2.5, 0);
        ctx.lineTo(-p.radius * 2.9, p.height * 0.36);
        ctx.closePath();
        ctx.fill();

        // Blazing white photon core
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(p.radius * 0.2, 0, p.radius * 1.9, p.height * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();

        // Sonic light-speed shockwave rings
        ctx.strokeStyle = 'rgba(254, 249, 195, 0.88)';
        ctx.lineWidth = 2.6;
        for (const rx of [-p.radius * 1.1, -p.radius * 0.2, p.radius * 0.7]) {
          ctx.beginPath();
          ctx.ellipse(rx, 0, 8, p.height * 0.56, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (p.kind === 'dabura_nova') {
        // Menacing black-sun eclipse singularity with dual spinning corona arcs & horizontal light flare
        const g = ctx.createRadialGradient(0, 0, 14, 0, 0, p.radius * 1.78);
        g.addColorStop(0, '#050507');
        g.addColorStop(0.28, '#09090b');
        g.addColorStop(0.38, '#ffffff');
        g.addColorStop(0.54, '#f59e0b');
        g.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.78, 0, Math.PI * 2);
        ctx.fill();

        // Blinding horizontal lens flare slicing the air
        const flare = ctx.createLinearGradient(-p.radius * 2.6, 0, p.radius * 2.6, 0);
        flare.addColorStop(0, 'rgba(254, 249, 195, 0)');
        flare.addColorStop(0.5, 'rgba(254, 249, 195, 0.92)');
        flare.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = flare;
        ctx.fillRect(-p.radius * 2.6, -5, p.radius * 5.2, 10);

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.88, time * 11, time * 11 + 3.8);
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.16, -time * 9, -time * 9 + 3.2);
        ctx.stroke();
      } else if (p.kind === 'perfect_sphere') {
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.92, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = '#fce7f3';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.08, time * 6, time * 6 + 3.6);
        ctx.stroke();
      } else if (p.kind === 'metal_spear') {
        ctx.fillStyle = '#fce7f3';
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.radius * 1.4, 0);
        ctx.lineTo(-p.radius, -14);
        ctx.lineTo(-p.radius * 0.7, 0);
        ctx.lineTo(-p.radius, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'gravity_crush') {
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, p.radius * 1.25);
        g.addColorStop(0, '#c7d2fe');
        g.addColorStop(0.55, 'rgba(99, 102, 241, 0.7)');
        g.addColorStop(1, 'rgba(99, 102, 241, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#818cf8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'uzumaki') {
        const g = ctx.createRadialGradient(0, 0, 6, 0, 0, p.radius * 1.45);
        g.addColorStop(0, '#09090b');
        g.addColorStop(0.35, '#4f46e5');
        g.addColorStop(0.75, '#a5b4fc');
        g.addColorStop(1, 'rgba(99, 102, 241, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e0e7ff';
        ctx.lineWidth = 3.5;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(0, 0, p.radius * (0.4 + i * 0.22), time * 11 + i, time * 11 + i + 3.5);
          ctx.stroke();
        }
      } else if (p.kind === 'lightning_bolt') {
        ctx.fillStyle = 'rgba(6, 182, 212, 0.24)';
        ctx.fillRect(-p.radius * 0.55, -360, p.radius * 1.1, 440);
        ctx.strokeStyle = '#cffafe';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, -360);
        for (let y = -320; y <= 70; y += 36) {
          ctx.lineTo((Math.random() - 0.5) * 44, y);
        }
        ctx.stroke();
      } else if (p.kind === 'amber_beam') {
        const g = ctx.createLinearGradient(-p.radius * 2, 0, p.radius * 2, 0);
        g.addColorStop(0, 'rgba(6, 182, 212, 0)');
        g.addColorStop(0.4, '#06b6d4');
        g.addColorStop(0.8, '#fef08a');
        g.addColorStop(1, '#ffffff');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 2, p.height * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'shutter_doors') {
        ctx.fillStyle = 'rgba(34, 197, 94, 0.85)';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4;
        ctx.fillRect(-p.radius * 0.82, -p.height * 0.5, p.radius * 0.72, p.height);
        ctx.fillRect(p.radius * 0.1, -p.height * 0.5, p.radius * 0.72, p.height);
        ctx.strokeRect(-p.radius * 0.82, -p.height * 0.5, p.radius * 0.72, p.height);
        ctx.strokeRect(p.radius * 0.1, -p.height * 0.5, p.radius * 0.72, p.height);
      } else if (p.kind === 'pachinko_ball') {
        const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, p.radius);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.5, '#fef08a');
        g.addColorStop(1, '#16a34a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, p.radius);
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.5, '#f43f5e');
        g.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawSlashes(ctx: CanvasRenderingContext2D, slashes: SlashEffect[]): void {
    for (const s of slashes) {
      const progress = 1 - s.life / s.maxLife;
      const alpha = Math.max(0, 1 - progress);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = alpha;

      const curLen = s.length * (0.7 + progress * 0.55);
      const curThick = Math.max(1, s.thickness * (1 - progress * 0.7));

      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(-curLen * 0.5, 0);
      ctx.lineTo(0, -curThick);
      ctx.lineTo(curLen * 0.5, 0);
      ctx.lineTo(0, curThick);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = s.coreColor;
      ctx.beginPath();
      ctx.moveTo(-curLen * 0.42, 0);
      ctx.lineTo(0, -curThick * 0.45);
      ctx.lineTo(curLen * 0.42, 0);
      ctx.lineTo(0, curThick * 0.45);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    for (const pt of particles) {
      const alpha = Math.max(0, (pt.life / pt.maxLife) * pt.alpha);
      ctx.save();
      ctx.globalAlpha = alpha;

      if (pt.kind === 'ring') {
        const radius = pt.size * (1 + (1 - pt.life / pt.maxLife) * 2.8);
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1, 5 * (pt.life / pt.maxLife));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'spark') {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, pt.size * 1.8, pt.size * 0.55, Math.atan2(pt.vy, pt.vx), 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'shard') {
        // Sharp crystalline glass fragment for shattering Domain Collapse!
        const ang = Math.atan2(pt.vy, pt.vx) + pt.life * 6;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(ang);
        ctx.fillStyle = pt.color;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-pt.size * 1.4, -pt.size * 0.5);
        ctx.lineTo(pt.size * 1.6, 0);
        ctx.lineTo(-pt.size * 0.5, pt.size * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawInfinityBarrier(
    ctx: CanvasRenderingContext2D,
    f: FighterEntity,
    time: number,
    domainClash = false,
  ): void {
    const disabled = f.infinityDisabledTimer > 0 || domainClash;
    if (disabled) {
      ctx.save();
      ctx.translate(0, -86);
      const flicker = 0.25 + Math.abs(Math.sin(time * 22)) * 0.35;
      ctx.strokeStyle = `rgba(248, 113, 113, ${flicker})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 13]);
      ctx.lineDashOffset = time * 36;
      ctx.beginPath();
      ctx.ellipse(0, 0, 58, 86, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '700 12px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(
        domainClash ? 'INFINITY OFF · CLASH' : `INFINITY OFF · ${f.infinityDisabledTimer.toFixed(1)}s`,
        0,
        -102,
      );
      ctx.restore();
      return;
    }

    const flash = f.infinityFlashTimer > 0 ? Math.min(1, f.infinityFlashTimer / 0.28) : 0;
    const pulse = 1 + Math.sin(time * 5.2) * 0.025 + flash * 0.06;
    ctx.save();
    ctx.translate(0, -86);

    // Subtle 24/7 spatial distortion sheen
    const grad = ctx.createRadialGradient(0, 0, 38, 0, 0, 74 * pulse);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    grad.addColorStop(0.75, `rgba(125, 211, 252, ${0.11 + flash * 0.28})`);
    grad.addColorStop(1, `rgba(224, 242, 254, ${0.28 + flash * 0.52})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 62 * pulse, 92 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fine rotating cerulean boundary rings
    ctx.strokeStyle = `rgba(125, 211, 252, ${0.32 + flash * 0.65})`;
    ctx.lineWidth = 1.8 + flash * 2.4;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -time * 28;
    ctx.beginPath();
    ctx.ellipse(0, 0, 62 * pulse, 92 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawDomainAmpAura(ctx: CanvasRenderingContext2D, f: FighterEntity, time: number): void {
    const isSukuna = f.id === 'sukuna';
    ctx.save();
    ctx.translate(0, -86);
    const flicker = isSukuna ? 1 : 0.65 + Math.sin(time * 26) * 0.3;
    const strokeCol = isSukuna ? '#ef4444' : '#f59e0b';
    const coreCol = isSukuna ? 'rgba(220, 38, 38, 0.24)' : 'rgba(245, 158, 11, 0.14)';

    // Tightly wrapped hollow-domain film neutralizing Infinity
    ctx.fillStyle = coreCol;
    ctx.globalAlpha = flicker;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 86, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = isSukuna ? 3.2 : 2.0;
    for (let i = 0; i < (isSukuna ? 3 : 2); i++) {
      ctx.save();
      ctx.rotate(time * (isSukuna ? 4.2 : 6.0) * (i % 2 === 0 ? 1 : -1) + i * 1.1);
      ctx.beginPath();
      ctx.ellipse(0, 0, 54 + i * 5, 82 + i * 4, 0, 0, Math.PI * 1.65);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawStealBeams(ctx: CanvasRenderingContext2D, beams: StealBeamEffect[], time: number): void {
    for (const b of beams) {
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      const segs = 12;
      const dx = b.toX - b.fromX;
      const dy = b.toY - b.fromY;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      // Outer crimson siphon arc
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 10 * alpha + 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const j = i === 0 || i === segs ? 0 : Math.sin(time * 50 + i * 3.1) * 28 * Math.sin(u * Math.PI);
        const px = b.fromX + dx * u + nx * j;
        const py = b.fromY + dy * u + ny * j;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Inner stolen-technique core tether
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 4 * alpha + 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawWorldCutOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    wc: WorldCutState,
    time: number,
    state: RenderContextState,
  ): void {
    const progress = 1 - wc.timer / wc.duration;

    // Project target world coordinates into screen coordinates
    const sx = w * 0.5 + (wc.targetX - state.cameraX) * state.cameraZoom;
    const sy = h * 0.55 + (wc.targetY - state.cameraY) * state.cameraZoom;

    ctx.save();
    if (!wc.severed) {
      // Phase 1: Spacetime freezes & darkens into inverted chant abyss!
      const dimAlpha = Math.min(0.76, progress * 1.45);
      ctx.fillStyle = `rgba(3, 1, 6, ${dimAlpha})`;
      ctx.fillRect(0, 0, w, h);

      // 5D targeting plane lines radiating across the whole universe through the target
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(wc.angle);
      const guideAlpha = 0.28 + Math.sin(time * 28) * 0.16;
      ctx.strokeStyle = `rgba(255, 255, 255, ${guideAlpha})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.moveTo(-w * 1.4, 0);
      ctx.lineTo(w * 1.4, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      // Thin razor locking beam
      ctx.strokeStyle = `rgba(239, 68, 68, ${Math.min(1, progress * 2.1)})`;
      ctx.lineWidth = 3 + progress * 6;
      ctx.beginPath();
      ctx.moveTo(-w * 1.4, 0);
      ctx.lineTo(w * 1.4, 0);
      ctx.stroke();

      // Spinning 5D diamond reticle locking onto the target's existence
      ctx.rotate(time * 3.8);
      const rSize = 140 - progress * 68;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-rSize * 0.5, -rSize * 0.5, rSize, rSize);
      ctx.rotate(Math.PI * 0.25);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(-rSize * 0.42, -rSize * 0.42, rSize * 0.84, rSize * 0.84);
      ctx.restore();

      // Iconic incantation calligraphy band across top-center
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(0, h * 0.14, w, 92);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.14);
      ctx.lineTo(w, h * 0.14);
      ctx.moveTo(0, h * 0.14 + 92);
      ctx.lineTo(w, h * 0.14 + 92);
      ctx.stroke();

      ctx.font = '800 32px "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#fecaca';
      ctx.fillText('竜の鱗  ·  反発  ·  番の流星', w * 0.5, h * 0.14 + 38);
      ctx.font = '700 18px "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('SCALE OF THE DRAGON  ·  RECOIL  ·  TWIN METEORS', w * 0.5, h * 0.14 + 70);
      ctx.restore();
    } else {
      // Phase 2 & 3: THE ENTIRE WORLD & SPACETIME SPLIT IN HALF!
      const severProg = Math.min(1, (0.52 - wc.timer / wc.duration) / 0.52);
      const riftWidth = Math.max(8, 120 * Math.pow(severProg, 0.65));

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(wc.angle);

      // Pure black 5D non-existence abyss widening between the two severed halves of reality!
      ctx.fillStyle = 'rgba(0, 0, 0, 0.96)';
      ctx.fillRect(-w * 1.6, -riftWidth * 0.5, w * 3.2, riftWidth);

      // Chromatic aberration split echoes (Cyan & Crimson spacetime separation!)
      ctx.fillStyle = 'rgba(6, 182, 212, 0.72)';
      ctx.fillRect(-w * 1.6, -riftWidth * 0.5 - 12, w * 3.2, 8);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.fillRect(-w * 1.6, riftWidth * 0.5 + 4, w * 3.2, 9);

      // Jagged blinding white edges tearing the two halves apart
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-w * 1.6, -riftWidth * 0.5);
      ctx.lineTo(w * 1.6, -riftWidth * 0.5);
      ctx.moveTo(-w * 1.6, riftWidth * 0.5);
      ctx.lineTo(w * 1.6, riftWidth * 0.5);
      ctx.stroke();

      // Central hyper-bright 5D cut filament inside the void
      ctx.strokeStyle = '#fef2f2';
      ctx.lineWidth = 6 * (1 - severProg * 0.65) + 2;
      ctx.beginPath();
      ctx.moveTo(-w * 1.6, 0);
      ctx.lineTo(w * 1.6, 0);
      ctx.stroke();

      // Floating dimensional stars/fractures inside the severed void
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 18; i++) {
        const fx = Math.sin(i * 71.3 + time * 1.4) * w * 0.65;
        const fy = Math.cos(i * 39.7) * riftWidth * 0.36;
        ctx.fillRect(fx, fy, 4 + (i % 4) * 3, 2);
      }
      ctx.restore();

      // Drifting shattered glass reality shards in screen space
      for (const s of wc.shards) {
        const px = w * 0.5 + (s.x - state.cameraX) * state.cameraZoom;
        const py = h * 0.55 + (s.y - state.cameraY) * state.cameraZoom;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(s.rot);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = Math.max(0.15, 1 - severProg * 0.55);
        ctx.beginPath();
        ctx.moveTo(0, -s.size);
        ctx.lineTo(s.size * 0.55, s.size * 0.2);
        ctx.lineTo(-s.size * 0.45, s.size * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Dramatic final stamp
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 44px "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#050507';
      ctx.fillText('WORLD CUTTING SLASH', w * 0.5 + 3, h * 0.19 + 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('WORLD CUTTING SLASH', w * 0.5, h * 0.19);
      ctx.font = '700 18px "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('EXISTENCE · SPACETIME · INFINITY SEVERED', w * 0.5, h * 0.19 + 30);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawDomainCollapseOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    col: DomainCollapseState,
    time: number,
  ): void {
    const progress = 1 - col.timer / col.duration;
    const heartbeat = 0.5 + 0.5 * Math.sin(time * 13);
    const fadeOut = progress > 0.8 ? (1 - progress) / 0.2 : 1;

    ctx.save();
    // Heavy ominous vignette like the character is about to lose!
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.16, w * 0.5, h * 0.5, w * 0.68);
    vig.addColorStop(0, `rgba(12, 4, 8, ${0.18 * fadeOut})`);
    vig.addColorStop(0.65, `rgba(65, 8, 16, ${(0.52 + heartbeat * 0.16) * fadeOut})`);
    vig.addColorStop(1, `rgba(4, 2, 6, ${0.9 * fadeOut})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Jagged white-hot glass fracture web spreading outward from the weaker caster!
    const reveal = Math.min(1, progress * 3.4);
    ctx.lineCap = 'round';
    for (const cr of col.cracks) {
      const ex = cr.x1 + (cr.x2 - cr.x1) * reveal;
      const ey = cr.y1 + (cr.y2 - cr.y1) * reveal;
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.65 * fadeOut})`;
      ctx.lineWidth = cr.width + 4;
      ctx.beginPath();
      ctx.moveTo(cr.x1, cr.y1);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * fadeOut})`;
      ctx.lineWidth = cr.width;
      ctx.beginPath();
      ctx.moveTo(cr.x1, cr.y1);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // Center suspense title banner
    ctx.globalAlpha = fadeOut;
    ctx.textAlign = 'center';
    ctx.font = '700 22px "Barlow Condensed", sans-serif';
    ctx.fillStyle = '#fca5a5';
    ctx.fillText(`${col.loserDomainName.toUpperCase()} COLLAPSED`, w * 0.5, h * 0.43);

    ctx.font = '700 54px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('BARRIER SHATTERED', w * 0.5, h * 0.52);

    ctx.font = '700 20px "Barlow Condensed", sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`${col.winnerDomainName.toUpperCase()} OVERWHELMS · PRESS COUNTER [Q / U]`, w * 0.5, h * 0.59);
    ctx.restore();
  }

  private drawRain(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, bloodRain: boolean): void {
    ctx.save();
    ctx.strokeStyle = bloodRain ? 'rgba(239, 68, 68, 0.28)' : 'rgba(186, 230, 253, 0.2)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const d of this.rainDrops) {
      const y = ((d.y + time * d.speed) % (height + 80)) - 40;
      const x = ((d.x - time * 85) % (width + 80) + width + 80) % (width + 80) - 40;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + d.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, callouts: FloatingCallout[]): void {
    for (const c of callouts) {
      const alpha = Math.max(0, Math.min(1, (c.life / c.maxLife) * 1.6));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${c.size}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(c.text, c.x + 2, c.y + 2);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }
  }

  private drawDomainCutin(ctx: CanvasRenderingContext2D, w: number, h: number, domain: DomainState): void {
    const spec = FIGHTERS[domain.fighterId];
    const progress = 1 - domain.cutinTimer / 0.95;
    const bandAlpha = progress < 0.15 ? progress / 0.15 : progress > 0.8 ? (1 - progress) / 0.2 : 1;

    ctx.save();
    ctx.globalAlpha = bandAlpha;

    ctx.fillStyle = 'rgba(4, 6, 10, 0.92)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.28);
    ctx.lineTo(w, h * 0.21);
    ctx.lineTo(w, h * 0.72);
    ctx.lineTo(0, h * 0.79);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = spec.primaryColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.28);
    ctx.lineTo(w, h * 0.21);
    ctx.moveTo(0, h * 0.79);
    ctx.lineTo(w, h * 0.72);
    ctx.stroke();

    const img = this.portraitImages[domain.fighterId];
    const slideX = w * 0.14 - (1 - Math.min(1, progress * 3)) * 120;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(slideX, h * 0.25, 290, 290);
      ctx.clip();
      ctx.drawImage(img, slideX, h * 0.25, 290, 290);
      ctx.restore();
      ctx.strokeStyle = spec.primaryColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(slideX, h * 0.25, 290, 290);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = spec.primaryColor;
    ctx.font = '700 22px "Barlow Condensed", sans-serif';
    const subTag =
      domain.fighterId === 'gojo'
        ? 'DOMAIN EXPANSION · INSTANT SURE-HIT KO'
        : domain.fighterId === 'sukuna'
        ? 'DOMAIN EXPANSION · LETHAL SHREDDING BARRAGE'
        : 'DOMAIN EXPANSION · 領域展開';
    ctx.fillText(subTag, slideX + 330, h * 0.44);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 58px "Cinzel", Georgia, serif';
    ctx.fillText(spec.domainName.toUpperCase(), slideX + 330, h * 0.54);

    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(spec.domainKanji, slideX + 330, h * 0.62);

    ctx.restore();
  }

  private drawArenaInferno(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const t = state.time;
    const w = state.stageWidth;
    const gy = state.groundY;
    const fade = Math.min(1, state.arenaInfernoTimer / 1.8);

    ctx.save();
    // Rising molten orange atmospheric glow lighting up the entire sky
    const heatGrad = ctx.createLinearGradient(0, gy - 420, 0, gy + 50);
    heatGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    heatGrad.addColorStop(0.55, `rgba(180, 38, 12, ${0.22 * fade})`);
    heatGrad.addColorStop(0.86, `rgba(234, 88, 12, ${0.42 * fade})`);
    heatGrad.addColorStop(1, `rgba(254, 240, 138, ${0.52 * fade})`);
    ctx.fillStyle = heatGrad;
    ctx.fillRect(-180, gy - 420, w + 360, 480);

    // Molten glowing ground fissures spanning the full stage
    ctx.strokeStyle = `rgba(254, 215, 170, ${0.78 * fade})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-140, gy + 4);
    for (let x = -120; x <= w + 140; x += 48) {
      const flicker = Math.sin(x * 0.07 + t * 9) * 3;
      ctx.lineTo(x, gy + 4 + flicker);
    }
    ctx.stroke();

    // Roaring multi-layer wall of fire across the entire arena floor!
    const flameCount = 36;
    for (let i = 0; i < flameCount; i++) {
      const fx = -100 + (i / (flameCount - 1)) * (w + 200);
      const pulse = Math.sin(t * (7 + (i % 5) * 1.4) + i * 1.7);
      const fHeight = (68 + (i % 4) * 26 + pulse * 24) * fade;
      const fWidth = 42 + (i % 3) * 14;

      // Outer crimson/orange tongue
      ctx.fillStyle = `rgba(220, 38, 38, ${0.52 * fade})`;
      ctx.beginPath();
      ctx.moveTo(fx - fWidth, gy + 12);
      ctx.quadraticCurveTo(fx - fWidth * 0.25 + pulse * 10, gy - fHeight * 0.55, fx + pulse * 14, gy - fHeight);
      ctx.quadraticCurveTo(fx + fWidth * 0.25 + pulse * 6, gy - fHeight * 0.5, fx + fWidth, gy + 12);
      ctx.closePath();
      ctx.fill();

      // Inner molten amber-gold core
      ctx.fillStyle = `rgba(249, 115, 22, ${0.65 * fade})`;
      ctx.beginPath();
      ctx.moveTo(fx - fWidth * 0.58, gy + 8);
      ctx.quadraticCurveTo(fx + pulse * 6, gy - fHeight * 0.42, fx + pulse * 8, gy - fHeight * 0.68);
      ctx.quadraticCurveTo(fx + fWidth * 0.22, gy - fHeight * 0.35, fx + fWidth * 0.58, gy + 8);
      ctx.closePath();
      ctx.fill();

      // Blinding white-yellow heart
      ctx.fillStyle = `rgba(254, 249, 195, ${0.55 * fade})`;
      ctx.beginPath();
      ctx.moveTo(fx - fWidth * 0.26, gy + 5);
      ctx.quadraticCurveTo(fx, gy - fHeight * 0.26, fx + pulse * 4, gy - fHeight * 0.38);
      ctx.quadraticCurveTo(fx + fWidth * 0.14, gy - fHeight * 0.2, fx + fWidth * 0.26, gy + 5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawFugaApocalypseOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    fg: FugaApocalypseState,
    time: number,
    groundY: number,
  ): void {
    ctx.save();
    const elapsed = fg.duration - fg.timer;
    const chargeDur = fg.duration * 0.44;

    if (!fg.detonated) {
      // Phase 1: Scorched darkness gathering around Sukuna's blazing bow-arrow of OPEN: FURNACE
      const p = Math.min(1, elapsed / chargeDur);
      ctx.fillStyle = `rgba(14, 4, 2, ${0.45 + p * 0.3})`;
      ctx.fillRect(0, 0, w, h);

      // Blinding drawn arrow & furnace halo
      const gx = fg.originX;
      const gy = fg.originY;
      const coreR = 26 + p * 74;
      const halo = ctx.createRadialGradient(gx, gy, 4, gx, gy, coreR * 3.4);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      halo.addColorStop(0.24, 'rgba(254, 240, 138, 0.9)');
      halo.addColorStop(0.55, 'rgba(234, 88, 12, 0.55)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(gx, gy, coreR * 3.4, 0, Math.PI * 2);
      ctx.fill();

      // Drawn flame arrow blazing toward center
      const len = 140 + p * 180;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5 + p * 8;
      ctx.beginPath();
      ctx.moveTo(gx - len * 0.45, gy);
      ctx.lineTo(gx + len * 0.55, gy);
      ctx.stroke();

      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 14 + p * 12;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(gx - len * 0.5, gy);
      ctx.lineTo(gx + len * 0.6, gy);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Iconic incantation banner
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.font = '700 44px "Cinzel", Georgia, serif';
      ctx.fillText('「 開 · 竈 」', w * 0.5, h * 0.22);
      ctx.fillStyle = '#fb923c';
      ctx.font = '700 20px "Barlow Condensed", sans-serif';
      ctx.fillText('DIVINE FLAME · FURNACE OPENING', w * 0.5, h * 0.27);
      ctx.restore();
      return;
    }

    // Phase 2: END-OF-THE-WORLD THERMOBARIC EXPLOSION & RISING MUSHROOM PILLAR!
    const blastT = Math.min(1, (elapsed - chargeDur) / (fg.duration - chargeDur));
    const fadeOut = Math.max(0, 1 - Math.max(0, blastT - 0.35) / 0.65);

    // Full-screen incandescent inferno sky wash
    const skyWash = ctx.createRadialGradient(
      fg.blastX,
      groundY - 120,
      40,
      fg.blastX,
      groundY - 120,
      w * (0.45 + blastT * 0.9),
    );
    skyWash.addColorStop(0, `rgba(255, 255, 255, ${0.95 * fadeOut})`);
    skyWash.addColorStop(0.28, `rgba(254, 240, 138, ${0.88 * fadeOut})`);
    skyWash.addColorStop(0.58, `rgba(234, 88, 12, ${0.76 * fadeOut})`);
    skyWash.addColorStop(0.84, `rgba(127, 29, 29, ${0.58 * fadeOut})`);
    skyWash.addColorStop(1, `rgba(15, 5, 2, ${0.32 * fadeOut})`);
    ctx.fillStyle = skyWash;
    ctx.fillRect(0, 0, w, h);

    // Colossal central furnace pillar soaring past the top of the screen
    const colW = (170 + blastT * 290);
    const colGrad = ctx.createLinearGradient(fg.blastX - colW, 0, fg.blastX + colW, 0);
    colGrad.addColorStop(0, `rgba(220, 38, 38, ${0.1 * fadeOut})`);
    colGrad.addColorStop(0.25, `rgba(234, 88, 12, ${0.78 * fadeOut})`);
    colGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.96 * fadeOut})`);
    colGrad.addColorStop(0.75, `rgba(234, 88, 12, ${0.78 * fadeOut})`);
    colGrad.addColorStop(1, `rgba(220, 38, 38, ${0.1 * fadeOut})`);
    ctx.fillStyle = colGrad;
    ctx.fillRect(fg.blastX - colW, 0, colW * 2, h);

    // Expanding horizontal mushroom shockwave crown near the sky!
    const crownW = 240 + blastT * 760;
    const crownY = groundY - 220 - blastT * 310;
    const crown = ctx.createRadialGradient(fg.blastX, crownY, 30, fg.blastX, crownY, crownW);
    crown.addColorStop(0, `rgba(254, 249, 195, ${0.9 * fadeOut})`);
    crown.addColorStop(0.45, `rgba(249, 115, 22, ${0.72 * fadeOut})`);
    crown.addColorStop(0.8, `rgba(153, 27, 27, ${0.52 * fadeOut})`);
    crown.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = crown;
    ctx.beginPath();
    ctx.ellipse(fg.blastX, crownY, crownW, 130 + blastT * 110, 0, 0, Math.PI * 2);
    ctx.fill();

    // Twin expanding supersonic shockwave rings tearing outward
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const rr = (blastT * 1.15 + rIdx * 0.18) * w * 0.85;
      ctx.strokeStyle = rIdx === 0 ? `rgba(255,255,255,${0.9 * fadeOut})` : `rgba(251,146,60,${0.7 * fadeOut})`;
      ctx.lineWidth = (18 - blastT * 14) * (rIdx === 0 ? 1 : 0.65);
      ctx.beginPath();
      ctx.ellipse(fg.blastX, groundY - 90, rr, rr * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Secondary ground fire pillars erupting across the arena width
    for (const pil of fg.firePillars) {
      const ph = pil.height * (0.45 + 0.55 * Math.sin(time * pil.speed + pil.phase)) * Math.min(1, blastT * 4) * fadeOut;
      const pg = ctx.createLinearGradient(pil.x, groundY, pil.x, groundY - ph);
      pg.addColorStop(0, `rgba(254, 240, 138, ${0.85 * fadeOut})`);
      pg.addColorStop(0.5, `rgba(234, 88, 12, ${0.65 * fadeOut})`);
      pg.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(pil.x - pil.width * 0.5, groundY + 30);
      ctx.quadraticCurveTo(pil.x, groundY - ph, pil.x + pil.width * 0.5, groundY + 30);
      ctx.closePath();
      ctx.fill();
    }

    // Flying scorched debris & burning embers
    for (const d of fg.debris) {
      ctx.fillStyle = d.color;
      ctx.globalAlpha = fadeOut;
      ctx.fillRect(d.x - d.size * 0.5, d.y - d.size * 0.5, d.size, d.size);
    }
    ctx.globalAlpha = 1;

    // Initial whiteout flash right on the detonation frame
    if (blastT < 0.22) {
      const whiteAlpha = (1 - blastT / 0.22) * 0.88;
      ctx.fillStyle = `rgba(255, 252, 235, ${whiteAlpha})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private drawUnlimitedPurpleOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    up: UnlimitedPurpleState,
    time: number,
    groundY: number,
  ): void {
    ctx.save();
    const elapsed = up.duration - up.timer;
    const ox = up.originX;
    const oy = up.originY;

    if (!up.detonated) {
      // Phase 1: Vulnerable charge — Lapse Blue & Reversal Red spiral toward Gojo's body!
      const p = Math.min(1, elapsed / up.chargeDuration);
      ctx.fillStyle = `rgba(8, 4, 22, ${0.32 + p * 0.34})`;
      ctx.fillRect(0, 0, w, h);

      const sep = (1 - p * p) * 230;
      const swirl = p * Math.PI * 3.5;
      const bx = ox + Math.cos(Math.PI + swirl) * sep;
      const by = oy + Math.sin(Math.PI + swirl) * sep * 0.38;
      const rx = ox + Math.cos(swirl) * sep;
      const ry = oy + Math.sin(swirl) * sep * 0.38;

      // Connecting gravitational arc
      ctx.strokeStyle = `rgba(216, 180, 254, ${0.35 + p * 0.6})`;
      ctx.lineWidth = 2 + p * 5;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      // Lapse Blue orb
      const bOrb = ctx.createRadialGradient(bx, by, 4, bx, by, 44 + p * 34);
      bOrb.addColorStop(0, '#f0f9ff');
      bOrb.addColorStop(0.35, '#38bdf8');
      bOrb.addColorStop(1, 'rgba(2, 132, 199, 0)');
      ctx.fillStyle = bOrb;
      ctx.beginPath();
      ctx.arc(bx, by, 44 + p * 34, 0, Math.PI * 2);
      ctx.fill();

      // Reversal Red orb
      const rOrb = ctx.createRadialGradient(rx, ry, 4, rx, ry, 44 + p * 34);
      rOrb.addColorStop(0, '#fff1f2');
      rOrb.addColorStop(0.35, '#f43f5e');
      rOrb.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = rOrb;
      ctx.beginPath();
      ctx.arc(rx, ry, 44 + p * 34, 0, Math.PI * 2);
      ctx.fill();

      // Converging charge ring around Gojo
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ox, oy, 118 * (1 - p * 0.68), 0, Math.PI * 2);
      ctx.stroke();

      // Pulsing danger/interrupt warning
      ctx.textAlign = 'center';
      ctx.font = '700 40px "Cinzel", Georgia, serif';
      ctx.fillStyle = '#f5d0fe';
      ctx.fillText('無制限 · 虚式「茈」', w * 0.5, h * 0.21);
      ctx.font = '700 20px "Barlow Condensed", sans-serif';
      ctx.fillStyle = Math.sin(time * 22) > 0 ? '#fde047' : '#f87171';
      ctx.fillText(
        `UNLIMITED HOLLOW PURPLE · CHARGING (${Math.max(0, up.chargeDuration - elapsed).toFixed(1)}s) · INTERRUPT NOW!`,
        w * 0.5,
        h * 0.26,
      );
      ctx.restore();
      return;
    }

    // Phase 2: Omnidirectional nuclear violet-white detonation across the entire arena!
    const blastT = Math.min(1, (elapsed - up.chargeDuration) / Math.max(0.1, up.duration - up.chargeDuration));
    const fadeOut = Math.max(0, 1 - Math.max(0, blastT - 0.32) / 0.68);
    const radius = 120 + Math.pow(blastT, 0.55) * w * 1.15;

    // Sky saturation wash
    ctx.fillStyle = `rgba(126, 34, 206, ${0.42 * fadeOut})`;
    ctx.fillRect(0, 0, w, h);

    // Expanding nuclear blast dome centered on Gojo
    const dome = ctx.createRadialGradient(ox, oy, radius * 0.08, ox, oy, radius);
    dome.addColorStop(0, `rgba(255, 255, 255, ${0.96 * fadeOut})`);
    dome.addColorStop(0.28, `rgba(233, 213, 255, ${0.88 * fadeOut})`);
    dome.addColorStop(0.62, `rgba(168, 85, 247, ${0.62 * fadeOut})`);
    dome.addColorStop(0.92, `rgba(88, 28, 135, ${0.32 * fadeOut})`);
    dome.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = dome;
    ctx.beginPath();
    ctx.arc(ox, oy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Twin shockwave rings
    ctx.strokeStyle = `rgba(245, 208, 254, ${0.82 * fadeOut})`;
    ctx.lineWidth = 6 * fadeOut + 1;
    ctx.beginPath();
    ctx.arc(ox, oy, radius * 0.85, 0, Math.PI * 2);
    ctx.stroke();

    // Ground scorch ring
    ctx.strokeStyle = `rgba(192, 132, 252, ${0.7 * fadeOut})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(ox, groundY + 6, radius * 0.9, 34 + blastT * 18, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Violent purple lightning arcs radiating outward
    ctx.strokeStyle = `rgba(250, 232, 255, ${0.9 * fadeOut})`;
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + time * 3;
      const r1 = radius * 0.25;
      const r2 = radius * 0.65;
      ctx.beginPath();
      ctx.moveTo(ox + Math.cos(ang) * r1, oy + Math.sin(ang) * r1);
      ctx.lineTo(
        ox + Math.cos(ang + 0.14) * ((r1 + r2) * 0.5),
        oy + Math.sin(ang - 0.12) * ((r1 + r2) * 0.5),
      );
      ctx.lineTo(ox + Math.cos(ang - 0.08) * r2, oy + Math.sin(ang + 0.1) * r2);
      ctx.stroke();
    }

    // Debris chunks
    for (const d of up.debris) {
      ctx.fillStyle = d.color;
      ctx.globalAlpha = fadeOut;
      ctx.fillRect(d.x - d.size * 0.5, d.y - d.size * 0.5, d.size, d.size);
    }
    ctx.globalAlpha = 1;

    // Initial whiteout flash on collision frame
    if (blastT < 0.24) {
      const whiteA = (1 - blastT / 0.24) * 0.92;
      ctx.fillStyle = `rgba(250, 245, 255, ${whiteA})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private drawSingleRabbit(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    facing: 1 | -1,
    tint: RabbitEntity['tint'],
    phase: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing * size, size);
    const body = tint === 'white' ? '#f8fafc' : tint === 'crimson' ? '#1f1215' : '#09090b';
    const edge = tint === 'white' ? '#cbd5e1' : tint === 'crimson' ? '#ef4444' : '#475569';
    const eye = tint === 'white' ? '#ef4444' : '#fef08a';
    const earWiggle = Math.sin(phase) * 0.22;

    // Fluffy tail
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(-11, -3, 4, 0, Math.PI * 2);
    ctx.fill();

    // Torso
    ctx.fillStyle = body;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -4, 11, 7.5, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.ellipse(8.5, -10.5, 6.2, 5.2, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Twin tall flopping ears
    ctx.save();
    ctx.translate(6, -14);
    ctx.rotate(-0.45 + earWiggle);
    ctx.beginPath();
    ctx.ellipse(0, -8, 2.4, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(9.5, -14);
    ctx.rotate(-0.12 - earWiggle * 0.8);
    ctx.beginPath();
    ctx.ellipse(0, -8.5, 2.3, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Glowing shikigami eye
    ctx.fillStyle = eye;
    ctx.beginPath();
    ctx.arc(11.5, -11.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawRabbits(
    ctx: CanvasRenderingContext2D,
    rabbits: RabbitEntity[],
    groundY: number,
    time: number,
  ): void {
    for (const r of rabbits) {
      const alpha = Math.min(1, r.life / 0.45);
      // Ground shadow under each hopping rabbit
      ctx.save();
      ctx.globalAlpha = alpha * 0.35;
      ctx.fillStyle = '#02040a';
      ctx.beginPath();
      const shadowScale = Math.max(0.4, 1 - (groundY - r.y) / 260);
      ctx.ellipse(r.x, groundY, 13 * r.size * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = alpha;
      this.drawSingleRabbit(ctx, r.x, r.y, r.size, r.facing, r.tint, r.hopPhase + time * 2);
      ctx.restore();
    }
  }

  private drawTelekinesisOverlay(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
    const tk = state.telekinesis;
    if (!tk) return;
    const caster = tk.owner === 'p1' ? state.p1 : state.p2;
    const livingEnemies = [state.p2, ...state.extraEnemies].filter((e) => e.hp > 0);
    const target = tk.targetSide === 'p1' ? state.p1 : livingEnemies[0] ?? state.p2;
    if (!target || target.hp <= 0) return;

    const handX = caster.x + caster.facing * 42;
    const handY = caster.y - 118;
    const tx = target.x;
    const ty = target.y - 84;
    const t = state.time;

    ctx.save();
    // Swirling Limitless cyan & crimson gravity tether from Gojo's fingertips
    const grad = ctx.createLinearGradient(handX, handY, tx, ty);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.92)');
    grad.addColorStop(0.55, 'rgba(224, 242, 254, 0.72)');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0.88)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4 + Math.sin(t * 28) * 1.4;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    const mx = (handX + tx) * 0.5;
    const my = (handY + ty) * 0.5 + Math.sin(t * 18) * 22;
    ctx.quadraticCurveTo(mx, my, tx, ty);
    ctx.stroke();

    // Twin rotating concentric Limitless compression rings around the suspended target
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(t * (i === 0 ? 5.5 : -4.2));
      ctx.strokeStyle = i === 0 ? 'rgba(56, 189, 248, 0.85)' : 'rgba(248, 113, 113, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 56 + i * 22, 22 + i * 10, i * 0.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ground impact target shadow directly beneath the lifted victim
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.ellipse(tx, state.groundY, 58, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
