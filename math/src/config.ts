import type { NormalSymbol, SymbolId } from "./types.js";

export const BOARD_SIZE = 7;
export const MIN_CLUSTER_SIZE = 5;
export const MAX_WIN_MULTIPLIER = 10_000;

export const SYMBOL_WEIGHTS: Readonly<Record<SymbolId, number>> = {
  plasma: 160,
  orb: 150,
  crystal: 140,
  core: 130,
  diamond: 100,
  crown: 90,
  lightning: 80,
  comet: 70,
  wild: 30,
  bomb: 20,
  chaos: 15,
  multiplier: 15,
};

export const SYMBOL_WEIGHT_TOTAL = Object.values(SYMBOL_WEIGHTS).reduce(
  (sum, weight) => sum + weight,
  0,
);

export const PAYTABLE_BUCKETS = [5, 6, 7, 8, 9, 10, 12, 15, 20] as const;

const RAW_PAYTABLE: Readonly<Record<NormalSymbol, readonly number[]>> = {
  plasma: [0.10, 0.15, 0.22, 0.35, 0.50, 0.80, 1.50, 3.00, 7.00],
  orb: [0.12, 0.18, 0.27, 0.42, 0.60, 1.00, 1.80, 3.50, 9.00],
  crystal: [0.14, 0.21, 0.32, 0.50, 0.75, 1.20, 2.20, 4.50, 12.00],
  core: [0.16, 0.25, 0.38, 0.60, 0.90, 1.50, 2.70, 5.50, 15.00],
  diamond: [0.25, 0.40, 0.60, 0.90, 1.40, 2.20, 4.00, 8.00, 22.00],
  crown: [0.30, 0.50, 0.75, 1.15, 1.75, 3.00, 5.50, 11.00, 30.00],
  lightning: [0.40, 0.65, 1.00, 1.50, 2.40, 4.00, 7.50, 15.00, 40.00],
  comet: [0.50, 0.80, 1.25, 2.00, 3.00, 5.00, 10.00, 20.00, 50.00],
};

// Calibrated against 1,000,000 deterministic v0.1 spins to target ~56% RTP
// from normal clusters including chain multipliers. Later feature layers get their
// own separately measured RTP budgets.
export const BASE_PAYOUT_SCALE = 12.86;

export function clusterPayout(symbol: NormalSymbol, size: number): number {
  let bucketIndex = 0;
  for (let i = 0; i < PAYTABLE_BUCKETS.length; i += 1) {
    const bucket = PAYTABLE_BUCKETS[i];
    if (bucket !== undefined && size >= bucket) bucketIndex = i;
  }

  const raw = RAW_PAYTABLE[symbol][bucketIndex];
  if (raw === undefined) throw new Error(`Missing paytable entry for ${symbol}/${size}`);
  return raw * BASE_PAYOUT_SCALE;
}

export function chainMultiplier(cascadeIndex: number): number {
  if (cascadeIndex <= 1) return 1.0;
  if (cascadeIndex === 2) return 1.25;
  if (cascadeIndex === 3) return 1.5;
  if (cascadeIndex === 4) return 2.0;
  if (cascadeIndex === 5) return 3.0;
  return 5.0;
}
