import { describe, expect, it } from 'vitest';
import { generateProblem } from '../src/math/generator';

/** Independently evaluates an arithmetic expression string to verify generator accuracy. */
function evalExpression(expr: string): number {
  const jsExpr = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!/^[\d\s+\-*/()]+$/.test(jsExpr)) {
    throw new Error(`Unexpected characters in expression: ${expr}`);
  }
  const result = Function(`"use strict"; return (${jsExpr});`)() as number;
  return result;
}

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('Progressive Math Generator (Sectors 1–10)', () => {
  it('always produces exact integer answers matching independent evaluation across all 10 sectors', () => {
    const rng = makeSeededRng(42);
    for (let sector = 1; sector <= 10; sector++) {
      for (let i = 0; i < 150; i++) {
        const p = generateProblem({
          sector,
          fast: i % 3 === 0,
          boss: i % 7 === 0,
          rng,
        });
        expect(Number.isInteger(p.answer)).toBe(true);
        const evaluated = evalExpression(p.expression);
        expect(evaluated).toBeCloseTo(p.answer, 10);
      }
    }
  });

  it('keeps Sectors 1–4 strictly non-negative', () => {
    const rng = makeSeededRng(101);
    for (let sector = 1; sector <= 4; sector++) {
      for (let i = 0; i < 120; i++) {
        const p = generateProblem({ sector, rng });
        expect(p.answer).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('introduces negative answers in Sectors 5–6', () => {
    const rng = makeSeededRng(202);
    let negCount = 0;
    for (let i = 0; i < 120; i++) {
      const p = generateProblem({ sector: i % 2 === 0 ? 5 : 6, rng });
      if (p.answer < 0) negCount++;
    }
    expect(negCount).toBeGreaterThan(25);
  });

  it('produces 2-step BODMAS problems in Sectors 7–10', () => {
    const rng = makeSeededRng(303);
    for (let sector = 7; sector <= 10; sector++) {
      let bodmasCount = 0;
      for (let i = 0; i < 80; i++) {
        const p = generateProblem({ sector, rng });
        if (p.category === 'bodmas') bodmasCount++;
      }
      expect(bodmasCount).toBeGreaterThan(35);
    }
  });

  it('avoids duplicate answers currently active on screen', () => {
    const rng = makeSeededRng(404);
    const active = new Set<number>([10, 12, 15, 18, 20, 24, 30, 36]);
    for (let i = 0; i < 40; i++) {
      const p = generateProblem({ sector: 2, excludeAnswers: active, rng });
      expect(active.has(p.answer)).toBe(false);
    }
  });
});
