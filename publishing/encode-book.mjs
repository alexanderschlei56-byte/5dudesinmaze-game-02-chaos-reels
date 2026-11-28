import { CHAOS_METER_THRESHOLD, MAX_WIN_MULTIPLIER } from '../math/dist/config.js';

const UNITS_PER_BET = 100;
const MAX_BOOK_WIN = MAX_WIN_MULTIPLIER * UNITS_PER_BET;

/** @param {number} id
 *  @param {import('../math/dist/types.js').TracedSpinResult} spin
 *  @param {(rawWin: number) => number} settle Cumulative raw payout -> approved integer Stake units.
 */
export function encodeStakeBook(id, { result, trace }, settle) {
  if (!Number.isSafeInteger(id) || id < 0) throw new Error('Stake book ID must be a non-negative safe integer');
  if (typeof settle !== 'function') throw new Error('An explicit payout settlement policy is required');

  const [base, ...features] = trace;
  if (base?.type !== 'base' || !result.finalBoard) throw new Error('Expected a complete Math spin trace');
  const events = [];
  let rawProgress = 0;
  let paidUnits = 0;
  let chaosEnergy = 0;
  const push = (event) => events.push({ index: events.length, ...event });
  const currentWin = () => paidUnits / UNITS_PER_BET;

  function advance(rawWin) {
    const nextRaw = Math.min(MAX_WIN_MULTIPLIER, rawWin);
    const nextPaid = settle(nextRaw);
    if (!Number.isFinite(rawWin) || nextRaw < rawProgress || !Number.isSafeInteger(nextPaid)
        || nextPaid < paidUnits || nextPaid > MAX_BOOK_WIN || nextPaid % 10 !== 0) {
      throw new Error('Settlement must yield monotonic Stake 0.10× steps within the Math cap');
    }
    const delta = (nextPaid - paidUnits) / UNITS_PER_BET;
    rawProgress = nextRaw;
    paidUnits = nextPaid;
    return delta;
  }

  function appendCascades(sequence) {
    for (const cascade of sequence.cascades) {
      const endRaw = rawProgress + cascade.cascadeWin;
      const scale = cascade.chainMultiplier * cascade.specialMultiplier * cascade.payoutScale;
      const wins = cascade.clusters.map((cluster, index) => ({
        symbol: cluster.symbol,
        cells: cluster.cells,
        amount: advance(index === cascade.clusters.length - 1 ? endRaw : Math.min(endRaw, rawProgress + cluster.basePayout * scale)),
      }));
      chaosEnergy = Math.min(CHAOS_METER_THRESHOLD, chaosEnergy + cascade.chaosEnergy);
      push({
        type: 'cascade', id: `cascade-${events.length}`, source: cascade.source,
        gravity: sequence.gravity, boardBefore: cascade.boardBefore,
        boardAfterRemoval: cascade.boardAfterRemoval, boardAfterRefill: cascade.boardAfterRefill,
        removedCells: cascade.removedCells, multipliers: cascade.multipliers,
        wins, chainMultiplier: cascade.chainMultiplier, specialMultiplier: cascade.specialMultiplier,
        winAfter: currentWin(), chain: cascade.index, chaosEnergyAfter: chaosEnergy,
      });
    }
  }

  function appendFeature(phase, label, sequence, details = {}) {
    const phaseId = `${phase}-${events.length}`;
    push({ type: 'feature_start', phase, id: phaseId, label, initialBoard: sequence.initialBoard, ...details });
    appendCascades(sequence);
    push({ type: 'feature_end', phase, id: phaseId, winAfter: currentWin(), chaosEnergyAfter: chaosEnergy, finalBoard: sequence.finalBoard });
  }

  function appendChaosEvent(step) {
    appendFeature('chaos_event', step.event.replaceAll('_', ' ').toUpperCase(), step.sequence, {
      eventId: step.event,
      gravity: step.sequence.gravity,
      ...(step.removedCells.length ? { transformPositions: step.removedCells } : {}),
    });
  }

  function appendChaosRun(step) {
    for (const { round, level, livesAfter, sequence } of step.rounds) {
      appendFeature('chaos_run_round', 'CHAOS RUN', sequence, { round, level, livesAfter });
    }
  }

  if (settle(0) !== 0 || settle(MAX_WIN_MULTIPLIER) !== MAX_BOOK_WIN) {
    throw new Error('Settlement must preserve zero and the Math cap');
  }

  push({ type: 'spin_start', contractVersion: '2', initialBoard: base.sequence.initialBoard });
  appendCascades(base.sequence);
  for (const step of features) {
    switch (step.type) {
      case 'scatter_award':
        advance(rawProgress + step.trigger.pay);
        push({ type: 'scatter_award', positions: step.trigger.positions, freeSpins: step.trigger.freeSpins, winAfter: currentWin() });
        break;
      case 'free_spins':
        for (const { spin, spinsRemaining, sequence } of step.rounds) {
          appendFeature('free_spins_round', 'FREE SPINS', sequence, { spin, spinsRemaining });
        }
        break;
      case 'chaos_event':
        appendChaosEvent(step);
        break;
      case 'chaos_run':
        appendChaosRun(step);
        break;
      case 'chaos_core':
        if (step.outcome === 'double_chaos' || step.outcome === 'chaos_run') {
          appendFeature('chaos_core', 'CHAOS CORE', {
            initialBoard: step.boardBefore, finalBoard: step.boardBefore, cascades: [],
          }, { introOnly: true });
        }
        for (const child of step.steps) {
          if (child.type === 'chaos_event') appendChaosEvent(child);
          else if (child.type === 'chaos_run') appendChaosRun(child);
          else appendFeature('chaos_core', 'CHAOS CORE', child.sequence);
        }
        break;
      default:
        throw new Error(`Unexpected Math trace step ${step.type}`);
    }
  }

  if (Math.abs(rawProgress - result.totalWin) > 1e-8 || paidUnits !== settle(result.totalWin)) {
    throw new Error('Stake book playback does not match the settled Math result');
  }
  push({
    type: 'final', totalWin: currentWin(), finalBoard: result.finalBoard,
    finalChaosEnergy: chaosEnergy, capped: paidUnits === MAX_BOOK_WIN,
  });
  return { id, payoutMultiplier: paidUnits, events };
}
