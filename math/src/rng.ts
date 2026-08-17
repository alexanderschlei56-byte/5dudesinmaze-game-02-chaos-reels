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
const WEIGHTED_SYMBOLS_WITHOUT_SCATTER = WEIGHTED_SYMBOLS.filter(
  ([symbol]) => symbol !== "scatter",
);
const SYMBOL_WEIGHT_TOTAL_WITHOUT_SCATTER = WEIGHTED_SYMBOLS_WITHOUT_SCATTER.reduce(
  (sum, [, weight]) => sum + weight,
  0,
);

function drawWeightedSymbol(
  rng: RandomSource,
  symbols: readonly [SymbolId, number][],
  totalWeight: number,
): SymbolId {
  let roll = rng.next() * totalWeight;
  for (const [symbol, weight] of symbols) {
    roll -= weight;
    if (roll < 0) return symbol;
  }
  return symbols[symbols.length - 1]![0];
}

export function drawSymbol(rng: RandomSource, options: { allowScatter?: boolean } = {}): SymbolId {
  if (options.allowScatter === false) {
    return drawWeightedSymbol(
      rng,
      WEIGHTED_SYMBOLS_WITHOUT_SCATTER,
      SYMBOL_WEIGHT_TOTAL_WITHOUT_SCATTER,
    );
  }

  return drawWeightedSymbol(rng, WEIGHTED_SYMBOLS, SYMBOL_WEIGHT_TOTAL);
}

export function drawMultiplierValue(rng: RandomSource): MultiplierValue {
  let roll = rng.next() * MULTIPLIER_WEIGHT_TOTAL;
  for (const value of MULTIPLIER_VALUES) {
    roll -= MULTIPLIER_WEIGHTS[value];
    if (roll < 0) return value;
  }
  return MULTIPLIER_VALUES[MULTIPLIER_VALUES.length - 1]!;
}
