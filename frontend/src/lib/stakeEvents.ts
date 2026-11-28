import { MAX_WIN_MULTIPLIER } from '../../../math/src/config.js';
import {
  PLAYBACK_MULTIPLIER_VALUES,
  assertBoard,
  assertPlaybackSequence,
  type Board,
  type GravityDirection,
  type PlaybackCascade,
  type PlaybackMultiplierActivation,
  type PlaybackMultiplierValue,
  type PlaybackSequence,
  type Position
} from './outcome';
import {
  assertSpinPresentationOutcome,
  type ChaosRunRoundPresentation,
  type FeaturePresentation,
  type FreeSpinRoundPresentation,
  type ReplayAuditMetadata,
  type SpinPresentationOutcome
} from './presentation';

export const CHAOS_REELS_EVENT_CONTRACT_VERSION = '1';
export const STAKE_PAYOUT_MULTIPLIER_SCALE = 100;
const MAX_BOOK_PAYOUT_MULTIPLIER = MAX_WIN_MULTIPLIER * STAKE_PAYOUT_MULTIPLIER_SCALE;

export type StakeRoundEnvelope = {
  roundId: string;
  simulationId: string | number;
  mode: string;
  payoutMultiplier: number;
  events: unknown[];
};

type EventBase = {
  index: number;
  type: string;
};

type SpinStartEvent = EventBase & {
  type: 'spin_start';
  contractVersion: string;
  initialBoard: Board;
  audit?: ReplayAuditMetadata;
};

type CascadeSource = 'base' | 'chaos_event' | 'chaos_core' | 'chaos_run' | 'free_spins';

type CascadeEvent = EventBase & {
  type: 'cascade';
  id: string;
  source: CascadeSource;
  gravity: GravityDirection;
  boardBefore: Board;
  boardAfterRemoval: Board;
  boardAfterRefill: Board;
  removedCells: Position[];
  multipliers?: PlaybackMultiplierActivation[];
  winAfter: number;
  chain: number;
  chaosEnergyAfter: number;
};

type FeaturePhase = 'chaos_event' | 'chaos_core' | 'chaos_run_round' | 'free_spins_round';

type FeatureStartEvent = EventBase & {
  type: 'feature_start';
  phase: FeaturePhase;
  id: string;
  label: string;
  initialBoard: Board;
  round?: number;
  level?: number;
  livesAfter?: number;
  spin?: number;
  spinsRemaining?: number;
};

type FeatureEndEvent = EventBase & {
  type: 'feature_end';
  phase: FeaturePhase;
  id: string;
  winAfter: number;
  chaosEnergyAfter: number;
  finalBoard: Board;
};

type FinalEvent = EventBase & {
  type: 'final';
  totalWin: number;
  finalChaosEnergy: number;
  finalBoard: Board;
  capped: boolean;
};

type ChaosReelsEvent = SpinStartEvent | CascadeEvent | FeatureStartEvent | FeatureEndEvent | FinalEvent;

type ActiveFeature = {
  start: FeatureStartEvent;
  cascades: PlaybackCascade[];
};

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function stringField(record: Record<string, unknown>, key: string, label: string): string {
  const value = record[key];
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label}.${key} must be a non-empty string`);
  return value;
}

function numberField(record: Record<string, unknown>, key: string, label: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${label}.${key} must be a finite number`);
  return value;
}

function winField(record: Record<string, unknown>, key: string, label: string): number {
  const value = numberField(record, key, label);
  if (value < 0) throw new Error(`${label}.${key} must be non-negative`);
  if (value > MAX_WIN_MULTIPLIER) throw new Error(`${label}.${key} exceeds the maximum win`);
  return value;
}

function integerField(record: Record<string, unknown>, key: string, label: string): number {
  const value = numberField(record, key, label);
  if (!Number.isInteger(value)) throw new Error(`${label}.${key} must be an integer`);
  return value;
}

function booleanField(record: Record<string, unknown>, key: string, label: string): boolean {
  const value = record[key];
  if (typeof value !== 'boolean') throw new Error(`${label}.${key} must be boolean`);
  return value;
}

function boardField(record: Record<string, unknown>, key: string, label: string): Board {
  const value = record[key] as Board;
  assertBoard(value, `${label}.${key}`);
  return value;
}

function positionsField(record: Record<string, unknown>, key: string, label: string): Position[] {
  const value = record[key];
  if (!Array.isArray(value)) throw new Error(`${label}.${key} must be an array`);
  return value.map((item, index) => {
    const position = asRecord(item, `${label}.${key}[${index}]`);
    const row = integerField(position, 'row', `${label}.${key}[${index}]`);
    const col = integerField(position, 'col', `${label}.${key}[${index}]`);
    if (row < 0 || row > 6 || col < 0 || col > 6) throw new Error(`${label}.${key}[${index}] is outside 7x7 board`);
    return { row, col };
  });
}

function optionalMultipliers(record: Record<string, unknown>, label: string): PlaybackMultiplierActivation[] | undefined {
  const value = record.multipliers;
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new Error(`${label}.multipliers must be an array`);

  return value.map((item, index) => {
    const activationLabel = `${label}.multipliers[${index}]`;
    const activation = asRecord(item, activationLabel);
    const position = asRecord(activation.position, `${activationLabel}.position`);
    const row = integerField(position, 'row', `${activationLabel}.position`);
    const col = integerField(position, 'col', `${activationLabel}.position`);
    if (row < 0 || row > 6 || col < 0 || col > 6) throw new Error(`${activationLabel}.position is outside 7x7 board`);
    const rawValue = integerField(activation, 'value', activationLabel);
    if (!PLAYBACK_MULTIPLIER_VALUES.includes(rawValue as PlaybackMultiplierValue)) {
      throw new Error(`${activationLabel}.value ${rawValue}x is unsupported`);
    }
    return { position: { row, col }, value: rawValue as PlaybackMultiplierValue };
  });
}

function optionalAudit(record: Record<string, unknown>, label: string): ReplayAuditMetadata | undefined {
  const value = record.audit;
  if (value === undefined) return undefined;
  const audit = asRecord(value, `${label}.audit`);
  const result: ReplayAuditMetadata = {};
  if (audit.serverSeedHash !== undefined) result.serverSeedHash = stringField(audit, 'serverSeedHash', `${label}.audit`);
  if (audit.clientSeed !== undefined) result.clientSeed = stringField(audit, 'clientSeed', `${label}.audit`);
  if (audit.nonce !== undefined) {
    const nonce = integerField(audit, 'nonce', `${label}.audit`);
    if (nonce < 0) throw new Error(`${label}.audit.nonce must be non-negative`);
    result.nonce = nonce;
  }
  return result;
}

function parseEvent(value: unknown, expectedIndex: number): ChaosReelsEvent {
  const label = `events[${expectedIndex}]`;
  const record = asRecord(value, label);
  const index = integerField(record, 'index', label);
  if (index !== expectedIndex) throw new Error(`${label}.index must equal ${expectedIndex}`);
  const type = stringField(record, 'type', label);

  if (type === 'spin_start') {
    const audit = optionalAudit(record, label);
    return {
      index,
      type,
      contractVersion: stringField(record, 'contractVersion', label),
      initialBoard: boardField(record, 'initialBoard', label),
      ...(audit ? { audit } : {})
    };
  }

  if (type === 'cascade') {
    const source = stringField(record, 'source', label) as CascadeSource;
    if (!['base', 'chaos_event', 'chaos_core', 'chaos_run', 'free_spins'].includes(source)) {
      throw new Error(`${label}.source is unsupported`);
    }
    const gravity = stringField(record, 'gravity', label) as GravityDirection;
    if (gravity !== 'down' && gravity !== 'up') throw new Error(`${label}.gravity must be down or up`);
    const winAfter = winField(record, 'winAfter', label);
    const chain = integerField(record, 'chain', label);
    const chaosEnergyAfter = numberField(record, 'chaosEnergyAfter', label);
    const multipliers = optionalMultipliers(record, label);
    if (chain < 1 || chaosEnergyAfter < 0 || chaosEnergyAfter > 100) {
      throw new Error(`${label} contains invalid cumulative values`);
    }
    return {
      index,
      type,
      id: stringField(record, 'id', label),
      source,
      gravity,
      boardBefore: boardField(record, 'boardBefore', label),
      boardAfterRemoval: boardField(record, 'boardAfterRemoval', label),
      boardAfterRefill: boardField(record, 'boardAfterRefill', label),
      removedCells: positionsField(record, 'removedCells', label),
      ...(multipliers ? { multipliers } : {}),
      winAfter,
      chain,
      chaosEnergyAfter
    };
  }

  if (type === 'feature_start') {
    const phase = stringField(record, 'phase', label) as FeaturePhase;
    if (!['chaos_event', 'chaos_core', 'chaos_run_round', 'free_spins_round'].includes(phase)) throw new Error(`${label}.phase is unsupported`);
    const base: FeatureStartEvent = {
      index,
      type: 'feature_start',
      phase,
      id: stringField(record, 'id', label),
      label: stringField(record, 'label', label),
      initialBoard: boardField(record, 'initialBoard', label)
    };
    if (phase === 'chaos_run_round') {
      const round = integerField(record, 'round', label);
      const level = integerField(record, 'level', label);
      const livesAfter = integerField(record, 'livesAfter', label);
      if (round < 1 || level < 0 || livesAfter < 0 || livesAfter > 3) throw new Error(`${label} has invalid CHAOS RUN metadata`);
      return { ...base, round, level, livesAfter };
    }
    if (phase === 'free_spins_round') {
      const spin = integerField(record, 'spin', label);
      const spinsRemaining = integerField(record, 'spinsRemaining', label);
      if (spin < 1 || spinsRemaining < 0) throw new Error(`${label} has invalid Free Spins metadata`);
      return { ...base, spin, spinsRemaining };
    }
    return base;
  }

  if (type === 'feature_end') {
    const phase = stringField(record, 'phase', label) as FeaturePhase;
    if (!['chaos_event', 'chaos_core', 'chaos_run_round', 'free_spins_round'].includes(phase)) throw new Error(`${label}.phase is unsupported`);
    const winAfter = winField(record, 'winAfter', label);
    const chaosEnergyAfter = numberField(record, 'chaosEnergyAfter', label);
    if (chaosEnergyAfter < 0 || chaosEnergyAfter > 100) throw new Error(`${label} has invalid cumulative values`);
    return {
      index,
      type,
      phase,
      id: stringField(record, 'id', label),
      winAfter,
      chaosEnergyAfter,
      finalBoard: boardField(record, 'finalBoard', label)
    };
  }

  if (type === 'final') {
    const totalWin = winField(record, 'totalWin', label);
    const finalChaosEnergy = numberField(record, 'finalChaosEnergy', label);
    if (finalChaosEnergy < 0 || finalChaosEnergy > 100) throw new Error(`${label} has invalid final values`);
    const capped = booleanField(record, 'capped', label);
    if (capped !== (totalWin === MAX_WIN_MULTIPLIER)) throw new Error(`${label}.capped must match the maximum win`);
    return {
      index,
      type,
      totalWin,
      finalChaosEnergy,
      finalBoard: boardField(record, 'finalBoard', label),
      capped
    };
  }

  throw new Error(`${label}.type ${type} is unsupported`);
}

function boardsEqual(left: Board, right: Board): boolean {
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      if (left[row]?.[col] !== right[row]?.[col]) return false;
    }
  }
  return true;
}

function expectedCascadeSource(phase: FeaturePhase): CascadeSource {
  if (phase === 'chaos_event') return 'chaos_event';
  if (phase === 'chaos_core') return 'chaos_core';
  if (phase === 'free_spins_round') return 'free_spins';
  return 'chaos_run';
}

function sequenceFromFeature(feature: ActiveFeature): PlaybackSequence {
  const sequence = {
    id: feature.start.id,
    initialBoard: feature.start.initialBoard,
    cascades: feature.cascades
  };
  assertPlaybackSequence(sequence);
  return sequence;
}

export function parseStakeRoundToPresentation(envelope: StakeRoundEnvelope): SpinPresentationOutcome {
  if (!envelope.roundId.trim()) throw new Error('roundId is required');
  if (!String(envelope.simulationId).trim()) throw new Error('simulationId is required');
  if (!envelope.mode.trim()) throw new Error('mode is required');
  if (!Number.isSafeInteger(envelope.payoutMultiplier) || envelope.payoutMultiplier < 0) {
    throw new Error('payoutMultiplier must be a non-negative integer');
  }
  if (envelope.payoutMultiplier > MAX_BOOK_PAYOUT_MULTIPLIER) throw new Error('payoutMultiplier exceeds the maximum win');
  if (!Array.isArray(envelope.events) || envelope.events.length < 2) throw new Error('events must contain spin_start and final');

  const events = envelope.events.map((event, index) => parseEvent(event, index));
  const start = events[0];
  const final = events.at(-1);
  if (start?.type !== 'spin_start') throw new Error('first event must be spin_start');
  if (final?.type !== 'final') throw new Error('last event must be final');
  if (start.contractVersion !== CHAOS_REELS_EVENT_CONTRACT_VERSION) {
    throw new Error(`unsupported event contract version ${start.contractVersion}`);
  }

  const baseCascades: PlaybackCascade[] = [];
  const baseMeta: { winAfter: number; chain: number; chaosEnergyAfter: number }[] = [];
  let activeFeature: ActiveFeature | null = null;
  let chaosEvent: FeaturePresentation | undefined;
  let chaosCore: FeaturePresentation | undefined;
  const freeSpinRounds: FreeSpinRoundPresentation[] = [];
  const chaosRunRounds: ChaosRunRoundPresentation[] = [];

  for (const event of events.slice(1, -1)) {
    if (event.type === 'spin_start' || event.type === 'final') throw new Error(`${event.type} cannot appear in the middle of an event stream`);

    if (event.type === 'feature_start') {
      if (activeFeature) throw new Error(`feature ${activeFeature.start.id} was not closed before ${event.id}`);
      activeFeature = { start: event, cascades: [] };
      continue;
    }

    if (event.type === 'cascade') {
      const playback: PlaybackCascade = {
        id: event.id,
        gravity: event.gravity,
        boardBefore: event.boardBefore,
        boardAfterRemoval: event.boardAfterRemoval,
        boardAfterRefill: event.boardAfterRefill,
        removedCells: event.removedCells,
        ...(event.multipliers ? { multipliers: event.multipliers } : {})
      };

      if (!activeFeature) {
        if (event.source !== 'base') throw new Error(`cascade ${event.id} has source ${event.source} without active feature`);
        baseCascades.push(playback);
        baseMeta.push({ winAfter: event.winAfter, chain: event.chain, chaosEnergyAfter: event.chaosEnergyAfter });
      } else {
        const expected = expectedCascadeSource(activeFeature.start.phase);
        if (event.source !== expected) throw new Error(`cascade ${event.id} source ${event.source} does not match active phase ${activeFeature.start.phase}`);
        activeFeature.cascades.push(playback);
      }
      continue;
    }

    if (event.type === 'feature_end') {
      if (!activeFeature) throw new Error(`feature_end ${event.id} has no matching feature_start`);
      if (activeFeature.start.id !== event.id || activeFeature.start.phase !== event.phase) {
        throw new Error(`feature_end ${event.id} does not match active feature ${activeFeature.start.id}`);
      }
      const sequence = sequenceFromFeature(activeFeature);
      const expectedFinal = sequence.cascades.at(-1)?.boardAfterRefill ?? sequence.initialBoard;
      if (!boardsEqual(expectedFinal, event.finalBoard)) throw new Error(`feature ${event.id} finalBoard does not match its playback sequence`);

      if (event.phase === 'chaos_event') {
        if (chaosEvent) throw new Error('multiple chaos_event phases are not supported in v1');
        chaosEvent = {
          id: event.id,
          label: activeFeature.start.label,
          sequence,
          winAfter: event.winAfter,
          chaosEnergyAfter: event.chaosEnergyAfter
        };
      } else if (event.phase === 'chaos_core') {
        if (chaosCore) throw new Error('multiple chaos_core phases are not supported in v1');
        chaosCore = {
          id: event.id,
          label: activeFeature.start.label,
          sequence,
          winAfter: event.winAfter,
          chaosEnergyAfter: event.chaosEnergyAfter
        };
      } else if (event.phase === 'chaos_run_round') {
        const round = activeFeature.start.round;
        const level = activeFeature.start.level;
        const livesAfter = activeFeature.start.livesAfter;
        if (round === undefined || level === undefined || livesAfter === undefined) throw new Error(`CHAOS RUN phase ${event.id} is missing round metadata`);
        chaosRunRounds.push({
          id: event.id,
          label: activeFeature.start.label,
          sequence,
          winAfter: event.winAfter,
          chaosEnergyAfter: event.chaosEnergyAfter,
          round,
          level,
          livesAfter
        });
      } else {
        const spin = activeFeature.start.spin;
        const spinsRemaining = activeFeature.start.spinsRemaining;
        if (spin === undefined || spinsRemaining === undefined) throw new Error(`Free Spins phase ${event.id} is missing spin metadata`);
        freeSpinRounds.push({
          id: event.id,
          label: activeFeature.start.label,
          sequence,
          winAfter: event.winAfter,
          chaosEnergyAfter: event.chaosEnergyAfter,
          spin,
          spinsRemaining
        });
      }
      activeFeature = null;
    }
  }

  if (activeFeature) throw new Error(`feature ${activeFeature.start.id} was not closed`);

  const baseSequence: PlaybackSequence = {
    id: `${envelope.roundId}:base`,
    initialBoard: start.initialBoard,
    cascades: baseCascades
  };
  assertPlaybackSequence(baseSequence);

  const expectedMultiplier = Math.round(final.totalWin * STAKE_PAYOUT_MULTIPLIER_SCALE);
  if (expectedMultiplier !== envelope.payoutMultiplier) {
    throw new Error(`payoutMultiplier mismatch: events=${expectedMultiplier}, envelope=${envelope.payoutMultiplier}`);
  }

  const outcome: SpinPresentationOutcome = {
    id: `${envelope.roundId}:${String(envelope.simulationId)}`,
    base: { sequence: baseSequence, cascades: baseMeta },
    ...(freeSpinRounds.length > 0 ? { freeSpins: { id: `${envelope.roundId}:free-spins`, rounds: freeSpinRounds } } : {}),
    ...(chaosEvent ? { chaosEvent } : {}),
    ...(chaosCore ? { chaosCore } : {}),
    ...(chaosRunRounds.length > 0 ? { chaosRun: { id: `${envelope.roundId}:chaos-run`, rounds: chaosRunRounds } } : {}),
    totalWin: final.totalWin,
    finalChaosEnergy: final.finalChaosEnergy,
    finalBoard: final.finalBoard,
    replay: {
      roundId: envelope.roundId,
      simulationId: envelope.simulationId,
      mode: envelope.mode,
      payoutMultiplier: envelope.payoutMultiplier,
      capped: final.capped,
      eventContractVersion: start.contractVersion,
      ...(start.audit ? { audit: start.audit } : {})
    }
  };

  assertSpinPresentationOutcome(outcome);
  return outcome;
}
