import { resolveSpin } from "./engine.js";
import type { SimulationSummary } from "./types.js";

export function simulate(
  spins: number,
  seedPrefix = "chaos-reels-v0.1",
): SimulationSummary {
  if (!Number.isInteger(spins) || spins <= 0) {
    throw new Error("spins must be a positive integer");
  }

  let totalWin = 0;
  let winningSpins = 0;
  let totalCascades = 0;
  let chaosThresholdSpins = 0;
  let maxObservedWin = 0;

  for (let i = 0; i < spins; i += 1) {
    const result = resolveSpin(`${seedPrefix}:${i}`, { recordBoards: false });
    totalWin += result.totalWin;
    totalCascades += result.cascades.length;
    if (result.totalWin > 0) winningSpins += 1;
    if (result.chaosThresholdReached) chaosThresholdSpins += 1;
    if (result.totalWin > maxObservedWin) maxObservedWin = result.totalWin;
  }

  return {
    spins,
    totalBet: spins,
    totalWin,
    rtp: totalWin / spins,
    hitRate: winningSpins / spins,
    averageCascadesPerSpin: totalCascades / spins,
    averageWinOnWinningSpin: winningSpins === 0 ? 0 : totalWin / winningSpins,
    chaosThresholdRate: chaosThresholdSpins / spins,
    maxObservedWin,
  };
}
