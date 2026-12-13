import type { BossState, Enemy } from '../types';
import type { NeonBreachEngine } from './engine';

interface Star {
  x: number;
  y: number;
  speed: number;
  size: number;
  alpha: number;
}

export class ArenaRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private stars: Star[] = [];
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.initStars();
  }

  private initStars(): void {
    this.stars = [];
    for (let i = 0; i < 65; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.012 + Math.random() * 0.035,
        size: 1 + Math.random() * 1.6,
        alpha: 0.15 + Math.random() * 0.45,
      });
    }
  }

  public syncSize(engine: NeonBreachEngine, bottomInset = 0): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(360, Math.floor(rect.height));

    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    engine.resize(w, h, bottomInset);
  }

  public render(engine: NeonBreachEngine, dt: number): void {
    this.time += dt;
    const ctx = this.ctx;
    const w = engine.width;
    const h = engine.height;

    ctx.save();

    // Screen shake offset
    if (engine.shakeIntensity > 0.2) {
      const sx = (Math.random() - 0.5) * engine.shakeIntensity * 1.6;
      const sy = (Math.random() - 0.5) * engine.shakeIntensity * 1.6;
      ctx.translate(sx, sy);
    }

    // Tactical obsidian sky gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#05080d');
    bgGrad.addColorStop(0.65, '#09111b');
    bgGrad.addColorStop(1, '#0d1826');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    // Subtle drifting starfield
    const starSpeedMult = engine.chronoRemaining > 0 ? 0.25 : 1;
    for (const s of this.stars) {
      s.y = (s.y + s.speed * dt * starSpeedMult) % 1;
      ctx.fillStyle = `rgba(148, 210, 235, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tactical radar range arcs centered on the turret
    ctx.strokeStyle =
      engine.chronoRemaining > 0 ? 'rgba(0, 229, 255, 0.14)' : 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    const arcRadii = [140, 280, 420, 560];
    for (const r of arcRadii) {
      ctx.beginPath();
      ctx.arc(engine.turretX, engine.turretY, r, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }

    // Chrono Slow subtle cyan tint
    if (engine.chronoRemaining > 0) {
      ctx.fillStyle = 'rgba(0, 229, 255, 0.05)';
      ctx.fillRect(0, 0, w, h);
    }

    // Defense perimeter line
    const defY = engine.defenseLineY;
    const lineGrad = ctx.createLinearGradient(0, defY, w, defY);
    lineGrad.addColorStop(0, 'rgba(0, 229, 255, 0.05)');
    lineGrad.addColorStop(0.5, engine.shieldCharges > 0 ? 'rgba(0, 230, 118, 0.7)' : 'rgba(0, 229, 255, 0.45)');
    lineGrad.addColorStop(1, 'rgba(0, 229, 255, 0.05)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = engine.shieldCharges > 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(0, defY);
    ctx.lineTo(w, defY);
    ctx.stroke();

    // Shockwaves
    for (const sw of engine.shockwaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = this.withAlpha(sw.color, alpha * 0.85);
      ctx.lineWidth = 2.5 * alpha + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Laser beams
    for (const b of engine.beams) {
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = this.withAlpha(b.color, alpha * 0.35);
      ctx.lineWidth = 10 * alpha;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.strokeStyle = this.withAlpha('#ffffff', alpha);
      ctx.lineWidth = 2.5 * alpha;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Enemies
    const hud = engine.getHudSnapshot();
    for (const enemy of engine.enemies) {
      this.drawEnemy(ctx, enemy, hud.lockedTargetId === enemy.id, hud.inputBuffer, defY);
    }

    // Boss
    if (engine.boss) {
      this.drawBoss(ctx, engine.boss, hud.lockedTargetId === 'boss', hud.inputBuffer);
    }

    // Turret
    this.drawTurret(ctx, engine);

    // Particles
    for (const p of engine.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = this.withAlpha(p.color, alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating combat text
    for (const ft of engine.floatingTexts) {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.save();
      ctx.font = `700 ${Math.round(14 * ft.scale)}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = this.withAlpha(ft.color, alpha);
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // EMP & Hull Hit screen flashes
    if (engine.empFlash > 0) {
      ctx.fillStyle = `rgba(0, 229, 255, ${engine.empFlash * 0.45})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (engine.hullFlash > 0) {
      ctx.fillStyle = `rgba(255, 59, 92, ${engine.hullFlash * 0.5})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private drawTurret(ctx: CanvasRenderingContext2D, engine: NeonBreachEngine): void {
    const x = engine.turretX;
    const y = engine.turretY;

    ctx.save();
    ctx.translate(x, y);

    // Shield dome when active
    if (engine.shieldCharges > 0) {
      ctx.strokeStyle = 'rgba(0, 230, 118, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 34, Math.PI, 0);
      ctx.stroke();
    }

    // Rotating railgun barrel
    ctx.save();
    ctx.rotate(engine.turretAngle + Math.PI / 2);
    ctx.fillStyle = '#0f2033';
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-7, -28, 14, 24, 3);
    ctx.fill();
    ctx.stroke();

    // Inner rail glow
    ctx.fillStyle = engine.streak >= 6 ? '#ffb300' : '#00e5ff';
    ctx.fillRect(-2, -26, 4, 18);

    // Muzzle flash on shot
    if (engine.muzzleFlash > 0) {
      const f = engine.muzzleFlash / 0.16;
      ctx.fillStyle = this.withAlpha(engine.streak >= 8 ? '#ffb300' : '#00e5ff', f * 0.75);
      ctx.beginPath();
      ctx.arc(0, -30, 12 * f + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = this.withAlpha('#ffffff', f);
      ctx.beginPath();
      ctx.arc(0, -30, 5 * f + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Base chassis
    ctx.fillStyle = '#122438';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 2, 18, Math.PI, 0);
    ctx.lineTo(22, 10);
    ctx.lineTo(-22, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawEnemy(
    ctx: CanvasRenderingContext2D,
    enemy: Enemy,
    isLocked: boolean,
    inputBuffer: string,
    defenseLineY: number,
  ): void {
    const { x, y, radius, kind } = enemy;
    const isDanger = y > defenseLineY * 0.72;
    const primary =
      enemy.hitFlash > 0
        ? '#ffffff'
        : isDanger
          ? '#ff3b5c'
          : kind === 'interceptor'
            ? '#ffb300'
            : kind === 'carrier'
              ? '#38bdf8'
              : kind === 'splitter'
                ? '#ff3b5c'
                : kind === 'mini'
                  ? '#fb7185'
                  : '#00e5ff';

    ctx.save();
    ctx.translate(x, y);

    // Proximity danger pulse when nearing defense line
    if (isDanger) {
      const pulse = 0.45 + 0.45 * Math.sin(this.time * 10);
      ctx.strokeStyle = this.withAlpha('#ff3b5c', pulse);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 12 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Target lock reticle
    if (isLocked) {
      ctx.save();
      ctx.rotate(this.time * 2.5);
      ctx.strokeStyle = '#00e676';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Drone hull silhouette
    ctx.fillStyle = '#0c1622';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;

    if (kind === 'carrier') {
      // Armored hexagon
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = Math.cos(a) * radius;
        const py = Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Armor ring when hp === 2
      if (enemy.hp > 1) {
        ctx.strokeStyle = '#ffb300';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (kind === 'interceptor' || kind === 'mini') {
      // Sleek forward dart
      ctx.beginPath();
      ctx.moveTo(0, radius);
      ctx.lineTo(radius * 0.85, -radius * 0.8);
      ctx.lineTo(0, -radius * 0.35);
      ctx.lineTo(-radius * 0.85, -radius * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'splitter') {
      // Diamond hull
      ctx.beginPath();
      ctx.moveTo(0, radius);
      ctx.lineTo(radius, 0);
      ctx.lineTo(0, -radius);
      ctx.lineTo(-radius, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Scout delta
      ctx.beginPath();
      ctx.moveTo(0, radius);
      ctx.lineTo(radius * 0.95, -radius * 0.65);
      ctx.lineTo(-radius * 0.95, -radius * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Core pip
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Equation badge above/on drone
    this.drawEquationBadge(
      ctx,
      x,
      y - radius - 16,
      enemy.problem.expression,
      String(enemy.problem.answer),
      inputBuffer,
      isLocked,
      primary,
    );
  }

  private drawBoss(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    isLocked: boolean,
    inputBuffer: string,
  ): void {
    const { x, y } = boss;
    const primary = boss.hitFlash > 0 ? '#ffffff' : '#ff3b5c';

    ctx.save();
    ctx.translate(x, y);

    if (isLocked) {
      ctx.save();
      ctx.rotate(-this.time * 1.6);
      ctx.strokeStyle = '#00e676';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Imposing dreadnought wings
    ctx.fillStyle = '#111926';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 36);
    ctx.lineTo(54, 6);
    ctx.lineTo(44, -26);
    ctx.lineTo(18, -16);
    ctx.lineTo(0, -34);
    ctx.lineTo(-18, -16);
    ctx.lineTo(-44, -26);
    ctx.lineTo(-54, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Attack charge ring
    const charge = Math.min(1, boss.attackTimer / boss.attackInterval);
    ctx.strokeStyle = charge > 0.75 ? '#ff3b5c' : '#ffb300';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    ctx.stroke();

    // Boss core
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();

    // Shield pips above boss
    const pipW = 16;
    const gap = 5;
    const totalW = boss.maxHp * pipW + (boss.maxHp - 1) * gap;
    for (let i = 0; i < boss.maxHp; i++) {
      const px = -totalW / 2 + i * (pipW + gap);
      ctx.fillStyle = i < boss.hp ? '#00e5ff' : 'rgba(148, 163, 184, 0.25)';
      ctx.fillRect(px, -50, pipW, 6);
    }

    // Boss name label
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8fa3';
    ctx.fillText(boss.name, 0, -58);

    ctx.restore();

    // Boss equation badge below hull
    this.drawEquationBadge(
      ctx,
      x,
      y + 56,
      boss.problem.expression,
      String(boss.problem.answer),
      inputBuffer,
      isLocked,
      '#ff3b5c',
      true,
    );
  }

  private drawEquationBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    expression: string,
    answerStr: string,
    inputBuffer: string,
    isLocked: boolean,
    accent: string,
    isBoss = false,
  ): void {
    ctx.save();
    ctx.font = `${isBoss ? 700 : 600} ${isBoss ? 17 : 14}px "JetBrains Mono", ui-monospace, monospace`;
    const metrics = ctx.measureText(expression);
    const padX = isBoss ? 14 : 10;
    const boxW = metrics.width + padX * 2;
    const boxH = isBoss ? 32 : 26;

    const clampedX = Math.min(Math.max(x, boxW / 2 + 8), this.canvas.clientWidth - boxW / 2 - 8);
    const bx = clampedX - boxW / 2;
    const by = y - boxH / 2;

    const prefixMatches = inputBuffer.length > 0 && answerStr.startsWith(inputBuffer);

    ctx.fillStyle = isLocked ? 'rgba(6, 32, 28, 0.94)' : 'rgba(9, 16, 26, 0.9)';
    ctx.strokeStyle = isLocked ? '#00e676' : prefixMatches ? '#00e5ff' : this.withAlpha(accent, 0.65);
    ctx.lineWidth = isLocked ? 2 : 1.25;

    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isLocked ? '#a7f3d0' : '#f1f5f9';
    ctx.fillText(expression, clampedX, y + 0.5);
    ctx.restore();
  }

  private withAlpha(hex: string, alpha: number): string {
    const a = Math.max(0, Math.min(1, alpha));
    if (!hex.startsWith('#') || hex.length !== 7) return hex;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
}
