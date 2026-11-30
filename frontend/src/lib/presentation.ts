import { assertBoard, assertPlaybackSequence, type Board, type GravityDirection, type PlaybackSequence, type Position } from './outcome';
import type { ChaosEventVfxId } from './animation/featureVfx';

export const PRESENTATION_STATES = [
  'idle',
  'spin_requested',
  'board_drop',
  'match',
  'explosion',
  'cascade',
  'chain_update',
  'chaos_ready',
  'free_spins',
  'chaos_event',
  'chaos_core',
  'chaos_run',
  'settle'
] as const;

export type PresentationState = (typeof PRESENTATION_STATES)[number];

export type CascadePresentationMeta = {
  winAfter: number;
  chain: number;
  chaosEnergyAfter: number;
};

export type PresentationSegment = {
  sequence: PlaybackSequence;
  cascades: CascadePresentationMeta[];
};

export type FeaturePresentation = {
  id: string;
  label: string;
  sequence: PlaybackSequence;
  winAfter: number;
  chaosEnergyAfter: number;
};

export type ChaosRunRoundPresentation = FeaturePresentation & {
  round: number;
  level: number;
  livesAfter: number;
};

export type FreeSpinRoundPresentation = FeaturePresentation & {
  spin: number;
  spinsRemaining: number;
};

export type ChaosRunPresentation = {
  id: string;
  rounds: ChaosRunRoundPresentation[];
};

export type FreeSpinsPresentation = {
  id: string;
  rounds: FreeSpinRoundPresentation[];
};

export type OrderedFeatureStep = (
  | (FeaturePresentation & { kind: 'chaos_event'; eventId: ChaosEventVfxId; transformPositions?: Position[]; gravity?: GravityDirection })
  | (FeaturePresentation & { kind: 'chaos_core'; introOnly: boolean })
  | (ChaosRunRoundPresentation & { kind: 'chaos_run_round' })
  | (FreeSpinRoundPresentation & { kind: 'free_spins_round' })
) & { cascades: CascadePresentationMeta[] };

export type OrderedPresentationStep = OrderedFeatureStep | {
  kind: 'scatter_award';
  positions: Position[];
  freeSpins: number;
  winAfter: number;
};

export type ReplayAuditMetadata = {
  serverSeedHash?: string;
  clientSeed?: string;
  nonce?: number;
};

export type ReplayMetadata = {
  roundId: string;
  simulationId: string | number;
  mode: string;
  payoutMultiplier: number;
  capped: boolean;
  eventContractVersion: string;
  audit?: ReplayAuditMetadata;
};

export type SpinPresentationOutcome = {
  id: string;
  base: PresentationSegment;
  freeSpins?: FreeSpinsPresentation;
  chaosEvent?: FeaturePresentation;
  chaosCore?: FeaturePresentation;
  chaosRun?: ChaosRunPresentation;
  featureSteps?: OrderedPresentationStep[];
  totalWin: number;
  finalChaosEnergy: number;
  finalBoard: Board;
  replay?: ReplayMetadata;
};

function assertFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite non-negative number`);
  }
}

function assertEnergy(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`${label} must be between 0 and 100`);
  }
}

function assertFeature(feature: FeaturePresentation, label: string): void {
  assertPlaybackSequence(feature.sequence);
  assertFiniteNonNegative(feature.winAfter, `${label}.winAfter`);
  assertEnergy(feature.chaosEnergyAfter, `${label}.chaosEnergyAfter`);
}

function assertCascadeMeta(segment: PresentationSegment, label: string, previousWin: number): number {
  if (segment.cascades.length !== segment.sequence.cascades.length) {
    throw new Error(`${label} cascade metadata must match renderer cascade count`);
  }
  for (const [index, meta] of segment.cascades.entries()) {
    const cascadeLabel = `${label}.cascades[${index}]`;
    assertFiniteNonNegative(meta.winAfter, `${cascadeLabel}.winAfter`);
    if (meta.winAfter < previousWin) throw new Error(`${label} winAfter must be monotonic`);
    if (!Number.isInteger(meta.chain) || meta.chain < 1) {
      throw new Error(`${cascadeLabel}.chain must be a positive integer`);
    }
    assertEnergy(meta.chaosEnergyAfter, `${cascadeLabel}.chaosEnergyAfter`);
    previousWin = meta.winAfter;
  }
  return previousWin;
}

function assertReplayMetadata(replay: ReplayMetadata, label: string): void {
  if (!replay.roundId.trim()) throw new Error(`${label}.roundId is required`);
  if (!String(replay.simulationId).trim()) throw new Error(`${label}.simulationId is required`);
  if (!replay.mode.trim()) throw new Error(`${label}.mode is required`);
  if (!replay.eventContractVersion.trim()) throw new Error(`${label}.eventContractVersion is required`);
  assertFiniteNonNegative(replay.payoutMultiplier, `${label}.payoutMultiplier`);
  if (replay.audit?.nonce !== undefined && (!Number.isInteger(replay.audit.nonce) || replay.audit.nonce < 0)) {
    throw new Error(`${label}.audit.nonce must be a non-negative integer`);
  }
}

export function assertSpinPresentationOutcome(outcome: SpinPresentationOutcome): void {
  if (!outcome.id.trim()) throw new Error('Spin presentation outcome requires an id');
  if (outcome.featureSteps && (outcome.freeSpins || outcome.chaosEvent || outcome.chaosCore || outcome.chaosRun)) {
    throw new Error(`${outcome.id} contains both ordered and legacy feature playback`);
  }

  assertPlaybackSequence(outcome.base.sequence);
  let previousWin = assertCascadeMeta(outcome.base, `${outcome.id}.base`, 0);

  for (const [index, step] of (outcome.featureSteps ?? []).entries()) {
    const label = `${outcome.id}.featureSteps[${index}]`;
    if (step.kind !== 'scatter_award') {
      assertFeature(step, label);
      previousWin = assertCascadeMeta(step, label, previousWin);
      if (Math.abs(step.winAfter - previousWin) > 1e-8) {
        throw new Error(`${label}.winAfter must match the delivered cascade total`);
      }
    } else {
      assertFiniteNonNegative(step.winAfter, `${label}.winAfter`);
      if (step.winAfter < previousWin) throw new Error(`${label}.winAfter regressed`);
    }
    previousWin = step.winAfter;
  }

  if (outcome.freeSpins) {
    for (const [index, round] of outcome.freeSpins.rounds.entries()) {
      assertFeature(round, `${outcome.id}.freeSpins.rounds[${index}]`);
      if (!Number.isInteger(round.spin) || round.spin < 1) throw new Error('Free Spins spin must be positive');
      if (!Number.isInteger(round.spinsRemaining) || round.spinsRemaining < 0) {
        throw new Error('Free Spins spinsRemaining must be a non-negative integer');
      }
      if (round.winAfter < previousWin) throw new Error(`${outcome.id}.freeSpins win regressed`);
      previousWin = round.winAfter;
    }
  }

  if (outcome.chaosEvent) {
    assertFeature(outcome.chaosEvent, `${outcome.id}.chaosEvent`);
    if (outcome.chaosEvent.winAfter < previousWin) throw new Error(`${outcome.id}.chaosEvent win regressed`);
    previousWin = outcome.chaosEvent.winAfter;
  }

  if (outcome.chaosCore) {
    assertFeature(outcome.chaosCore, `${outcome.id}.chaosCore`);
    if (outcome.chaosCore.winAfter < previousWin) throw new Error(`${outcome.id}.chaosCore win regressed`);
    previousWin = outcome.chaosCore.winAfter;
  }

  if (outcome.chaosRun) {
    for (const [index, round] of outcome.chaosRun.rounds.entries()) {
      assertFeature(round, `${outcome.id}.chaosRun.rounds[${index}]`);
      if (!Number.isInteger(round.round) || round.round < 1) throw new Error('CHAOS RUN round must be positive');
      if (!Number.isInteger(round.level) || round.level < 0) throw new Error('CHAOS RUN level must be non-negative');
      if (!Number.isInteger(round.livesAfter) || round.livesAfter < 0 || round.livesAfter > 3) {
        throw new Error('CHAOS RUN livesAfter must be between 0 and 3');
      }
      if (round.winAfter < previousWin) throw new Error(`${outcome.id}.chaosRun win regressed`);
      previousWin = round.winAfter;
    }
  }

  assertFiniteNonNegative(outcome.totalWin, `${outcome.id}.totalWin`);
  assertEnergy(outcome.finalChaosEnergy, `${outcome.id}.finalChaosEnergy`);
  assertBoard(outcome.finalBoard, `${outcome.id}.finalBoard`);
  if (outcome.replay) assertReplayMetadata(outcome.replay, `${outcome.id}.replay`);

  if (Math.abs(previousWin - outcome.totalWin) > 1e-9) {
    throw new Error(`${outcome.id}.totalWin must equal the final cumulative presentation win`);
  }
}
