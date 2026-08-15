export type AnimationTimings = {
  initialDrop: number;
  matchGlow: number;
  explosion: number;
  clear: number;
  gravity: number;
  refill: number;
  chainUpdate: number;
  betweenCascades: number;
};

/**
 * CHAOS REELS animation timings v2.
 *
 * Retuned after real-device QA. The normal profile is deliberately readable:
 * players must be able to follow drop -> match -> break -> gravity -> refill
 * without adding artificial suspense before an already-resolved outcome.
 */
export const DEFAULT_ANIMATION_TIMINGS: Readonly<AnimationTimings> = Object.freeze({
  initialDrop: 760,
  matchGlow: 300,
  explosion: 360,
  clear: 60,
  gravity: 430,
  refill: 520,
  chainUpdate: 220,
  betweenCascades: 170
});

export function resolveAnimationTimings(
  overrides: Partial<AnimationTimings> = {}
): AnimationTimings {
  return {
    ...DEFAULT_ANIMATION_TIMINGS,
    ...overrides
  };
}

export function scaledDuration(durationMs: number, motionScale: number): number {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    throw new Error('Animation duration must be a finite non-negative number');
  }
  if (!Number.isFinite(motionScale) || motionScale < 0) {
    throw new Error('motionScale must be a finite non-negative number');
  }
  return durationMs * motionScale;
}
