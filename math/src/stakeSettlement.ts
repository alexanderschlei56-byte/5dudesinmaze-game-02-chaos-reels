import { MAX_WIN_MULTIPLIER } from "./config.js";

export const STAKE_PAYOUT_MULTIPLIER_SCALE = 100;
export const STAKE_PAYOUT_INCREMENT = 10;

// The configured payout lattice (1/4,000,000×) fits on this decimal grid.
// It removes binary noise while keeping raw contributions and their sums as safe integers.
const RAW_UNITS_PER_MULTIPLIER = 1_000_000_000;
export const MAX_RAW_PAYOUT_UNITS = MAX_WIN_MULTIPLIER * RAW_UNITS_PER_MULTIPLIER;
const RAW_UNITS_PER_INCREMENT = RAW_UNITS_PER_MULTIPLIER * STAKE_PAYOUT_INCREMENT / STAKE_PAYOUT_MULTIPLIER_SCALE;

export function toRawPayoutUnits(rawWin: number): number {
  if (!Number.isFinite(rawWin) || rawWin < 0) throw new Error("Raw payout must be finite and non-negative");
  return Math.round(Math.min(rawWin, MAX_WIN_MULTIPLIER) * RAW_UNITS_PER_MULTIPLIER);
}

export function settleRawPayoutUnits(rawUnits: number): number {
  if (!Number.isSafeInteger(rawUnits) || rawUnits < 0) throw new Error("Raw payout units must be a non-negative safe integer");
  const units = Math.min(rawUnits, MAX_RAW_PAYOUT_UNITS);
  return Math.floor((units + RAW_UNITS_PER_INCREMENT / 2) / RAW_UNITS_PER_INCREMENT) * STAKE_PAYOUT_INCREMENT;
}

export function settleStakePayout(rawWin: number): number {
  return settleRawPayoutUnits(toRawPayoutUnits(rawWin));
}
