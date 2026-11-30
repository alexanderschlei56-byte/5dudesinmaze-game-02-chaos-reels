import { createWriteStream, readFileSync } from 'node:fs';
import { link, mkdtemp, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { MAX_WIN_MULTIPLIER, resolveSpin, settleStakePayout, STAKE_PAYOUT_MULTIPLIER_SCALE } from '../math/dist/index.js';

const TARGET_PAYOUT_UNITS = 96n;
const REGULAR_WIN_BOOK_WEIGHT = 10_000n * TARGET_PAYOUT_UNITS;
const MAX_WEIGHT_TOTAL = (1n << 64n) - 1n;
const MAX_PAYOUT_UNITS = settleStakePayout(MAX_WIN_MULTIPLIER);
const UPPER_TAIL_PAYOUT_UNITS = 5_000 * STAKE_PAYOUT_MULTIPLIER_SCALE;
// Leave room below Stake's typical one-in-ten-million max-win guidance.
const TARGET_MAX_WIN_ODDS = 9_000_000n;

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
const upperTailOutcomes = validation.upperTail?.outcomes ?? [];
if (validation.engineVersion !== engineVersion || !Number.isSafeInteger(spins) || spins <= 0 ||
    !Number.isSafeInteger(maxWinCapHits) || maxWinCapHits <= 0 || maxWinCapHits >= spins ||
    !Array.isArray(maxWinSeeds) || !maxWinSeeds.length || maxWinSeeds.length > maxWinCapHits ||
    !maxWinSeeds.every((seed) => typeof seed === 'string' && seed.length > 0)) {
  throw new Error('Validation must report the current Math version and naturally observed maximum wins');
}
if (!Array.isArray(upperTailOutcomes) || !upperTailOutcomes.every((outcome) =>
    typeof outcome?.seed === 'string' && outcome.seed.length > 0 &&
    Number.isInteger(outcome.payoutMultiplier) && outcome.payoutMultiplier >= UPPER_TAIL_PAYOUT_UNITS &&
    outcome.payoutMultiplier < MAX_PAYOUT_UNITS)) {
  throw new Error('Upper-tail evidence must contain seeds and their settled payouts from 5,000× up to the cap');
}

const seedPrefix = values['seed-prefix'];
const poolPayouts = new Uint32Array(count);
const tailBooks = new Map();
let losingCount = 0n;
let regularWinCount = 0n;
let regularPayoutSum = 0n;
for (let id = 0; id < count; id++) {
  const seed = `${seedPrefix}:${id}`;
  const payout = settleStakePayout(resolveSpin(seed, { recordBoards: false }).totalWin);
  poolPayouts[id] = payout;
  if (payout >= UPPER_TAIL_PAYOUT_UNITS) tailBooks.set(seed, payout);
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
  tailBooks.set(seed, MAX_PAYOUT_UNITS);
}
for (const { seed, payoutMultiplier } of upperTailOutcomes) {
  if (settleStakePayout(resolveSpin(seed, { recordBoards: false }).totalWin) !== payoutMultiplier) {
    throw new Error(`Validated upper-tail seed ${seed} does not pay its recorded amount`);
  }
  tailBooks.set(seed, payoutMultiplier);
}

// All paid weights are multiples of the target payout units, so the total weight
// can deliver exact target RTP. Round the common tail weight up to meet the odds.
const regularPayoutMass = REGULAR_WIN_BOOK_WEIGHT * regularPayoutSum;
let tailPayoutSum = 0n;
let capCount = 0n;
for (const payout of tailBooks.values()) {
  tailPayoutSum += BigInt(payout);
  if (payout === MAX_PAYOUT_UNITS) capCount++;
}
const tailWeightDenominator = TARGET_PAYOUT_UNITS * (TARGET_MAX_WIN_ODDS * capCount * TARGET_PAYOUT_UNITS - tailPayoutSum);
if (tailWeightDenominator <= 0n) throw new Error('The target upper-tail frequency alone would exceed the target RTP');
const tailBookWeight = TARGET_PAYOUT_UNITS * ((regularPayoutMass + tailWeightDenominator - 1n) / tailWeightDenominator);
const capWeight = capCount * tailBookWeight;
const payoutMass = regularPayoutMass + tailBookWeight * tailPayoutSum;
const totalWeight = payoutMass / TARGET_PAYOUT_UNITS;
const losingWeight = totalWeight - regularWinCount * REGULAR_WIN_BOOK_WEIGHT - tailBookWeight * BigInt(tailBooks.size);
if (capWeight * TARGET_MAX_WIN_ODDS < totalWeight || losingWeight < losingCount || totalWeight > MAX_WEIGHT_TOTAL) {
  throw new Error('The release distribution cannot meet its odds and RTP with positive uint64 Book weights');
}

function* weightedRows() {
  let lossOrdinal = 0n;
  let id = 0;
  for (let sourceId = 0; sourceId < count; sourceId++) {
    const payout = poolPayouts[sourceId];
    if (payout >= UPPER_TAIL_PAYOUT_UNITS) continue;
    const weight = payout === 0
      ? losingWeight / losingCount + (lossOrdinal++ < losingWeight % losingCount ? 1n : 0n)
      : REGULAR_WIN_BOOK_WEIGHT;
    yield `${JSON.stringify({ id: id++, seed: `${seedPrefix}:${sourceId}`, weight: String(weight) })}\n`;
  }
  for (const seed of tailBooks.keys()) {
    yield `${JSON.stringify({ id: id++, seed, weight: String(tailBookWeight) })}\n`;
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
  upperTailBooks: tailBooks.size, maxWinBooks: Number(capCount), auditedMaxWinRate: maxWinCapHits / spins,
  targetMaxWinOdds: Number(TARGET_MAX_WIN_ODDS), maxWinWeight: String(capWeight),
  weightedRtp: Number(payoutMass) / Number(totalWeight) / STAKE_PAYOUT_MULTIPLIER_SCALE,
  paidHitRate: 1 - Number(losingWeight) / Number(totalWeight),
  maxWinRate: Number(capWeight) / Number(totalWeight),
  totalWeight: String(totalWeight),
}));
