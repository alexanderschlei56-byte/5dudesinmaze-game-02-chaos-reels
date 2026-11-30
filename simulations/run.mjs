import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { simulate, simulateFeatureDelta } from "../math/dist/index.js";

const spins = Number.parseInt(process.argv[2] ?? "100000", 10);
const seedPrefix = process.argv[3] ?? "chaos-reels-v0.3";
const outputPath = process.argv[4];
const skipFeatureDelta = process.env.CHAOS_SKIP_FEATURE_DELTA === "1";

if (!Number.isInteger(spins) || spins <= 0) {
  throw new Error("Usage: node simulations/run.mjs <positive-spin-count> [seed-prefix] [output.json]");
}

const startedAt = new Date();
const summary = simulate(spins, seedPrefix);
const featureDeltaSpins = Math.min(spins, 1_000_000);
const featureDelta = skipFeatureDelta
  ? null
  : simulateFeatureDelta(featureDeltaSpins, `${seedPrefix}-feature-delta`);
const finishedAt = new Date();
const { version: engineVersion } = JSON.parse(readFileSync(new URL("../math/package.json", import.meta.url), "utf8"));

const report = {
  engineVersion,
  seedPrefix,
  spins,
  startedAt: startedAt.toISOString(),
  finishedAt: finishedAt.toISOString(),
  durationMs: finishedAt.getTime() - startedAt.getTime(),
  summary,
  featureDelta,
};

const json = `${JSON.stringify(report, null, 2)}\n`;
process.stdout.write(json);

if (outputPath) {
  const target = resolve(outputPath);
  writeFileSync(target, json, "utf8");
  process.stderr.write(`Wrote ${target}\n`);
}
