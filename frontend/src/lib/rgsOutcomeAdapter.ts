import type { SpinPresentationOutcome } from './presentation';
import {
  parseStakeRoundToPresentation,
  type StakeRoundEnvelope
} from './stakeEvents';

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

function parseEventContract(state: unknown): {
  envelope: StakeRoundEnvelope;
  outcome: SpinPresentationOutcome;
} {
  const envelope = state as StakeRoundEnvelope;
  const outcome = parseStakeRoundToPresentation(envelope);
  return { envelope, outcome };
}

function replayFromEnvelope(envelope: StakeRoundEnvelope): ReplayMetadata {
  return {
    spinId: envelope.roundId,
    simulationId: envelope.simulationId
  };
}

export function adaptRoundState(
  state: unknown,
  round: { betID: number; event?: string }
): AdaptedRoundState {
  const { envelope, outcome } = parseEventContract(state);
  return {
    outcome,
    replay: {
      betID: round.betID,
      ...(round.event ? { roundEvent: round.event } : {}),
      ...replayFromEnvelope(envelope)
    }
  };
}

export function adaptPublicReplayState(state: unknown, event: string): AdaptedRoundState {
  const { envelope, outcome } = parseEventContract(state);
  return {
    outcome,
    replay: {
      replayEvent: event,
      ...replayFromEnvelope(envelope)
    }
  };
}
