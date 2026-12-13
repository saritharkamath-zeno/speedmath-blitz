export type OperationCategory = 'add' | 'sub' | 'mul' | 'div' | 'neg' | 'bodmas';

export interface MathProblem {
  expression: string;
  answer: number;
  category: OperationCategory;
  difficulty: number;
}

export type EnemyKind = 'scout' | 'interceptor' | 'carrier' | 'splitter' | 'mini';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  problem: MathProblem;
  spawnedAt: number;
  hitFlash: number;
  wobblePhase: number;
}

export interface BossState {
  name: string;
  title: string;
  x: number;
  y: number;
  targetY: number;
  hp: number;
  maxHp: number;
  attackTimer: number;
  attackInterval: number;
  problem: MathProblem;
  spawnedAt: number;
  hitFlash: number;
}

export type StartingTier = 'cadet' | 'specialist' | 'ace';

export interface SectorConfig {
  id: number;
  codename: string;
  subtitle: string;
  mathFocus: string;
  totalEnemies: number;
  spawnInterval: number;
  baseSpeed: number;
  maxConcurrent: number;
  enemyPool: EnemyKind[];
  bossName: string;
  bossTitle: string;
  bossShields: number;
  bossAttackInterval: number;
  shardReward: number;
}

export type UpgradeId = 'hull' | 'emp' | 'chrono' | 'shards' | 'overdrive';

export type UpgradeLevels = Record<UpgradeId, number>;

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  effectLabel: (level: number) => string;
}

export interface OperationStats {
  solved: number;
  wrong: number;
  totalMs: number;
}

export interface SaveData {
  version: number;
  tier: StartingTier | null;
  unlockedSector: number;
  sectorStars: Record<number, number>;
  shards: number;
  upgrades: UpgradeLevels;
  endlessBestScore: number;
  endlessBestWave: number;
  totalKills: number;
  bestStreak: number;
  muted: boolean;
  stats: Record<OperationCategory, OperationStats>;
}

export type PowerUpType = 'emp' | 'chrono' | 'shield';

export interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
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
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export type SpeedRank = 'S+' | 'S' | 'A' | 'B' | 'C';

export interface RunSummary {
  mode: 'campaign' | 'endless';
  sectorId: number;
  victory: boolean;
  score: number;
  waveReached: number;
  stars: number;
  shardsEarned: number;
  solved: number;
  missed: number;
  maxStreak: number;
  avgSolveMs: number;
  ppm: number;
  blitzCount: number;
  speedRank: SpeedRank;
  isNewBest: boolean;
}

export interface HudSnapshot {
  mode: 'campaign' | 'endless';
  sectorId: number;
  sectorName: string;
  score: number;
  streak: number;
  multiplier: number;
  maxMultiplier: number;
  ppm: number;
  blitzCount: number;
  hp: number;
  maxHp: number;
  shieldCharges: number;
  energy: number;
  maxEnergy: number;
  chronoRemaining: number;
  progressCurrent: number;
  progressTotal: number;
  wave: number;
  bossActive: boolean;
  inputBuffer: string;
  lockedTargetId: number | 'boss' | null;
  ambiguousPrefix: boolean;
  noMatch: boolean;
  solvedCount: number;
  paused: boolean;
}
