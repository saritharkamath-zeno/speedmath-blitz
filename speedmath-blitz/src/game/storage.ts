import type { OperationCategory, OperationStats, SaveData, StartingTier } from '../types';
import { STARTING_TIERS } from './sectors';

const STORAGE_KEY = 'speedmath_blitz_save_v1';
const LEGACY_STORAGE_KEY = 'neon_breach_save_v1';

function emptyStats(): Record<OperationCategory, OperationStats> {
  return {
    add: { solved: 0, wrong: 0, totalMs: 0 },
    sub: { solved: 0, wrong: 0, totalMs: 0 },
    mul: { solved: 0, wrong: 0, totalMs: 0 },
    div: { solved: 0, wrong: 0, totalMs: 0 },
    neg: { solved: 0, wrong: 0, totalMs: 0 },
    bodmas: { solved: 0, wrong: 0, totalMs: 0 },
  };
}

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    tier: null,
    unlockedSector: 1,
    sectorStars: {},
    shards: 0,
    upgrades: {
      hull: 0,
      emp: 0,
      chrono: 0,
      shards: 0,
      overdrive: 0,
    },
    endlessBestScore: 0,
    endlessBestWave: 0,
    totalKills: 0,
    bestStreak: 0,
    muted: false,
    stats: emptyStats(),
  };
}

export function loadSave(): SaveData {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = createDefaultSave();
    return {
      ...base,
      ...parsed,
      upgrades: { ...base.upgrades, ...(parsed.upgrades ?? {}) },
      sectorStars: { ...(parsed.sectorStars ?? {}) },
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or sandbox errors gracefully
  }
}

export function applyStartingTier(save: SaveData, tier: StartingTier): SaveData {
  const tierDef = STARTING_TIERS[tier];
  save.tier = tier;
  save.unlockedSector = Math.max(save.unlockedSector, tierDef.unlockedSector);
  persistSave(save);
  return save;
}

export function recordOperationResult(
  save: SaveData,
  category: OperationCategory,
  correct: boolean,
  solveMs: number,
): void {
  const bucket = save.stats[category];
  if (!bucket) return;
  if (correct) {
    bucket.solved += 1;
    bucket.totalMs += Math.min(25000, Math.max(100, solveMs));
  } else {
    bucket.wrong += 1;
  }
}

export function resetSave(): SaveData {
  const fresh = createDefaultSave();
  persistSave(fresh);
  return fresh;
}
