export const GAME_RTP = 96.0;
export const MAX_WIN = 10_000;
export const BOARD_LABEL = '7×7';
export const MIN_CLUSTER = 5;

export const CLUSTER_BUCKET_LABELS = ['5', '6', '7', '8', '9', '10–11', '12–14', '15–19', '20+'] as const;

export const PAYTABLE = [
  { symbol: 'Plasma', pays: [1.286, 1.929, 2.8292, 4.501, 6.43, 10.288, 19.29, 38.58, 90.02] },
  { symbol: 'Orb', pays: [1.5432, 2.3148, 3.4722, 5.4012, 7.716, 12.86, 23.148, 45.01, 115.74] },
  { symbol: 'Crystal', pays: [1.8004, 2.7006, 4.1152, 6.43, 9.645, 15.432, 28.292, 57.87, 154.32] },
  { symbol: 'Core', pays: [2.0576, 3.215, 4.8868, 7.716, 11.574, 19.29, 34.722, 70.73, 192.9] },
  { symbol: 'Diamond', pays: [3.215, 5.144, 7.716, 11.574, 18.004, 28.292, 51.44, 102.88, 282.92] },
  { symbol: 'Crown', pays: [3.858, 6.43, 9.645, 14.789, 22.505, 38.58, 70.73, 141.46, 385.8] },
  { symbol: 'Lightning', pays: [5.144, 8.359, 12.86, 19.29, 30.864, 51.44, 96.45, 192.9, 514.4] },
  { symbol: 'Comet', pays: [6.43, 10.288, 16.075, 25.72, 38.58, 64.3, 128.6, 257.2, 643.0] }
] as const;

export const SCATTER_PAYTABLE = [
  { count: 3, pay: 2, freeSpins: 8 },
  { count: 4, pay: 10, freeSpins: 10 },
  { count: 5, pay: 50, freeSpins: 12 },
  { count: 6, pay: 200, freeSpins: 15 },
  { count: 7, pay: 1000, freeSpins: 20 }
] as const;

export const CHAIN_MULTIPLIERS = [
  { cascade: '1', multiplier: 1 },
  { cascade: '2', multiplier: 1.25 },
  { cascade: '3', multiplier: 1.5 },
  { cascade: '4', multiplier: 2 },
  { cascade: '5', multiplier: 3 },
  { cascade: '6+', multiplier: 5 }
] as const;

export const RULES = [
  'Wins require at least 5 identical symbols connected horizontally or vertically.',
  'All winning symbols are removed together; remaining symbols collapse and refill to continue the same paid round.',
  'Wild substitutes deterministically for normal symbols using the highest legal total-win interpretation.',
  'Bombs can remove a 3×3 area when activated by a real winning cluster. Bombs have no direct payout.',
  'Bomb-hit Multiplier symbols can apply 2×, 3×, 5×, 10× or 25× to the current cascade only.',
  '3 or more Scatter symbols pay from the Scatter table and trigger Free Spins.',
  'Scatter symbols can land on any reel, but never more than once on the same reel.',
  'The per-spin Chaos Meter can trigger a Chaos Event. CHAOS CORE and CHAOS RUN are rarer outcome phases supplied by the server.',
  'All outcomes are server/RGS supplied. Animations and controls never determine wins or losses.',
  'The hard maximum win is 10,000× the paid base bet.'
] as const;
