import { assertSpinPresentationOutcome, type SpinPresentationOutcome } from './presentation';

export type ReplayMetadata = {
  betID?: number;
  replayEvent?: string;
  roundEvent?: string;
  simulationId?: string | number;
  spinId?: string;
  seedRef?: string;
};

export type AdaptedRoundState = {
  outcome: SpinPresentationOutcome;
  replay: ReplayMetadata;
};

type PresentationEnvelopeV1 = {
  schema: 'chaos-reels.presentation.v1';
  presentation: SpinPresentationOutcome;
  replay?: {
    simulationId?: string | number;
    spinId?: string;
    seedRef?: string;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseReplay(value: unknown): PresentationEnvelopeV1['replay'] {
  if (value === undefined) return undefined;
  if (!isRecord(value)) throw new Error('Invalid CHAOS REELS replay metadata');

  const simulationId = value.simulationId;
  const spinId = value.spinId;
  const seedRef = value.seedRef;

  if (simulationId !== undefined && typeof simulationId !== 'string' && typeof simulationId !== 'number') {
    throw new Error('Invalid replay.simulationId');
  }
  if (spinId !== undefined && typeof spinId !== 'string') throw new Error('Invalid replay.spinId');
  if (seedRef !== undefined && typeof seedRef !== 'string') throw new Error('Invalid replay.seedRef');

  return { simulationId, spinId, seedRef };
}

function parsePresentationEnvelope(state: unknown): {
  outcome: SpinPresentationOutcome;
  embeddedReplay: PresentationEnvelopeV1['replay'];
} {
  if (!isRecord(state)) throw new Error('RGS round.state must be an object');
  if (state.schema !== 'chaos-reels.presentation.v1') {
    throw new Error(`Unsupported CHAOS REELS round.state schema: ${String(state.schema)}`);
  }

  const presentation = state.presentation as SpinPresentationOutcome;
  assertSpinPresentationOutcome(presentation);
  return { outcome: presentation, embeddedReplay: parseReplay(state.replay) };
}

function mergeEmbeddedReplay(
  base: ReplayMetadata,
  replay: PresentationEnvelopeV1['replay']
): ReplayMetadata {
  return {
    ...base,
    ...(replay?.simulationId !== undefined ? { simulationId: replay.simulationId } : {}),
    ...(replay?.spinId ? { spinId: replay.spinId } : {}),
    ...(replay?.seedRef ? { seedRef: replay.seedRef } : {})
  };
}

export function adaptRoundState(
  state: unknown,
  round: { betID: number; event?: string }
): AdaptedRoundState {
  const { outcome, embeddedReplay } = parsePresentationEnvelope(state);
  return {
    outcome,
    replay: mergeEmbeddedReplay(
      {
        betID: round.betID,
        ...(round.event ? { roundEvent: round.event } : {})
      },
      embeddedReplay
    )
  };
}

export function adaptPublicReplayState(state: unknown, event: string): AdaptedRoundState {
  const { outcome, embeddedReplay } = parsePresentationEnvelope(state);
  return {
    outcome,
    replay: mergeEmbeddedReplay({ replayEvent: event }, embeddedReplay)
  };
}
