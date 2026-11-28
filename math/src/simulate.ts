import { MAX_WIN_MULTIPLIER } from "./config.js";
import { resolveSpin } from "./engine.js";
import { settleStakePayout, STAKE_PAYOUT_MULTIPLIER_SCALE } from "./stakeSettlement.js";
import type {
  EngineOptions,
  FeatureDeltaSummary,
  SimulationSummary,
  WinBandRates,
} from "./types.js";

const WIN_BANDS = [1, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000] as const;
const MAX_STAKE_PAYOUT_UNITS = MAX_WIN_MULTIPLIER * STAKE_PAYOUT_MULTIPLIER_SCALE;

function winBandRates(counts: ReadonlyMap<number, number>, spins: number): WinBandRates {
  return Object.fromEntries(WIN_BANDS.map((band) => [`atLeast${band}x`, (counts.get(band) ?? 0) / spins])) as unknown as WinBandRates;
}

export function simulate(
  spins: number,
  seedPrefix = "chaos-reels-v0.3",
  engineOptions: EngineOptions = {},
): SimulationSummary {
  if (!Number.isInteger(spins) || spins <= 0) {
    throw new Error("spins must be a positive integer");
  }

  let totalWin = 0;
  let baseWin = 0;
  let chaosEventWin = 0;
  let chaosRunWin = 0;
  let chaosCoreWin = 0;
  let scatterWin = 0;
  let freeSpinsWin = 0;
  let winningSpins = 0;
  let totalCascades = 0;
  let chaosThresholdSpins = 0;
  let chaosRunSpins = 0;
  let chaosCoreSpins = 0;
  let scatterTriggerSpins = 0;
  let totalFreeSpinsAwarded = 0;
  let totalChaosMeter = 0;
  let wildClusterSpins = 0;
  let bombActivationSpins = 0;
  let multiplierActivationSpins = 0;
  let totalBombActivations = 0;
  let totalMultiplierActivations = 0;
  let maxWinCapHits = 0;
  let maxObservedWin = 0;
  let totalPayoutUnits = 0;
  let nonZeroHits = 0;
  let settledCapHits = 0;
  let maxSettledPayoutUnits = 0;
  let maxWinSeed: string | undefined;
  const cascadeHistogram: Record<string, number> = {};
  const chaosEventHistogram: Record<string, number> = {};
  const chaosCoreHistogram: Record<string, number> = {};
  const scatterHistogram: Record<string, number> = {};
  const bandCounts = new Map<number, number>(WIN_BANDS.map((band) => [band, 0]));
  const settledBandCounts = new Map<number, number>(WIN_BANDS.map((band) => [band, 0]));

  for (let i = 0; i < spins; i += 1) {
    const seed = `${seedPrefix}:${i}`;
    const result = resolveSpin(seed, {
      ...engineOptions,
      recordBoards: false,
    });

    totalWin += result.totalWin;
    baseWin += result.baseWin;
    scatterWin += result.scatterWin;
    freeSpinsWin += result.freeSpinsWin;
    chaosEventWin += result.chaosEventWin;
    chaosRunWin += result.chaosRunWin;
    chaosCoreWin += result.chaosCoreWin;
    totalChaosMeter += result.chaosMeter;
    totalCascades += result.cascades.length;

    if (result.totalWin > 0) winningSpins += 1;
    if (result.capped) maxWinCapHits += 1;
    const stakePayoutUnits = settleStakePayout(result.totalWin);
    totalPayoutUnits += stakePayoutUnits;
    if (stakePayoutUnits > 0) nonZeroHits += 1;
    if (stakePayoutUnits === MAX_STAKE_PAYOUT_UNITS) {
      settledCapHits += 1;
      maxWinSeed ??= seed;
    }
    maxSettledPayoutUnits = Math.max(maxSettledPayoutUnits, stakePayoutUnits);
    if (result.chaosThresholdReached) chaosThresholdSpins += 1;
    if (result.chaosRun || result.chaosCore?.chaosRun) chaosRunSpins += 1;
    if (result.chaosCore) chaosCoreSpins += 1;
    if (result.scatterTrigger) {
      scatterTriggerSpins += 1;
      totalFreeSpinsAwarded += result.scatterTrigger.freeSpins;
      const scatterKey = String(result.scatterTrigger.count);
      scatterHistogram[scatterKey] = (scatterHistogram[scatterKey] ?? 0) + 1;
    }

    if (result.chaosEvent) {
      chaosEventHistogram[result.chaosEvent.event] =
        (chaosEventHistogram[result.chaosEvent.event] ?? 0) + 1;
    }
    for (const event of result.chaosCore?.chaosEvents ?? []) {
      chaosEventHistogram[event.event] = (chaosEventHistogram[event.event] ?? 0) + 1;
    }
    if (result.chaosCore) {
      chaosCoreHistogram[result.chaosCore.outcome] =
        (chaosCoreHistogram[result.chaosCore.outcome] ?? 0) + 1;
    }

    if (result.cascades.some((cascade) =>
      cascade.clusters.some((cluster) => cluster.wildCells.length > 0)
    )) {
      wildClusterSpins += 1;
    }

    const bombCount = result.cascades.reduce((sum, cascade) => sum + cascade.bombs.length, 0);
    const multiplierCount = result.cascades.reduce(
      (sum, cascade) => sum + cascade.multipliers.length,
      0,
    );
    totalBombActivations += bombCount;
    totalMultiplierActivations += multiplierCount;
    if (bombCount > 0) bombActivationSpins += 1;
    if (multiplierCount > 0) multiplierActivationSpins += 1;

    const cascadeKey = String(result.cascades.length);
    cascadeHistogram[cascadeKey] = (cascadeHistogram[cascadeKey] ?? 0) + 1;
    for (const band of WIN_BANDS) {
      if (result.totalWin >= band) bandCounts.set(band, (bandCounts.get(band) ?? 0) + 1);
      if (stakePayoutUnits >= band * STAKE_PAYOUT_MULTIPLIER_SCALE) {
        settledBandCounts.set(band, (settledBandCounts.get(band) ?? 0) + 1);
      }
    }
    if (result.totalWin > maxObservedWin) maxObservedWin = result.totalWin;
  }

  if (!Number.isSafeInteger(totalPayoutUnits)) {
    throw new Error("Total Stake payout units exceed the safe integer range");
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
    chaosRunRate: chaosRunSpins / spins,
    chaosCoreRate: chaosCoreSpins / spins,
    wildClusterSpinRate: wildClusterSpins / spins,
    bombActivationSpinRate: bombActivationSpins / spins,
    multiplierActivationSpinRate: multiplierActivationSpins / spins,
    averageBombActivationsPerSpin: totalBombActivations / spins,
    averageMultiplierActivationsPerSpin: totalMultiplierActivations / spins,
    averageChaosMeter: totalChaosMeter / spins,
    baseRtp: baseWin / spins,
    scatterRtp: scatterWin / spins,
    freeSpinsRtp: freeSpinsWin / spins,
    chaosEventRtp: chaosEventWin / spins,
    chaosRunRtp: chaosRunWin / spins,
    chaosCoreRtp: chaosCoreWin / spins,
    scatterTriggerRate: scatterTriggerSpins / spins,
    averageFreeSpinsAwarded: totalFreeSpinsAwarded / spins,
    chaosEventHistogram,
    chaosCoreHistogram,
    scatterHistogram,
    cascadeHistogram,
    winBandRates: winBandRates(bandCounts, spins),
    maxWinCapHits,
    maxWinCapHitRate: maxWinCapHits / spins,
    maxObservedWin,
    stakeSettlement: {
      payoutMultiplierScale: STAKE_PAYOUT_MULTIPLIER_SCALE,
      totalPayoutUnits,
      rtp: totalPayoutUnits / (STAKE_PAYOUT_MULTIPLIER_SCALE * spins),
      nonZeroHits,
      nonZeroHitRate: nonZeroHits / spins,
      maxWinCapHits: settledCapHits,
      maxObservedWin: maxSettledPayoutUnits / STAKE_PAYOUT_MULTIPLIER_SCALE,
      winBandRates: winBandRates(settledBandCounts, spins),
      ...(maxWinSeed ? { maxWinSeed } : {}),
    },
  };
}

export function simulateFeatureDelta(
  spins: number,
  seedPrefix = "chaos-reels-v0.3-delta",
): FeatureDeltaSummary {
  const base = simulate(spins, seedPrefix, {
    specialsEnabled: false,
    chaosEnabled: false,
    coreEnabled: false,
  });
  const specials = simulate(spins, seedPrefix, {
    specialsEnabled: true,
    chaosEnabled: false,
    coreEnabled: false,
  });

  return {
    spins,
    baseRtp: base.rtp,
    specialsRtp: specials.rtp,
    specialsRtpDelta: specials.rtp - base.rtp,
    baseHitRate: base.hitRate,
    specialsHitRate: specials.hitRate,
    hitRateDelta: specials.hitRate - base.hitRate,
    baseAverageCascades: base.averageCascadesPerSpin,
    specialsAverageCascades: specials.averageCascadesPerSpin,
  };
}
