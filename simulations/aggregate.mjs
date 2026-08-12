import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const inputDir = resolve(process.argv[2] ?? "simulations/chunks");
const outputPath = resolve(process.argv[3] ?? "simulations/ci-10m-aggregate.json");
const files = readdirSync(inputDir).filter((name) => name.endsWith(".json")).sort();

if (files.length === 0) throw new Error(`No JSON reports found in ${inputDir}`);

const reports = files.map((file) => JSON.parse(readFileSync(join(inputDir, file), "utf8")));
const totalSpins = reports.reduce((sum, report) => sum + report.spins, 0);

function weightedRate(key) {
  return reports.reduce((sum, report) => sum + report.summary[key] * report.spins, 0) / totalSpins;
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

const rtpValues = reports.map((report) => report.summary.rtp);
const rtpMean = rtpValues.reduce((sum, value) => sum + value, 0) / rtpValues.length;
const rtpVariance = rtpValues.length > 1
  ? rtpValues.reduce((sum, value) => sum + (value - rtpMean) ** 2, 0) / (rtpValues.length - 1)
  : 0;

const totalWin = reports.reduce((sum, report) => sum + report.summary.totalWin, 0);
const estimatedWinningSpins = reports.reduce(
  (sum, report) => sum + report.summary.hitRate * report.spins,
  0,
);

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
  maxObservedWin: Math.max(...reports.map((report) => report.summary.maxObservedWin)),
};

const aggregate = {
  engineVersion: reports[0].engineVersion,
  sample: "10x1M independent deterministic chunks",
  chunks: reports.map((report) => ({
    seedPrefix: report.seedPrefix,
    spins: report.spins,
    rtp: report.summary.rtp,
    hitRate: report.summary.hitRate,
    chaosThresholdRate: report.summary.chaosThresholdRate,
    chaosRunRate: report.summary.chaosRunRate,
    chaosCoreRate: report.summary.chaosCoreRate,
    maxObservedWin: report.summary.maxObservedWin,
  })),
  chunkRtpMean: rtpMean,
  chunkRtpSampleStdDev: Math.sqrt(rtpVariance),
  summary,
};

writeFileSync(outputPath, `${JSON.stringify(aggregate, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(aggregate, null, 2)}\n`);
