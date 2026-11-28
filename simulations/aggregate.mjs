import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const inputDir = resolve(process.argv[2] ?? "simulations/chunks");
const outputPath = resolve(process.argv[3] ?? "simulations/ci-aggregate.json");
const files = readdirSync(inputDir).filter((name) => name.endsWith(".json")).sort();

if (files.length === 0) throw new Error(`No JSON reports found in ${inputDir}`);

const reports = files.map((file) => JSON.parse(readFileSync(join(inputDir, file), "utf8")));
const totalSpins = reports.reduce((sum, report) => sum + report.spins, 0);

function weightedRate(key) {
  return reports.reduce((sum, report) => sum + report.summary[key] * report.spins, 0) / totalSpins;
}

function sumField(key) {
  return reports.reduce((sum, report) => sum + (report.summary[key] ?? 0), 0);
}

function sumHistogram(key) {
  const result = {};
  for (const report of reports) {
    for (const [name, value] of Object.entries(report.summary[key] ?? {})) {
      result[name] = (result[name] ?? 0) + value;
    }
  }
  return result;
}

function aggregateRateObject(key) {
  const names = new Set(reports.flatMap((report) => Object.keys(report.summary[key] ?? {})));
  return Object.fromEntries([...names].sort().map((name) => [
    name,
    reports.reduce((sum, report) => sum + (report.summary[key]?.[name] ?? 0) * report.spins, 0) / totalSpins,
  ]));
}

function summarizeChunkRtps(rtpValues) {
  const chunkRtpMean = rtpValues.reduce((sum, value) => sum + value, 0) / rtpValues.length;
  const rtpVariance = rtpValues.length > 1
    ? rtpValues.reduce((sum, value) => sum + (value - chunkRtpMean) ** 2, 0) / (rtpValues.length - 1)
    : 0;
  const chunkRtpSampleStdDev = Math.sqrt(rtpVariance);
  const chunkRtpStandardError = chunkRtpSampleStdDev / Math.sqrt(rtpValues.length);
  return {
    chunkRtpMean,
    chunkRtpSampleStdDev,
    chunkRtpStandardError,
    chunkRtp95CiLow: chunkRtpMean - 1.96 * chunkRtpStandardError,
    chunkRtp95CiHigh: chunkRtpMean + 1.96 * chunkRtpStandardError,
  };
}

function aggregateStakeSettlement() {
  const chunks = reports.map(({ summary }) => summary.stakeSettlement);
  if (chunks.some((chunk) => chunk == null)) return undefined;

  const { payoutMultiplierScale } = chunks[0];
  if (!Number.isSafeInteger(payoutMultiplierScale) || payoutMultiplierScale <= 0
      || chunks.some((chunk) => chunk.payoutMultiplierScale !== payoutMultiplierScale)) {
    throw new Error("Stake settlement chunks must share a positive integer payout multiplier scale");
  }

  const totalPayoutUnits = chunks.reduce((sum, chunk) => sum + chunk.totalPayoutUnits, 0);
  if (!Number.isSafeInteger(totalPayoutUnits)) {
    throw new Error("Total Stake payout units exceed the safe integer range");
  }
  const nonZeroHits = chunks.reduce((sum, chunk) => sum + chunk.nonZeroHits, 0);
  const capHits = chunks.reduce((sum, chunk) => sum + chunk.maxWinCapHits, 0);
  const paidTail = chunks.every((chunk) => chunk.winBandRates && Number.isFinite(chunk.maxObservedWin))
    ? {
        maxObservedWin: Math.max(...chunks.map((chunk) => chunk.maxObservedWin)),
        maxWinSeeds: chunks.flatMap((chunk) => chunk.maxWinSeed ? [chunk.maxWinSeed] : []),
        winBandRates: Object.fromEntries(Object.keys(chunks[0].winBandRates).map((band) => [
          band,
          chunks.reduce((sum, chunk, index) => sum + chunk.winBandRates[band] * reports[index].spins, 0) / totalSpins,
        ])),
      }
    : {};
  return {
    payoutMultiplierScale,
    totalPayoutUnits,
    rtp: totalPayoutUnits / (payoutMultiplierScale * totalSpins),
    nonZeroHits,
    nonZeroHitRate: nonZeroHits / totalSpins,
    maxWinCapHits: capHits,
    ...paidTail,
    ...(chunks.length > 1 ? summarizeChunkRtps(chunks.map(({ rtp }) => rtp)) : {}),
  };
}

const totalWin = reports.reduce((sum, report) => sum + report.summary.totalWin, 0);
const estimatedWinningSpins = reports.reduce(
  (sum, report) => sum + report.summary.hitRate * report.spins,
  0,
);
const maxWinCapHits = sumField("maxWinCapHits");
const stakeSettlement = aggregateStakeSettlement();

const summary = {
  spins: totalSpins,
  totalBet: reports.reduce((sum, report) => sum + report.summary.totalBet, 0),
  totalWin,
  rtp: totalWin / totalSpins,
  hitRate: weightedRate("hitRate"),
  averageCascadesPerSpin: weightedRate("averageCascadesPerSpin"),
  averageWinOnWinningSpin: estimatedWinningSpins === 0 ? 0 : totalWin / estimatedWinningSpins,
  chaosThresholdRate: weightedRate("chaosThresholdRate"),
  chaosRunRate: weightedRate("chaosRunRate"),
  chaosCoreRate: weightedRate("chaosCoreRate"),
  wildClusterSpinRate: weightedRate("wildClusterSpinRate"),
  bombActivationSpinRate: weightedRate("bombActivationSpinRate"),
  multiplierActivationSpinRate: weightedRate("multiplierActivationSpinRate"),
  averageBombActivationsPerSpin: weightedRate("averageBombActivationsPerSpin"),
  averageMultiplierActivationsPerSpin: weightedRate("averageMultiplierActivationsPerSpin"),
  averageChaosMeter: weightedRate("averageChaosMeter"),
  baseRtp: weightedRate("baseRtp"),
  chaosEventRtp: weightedRate("chaosEventRtp"),
  chaosRunRtp: weightedRate("chaosRunRtp"),
  chaosCoreRtp: weightedRate("chaosCoreRtp"),
  chaosEventHistogram: sumHistogram("chaosEventHistogram"),
  chaosCoreHistogram: sumHistogram("chaosCoreHistogram"),
  cascadeHistogram: sumHistogram("cascadeHistogram"),
  winBandRates: aggregateRateObject("winBandRates"),
  maxWinCapHits,
  maxWinCapHitRate: maxWinCapHits / totalSpins,
  maxObservedWin: Math.max(...reports.map((report) => report.summary.maxObservedWin)),
  ...(stakeSettlement ? { stakeSettlement } : {}),
};

const aggregate = {
  engineVersion: reports[0].engineVersion,
  sample: `${reports.length} independent deterministic chunks / ${totalSpins.toLocaleString("en-US")} paid spins`,
  chunks: reports.map((report) => ({
    seedPrefix: report.seedPrefix,
    spins: report.spins,
    rtp: report.summary.rtp,
    hitRate: report.summary.hitRate,
    chaosThresholdRate: report.summary.chaosThresholdRate,
    chaosRunRate: report.summary.chaosRunRate,
    chaosCoreRate: report.summary.chaosCoreRate,
    maxWinCapHits: report.summary.maxWinCapHits ?? 0,
    maxObservedWin: report.summary.maxObservedWin,
    ...(stakeSettlement ? { stakeSettlement: report.summary.stakeSettlement } : {}),
  })),
  ...summarizeChunkRtps(reports.map((report) => report.summary.rtp)),
  summary,
};

writeFileSync(outputPath, `${JSON.stringify(aggregate, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(aggregate, null, 2)}\n`);
