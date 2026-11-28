import {
  BOARD_SIZE,
  MAX_WIN_MULTIPLIER,
  MIN_CLUSTER_SIZE,
  MULTIPLIER_VALUES,
  PAYTABLE_BUCKETS,
  SCATTER_MAX_PER_REEL,
  SCATTER_PAYTABLE as MATH_SCATTER_PAYTABLE,
  SCATTER_TRIGGER_COUNT,
  chainMultiplier,
  clusterPayout
} from '../../../math/src/config.js';
import { NORMAL_SYMBOLS } from '../../../math/src/types.js';

export const MAX_WIN = MAX_WIN_MULTIPLIER;
export const BOARD_LABEL = `${BOARD_SIZE}×${BOARD_SIZE}`;
export const MIN_CLUSTER = MIN_CLUSTER_SIZE;
const configuredRtp = Number(import.meta.env.VITE_CHAOS_REELS_BASE_RTP_PERCENT);
export const VERIFIED_BASE_RTP = Number.isFinite(configuredRtp) && configuredRtp > 0 && configuredRtp <= 100
  ? configuredRtp
  : null;

export const CLUSTER_BUCKET_LABELS = PAYTABLE_BUCKETS.map((size, index) => {
  const nextSize = PAYTABLE_BUCKETS[index + 1];
  if (nextSize === undefined) return `${size}+`;
  if (nextSize === size + 1) return String(size);
  return `${size}–${nextSize - 1}`;
});

export const PAYTABLE = NORMAL_SYMBOLS.map((symbol) => ({
  symbol: symbol[0].toUpperCase() + symbol.slice(1),
  pays: PAYTABLE_BUCKETS.map((size) => clusterPayout(symbol, size))
}));

export const SCATTER_PAYTABLE = Object.entries(MATH_SCATTER_PAYTABLE).map(([count, award]) => ({
  count: Number(count),
  ...award
}));

export const CHAIN_MULTIPLIERS = ['1', '2', '3', '4', '5', '6+'].map((cascade, index) => ({
  cascade,
  multiplier: chainMultiplier(index + 1)
}));

const specialValues = new Intl.ListFormat('en', { type: 'disjunction' }).format(
  MULTIPLIER_VALUES.map((value) => `${value}×`)
);

export const RULES = [
  `Wins require at least ${MIN_CLUSTER} identical symbols connected horizontally or vertically.`,
  'All winning symbols are removed together. Remaining symbols collapse and refill to continue the same round.',
  'Wild substitutes deterministically for normal symbols using the highest legal total-win interpretation.',
  'Bombs can remove a 3×3 area when activated by a winning cluster. Bombs do not award a win on their own.',
  `Bomb-hit Multiplier symbols can apply ${specialValues} to the current cascade only.`,
  `${SCATTER_TRIGGER_COUNT} or more Scatter symbols on the final base board produce a Scatter win and trigger Free Spins.`,
  `Scatter symbols can land on any reel, with a maximum of ${SCATTER_MAX_PER_REEL} per reel.`,
  'The per-spin Chaos Meter can trigger a Chaos Event. CHAOS CORE and CHAOS RUN are rarer outcome phases supplied by the server.',
  'All outcomes are server/RGS supplied. Animations and controls never determine wins or losses.',
  `The hard maximum win is ${MAX_WIN.toLocaleString('en-US')}× the base amount.`
] as const;
