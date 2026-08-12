export type HudState = {
  balance: number;
  bet: number;
  win: number;
  chaosEnergy: number;
  chain: number;
  soundEnabled: boolean;
  spinning: boolean;
};

export const BET_LEVELS = [0.2, 0.4, 0.6, 1, 2, 5, 10] as const;
