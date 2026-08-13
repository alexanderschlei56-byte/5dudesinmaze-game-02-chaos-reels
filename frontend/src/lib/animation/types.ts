import type {
  PlaybackCascade,
  PlaybackPhaseHooks,
  PlaybackSequence
} from '../outcome';
import type { AnimationTimings } from './timings';

export type AnimationPhase =
  | 'idle'
  | 'drop'
  | 'match'
  | 'explode'
  | 'clear'
  | 'gravity'
  | 'refill'
  | 'chain'
  | 'complete';

export type AnimationPhaseEvent = {
  phase: AnimationPhase;
  sequenceId: string;
  cascadeId?: string;
  cascadeIndex?: number;
  chain?: number;
};

export type AnimationStepContext = {
  sequence: PlaybackSequence;
  cascade?: PlaybackCascade;
  cascadeIndex?: number;
  chain?: number;
  motionScale: number;
  timings: AnimationTimings;
};

export type AnimationPhaseHandlers = {
  drop: (context: AnimationStepContext) => Promise<void>;
  match: (context: AnimationStepContext) => Promise<void>;
  explode: (context: AnimationStepContext) => Promise<void>;
  clear: (context: AnimationStepContext) => Promise<void>;
  gravity: (context: AnimationStepContext) => Promise<void>;
  refill: (context: AnimationStepContext) => Promise<void>;
  chain: (context: AnimationStepContext) => Promise<void>;
  pause: (durationMs: number, context: AnimationStepContext) => Promise<void>;
};

export type AnimationControllerOptions = {
  motionScale?: number;
  timings?: Partial<AnimationTimings>;
  hooks?: PlaybackPhaseHooks;
  isCancelled?: () => boolean;
  onPhase?: (event: AnimationPhaseEvent) => void;
};
