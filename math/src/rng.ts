import {
  MULTIPLIER_VALUES,
  MULTIPLIER_WEIGHTS,
  MULTIPLIER_WEIGHT_TOTAL,
  SYMBOL_WEIGHTS,
  SYMBOL_WEIGHT_TOTAL,
  type MultiplierValue,
} from "./config.js";
import type { SymbolId } from "./types.js";

export interface RandomSource {
  next(): number;
}

function hashSeed(seed: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export class SeededRng implements RandomSource {
  private state: number;

  constructor(seed: string) {
    this.state = hashSeed(seed) || 0x6d2b79f5;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

const WEIGHTED_SYMBOLS = Object.entries(SYMBOL_WEIGHTS) as [SymbolId, number][];

export function drawSymbol(rng: RandomSource): SymbolId {
  let roll = rng.next() * SYMBOL_WEIGHT_TOTAL;
  for (const [symbol, weight] of WEIGHTED_SYMBOLS) {
    roll -= weight;
    if (roll < 0) return symbol;
  }
  return WEIGHTED_SYMBOLS[WEIGHTED_SYMBOLS.length - 1]![0];
}

export function drawMultiplierValue(rng: RandomSource): MultiplierValue {
  let roll = rng.next() * MULTIPLIER_WEIGHT_TOTAL;
  for (const value of MULTIPLIER_VALUES) {
    roll -= MULTIPLIER_WEIGHTS[value];
    if (roll < 0) return value;
  }
  return MULTIPLIER_VALUES[MULTIPLIER_VALUES.length - 1]!;
}
