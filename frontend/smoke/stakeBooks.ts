import assert from 'node:assert/strict';
import { resolveSpinWithTrace } from '../../math/dist/index.js';
import { encodeStakeBook } from '../../publishing/encode-book.mjs';
import { parseStakeRoundToPresentation } from '../src/lib/stakeEvents';

// This policy is a fixture for validating the transport, independent of release settlement.
const fixtureSettlement = (raw: number) => Math.round(raw * 10) * 10;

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
  const book = encodeStakeBook(id, spin, fixtureSettlement);
  assert.deepEqual(encodeStakeBook(id, resolveSpinWithTrace(seed), fixtureSettlement), book);
  const presentation = parseStakeRoundToPresentation({
    roundId: `test-${id}`,
    simulationId: id,
    mode: 'BASE',
    payoutMultiplier: book.payoutMultiplier,
    events: book.events
  });
  assert.equal(presentation.totalWin, fixtureSettlement(spin.result.totalWin) / 100);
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

const fractional = resolveSpinWithTrace('stake-publisher-audit-0');
assert.equal(fractional.result.totalWin, 1.286);
assert.throws(() => encodeStakeBook(0, fractional, (raw: number) => Math.round(raw * 100)), /0\.10× steps/);

const gravity = roundTrip('stake-publisher-audit-1573', 1573);
const flip = gravity.presentation.featureSteps?.find((step) => step.kind === 'chaos_event' && step.eventId === 'gravity_flip');
assert.ok(flip && flip.kind === 'chaos_event');
assert.equal(flip.gravity, 'up');
assert.equal(flip.transformPositions?.length, 7);

for (let id = 0; id < 2_000; id++) roundTrip(`chaos-reels-book-contract-${id}`, id);

console.log('CHAOS REELS Math trace to ordered Stake Book smoke: PASS');
