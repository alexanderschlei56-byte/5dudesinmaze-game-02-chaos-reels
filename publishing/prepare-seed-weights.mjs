import { createWriteStream, readFileSync } from 'node:fs';
import { link, mkdtemp, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { MAX_WIN_MULTIPLIER, resolveSpin, settleStakePayout, STAKE_PAYOUT_MULTIPLIER_SCALE } from '../math/dist/index.js';

const TARGET_PAYOUT_UNITS = 96n;
const REGULAR_WIN_BOOK_WEIGHT = 10_000n;
const MAX_WEIGHT_TOTAL = (1n << 64n) - 1n;
const MAX_PAYOUT_UNITS = settleStakePayout(MAX_WIN_MULTIPLIER);

const { values } = parseArgs({ options: {
  validation: { type: 'string' }, output: { type: 'string' },
  'seed-prefix': { type: 'string' }, spins: { type: 'string' },
} });
if (!values.validation || !values.output || !values['seed-prefix'] || !/^[1-9]\d*$/.test(values.spins ?? '')) {
  throw new Error('Use --validation VALIDATION.json --output SEED_WEIGHTS.jsonl --seed-prefix PREFIX --spins COUNT');
}

const count = Number(values.spins);
if (!Number.isSafeInteger(count)) throw new Error('Seed count must be a positive safe integer');
const validation = JSON.parse(readFileSync(values.validation, 'utf8'));
const { version: engineVersion } = JSON.parse(readFileSync(new URL('../math/package.json', import.meta.url), 'utf8'));
const { spins, stakeSettlement } = validation.summary ?? {};
const { maxWinCapHits, maxWinSeeds } = stakeSettlement ?? {};
if (validation.engineVersion !== engineVersion || !Number.isSafeInteger(spins) || spins <= 0 ||
    !Number.isSafeInteger(maxWinCapHits) || maxWinCapHits <= 0 || maxWinCapHits >= spins ||
    !Array.isArray(maxWinSeeds) || !maxWinSeeds.length || maxWinSeeds.length > maxWinCapHits ||
    !maxWinSeeds.every((seed) => typeof seed === 'string' && seed.length > 0)) {
  throw new Error('Validation must report the current Math version and naturally observed maximum wins');
}

const seedPrefix = values['seed-prefix'];
const poolPayouts = new Uint32Array(count);
const capSeeds = new Set();
let losingCount = 0n;
let regularWinCount = 0n;
let regularPayoutSum = 0n;
for (let id = 0; id < count; id++) {
  const seed = `${seedPrefix}:${id}`;
  const payout = settleStakePayout(resolveSpin(seed, { recordBoards: false }).totalWin);
  poolPayouts[id] = payout;
  if (payout === MAX_PAYOUT_UNITS) capSeeds.add(seed);
  else if (payout === 0) losingCount++;
  else {
    regularWinCount++;
    regularPayoutSum += BigInt(payout);
  }
}
if (losingCount === 0n || regularWinCount === 0n) throw new Error('The seed pool needs both losing and paid outcomes');

for (const seed of maxWinSeeds) {
  if (settleStakePayout(resolveSpin(seed, { recordBoards: false }).totalWin) !== MAX_PAYOUT_UNITS) {
    throw new Error(`Validated max-win seed ${seed} does not pay the current cap`);
  }
  capSeeds.add(seed);
}

// Preserve the conditional mix of ordinary paid outcomes. Give max wins their
// audited frequency and spread the remaining weight evenly across losing books.
const regularPayoutMass = REGULAR_WIN_BOOK_WEIGHT * regularPayoutSum;
const capPayout = BigInt(MAX_PAYOUT_UNITS);
const capRateNumerator = BigInt(maxWinCapHits);
const capWeightDenominator = BigInt(spins) * TARGET_PAYOUT_UNITS - capRateNumerator * capPayout;
if (capWeightDenominator <= 0n) throw new Error('Validated cap frequency alone would exceed the target RTP');
const capWeight = (capRateNumerator * regularPayoutMass + capWeightDenominator / 2n) / capWeightDenominator;
const payoutMass = regularPayoutMass + capWeight * capPayout;
const totalWeight = payoutMass / TARGET_PAYOUT_UNITS;
const losingWeight = totalWeight - regularWinCount * REGULAR_WIN_BOOK_WEIGHT - capWeight;
if (capWeight < BigInt(capSeeds.size) || losingWeight < losingCount || totalWeight > MAX_WEIGHT_TOTAL) {
  throw new Error('The validated distribution cannot be represented by positive uint64 Book weights');
}

function* weightedRows() {
  let lossOrdinal = 0n;
  let capOrdinal = 0n;
  let id = 0;
  for (let sourceId = 0; sourceId < count; sourceId++) {
    const payout = poolPayouts[sourceId];
    if (payout === MAX_PAYOUT_UNITS) continue;
    const weight = payout === 0
      ? losingWeight / losingCount + (lossOrdinal++ < losingWeight % losingCount ? 1n : 0n)
      : REGULAR_WIN_BOOK_WEIGHT;
    yield `${JSON.stringify({ id: id++, seed: `${seedPrefix}:${sourceId}`, weight: String(weight) })}\n`;
  }
  const capCount = BigInt(capSeeds.size);
  for (const seed of capSeeds) {
    const weight = capWeight / capCount + (capOrdinal++ < capWeight % capCount ? 1n : 0n);
    yield `${JSON.stringify({ id: id++, seed, weight: String(weight) })}\n`;
  }
}

const output = resolve(values.output);
const staging = await mkdtemp(join(dirname(output), '.chaos-reels-seeds-'));
try {
  const staged = join(staging, 'weights.jsonl');
  await pipeline(Readable.from(weightedRows()), createWriteStream(staged, { flags: 'wx' }));
  await link(staged, output);
} finally {
  await rm(staging, { recursive: true });
}

console.log(JSON.stringify({
  engineVersion, seedPrefix, spins: count, losingBooks: Number(losingCount), regularWinBooks: Number(regularWinCount),
  maxWinBooks: capSeeds.size, auditedMaxWinRate: maxWinCapHits / spins,
  weightedRtp: Number(payoutMass) / Number(totalWeight) / STAKE_PAYOUT_MULTIPLIER_SCALE,
  paidHitRate: 1 - Number(losingWeight) / Number(totalWeight),
  maxWinRate: Number(capWeight) / Number(totalWeight),
  totalWeight: String(totalWeight),
}));
