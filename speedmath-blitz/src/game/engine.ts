import { generateProblem } from '../math/generator';
import type {
  BossState,
  Enemy,
  EnemyKind,
  FloatingText,
  HudSnapshot,
  LaserBeam,
  Particle,
  PowerUpType,
  RunSummary,
  SaveData,
  SectorConfig,
  Shockwave,
  SpeedRank,
} from '../types';
import { silentAudio, type SoundEffects } from './audio';
import { getSectorConfig } from './sectors';
import { persistSave, recordOperationResult } from './storage';
import { getComputedStats } from './upgrades';

export const POWERUP_COSTS: Record<PowerUpType, number> = {
  emp: 50,
  chrono: 40,
  shield: 45,
};

export const BLITZ_THRESHOLD_MS = 3000;
export const BLITZ_BONUS_POINTS = 50;

export function computeSpeedRank(solved: number, missed: number, avgSolveMs: number): SpeedRank {
  const total = solved + missed;
  if (solved === 0 || total === 0) return 'C';
  const acc = solved / total;
  if (acc >= 0.9 && avgSolveMs <= 2200) return 'S+';
  if (acc >= 0.85 && avgSolveMs <= 3000) return 'S';
  if (acc >= 0.75 && avgSolveMs <= 4200) return 'A';
  if (acc >= 0.6) return 'B';
  return 'C';
}

const AMBIGUOUS_AUTOFIRE_DELAY = 0.34; // seconds before auto-firing when typed value is also a prefix of another target

export interface EngineCallbacks {
  onHudUpdate?: (hud: HudSnapshot) => void;
  onRunEnd?: (summary: RunSummary) => void;
  onBanner?: (title: string, subtitle: string, accent?: 'cyan' | 'amber' | 'crimson') => void;
}

export class NeonBreachEngine {
  public width = 900;
  public height = 640;
  public bottomInset = 0;

  public mode: 'campaign' | 'endless' = 'campaign';
  public sectorConfig: SectorConfig = getSectorConfig(1);
  public enemies: Enemy[] = [];
  public boss: BossState | null = null;
  public beams: LaserBeam[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];
  public shockwaves: Shockwave[] = [];

  public score = 0;
  public streak = 0;
  public maxStreak = 0;
  public blitzCount = 0;
  public hp = 3;
  public maxHp = 3;
  public shieldCharges = 0;
  public energy = 30;
  public readonly maxEnergy = 100;
  public chronoRemaining = 0;

  public turretAngle = -Math.PI / 2;
  public muzzleFlash = 0;
  public shakeIntensity = 0;
  public empFlash = 0;
  public hullFlash = 0;

  public inputBuffer = '';
  public paused = false;
  public running = false;

  private nextEnemyId = 1;
  private spawnTimer = 0.6;
  private spawnedCount = 0;
  private killedCount = 0;
  private endlessWave = 1;
  private endlessKillsToBoss = 10;
  private elapsedMs = 0;
  private totalSolveMs = 0;
  private solvedCount = 0;
  private missedCount = 0;
  private bossSpawned = false;

  private pendingAmbiguousTimer: number | null = null;
  private lockedTargetId: number | 'boss' | null = null;
  private ambiguousPrefix = false;
  private noMatch = false;

  private save: SaveData;
  private audio: SoundEffects;
  private callbacks: EngineCallbacks;
  private rng: () => number;

  constructor(
    save: SaveData,
    audio: SoundEffects = silentAudio,
    callbacks: EngineCallbacks = {},
    rng: () => number = Math.random,
  ) {
    this.save = save;
    this.audio = audio;
    this.callbacks = callbacks;
    this.rng = rng;
  }

  public setSave(save: SaveData): void {
    this.save = save;
  }

  public resize(width: number, height: number, bottomInset = 0): void {
    this.width = Math.max(320, width);
    this.height = Math.max(380, height);
    this.bottomInset = Math.max(0, Math.min(height * 0.45, bottomInset));
  }

  public get defenseLineY(): number {
    return this.height - this.bottomInset - 54;
  }

  public get turretX(): number {
    return this.width / 2;
  }

  public get turretY(): number {
    return this.height - this.bottomInset - 22;
  }

  public get multiplier(): number {
    const stats = getComputedStats(this.save.upgrades);
    const raw = 1 + Math.floor(this.streak / 3);
    return Math.min(stats.maxMultiplier, raw);
  }

  public get ppm(): number {
    if (this.solvedCount === 0) return 0;
    const activeSeconds = Math.max(4, this.elapsedMs / 1000);
    return Math.round((this.solvedCount / activeSeconds) * 60);
  }

  public start(mode: 'campaign' | 'endless', sectorId = 1): void {
    const stats = getComputedStats(this.save.upgrades);
    this.mode = mode;
    this.sectorConfig = getSectorConfig(sectorId);

    this.enemies = [];
    this.boss = null;
    this.beams = [];
    this.particles = [];
    this.floatingTexts = [];
    this.shockwaves = [];

    this.score = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.blitzCount = 0;
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.shieldCharges = 1;
    this.energy = 50;
    this.chronoRemaining = 0;

    this.turretAngle = -Math.PI / 2;
    this.shakeIntensity = 0;
    this.empFlash = 0;
    this.hullFlash = 0;

    this.inputBuffer = '';
    this.pendingAmbiguousTimer = null;
    this.lockedTargetId = null;
    this.ambiguousPrefix = false;

    this.spawnTimer = 0.7;
    this.spawnedCount = 0;
    this.killedCount = 0;
    this.endlessWave = 1;
    this.endlessKillsToBoss = 10;
    this.elapsedMs = 0;
    this.totalSolveMs = 0;
    this.solvedCount = 0;
    this.missedCount = 0;
    this.bossSpawned = false;
    this.paused = false;
    this.running = true;

    if (mode === 'campaign') {
      this.callbacks.onBanner?.(
        `SECTOR ${String(this.sectorConfig.id).padStart(2, '0')} // ${this.sectorConfig.codename.toUpperCase()}`,
        this.sectorConfig.mathFocus,
        'cyan',
      );
    } else {
      this.callbacks.onBanner?.('ENDLESS OVERDRIVE', 'Survive escalating waves & bosses', 'amber');
    }

    this.emitHud();
  }

  public stop(): void {
    this.running = false;
    this.paused = false;
  }

  public togglePause(): void {
    if (!this.running) return;
    this.paused = !this.paused;
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (!this.running) return;
    this.paused = paused;
    this.emitHud();
  }

  private getActiveAnswers(): Set<number> {
    const set = new Set<number>();
    for (const e of this.enemies) set.add(e.problem.answer);
    if (this.boss) set.add(this.boss.problem.answer);
    return set;
  }

  private getCurrentMathSector(): number {
    if (this.mode === 'campaign') {
      return this.sectorConfig.id;
    }
    return Math.min(10, Math.max(1, this.endlessWave + 1));
  }

  public spawnEnemy(forcedKind?: EnemyKind): Enemy {
    const pool =
      this.mode === 'campaign'
        ? this.sectorConfig.enemyPool
        : this.endlessWave === 1
          ? (['scout', 'interceptor'] as EnemyKind[])
          : (['scout', 'interceptor', 'carrier', 'splitter'] as EnemyKind[]);

    const kind = forcedKind ?? pool[Math.floor(this.rng() * pool.length)];
    const margin = Math.min(72, this.width * 0.12);
    const x = margin + this.rng() * Math.max(40, this.width - margin * 2);

    const baseSpeed =
      this.mode === 'campaign'
        ? this.sectorConfig.baseSpeed
        : 24 + Math.min(22, this.endlessWave * 2.4);

    const speedFactor =
      kind === 'interceptor'
        ? 1.22
        : kind === 'carrier'
          ? 0.65
          : kind === 'splitter'
            ? 0.8
            : kind === 'mini'
              ? 1.05
              : 1.0;

    const radius =
      kind === 'carrier' ? 27 : kind === 'splitter' ? 23 : kind === 'mini' ? 16 : 20;

    const problem = generateProblem({
      sector: this.getCurrentMathSector(),
      fast: kind === 'interceptor' || kind === 'mini',
      excludeAnswers: this.getActiveAnswers(),
      rng: this.rng,
    });

    const enemy: Enemy = {
      id: this.nextEnemyId++,
      kind,
      x,
      y: -32,
      vx: (this.rng() - 0.5) * (kind === 'interceptor' ? 18 : 10),
      vy: baseSpeed * speedFactor,
      radius,
      hp: kind === 'carrier' ? 2 : 1,
      maxHp: kind === 'carrier' ? 2 : 1,
      problem,
      spawnedAt: this.elapsedMs,
      hitFlash: 0,
      wobblePhase: this.rng() * Math.PI * 2,
    };

    this.enemies.push(enemy);
    this.spawnedCount += 1;
    return enemy;
  }

  private spawnBoss(): void {
    const isEndless = this.mode === 'endless';
    const shields = isEndless
      ? Math.min(5, 3 + Math.floor(this.endlessWave / 3))
      : this.sectorConfig.bossShields;
    const attackInterval = isEndless
      ? Math.max(11.0, 15.5 - this.endlessWave * 0.4)
      : this.sectorConfig.bossAttackInterval;

    const problem = generateProblem({
      sector: this.getCurrentMathSector(),
      boss: true,
      excludeAnswers: this.getActiveAnswers(),
      rng: this.rng,
    });

    this.boss = {
      name: isEndless ? `OVERLORD-W${this.endlessWave}` : this.sectorConfig.bossName,
      title: isEndless ? `Wave ${this.endlessWave} Dreadnought` : this.sectorConfig.bossTitle,
      x: this.width / 2,
      y: -70,
      targetY: Math.min(138, this.height * 0.24),
      hp: shields,
      maxHp: shields,
      attackTimer: 0,
      attackInterval,
      problem,
      spawnedAt: this.elapsedMs,
      hitFlash: 0,
    };
    this.bossSpawned = true;
    this.audio.playBossAlert();
    this.callbacks.onBanner?.(
      `WARNING // ${this.boss.name}`,
      `${this.boss.title} — Crack ${shields} shield cores`,
      'crimson',
    );
    this.emitHud();
  }

  public appendDigit(digit: string): void {
    if (!this.running || this.paused) return;
    if (!/^[0-9]$/.test(digit)) return;
    if (this.inputBuffer.replace('-', '').length >= 5) return;

    this.audio.unlock();
    this.inputBuffer += digit;
    this.evaluateInput(false);
    this.emitHud();
  }

  public toggleSign(): void {
    if (!this.running || this.paused) return;
    this.audio.unlock();
    if (this.inputBuffer.startsWith('-')) {
      this.inputBuffer = this.inputBuffer.slice(1);
    } else {
      this.inputBuffer = '-' + this.inputBuffer;
    }
    this.evaluateInput(false);
    this.emitHud();
  }

  public backspace(): void {
    if (!this.running || this.paused) return;
    if (this.inputBuffer.length === 0) return;
    this.inputBuffer = this.inputBuffer.slice(0, -1);
    this.evaluateInput(false);
    this.emitHud();
  }

  public clearInput(): void {
    if (!this.running || this.paused) return;
    this.inputBuffer = '';
    this.pendingAmbiguousTimer = null;
    this.lockedTargetId = null;
    this.ambiguousPrefix = false;
    this.noMatch = false;
    this.emitHud();
  }

  public submitInput(): void {
    if (!this.running || this.paused) return;
    if (this.inputBuffer === '' || this.inputBuffer === '-') return;
    this.audio.unlock();
    const hit = this.evaluateInput(true);
    if (!hit) {
      this.audio.playMiss();
      this.streak = 0;
      this.missedCount += 1;
      const closest = this.findMostUrgentTarget();
      if (closest) {
        recordOperationResult(this.save, closest.category, false, 0);
      }
      this.floatingTexts.push({
        x: this.turretX,
        y: this.turretY - 36,
        vy: -36,
        text: 'MISS',
        color: '#ff3b5c',
        life: 0.55,
        maxLife: 0.55,
        scale: 1,
      });
      this.inputBuffer = '';
      this.pendingAmbiguousTimer = null;
      this.lockedTargetId = null;
      this.ambiguousPrefix = false;
      this.noMatch = false;
      this.emitHud();
    }
  }

  private findMostUrgentTarget(): { category: Enemy['problem']['category'] } | null {
    if (this.enemies.length > 0) {
      let lowest = this.enemies[0];
      for (const e of this.enemies) {
        if (e.y > lowest.y) lowest = e;
      }
      return { category: lowest.problem.category };
    }
    if (this.boss) return { category: this.boss.problem.category };
    return null;
  }

  private evaluateInput(forceFire: boolean): boolean {
    const buf = this.inputBuffer;
    this.pendingAmbiguousTimer = null;
    this.ambiguousPrefix = false;

    if (buf === '' || buf === '-') {
      this.lockedTargetId = null;
      this.noMatch = false;
      return false;
    }

    // Collect all candidate targets with their stringified answers
    type Candidate =
      | { kind: 'enemy'; enemy: Enemy; answerStr: string; priorityY: number }
      | { kind: 'boss'; boss: BossState; answerStr: string; priorityY: number };

    const candidates: Candidate[] = this.enemies.map((enemy) => ({
      kind: 'enemy',
      enemy,
      answerStr: String(enemy.problem.answer),
      priorityY: enemy.y,
    }));

    if (this.boss) {
      candidates.push({
        kind: 'boss',
        boss: this.boss,
        answerStr: String(this.boss.problem.answer),
        priorityY: this.boss.y + 40,
      });
    }

    // Find exact matches and longer prefix matches
    const exactMatches = candidates.filter((c) => c.answerStr === buf);
    const longerPrefixMatches = candidates.filter(
      (c) => c.answerStr.length > buf.length && c.answerStr.startsWith(buf),
    );
    const anyPrefixMatches = candidates.filter((c) => c.answerStr.startsWith(buf));

    // Update target lock for visual reticle
    if (exactMatches.length > 0) {
      this.noMatch = false;
      exactMatches.sort((a, b) => b.priorityY - a.priorityY);
      const best = exactMatches[0];
      this.lockedTargetId = best.kind === 'boss' ? 'boss' : best.enemy.id;

      if (longerPrefixMatches.length > 0 && !forceFire) {
        // Ambiguous prefix (e.g. "12" when "120" is also active): wait briefly or fire on Enter
        this.ambiguousPrefix = true;
        this.pendingAmbiguousTimer = AMBIGUOUS_AUTOFIRE_DELAY;
        return false;
      }

      this.fireAtCandidate(best);
      this.inputBuffer = '';
      this.lockedTargetId = null;
      this.ambiguousPrefix = false;
      this.noMatch = false;
      return true;
    }

    if (anyPrefixMatches.length > 0) {
      anyPrefixMatches.sort((a, b) => b.priorityY - a.priorityY);
      const best = anyPrefixMatches[0];
      this.lockedTargetId = best.kind === 'boss' ? 'boss' : best.enemy.id;
      this.noMatch = false;
    } else {
      this.lockedTargetId = null;
      this.noMatch = candidates.length > 0;
    }

    return false;
  }

  private fireAtCandidate(
    target:
      | { kind: 'enemy'; enemy: Enemy }
      | { kind: 'boss'; boss: BossState },
  ): void {
    const tx = target.kind === 'boss' ? target.boss.x : target.enemy.x;
    const ty = target.kind === 'boss' ? target.boss.y : target.enemy.y;
    const problem = target.kind === 'boss' ? target.boss.problem : target.enemy.problem;
    const spawnedAt = target.kind === 'boss' ? target.boss.spawnedAt : target.enemy.spawnedAt;

    this.turretAngle = Math.atan2(ty - this.turretY, tx - this.turretX);
    this.muzzleFlash = 0.16;

    this.streak += 1;
    if (this.streak > this.maxStreak) this.maxStreak = this.streak;
    if (this.streak > this.save.bestStreak) this.save.bestStreak = this.streak;

    if (this.streak === 5 || this.streak === 10 || this.streak === 15 || this.streak === 20) {
      const label =
        this.streak === 5
          ? '5× STREAK!'
          : this.streak === 10
            ? '10× ON FIRE!'
            : this.streak === 15
              ? '15× UNSTOPPABLE!'
              : '20× MATH LEGEND!';
      this.floatingTexts.push({
        x: this.turretX,
        y: this.defenseLineY - 46,
        vy: -28,
        text: label,
        color: '#ffb300',
        life: 1.15,
        maxLife: 1.15,
        scale: 1.25,
      });
    }

    const solveMs = Math.max(150, this.elapsedMs - spawnedAt);
    this.totalSolveMs += solveMs;
    this.solvedCount += 1;
    recordOperationResult(this.save, problem.category, true, solveMs);

    if (solveMs < BLITZ_THRESHOLD_MS) {
      this.blitzCount += 1;
      const blitzBonus = BLITZ_BONUS_POINTS * this.multiplier;
      this.score += blitzBonus;
      this.floatingTexts.push({
        x: tx,
        y: ty - 34,
        vy: -58,
        text: `⚡ BLITZ +${blitzBonus}`,
        color: '#ffb300',
        life: 0.9,
        maxLife: 0.9,
        scale: 1.12,
      });
    }

    const stats = getComputedStats(this.save.upgrades);
    this.energy = Math.min(this.maxEnergy, this.energy + stats.energyPerKill);

    const beamColor = this.streak >= 8 ? '#ffb300' : '#00e5ff';
    this.beams.push({
      x1: this.turretX,
      y1: this.turretY - 12,
      x2: tx,
      y2: ty,
      color: beamColor,
      life: 0.2,
      maxLife: 0.2,
    });
    this.audio.playLaser(this.streak);

    if (target.kind === 'boss') {
      this.damageBoss(1);
    } else {
      this.damageEnemy(target.enemy);
    }
  }

  private damageEnemy(enemy: Enemy): void {
    const mult = this.multiplier;
    enemy.hp -= 1;

    if (enemy.hp > 0) {
      // Armored Carrier shield layer cracked
      enemy.hitFlash = 0.28;
      enemy.y = Math.max(24, enemy.y - 26);
      enemy.problem = generateProblem({
        sector: this.getCurrentMathSector(),
        fast: false,
        excludeAnswers: this.getActiveAnswers(),
        rng: this.rng,
      });
      enemy.spawnedAt = this.elapsedMs;

      const pts = 75 * mult;
      this.score += pts;
      this.audio.playShieldCrack();
      this.spawnBurst(enemy.x, enemy.y, '#ffb300', 12);
      this.floatingTexts.push({
        x: enemy.x,
        y: enemy.y - 22,
        vy: -42,
        text: `ARMOR CRACK +${pts}`,
        color: '#ffb300',
        life: 0.85,
        maxLife: 0.85,
        scale: 1,
      });
      return;
    }

    // Destroy enemy
    this.enemies = this.enemies.filter((e) => e.id !== enemy.id);
    this.killedCount += 1;
    this.save.totalKills += 1;

    const basePts =
      enemy.kind === 'carrier'
        ? 180
        : enemy.kind === 'splitter'
          ? 140
          : enemy.kind === 'interceptor'
            ? 125
            : enemy.kind === 'mini'
              ? 80
              : 100;
    const pts = basePts * mult;
    this.score += pts;

    this.audio.playExplosion(enemy.kind === 'carrier');
    this.shakeIntensity = Math.min(9, this.shakeIntensity + (enemy.kind === 'carrier' ? 5 : 2.5));
    const burstColor =
      enemy.kind === 'interceptor'
        ? '#ffb300'
        : enemy.kind === 'splitter'
          ? '#ff3b5c'
          : '#00e5ff';
    this.spawnBurst(enemy.x, enemy.y, burstColor, enemy.kind === 'carrier' ? 22 : 14);
    this.shockwaves.push({
      x: enemy.x,
      y: enemy.y,
      radius: 8,
      maxRadius: enemy.kind === 'carrier' ? 68 : 44,
      color: burstColor,
      life: 0.28,
      maxLife: 0.28,
    });
    this.floatingTexts.push({
      x: enemy.x,
      y: enemy.y - 14,
      vy: -48,
      text: mult > 1 ? `+${pts} ×${mult}` : `+${pts}`,
      color: mult >= 4 ? '#ffb300' : '#00e676',
      life: 0.85,
      maxLife: 0.85,
      scale: mult >= 4 ? 1.18 : 1,
    });

    // Splitter spawns 2 fast mini-drones
    if (enemy.kind === 'splitter' && enemy.y < this.defenseLineY - 70) {
      for (const dir of [-1, 1]) {
        const miniProblem = generateProblem({
          sector: this.getCurrentMathSector(),
          fast: true,
          excludeAnswers: this.getActiveAnswers(),
          rng: this.rng,
        });
        this.enemies.push({
          id: this.nextEnemyId++,
          kind: 'mini',
          x: Math.min(this.width - 48, Math.max(48, enemy.x + dir * 42)),
          y: Math.max(30, enemy.y - 8),
          vx: dir * 24,
          vy: (this.mode === 'campaign' ? this.sectorConfig.baseSpeed : 46) * 1.15,
          radius: 16,
          hp: 1,
          maxHp: 1,
          problem: miniProblem,
          spawnedAt: this.elapsedMs,
          hitFlash: 0.15,
          wobblePhase: this.rng() * Math.PI * 2,
        });
      }
    }

    if (this.mode === 'endless' && !this.boss) {
      this.endlessKillsToBoss -= 1;
      if (this.endlessKillsToBoss <= 0) {
        this.spawnBoss();
      }
    }
  }

  private damageBoss(amount: number): void {
    if (!this.boss) return;
    const boss = this.boss;
    boss.hp -= amount;
    boss.hitFlash = 0.35;
    boss.attackTimer = 0;

    const pts = 250 * this.multiplier;
    this.score += pts;
    this.shakeIntensity = Math.min(14, this.shakeIntensity + 7);
    this.spawnBurst(boss.x, boss.y, '#00e5ff', 24);
    this.shockwaves.push({
      x: boss.x,
      y: boss.y,
      radius: 16,
      maxRadius: 96,
      color: '#00e5ff',
      life: 0.35,
      maxLife: 0.35,
    });

    if (boss.hp > 0) {
      this.audio.playShieldCrack();
      boss.problem = generateProblem({
        sector: this.getCurrentMathSector(),
        boss: true,
        excludeAnswers: this.getActiveAnswers(),
        rng: this.rng,
      });
      boss.spawnedAt = this.elapsedMs;
      this.floatingTexts.push({
        x: boss.x,
        y: boss.y - 36,
        vy: -42,
        text: `SHIELD DOWN +${pts}`,
        color: '#00e5ff',
        life: 0.95,
        maxLife: 0.95,
        scale: 1.15,
      });
      return;
    }

    // Boss destroyed!
    this.audio.playExplosion(true);
    this.spawnBurst(boss.x, boss.y, '#ffb300', 42);
    this.shockwaves.push({
      x: boss.x,
      y: boss.y,
      radius: 20,
      maxRadius: 180,
      color: '#ffb300',
      life: 0.55,
      maxLife: 0.55,
    });
    const bonus = 500 * this.multiplier;
    this.score += bonus;
    this.floatingTexts.push({
      x: boss.x,
      y: boss.y,
      vy: -50,
      text: `BOSS DESTROYED +${bonus}`,
      color: '#ffb300',
      life: 1.3,
      maxLife: 1.3,
      scale: 1.3,
    });
    this.boss = null;

    if (this.mode === 'campaign') {
      this.finishRun(true);
    } else {
      this.endlessWave += 1;
      this.endlessKillsToBoss = 12 + this.endlessWave * 2;
      this.bossSpawned = false;
      this.hp = Math.min(this.maxHp, this.hp + 1);
      this.callbacks.onBanner?.(
        `WAVE ${this.endlessWave} // ESCALATING`,
        '+1 Hull Integrity restored',
        'amber',
      );
    }
  }

  public activatePowerUp(type: PowerUpType): boolean {
    if (!this.running || this.paused) return false;
    const cost = POWERUP_COSTS[type];
    if (this.energy < cost) return false;

    this.audio.unlock();

    if (type === 'emp') {
      if (this.enemies.length === 0 && !this.boss) return false;
      this.energy -= cost;
      this.empFlash = 0.45;
      this.shakeIntensity = 12;
      this.audio.playEmp();
      this.shockwaves.push({
        x: this.turretX,
        y: this.turretY,
        radius: 24,
        maxRadius: Math.max(this.width, this.height) * 0.85,
        color: '#00e5ff',
        life: 0.5,
        maxLife: 0.5,
      });

      // Vaporize up to 3 lowest enemies
      const sorted = [...this.enemies].sort((a, b) => b.y - a.y);
      const targets = sorted.slice(0, 3);
      for (const e of targets) {
        e.hp = 1; // EMP breaks through armor
        this.damageEnemy(e);
      }
      if (targets.length === 0 && this.boss) {
        this.damageBoss(1);
      }
      this.emitHud();
      return true;
    }

    if (type === 'chrono') {
      const stats = getComputedStats(this.save.upgrades);
      this.energy -= cost;
      this.chronoRemaining = Math.max(this.chronoRemaining, stats.chronoDuration);
      this.audio.playChrono();
      this.floatingTexts.push({
        x: this.width / 2,
        y: this.height * 0.45,
        vy: -25,
        text: `CHRONO SLOW (${stats.chronoDuration.toFixed(1)}s)`,
        color: '#00e5ff',
        life: 1.0,
        maxLife: 1.0,
        scale: 1.2,
      });
      this.emitHud();
      return true;
    }

    if (type === 'shield') {
      if (this.shieldCharges >= 2) return false;
      this.energy -= cost;
      this.shieldCharges += 1;
      this.audio.playShieldUp();
      this.floatingTexts.push({
        x: this.turretX,
        y: this.turretY - 40,
        vy: -32,
        text: 'CORE SHIELD ONLINE',
        color: '#00e676',
        life: 1.0,
        maxLife: 1.0,
        scale: 1.1,
      });
      this.emitHud();
      return true;
    }

    return false;
  }

  private takeMainframeDamage(sourceX: number): void {
    this.streak = 0;
    this.missedCount += 1;
    this.shakeIntensity = 12;

    if (this.shieldCharges > 0) {
      this.shieldCharges -= 1;
      this.audio.playShieldCrack();
      this.shockwaves.push({
        x: sourceX,
        y: this.defenseLineY,
        radius: 12,
        maxRadius: 90,
        color: '#00e676',
        life: 0.35,
        maxLife: 0.35,
      });
      this.floatingTexts.push({
        x: sourceX,
        y: this.defenseLineY - 24,
        vy: -36,
        text: 'SHIELD ABSORBED',
        color: '#00e676',
        life: 0.9,
        maxLife: 0.9,
        scale: 1.1,
      });
      return;
    }

    this.hp -= 1;
    this.hullFlash = 0.42;
    this.audio.playHullHit();
    this.floatingTexts.push({
      x: sourceX,
      y: this.defenseLineY - 24,
      vy: -36,
      text: 'HULL BREACH -1',
      color: '#ff3b5c',
      life: 0.95,
      maxLife: 0.95,
      scale: 1.15,
    });

    if (this.hp <= 0) {
      this.hp = 0;
      this.finishRun(false);
    }
  }

  private finishRun(victory: boolean): void {
    this.running = false;
    const stats = getComputedStats(this.save.upgrades);

    let stars = 0;
    if (victory && this.mode === 'campaign') {
      const hpRatio = this.hp / this.maxHp;
      stars = hpRatio >= 0.99 ? 3 : hpRatio >= 0.5 ? 2 : 1;
      const prevStars = this.save.sectorStars[this.sectorConfig.id] ?? 0;
      if (stars > prevStars) {
        this.save.sectorStars[this.sectorConfig.id] = stars;
      }
      if (this.sectorConfig.id < 10) {
        this.save.unlockedSector = Math.max(this.save.unlockedSector, this.sectorConfig.id + 1);
      }
      this.audio.playVictory();
    }

    const baseShards =
      this.mode === 'campaign'
        ? victory
          ? this.sectorConfig.shardReward + stars * 10
          : Math.max(8, Math.floor(this.killedCount * 1.5))
        : Math.max(10, Math.floor(this.score / 95));
    const shardsEarned = Math.round(baseShards * stats.shardMultiplier);
    this.save.shards += shardsEarned;

    let isNewBest = false;
    if (this.mode === 'endless') {
      if (this.score > this.save.endlessBestScore) {
        this.save.endlessBestScore = this.score;
        isNewBest = true;
      }
      if (this.endlessWave > this.save.endlessBestWave) {
        this.save.endlessBestWave = this.endlessWave;
      }
    }

    persistSave(this.save);

    const avgSolveMs = this.solvedCount > 0 ? Math.round(this.totalSolveMs / this.solvedCount) : 0;
    const summary: RunSummary = {
      mode: this.mode,
      sectorId: this.sectorConfig.id,
      victory,
      score: this.score,
      waveReached: this.endlessWave,
      stars,
      shardsEarned,
      solved: this.solvedCount,
      missed: this.missedCount,
      maxStreak: this.maxStreak,
      avgSolveMs,
      ppm: this.ppm,
      blitzCount: this.blitzCount,
      speedRank: computeSpeedRank(this.solvedCount, this.missedCount, avgSolveMs),
      isNewBest,
    };

    this.emitHud();
    this.callbacks.onRunEnd?.(summary);
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = this.rng() * Math.PI * 2;
      const speed = 55 + this.rng() * 190;
      const life = 0.25 + this.rng() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2 + this.rng() * 3.5,
        color,
        life,
        maxLife: life,
      });
    }
  }

  public step(rawDt: number): void {
    if (!this.running || this.paused) return;
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.elapsedMs += dt * 1000;

    // Handle delayed auto-fire for ambiguous prefix matches
    if (this.pendingAmbiguousTimer !== null) {
      this.pendingAmbiguousTimer -= dt;
      if (this.pendingAmbiguousTimer <= 0) {
        this.pendingAmbiguousTimer = null;
        this.evaluateInput(true);
      }
    }

    if (this.chronoRemaining > 0) {
      this.chronoRemaining = Math.max(0, this.chronoRemaining - dt);
    }
    const timeScale = this.chronoRemaining > 0 ? 0.3 : 1.0;

    // Spawning logic
    if (this.mode === 'campaign') {
      const remainingToSpawn = this.sectorConfig.totalEnemies - this.spawnedCount;
      if (remainingToSpawn > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0 && this.enemies.length < this.sectorConfig.maxConcurrent) {
          this.spawnEnemy();
          this.spawnTimer = this.sectorConfig.spawnInterval * (0.85 + this.rng() * 0.3);
        }
      } else if (!this.bossSpawned && this.enemies.length === 0) {
        this.spawnBoss();
      }
    } else if (!this.boss) {
      this.spawnTimer -= dt;
      const maxConcurrent = Math.min(7, 4 + Math.floor(this.endlessWave / 2));
      const interval = Math.max(1.15, 2.2 - this.endlessWave * 0.1);
      if (this.spawnTimer <= 0 && this.enemies.length < maxConcurrent) {
        this.spawnEnemy();
        this.spawnTimer = interval * (0.85 + this.rng() * 0.3);
      }
    }

    // Move enemies
    const margin = 44;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.wobblePhase += dt * 2.4;
      e.x += (e.vx + Math.sin(e.wobblePhase) * (e.kind === 'interceptor' ? 16 : 6)) * dt * timeScale;
      e.y += e.vy * dt * timeScale;
      if (e.x < margin) {
        e.x = margin;
        e.vx = Math.abs(e.vx);
      } else if (e.x > this.width - margin) {
        e.x = this.width - margin;
        e.vx = -Math.abs(e.vx);
      }
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.y >= this.defenseLineY) {
        this.enemies.splice(i, 1);
        recordOperationResult(this.save, e.problem.category, false, 0);
        this.spawnBurst(e.x, this.defenseLineY, '#ff3b5c', 16);
        this.takeMainframeDamage(e.x);
        if (!this.running) return;
      }
    }

    // Update Boss
    if (this.boss) {
      const b = this.boss;
      if (b.y < b.targetY) {
        b.y = Math.min(b.targetY, b.y + 95 * dt);
      } else {
        b.x = this.width / 2 + Math.sin(this.elapsedMs * 0.0012) * Math.min(120, this.width * 0.16);
        b.attackTimer += dt * timeScale;
        if (b.attackTimer >= b.attackInterval) {
          b.attackTimer = 0;
          this.beams.push({
            x1: b.x,
            y1: b.y + 34,
            x2: this.turretX,
            y2: this.defenseLineY,
            color: '#ff3b5c',
            life: 0.32,
            maxLife: 0.32,
          });
          this.takeMainframeDamage(this.turretX);
          if (!this.running) return;
        }
      }
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    // Update VFX
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 28);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);
    this.empFlash = Math.max(0, this.empFlash - dt);
    this.hullFlash = Math.max(0, this.hullFlash - dt);

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = 8 + (sw.maxRadius - 8) * t;
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    this.emitHud();
  }

  public getHudSnapshot(): HudSnapshot {
    const stats = getComputedStats(this.save.upgrades);
    return {
      mode: this.mode,
      sectorId: this.sectorConfig.id,
      sectorName: this.mode === 'campaign' ? this.sectorConfig.codename : `Endless Wave ${this.endlessWave}`,
      score: this.score,
      streak: this.streak,
      multiplier: this.multiplier,
      maxMultiplier: stats.maxMultiplier,
      ppm: this.ppm,
      blitzCount: this.blitzCount,
      hp: this.hp,
      maxHp: this.maxHp,
      shieldCharges: this.shieldCharges,
      energy: Math.floor(this.energy),
      maxEnergy: this.maxEnergy,
      chronoRemaining: this.chronoRemaining,
      progressCurrent: Math.min(this.killedCount, this.sectorConfig.totalEnemies),
      progressTotal: this.sectorConfig.totalEnemies,
      wave: this.endlessWave,
      bossActive: this.boss !== null,
      inputBuffer: this.inputBuffer,
      lockedTargetId: this.lockedTargetId,
      ambiguousPrefix: this.ambiguousPrefix,
      noMatch: this.noMatch,
      solvedCount: this.solvedCount,
      paused: this.paused,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate?.(this.getHudSnapshot());
  }
}
