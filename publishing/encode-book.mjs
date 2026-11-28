import { CHAOS_METER_THRESHOLD, MAX_WIN_MULTIPLIER } from '../math/dist/config.js';
import {
  MAX_RAW_PAYOUT_UNITS,
  STAKE_PAYOUT_MULTIPLIER_SCALE,
  settleRawPayoutUnits,
  toRawPayoutUnits,
} from '../math/dist/stakeSettlement.js';

const MAX_BOOK_WIN = MAX_WIN_MULTIPLIER * STAKE_PAYOUT_MULTIPLIER_SCALE;

/** @param {number} id
 *  @param {import('../math/dist/types.js').TracedSpinResult} spin
 */
export function encodeStakeBook(id, { result, trace }) {
  if (!Number.isSafeInteger(id) || id < 0) throw new Error('Stake book ID must be a non-negative safe integer');

  const [base, ...features] = trace;
  if (base?.type !== 'base' || !result.finalBoard) throw new Error('Expected a complete Math spin trace');
  const events = [];
  let rawProgressUnits = 0;
  let paidUnits = 0;
  let chaosEnergy = 0;
  const push = (event) => events.push({ index: events.length, ...event });
  const currentWin = () => paidUnits / STAKE_PAYOUT_MULTIPLIER_SCALE;

  function advance(rawUnits) {
    const nextRaw = Math.min(MAX_RAW_PAYOUT_UNITS, rawUnits);
    const nextPaid = settleRawPayoutUnits(nextRaw);
    const delta = (nextPaid - paidUnits) / STAKE_PAYOUT_MULTIPLIER_SCALE;
    rawProgressUnits = nextRaw;
    paidUnits = nextPaid;
    return delta;
  }

  function appendCascades(sequence) {
    for (const cascade of sequence.cascades) {
      const endRawUnits = Math.min(MAX_RAW_PAYOUT_UNITS, rawProgressUnits + toRawPayoutUnits(cascade.cascadeWin));
      const scale = cascade.chainMultiplier * cascade.specialMultiplier * cascade.payoutScale;
      const wins = cascade.clusters.map((cluster, index) => ({
        symbol: cluster.symbol,
        cells: cluster.cells,
        amount: advance(index === cascade.clusters.length - 1
          ? endRawUnits
          : Math.min(endRawUnits, rawProgressUnits + toRawPayoutUnits(cluster.basePayout * scale))),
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

  push({ type: 'spin_start', contractVersion: '2', initialBoard: base.sequence.initialBoard });
  appendCascades(base.sequence);
  for (const step of features) {
    switch (step.type) {
      case 'scatter_award':
        advance(rawProgressUnits + toRawPayoutUnits(step.trigger.pay));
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

  if (rawProgressUnits !== toRawPayoutUnits(result.totalWin)) {
    throw new Error('Stake book playback does not match the settled Math result');
  }
  push({
    type: 'final', totalWin: currentWin(), finalBoard: result.finalBoard,
    finalChaosEnergy: chaosEnergy, capped: paidUnits === MAX_BOOK_WIN,
  });
  return { id, payoutMultiplier: paidUnits, events };
}
