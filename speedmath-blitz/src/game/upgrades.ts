import type { UpgradeDef, UpgradeId, UpgradeLevels } from '../types';

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: 'hull',
    name: 'Hull Plating',
    description: 'Reinforce mainframe integrity with extra max HP.',
    maxLevel: 3,
    baseCost: 50,
    costStep: 45,
    effectLabel: (lvl) => `${5 + lvl} Max HP`,
  },
  {
    id: 'emp',
    name: 'EMP Capacitor',
    description: 'Charge power-up energy faster with every accurate hit.',
    maxLevel: 3,
    baseCost: 55,
    costStep: 50,
    effectLabel: (lvl) => `+${lvl * 25}% Charge`,
  },
  {
    id: 'chrono',
    name: 'Chrono Amplifier',
    description: 'Extend Chrono Slow duration to freeze tough waves longer.',
    maxLevel: 3,
    baseCost: 50,
    costStep: 45,
    effectLabel: (lvl) => `${(6 + lvl * 1.5).toFixed(1)}s Slow`,
  },
  {
    id: 'shards',
    name: 'Shard Extractor',
    description: 'Harvest more Data Shards from sectors and Endless runs.',
    maxLevel: 3,
    baseCost: 60,
    costStep: 55,
    effectLabel: (lvl) => `+${lvl * 25}% Shards`,
  },
  {
    id: 'overdrive',
    name: 'Overdrive Core',
    description: 'Raise your maximum streak score multiplier cap.',
    maxLevel: 2,
    baseCost: 75,
    costStep: 85,
    effectLabel: (lvl) => `${4 + lvl * 2}× Max Mult`,
  },
];

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.costStep;
}

export function getComputedStats(upgrades: UpgradeLevels) {
  return {
    maxHp: 5 + upgrades.hull,
    energyPerKill: Math.round(18 * (1 + upgrades.emp * 0.25)),
    chronoDuration: 6 + upgrades.chrono * 1.5,
    shardMultiplier: 1 + upgrades.shards * 0.25,
    maxMultiplier: 4 + upgrades.overdrive * 2,
  };
}

export function canPurchaseUpgrade(
  shards: number,
  upgrades: UpgradeLevels,
  id: UpgradeId,
): { ok: boolean; cost: number } {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return { ok: false, cost: 0 };
  const lvl = upgrades[id] ?? 0;
  if (lvl >= def.maxLevel) return { ok: false, cost: 0 };
  const cost = getUpgradeCost(def, lvl);
  return { ok: shards >= cost, cost };
}
