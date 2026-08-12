import type { ChaosCoreOutcome, ChaosEventId, NormalSymbol, SymbolId } from "./types.js";

export const BOARD_SIZE = 7;
export const MIN_CLUSTER_SIZE = 5;
export const MAX_WIN_MULTIPLIER = 10_000;

// v0.2 calibration: Wild is intentionally rare because substituting Wilds change
// cluster connectivity non-linearly. The 27 weight points removed from Wild were
// redistributed across normal symbols while keeping the total weight at 1000.
export const SYMBOL_WEIGHTS: Readonly<Record<SymbolId, number>> = {
  plasma: 165,
  orb: 154,
  crystal: 144,
  core: 134,
  diamond: 103,
  crown: 93,
  lightning: 82,
  comet: 72,
  wild: 3,
  bomb: 20,
  chaos: 15,
  multiplier: 15,
};

export const SYMBOL_WEIGHT_TOTAL = Object.values(SYMBOL_WEIGHTS).reduce(
  (sum, weight) => sum + weight,
  0,
);

export const MULTIPLIER_VALUES = [2, 3, 5, 10, 25] as const;
export type MultiplierValue = (typeof MULTIPLIER_VALUES)[number];

export const MULTIPLIER_WEIGHTS: Readonly<Record<MultiplierValue, number>> = {
  2: 60,
  3: 25,
  5: 10,
  10: 4,
  25: 1,
};

export const MULTIPLIER_WEIGHT_TOTAL = Object.values(MULTIPLIER_WEIGHTS).reduce(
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

// v0.1 scale is intentionally retained. Feature layers are measured separately.
export const BASE_PAYOUT_SCALE = 12.86;

// CHAOS v0.3 calibration. Meter resets each paid spin.
export const CHAOS_METER_THRESHOLD = 100;
export const CHAOS_CLUSTER_ENERGY = {
  small: 8,   // cluster 5-6
  medium: 13, // cluster 7-9
  large: 22,  // cluster 10-14
  huge: 36,   // cluster 15+
} as const;
export const CHAOS_WILD_ENERGY = 9;
export const CHAOS_BOMB_ENERGY = 18;
export const CHAOS_MULTIPLIER_ENERGY = 15;
export const CHAOS_SYMBOL_ENERGY = 45;
export const CHAOS_CHAIN_ENERGY: Readonly<Record<number, number>> = {
  2: 9,
  3: 18,
  4: 27,
  5: 36,
  6: 55,
};

export const CHAOS_EVENT_WEIGHTS: Readonly<Record<ChaosEventId, number>> = {
  nuke: 30,
  mutation: 22,
  gravity_flip: 18,
  chaos_swap: 15,
  chain_reactor: 10,
  overcharge: 5,
};
export const CHAOS_EVENT_WEIGHT_TOTAL = Object.values(CHAOS_EVENT_WEIGHTS).reduce(
  (sum, weight) => sum + weight,
  0,
);

// Event board transforms create the win; this scale is a preliminary v0.3 EV calibration.
// 5DU-47 will retune it on 1M/10M simulations.
export const CHAOS_EVENT_PAYOUT_SCALE = 10.0;

// A run is an additional result of a genuine Chaos trigger, not an independent near-miss system.
export const CHAOS_RUN_TRIGGER_RATE = 0.42;
export const CHAOS_RUN_STARTING_LIVES = 3;
export const CHAOS_RUN_MAX_LIVES = 3;
export const CHAOS_RUN_MAX_ROUNDS = 20;
export const CHAOS_RUN_PAYOUT_SCALE = 5.5;
export const CHAOS_RUN_LEVEL_MULTIPLIERS = [1.0, 1.25, 1.5, 2.0, 3.0] as const;

// Rare signature event, independent from the per-spin meter.
export const CHAOS_CORE_TRIGGER_RATE = 1 / 800;
export const CHAOS_CORE_OUTCOME_WEIGHTS: Readonly<Record<ChaosCoreOutcome, number>> = {
  wild_burst: 45,
  board_rebuild: 30,
  double_chaos: 20,
  chaos_run: 5,
};
export const CHAOS_CORE_OUTCOME_WEIGHT_TOTAL = Object.values(CHAOS_CORE_OUTCOME_WEIGHTS).reduce(
  (sum, weight) => sum + weight,
  0,
);
export const CHAOS_CORE_WILD_COUNT = 8;
export const CHAOS_CORE_WILD_PAYOUT_SCALE = 2.0;
export const CHAOS_CORE_REBUILD_ROUNDS = 3;
export const CHAOS_CORE_REBUILD_PAYOUT_SCALE = 2.0;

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

export function clusterChaosEnergy(size: number): number {
  if (size <= 6) return CHAOS_CLUSTER_ENERGY.small;
  if (size <= 9) return CHAOS_CLUSTER_ENERGY.medium;
  if (size <= 14) return CHAOS_CLUSTER_ENERGY.large;
  return CHAOS_CLUSTER_ENERGY.huge;
}

export function chainChaosEnergy(cascadeIndex: number): number {
  if (cascadeIndex < 2) return 0;
  if (cascadeIndex >= 6) return CHAOS_CHAIN_ENERGY[6] ?? 55;
  return CHAOS_CHAIN_ENERGY[cascadeIndex] ?? 0;
}
