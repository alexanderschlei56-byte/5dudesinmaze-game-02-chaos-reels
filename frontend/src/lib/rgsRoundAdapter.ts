import { STAKE_PAYOUT_MULTIPLIER_SCALE, type StakeRoundEnvelope } from './stakeEvents';
import type { RgsRound } from './rgs';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function extractStakeRoundEvents(state: unknown): unknown[] {
  if (Array.isArray(state)) return state;
  const record = asRecord(state);
  if (record && Array.isArray(record.events)) return record.events;
  throw new Error('Stake round.state does not contain an events array');
}

function extractSimulationId(round: RgsRound): string | number {
  const state = asRecord(round.state);
  const candidate = state?.id ?? state?.simulationId ?? state?.bookID;
  if (typeof candidate === 'string' || typeof candidate === 'number') return candidate;

  // The generic Stake RGS Round type does not guarantee a publication/book ID.
  // betID is used only as a deterministic replay surrogate in that case.
  return `bet:${round.betID}`;
}

function multiplierFromEvents(events: unknown[]): number {
  const final = asRecord(events.at(-1));
  if (!final || final.type !== 'final' || typeof final.totalWin !== 'number' || !Number.isFinite(final.totalWin)) {
    throw new Error('Stake round is missing payoutMultiplier and the final event cannot provide a deterministic equivalent');
  }
  return Math.round(final.totalWin * STAKE_PAYOUT_MULTIPLIER_SCALE);
}

export function rgsPayoutToBookMultiplier(payoutMultiplier: number): number {
  const bookMultiplier = Math.round(payoutMultiplier * STAKE_PAYOUT_MULTIPLIER_SCALE);
  if (!Number.isSafeInteger(bookMultiplier) || bookMultiplier < 0 || bookMultiplier / STAKE_PAYOUT_MULTIPLIER_SCALE !== payoutMultiplier) {
    throw new Error('Stake RGS payoutMultiplier must be non-negative and use hundredths of the bet');
  }
  return bookMultiplier;
}

export function rgsRoundToStakeEnvelope(round: RgsRound): StakeRoundEnvelope {
  const events = extractStakeRoundEvents(round.state);
  const state = asRecord(round.state);
  const stateMultiplier = state?.payoutMultiplier;
  if (stateMultiplier !== undefined && (typeof stateMultiplier !== 'number' || !Number.isSafeInteger(stateMultiplier) || stateMultiplier < 0)) {
    throw new Error('Stake round state payoutMultiplier must be a non-negative integer in book units');
  }
  const wireMultiplier = round.payoutMultiplier === undefined ? undefined : rgsPayoutToBookMultiplier(round.payoutMultiplier);
  if (wireMultiplier !== undefined && stateMultiplier !== undefined && wireMultiplier !== stateMultiplier) {
    throw new Error('Stake round payoutMultiplier mismatch between RGS and book');
  }
  const payoutMultiplier = wireMultiplier
    ?? stateMultiplier
    ?? multiplierFromEvents(events);

  if (!Number.isSafeInteger(payoutMultiplier) || payoutMultiplier < 0) {
    throw new Error('Stake round payoutMultiplier must be a non-negative integer');
  }

  return {
    roundId: String(round.betID),
    simulationId: extractSimulationId(round),
    mode: round.mode,
    payoutMultiplier,
    events
  };
}
