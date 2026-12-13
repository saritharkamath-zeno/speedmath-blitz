import type { MathProblem, OperationCategory } from '../types';

export interface GenerateOptions {
  /** Sector 1..10 (or >10 for Endless escalation) */
  sector: number;
  /** Lighter arithmetic for fast Interceptors / Mini-drones */
  fast?: boolean;
  /** Slightly richer problem for Boss shield cores */
  boss?: boolean;
  /** Set of answers currently active on screen to avoid duplicates */
  excludeAnswers?: ReadonlySet<number>;
  /** Optional custom RNG (0..1) for deterministic testing */
  rng?: () => number;
}

function randInt(min: number, max: number, rng: () => number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

function genAddition(minA: number, maxA: number, minB: number, maxB: number, rng: () => number, difficulty: number): MathProblem {
  const a = randInt(minA, maxA, rng);
  const b = randInt(minB, maxB, rng);
  return {
    expression: `${a} + ${b}`,
    answer: a + b,
    category: 'add',
    difficulty,
  };
}

function genSubtraction(minA: number, maxA: number, minB: number, maxB: number, rng: () => number, difficulty: number): MathProblem {
  let a = randInt(minA, maxA, rng);
  let b = randInt(minB, maxB, rng);
  if (b > a) {
    [a, b] = [b, a];
  }
  if (a === b) {
    a += randInt(1, 9, rng);
  }
  return {
    expression: `${a} − ${b}`,
    answer: a - b,
    category: 'sub',
    difficulty,
  };
}

function genMultiplication(minA: number, maxA: number, minB: number, maxB: number, rng: () => number, difficulty: number): MathProblem {
  const a = randInt(minA, maxA, rng);
  const b = randInt(minB, maxB, rng);
  return {
    expression: `${a} × ${b}`,
    answer: a * b,
    category: 'mul',
    difficulty,
  };
}

function genDivision(minDiv: number, maxDiv: number, minQ: number, maxQ: number, rng: () => number, difficulty: number): MathProblem {
  const divisor = randInt(minDiv, maxDiv, rng);
  const quotient = randInt(minQ, maxQ, rng);
  const dividend = divisor * quotient;
  return {
    expression: `${dividend} ÷ ${divisor}`,
    answer: quotient,
    category: 'div',
    difficulty,
  };
}

function genNegativeAddSub(maxMag: number, rng: () => number, difficulty: number): MathProblem {
  const variant = randInt(0, 2, rng);
  if (variant === 0) {
    // a - b where b > a => negative result
    const a = randInt(3, Math.floor(maxMag * 0.65), rng);
    const b = a + randInt(3, Math.floor(maxMag * 0.7), rng);
    return {
      expression: `${a} − ${b}`,
      answer: a - b,
      category: 'neg',
      difficulty,
    };
  }
  if (variant === 1) {
    // -a + b
    const a = randInt(4, maxMag, rng);
    const b = randInt(3, maxMag, rng);
    return {
      expression: `-${a} + ${b}`,
      answer: -a + b,
      category: 'neg',
      difficulty,
    };
  }
  // -a - b
  const a = randInt(3, Math.floor(maxMag * 0.7), rng);
  const b = randInt(3, Math.floor(maxMag * 0.7), rng);
  return {
    expression: `-${a} − ${b}`,
    answer: -a - b,
    category: 'neg',
    difficulty,
  };
}

function genNegativeMulDiv(rng: () => number, difficulty: number, fast: boolean): MathProblem {
  const isMul = rng() < 0.55;
  if (isMul) {
    const a = randInt(2, fast ? 9 : 12, rng);
    const b = randInt(2, fast ? 8 : 11, rng);
    const mode = randInt(0, 2, rng);
    if (mode === 0) {
      return { expression: `-${a} × ${b}`, answer: -a * b, category: 'neg', difficulty };
    }
    if (mode === 1) {
      return { expression: `${a} × (-${b})`, answer: -a * b, category: 'neg', difficulty };
    }
    return { expression: `-${a} × (-${b})`, answer: a * b, category: 'neg', difficulty };
  }
  const divisor = randInt(2, fast ? 9 : 12, rng);
  const quotient = randInt(2, fast ? 9 : 12, rng);
  const dividend = divisor * quotient;
  const mode = randInt(0, 2, rng);
  if (mode === 0) {
    return { expression: `-${dividend} ÷ ${divisor}`, answer: -quotient, category: 'neg', difficulty };
  }
  if (mode === 1) {
    return { expression: `${dividend} ÷ (-${divisor})`, answer: -quotient, category: 'neg', difficulty };
  }
  return { expression: `-${dividend} ÷ (-${divisor})`, answer: quotient, category: 'neg', difficulty };
}

function genBodmasBasic(allowNegative: boolean, rng: () => number, difficulty: number): MathProblem {
  const form = randInt(0, 2, rng);
  if (form === 0) {
    // a × b + c
    const a = randInt(2, 10, rng);
    const b = randInt(2, 9, rng);
    const c = randInt(4, 24, rng);
    return {
      expression: `${a} × ${b} + ${c}`,
      answer: a * b + c,
      category: 'bodmas',
      difficulty,
    };
  }
  if (form === 1) {
    // a × b − c
    const a = randInt(3, 11, rng);
    const b = randInt(3, 9, rng);
    const prod = a * b;
    const c = allowNegative
      ? randInt(6, prod + 15, rng)
      : randInt(3, Math.max(4, prod - 2), rng);
    return {
      expression: `${a} × ${b} − ${c}`,
      answer: prod - c,
      category: 'bodmas',
      difficulty,
    };
  }
  // c + a × b (tests multiplication-before-addition!)
  const a = randInt(2, 9, rng);
  const b = randInt(2, 9, rng);
  const c = randInt(5, 25, rng);
  return {
    expression: `${c} + ${a} × ${b}`,
    answer: c + a * b,
    category: 'bodmas',
    difficulty,
  };
}

function genBodmasAdvanced(allowNegative: boolean, rng: () => number, difficulty: number): MathProblem {
  const form = randInt(0, 3, rng);
  if (form === 0) {
    // dividend ÷ divisor + c
    const d = randInt(3, 11, rng);
    const q = randInt(3, 12, rng);
    const c = randInt(4, 25, rng);
    return {
      expression: `${d * q} ÷ ${d} + ${c}`,
      answer: q + c,
      category: 'bodmas',
      difficulty,
    };
  }
  if (form === 1) {
    // (a + b) × c
    const a = randInt(3, 12, rng);
    const b = randInt(2, 10, rng);
    const c = randInt(2, 8, rng);
    return {
      expression: `(${a} + ${b}) × ${c}`,
      answer: (a + b) * c,
      category: 'bodmas',
      difficulty,
    };
  }
  if (form === 2) {
    // (a − b) × c
    let a = randInt(4, 16, rng);
    let b = randInt(2, 14, rng);
    if (!allowNegative && b >= a) {
      [a, b] = [b + 3, a];
    }
    if (a === b) a += 2;
    const c = randInt(2, 9, rng);
    return {
      expression: `(${a} − ${b}) × ${c}`,
      answer: (a - b) * c,
      category: 'bodmas',
      difficulty,
    };
  }
  // c − dividend ÷ divisor
  const d = randInt(2, 9, rng);
  const q = randInt(2, 12, rng);
  const c = allowNegative ? randInt(3, 18, rng) : randInt(q + 2, q + 25, rng);
  return {
    expression: `${c} − ${d * q} ÷ ${d}`,
    answer: c - q,
    category: 'bodmas',
    difficulty,
  };
}

function generateSingle(sector: number, fast: boolean, boss: boolean, rng: () => number): MathProblem {
  const s = Math.max(1, sector);

  // Sector 1: Fast + and − (non-negative, Class 6 warm-up)
  if (s === 1) {
    const isAdd = rng() < 0.55;
    if (fast) {
      return isAdd
        ? genAddition(4, 18, 3, 12, rng, 1)
        : genSubtraction(10, 26, 2, 12, rng, 1);
    }
    if (boss) {
      return isAdd
        ? genAddition(15, 42, 9, 28, rng, 2)
        : genSubtraction(28, 64, 10, 28, rng, 2);
    }
    return isAdd
      ? genAddition(6, 29, 4, 19, rng, 1)
      : genSubtraction(14, 42, 4, 20, rng, 1);
  }

  // Sector 2: Multiplication tables + crisp +/−
  if (s === 2) {
    const r = rng();
    if (r < 0.65) {
      return fast
        ? genMultiplication(2, 8, 2, 7, rng, 2)
        : boss
          ? genMultiplication(4, 11, 3, 10, rng, 3)
          : genMultiplication(2, 10, 2, 9, rng, 2);
    }
    return rng() < 0.5
      ? genAddition(12, 45, 8, 32, rng, 2)
      : genSubtraction(22, 60, 8, 30, rng, 2);
  }

  // Sector 3: Clean whole-number Division + Multiplication
  if (s === 3) {
    const r = rng();
    if (r < 0.65) {
      return fast
        ? genDivision(2, 8, 2, 8, rng, 3)
        : boss
          ? genDivision(3, 11, 4, 12, rng, 4)
          : genDivision(2, 10, 2, 10, rng, 3);
    }
    return genMultiplication(3, 10, 2, 10, rng, 3);
  }

  // Sector 4: Mixed + − × ÷ with larger numbers
  if (s === 4) {
    const ops: OperationCategory[] = ['add', 'sub', 'mul', 'div'];
    const op = pick(ops, rng);
    if (op === 'add') return genAddition(28, fast ? 75 : 145, 16, fast ? 55 : 95, rng, 4);
    if (op === 'sub') return genSubtraction(45, fast ? 99 : 185, 18, fast ? 55 : 95, rng, 4);
    if (op === 'mul') return genMultiplication(4, fast ? 11 : 15, 3, fast ? 9 : 12, rng, 4);
    return genDivision(3, fast ? 10 : 14, 3, fast ? 11 : 15, rng, 4);
  }

  // Sector 5: Negative integers in + and −
  if (s === 5) {
    if (rng() < 0.72) {
      return genNegativeAddSub(fast ? 18 : boss ? 35 : 26, rng, 5);
    }
    return rng() < 0.5
      ? genMultiplication(5, 14, 3, 11, rng, 4)
      : genDivision(3, 12, 4, 14, rng, 4);
  }

  // Sector 6: Signed × and ÷ + signed +/−
  if (s === 6) {
    const r = rng();
    if (r < 0.62) {
      return genNegativeMulDiv(rng, 6, fast);
    }
    if (r < 0.88) {
      return genNegativeAddSub(fast ? 20 : 32, rng, 6);
    }
    return genDivision(4, 13, 4, 14, rng, 5);
  }

  // Sector 7: 2-step BODMAS (non-negative)
  if (s === 7) {
    if (fast && rng() < 0.4) {
      return genMultiplication(5, 13, 3, 11, rng, 6);
    }
    return genBodmasBasic(false, rng, 7);
  }

  // Sector 8: 2-step BODMAS with division & brackets
  if (s === 8) {
    if (fast && rng() < 0.35) {
      return genBodmasBasic(false, rng, 7);
    }
    return rng() < 0.75
      ? genBodmasAdvanced(false, rng, 8)
      : genBodmasBasic(false, rng, 7);
  }

  // Sector 9: Hard 2-step BODMAS including negative results & signed ops
  if (s === 9) {
    const r = rng();
    if (r < 0.45) return genBodmasAdvanced(true, rng, 9);
    if (r < 0.78) return genBodmasBasic(true, rng, 9);
    return genNegativeMulDiv(rng, 8, fast);
  }

  // Sector 10 & Endless (s >= 10): Full Class 6–10 mastery gauntlet
  const r = rng();
  if (r < 0.36) return genBodmasAdvanced(true, rng, 10);
  if (r < 0.62) return genBodmasBasic(true, rng, 10);
  if (r < 0.80) return genNegativeMulDiv(rng, 9, fast);
  if (r < 0.90) return genNegativeAddSub(40, rng, 9);
  return rng() < 0.5
    ? genMultiplication(6, 16, 4, 14, rng, 9)
    : genDivision(4, 15, 5, 16, rng, 9);
}

/**
 * Generates a math problem tailored to the current sector while avoiding
 * any answer currently active on screen so auto-fire targeting stays unambiguous.
 */
export function generateProblem(options: GenerateOptions): MathProblem {
  const {
    sector,
    fast = false,
    boss = false,
    excludeAnswers,
    rng = Math.random,
  } = options;

  let candidate = generateSingle(sector, fast, boss, rng);
  if (!excludeAnswers || excludeAnswers.size === 0) {
    return candidate;
  }

  for (let attempt = 0; attempt < 28; attempt++) {
    if (!excludeAnswers.has(candidate.answer)) {
      return candidate;
    }
    candidate = generateSingle(sector, fast, boss, rng);
  }

  return candidate;
}
