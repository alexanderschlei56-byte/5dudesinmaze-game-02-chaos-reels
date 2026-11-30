import assert from 'node:assert/strict';
import { resolveSpinWithTrace, settleStakePayout, STAKE_PAYOUT_MULTIPLIER_SCALE } from '../../math/dist/index.js';
import { encodeStakeBook } from '../../publishing/encode-book.mjs';
import { parseStakeRoundToPresentation } from '../src/lib/stakeEvents';

const cases = [
  [0, []],
  [1, []],
  [63, ['chaos_core', 'chaos_event', 'chaos_event']],
  [2686, ['chaos_core', 'chaos_core', 'chaos_core']],
  [33010, ['chaos_core', 'chaos_run_round', 'chaos_run_round', 'chaos_run_round']],
  [132950, ['chaos_event', 'chaos_run_round', 'chaos_run_round', 'chaos_run_round', 'chaos_run_round', 'chaos_core', 'chaos_core', 'chaos_core']],
] as const;

function roundTrip(seed: string, id: number) {
  const spin = resolveSpinWithTrace(seed);
  const book = encodeStakeBook(id, spin);
  assert.deepEqual(encodeStakeBook(id, resolveSpinWithTrace(seed)), book);
  const presentation = parseStakeRoundToPresentation({
    roundId: `test-${id}`,
    simulationId: id,
    mode: 'BASE',
    payoutMultiplier: book.payoutMultiplier,
    events: book.events
  });
  assert.equal(presentation.totalWin, settleStakePayout(spin.result.totalWin) / STAKE_PAYOUT_MULTIPLIER_SCALE);
  assert.deepEqual(presentation.finalBoard, spin.result.finalBoard);
  assert.equal(presentation.replay?.eventContractVersion, '2');
  return { spin, book, presentation };
}

for (const [id, expectedOrder] of cases) {
  const { spin, presentation } = roundTrip(`stake-publisher-audit-${id}`, id);
  assert.deepEqual(presentation.featureSteps?.map((step) => step.kind), expectedOrder);
  const base = spin.trace[0];
  assert.equal(base?.type, 'base');
  assert.deepEqual(presentation.base.sequence.initialBoard, base.sequence.initialBoard);
}

const scatter = roundTrip('chaos-reels-post-scatter-boards-241309', 241309);
assert.equal(scatter.presentation.featureSteps?.[0]?.kind, 'scatter_award');
const scatterAward = scatter.spin.result.scatterTrigger;
assert.ok(scatterAward);
assert.equal(scatter.presentation.featureSteps?.filter((step) => step.kind === 'free_spins_round').length, scatterAward.freeSpins);

const fractional = roundTrip('stake-publisher-audit-0', 0);
assert.equal(fractional.spin.result.totalWin, 1.286);
assert.equal(fractional.book.payoutMultiplier, 130);

const halfway = roundTrip('chaos-reels-release-calibration-independent-v1:34989', 34989);
assert.ok(halfway.spin.result.totalWin < 96.45, 'This seed exposes a binary-float tie below 96.45');
assert.equal(halfway.book.payoutMultiplier, 9650);

const gravity = roundTrip('stake-publisher-audit-1573', 1573);
const flip = gravity.presentation.featureSteps?.find((step) => step.kind === 'chaos_event' && step.eventId === 'gravity_flip');
assert.ok(flip && flip.kind === 'chaos_event');
assert.equal(flip.gravity, 'up');
assert.equal(flip.transformPositions?.length, 7);

for (let id = 0; id < 2_000; id++) roundTrip(`chaos-reels-book-contract-${id}`, id);

console.log('CHAOS REELS Math trace to ordered Stake Book smoke: PASS');
