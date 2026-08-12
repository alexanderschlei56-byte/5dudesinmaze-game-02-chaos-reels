export const GAME_RTP = 96.0;
export const MAX_WIN_MULTIPLIER = 10_000;
export const BOARD_SIZE = 7;
export const MIN_CLUSTER_SIZE = 5;

export const PAYTABLE_BUCKET_LABELS = ['5', '6', '7', '8', '9', '10–11', '12–14', '15–19', '20+'] as const;

const BASE_PAYOUT_SCALE = 12.86;
const RAW_PAYTABLE = {
  plasma: [0.10, 0.15, 0.22, 0.35, 0.50, 0.80, 1.50, 3.00, 7.00],
  orb: [0.12, 0.18, 0.27, 0.42, 0.60, 1.00, 1.80, 3.50, 9.00],
  crystal: [0.14, 0.21, 0.32, 0.50, 0.75, 1.20, 2.20, 4.50, 12.00],
  core: [0.16, 0.25, 0.38, 0.60, 0.90, 1.50, 2.70, 5.50, 15.00],
  diamond: [0.25, 0.40, 0.60, 0.90, 1.40, 2.20, 4.00, 8.00, 22.00],
  crown: [0.30, 0.50, 0.75, 1.15, 1.75, 3.00, 5.50, 11.00, 30.00],
  lightning: [0.40, 0.65, 1.00, 1.50, 2.40, 4.00, 7.50, 15.00, 40.00],
  comet: [0.50, 0.80, 1.25, 2.00, 3.00, 5.00, 10.00, 20.00, 50.00]
} as const;

export const PAYTABLE = Object.entries(RAW_PAYTABLE).map(([symbol, raw]) => ({
  symbol,
  payouts: raw.map((value) => Number((value * BASE_PAYOUT_SCALE).toFixed(4)))
}));

export const CHAIN_MULTIPLIERS = [
  { chain: '1', multiplier: 1 },
  { chain: '2', multiplier: 1.25 },
  { chain: '3', multiplier: 1.5 },
  { chain: '4', multiplier: 2 },
  { chain: '5', multiplier: 3 },
  { chain: '6+', multiplier: 5 }
] as const;

export const SPECIAL_RULES = [
  'WILD substitutes for normal symbols as dictated by the server outcome.',
  'BOMB removes its deterministic blast area when activated by the resolved outcome.',
  'MULTIPLIER values are 2×, 3×, 5×, 10× or 25× and apply only where specified by the server outcome.',
  'CHAOS symbols charge the per-play Chaos Meter when activated by resolved game events.',
  'Chaos Events are NUKE, MUTATION, GRAVITY FLIP, CHAOS SWAP, CHAIN REACTOR and OVERCHARGE.',
  'CHAOS RUN starts with 3 lives; successful resolved rounds preserve a life and the feature is bounded by the server outcome.',
  'CHAOS CORE outcomes are WILD BURST, BOARD REBUILD, DOUBLE CHAOS or CHAOS RUN.'
] as const;

export function ruleCopy(socialCasino: boolean): string[] {
  const playWord = socialCasino ? 'play amount' : 'bet';
  return [
    `CHAOS REELS uses a ${BOARD_SIZE}×${BOARD_SIZE} board.`,
    `A cluster requires at least ${MIN_CLUSTER_SIZE} orthogonally connected identical symbols.`,
    `Winning clusters are removed and the board refills; further clusters continue the same ${playWord}.`,
    'Chain multipliers increase across consecutive cascades.',
    'Wild can substitute for normal symbols. Bomb, Chaos and Multiplier symbols follow the deterministic server outcome.',
    'The Chaos Meter can trigger Chaos Events. CHAOS CORE and CHAOS RUN appear only when included in the server outcome.',
    `Maximum win is capped at ${MAX_WIN_MULTIPLIER.toLocaleString('en-US')}× the base ${playWord}.`
  ];
}

export function uiGuide(socialCasino: boolean): string[] {
  return [
    `${socialCasino ? 'PLAY' : 'SPIN'} starts one game round when no round is already active.`,
    `− / + changes the ${socialCasino ? 'play amount' : 'bet'} only among levels supplied by the authenticated RGS session.`,
    'INFO opens rules, paytable, settings and replay information.',
    'SOUND enables or disables game audio presentation.',
    'FAST, when jurisdiction rules allow it, shortens presentation timing only and never changes an outcome.',
    'Spacebar starts a round only when the jurisdiction does not disable that control.'
  ];
}

export function rgsDisclaimer(socialCasino: boolean): string {
  const playWord = socialCasino ? 'plays' : 'rounds';
  return `Game results are pre-calculated and supplied by the Remote Game Server. Browser animations are illustrative and do not determine results. If the connection is interrupted, reload the game to finish any incomplete ${playWord}. Malfunction voids affected results. Expected return is calculated over many plays.`;
}
