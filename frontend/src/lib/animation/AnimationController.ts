import { assertPlaybackSequence, type PlaybackSequence } from '../outcome';
import { resolveAnimationTimings } from './timings';
import type {
  AnimationControllerOptions,
  AnimationPhase,
  AnimationPhaseHandlers,
  AnimationStepContext
} from './types';

export class AnimationController {
  private phase: AnimationPhase = 'idle';

  constructor(private readonly handlers: AnimationPhaseHandlers) {}

  get currentPhase(): AnimationPhase {
    return this.phase;
  }

  async play(
    sequence: PlaybackSequence,
    options: AnimationControllerOptions = {}
  ): Promise<void> {
    assertPlaybackSequence(sequence);

    const motionScale = Math.max(0, options.motionScale ?? 1);
    const timings = resolveAnimationTimings(options.timings);
    const isCancelled = options.isCancelled ?? (() => false);

    const baseContext: AnimationStepContext = {
      sequence,
      motionScale,
      timings
    };

    const run = async (
      phase: AnimationPhase,
      handler: (context: AnimationStepContext) => Promise<void>,
      context: AnimationStepContext
    ) => {
      if (isCancelled()) return false;
      this.phase = phase;
      options.onPhase?.({
        phase,
        sequenceId: sequence.id,
        cascadeId: context.cascade?.id,
        cascadeIndex: context.cascadeIndex,
        chain: context.chain
      });
      await handler(context);
      return !isCancelled();
    };

    try {
      if (!(await run('drop', this.handlers.drop, baseContext))) return;
      options.hooks?.onDropComplete?.(sequence.initialBoard);

      for (const [cascadeIndex, cascade] of sequence.cascades.entries()) {
        if (isCancelled()) return;

        const context: AnimationStepContext = {
          ...baseContext,
          cascade,
          cascadeIndex,
          chain: cascadeIndex + 1
        };

        options.hooks?.onCascadeStart?.(cascade, cascadeIndex);

        if (!(await run('match', this.handlers.match, context))) return;
        options.hooks?.onHighlightComplete?.(cascade, cascadeIndex);

        if (!(await run('explode', this.handlers.explode, context))) return;
        if (!(await run('clear', this.handlers.clear, context))) return;
        options.hooks?.onRemovalComplete?.(cascade, cascadeIndex);

        if (!(await run('gravity', this.handlers.gravity, context))) return;
        options.hooks?.onGravityComplete?.(cascade, cascadeIndex);

        if (!(await run('refill', this.handlers.refill, context))) return;
        options.hooks?.onRefillComplete?.(cascade, cascadeIndex);
        if (!(await run('chain', this.handlers.chain, context))) return;

        if (timings.betweenCascades > 0) {
          await this.handlers.pause(timings.betweenCascades * motionScale, context);
        }
      }

      this.phase = 'complete';
      options.onPhase?.({ phase: 'complete', sequenceId: sequence.id });
    } finally {
      this.phase = 'idle';
    }
  }
}
