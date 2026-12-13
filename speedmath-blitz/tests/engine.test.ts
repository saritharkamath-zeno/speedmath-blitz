import { describe, expect, it } from 'vitest';
import { silentAudio } from '../src/game/audio';
import { computeSpeedRank, NeonBreachEngine } from '../src/game/engine';
import { createDefaultSave } from '../src/game/storage';
import { canPurchaseUpgrade, getComputedStats } from '../src/game/upgrades';

describe('SpeedMath Blitz Engine Combat, Targeting & Speed Telemetry', () => {
  it('auto-fires immediately on unambiguous match and awards score, streak, and sub-2s BLITZ bonus', () => {
    const save = createDefaultSave();
    const engine = new NeonBreachEngine(save, silentAudio);
    engine.start('campaign', 1);

    const drone = engine.spawnEnemy('scout');
    drone.problem = { expression: '12 + 7', answer: 19, category: 'add', difficulty: 1 };

    engine.appendDigit('1');
    expect(engine.enemies.length).toBe(1);
    engine.appendDigit('9');

    expect(engine.enemies.length).toBe(0);
    expect(engine.streak).toBe(1);
    expect(engine.blitzCount).toBe(1);
    expect(engine.score).toBe(150); // 100 base + 50 BLITZ bonus
    expect(engine.ppm).toBeGreaterThan(0);
    expect(engine.inputBuffer).toBe('');
  });

  it('computes Speed Ranks accurately across speed and accuracy tiers', () => {
    expect(computeSpeedRank(18, 1, 1800)).toBe('S+');
    expect(computeSpeedRank(17, 2, 2600)).toBe('S');
    expect(computeSpeedRank(16, 4, 3800)).toBe('A');
    expect(computeSpeedRank(13, 7, 5000)).toBe('B');
    expect(computeSpeedRank(5, 10, 5000)).toBe('C');
    expect(computeSpeedRank(0, 3, 0)).toBe('C');
  });

  it('handles ambiguous prefix targeting cleanly (12 vs 120)', () => {
    const save = createDefaultSave();
    const engine = new NeonBreachEngine(save, silentAudio);
    engine.start('campaign', 1);

    const d1 = engine.spawnEnemy('scout');
    d1.problem = { expression: '6 + 6', answer: 12, category: 'add', difficulty: 1 };
    const d2 = engine.spawnEnemy('scout');
    d2.problem = { expression: '10 × 12', answer: 120, category: 'mul', difficulty: 2 };

    engine.appendDigit('1');
    engine.appendDigit('2');
    // Should wait briefly because "12" is a prefix of "120"
    expect(engine.enemies.length).toBe(2);
    expect(engine.getHudSnapshot().ambiguousPrefix).toBe(true);

    // Typing '0' resolves immediately to 120
    engine.appendDigit('0');
    expect(engine.enemies.length).toBe(1);
    expect(engine.enemies[0].problem.answer).toBe(12);
  });

  it('supports negative sign toggle for signed integer answers', () => {
    const save = createDefaultSave();
    const engine = new NeonBreachEngine(save, silentAudio);
    engine.start('campaign', 5);

    const drone = engine.spawnEnemy('scout');
    drone.problem = { expression: '5 − 19', answer: -14, category: 'neg', difficulty: 5 };

    engine.toggleSign();
    engine.appendDigit('1');
    engine.appendDigit('4');

    expect(engine.enemies.length).toBe(0);
    expect(engine.streak).toBe(1);
  });

  it('requires two hits to destroy an Armored Carrier and splits a Splitter into 2 minis', () => {
    const save = createDefaultSave();
    const engine = new NeonBreachEngine(save, silentAudio);
    engine.start('campaign', 4);

    const carrier = engine.spawnEnemy('carrier');
    carrier.problem = { expression: '8 × 7', answer: 56, category: 'mul', difficulty: 4 };
    engine.appendDigit('5');
    engine.appendDigit('6');
    // Still alive with 1 HP and a new equation
    expect(engine.enemies.length).toBe(1);
    expect(engine.enemies[0].hp).toBe(1);

    const splitter = engine.spawnEnemy('splitter');
    splitter.y = 120;
    splitter.problem = { expression: '9 × 9', answer: 81, category: 'mul', difficulty: 4 };
    engine.appendDigit('8');
    engine.appendDigit('1');
    // Original carrier + 2 mini drones spawned from splitter
    const minis = engine.enemies.filter((e) => e.kind === 'mini');
    expect(minis.length).toBe(2);
  });

  it('activates EMP, Chrono Slow, and Core Shield power-ups when energy is sufficient', () => {
    const save = createDefaultSave();
    const engine = new NeonBreachEngine(save, silentAudio);
    engine.start('campaign', 1);
    engine.energy = 100;

    engine.spawnEnemy('scout');
    engine.spawnEnemy('scout');
    expect(engine.activatePowerUp('emp')).toBe(true);
    expect(engine.enemies.length).toBe(0);

    engine.energy = 100;
    expect(engine.activatePowerUp('chrono')).toBe(true);
    expect(engine.chronoRemaining).toBeGreaterThan(4);

    engine.energy = 100;
    expect(engine.activatePowerUp('shield')).toBe(true);
    expect(engine.shieldCharges).toBe(2);
  });

  it('computes Upgrade Shop costs and turret stat scaling properly', () => {
    const save = createDefaultSave();
    save.shards = 100;
    const check = canPurchaseUpgrade(save.shards, save.upgrades, 'hull');
    expect(check.ok).toBe(true);
    expect(check.cost).toBe(50);

    save.upgrades.hull = 2;
    save.upgrades.overdrive = 2;
    const stats = getComputedStats(save.upgrades);
    expect(stats.maxHp).toBe(7);
    expect(stats.maxMultiplier).toBe(8);
  });
});
