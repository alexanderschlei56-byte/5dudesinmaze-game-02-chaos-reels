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
 * Presentation stays fast and outcome-driven, but the rhythm now gives each
 * cascade a short readable impact: punch -> burst -> gravity -> refill.
 * The renderer only visualizes an already-resolved deterministic server outcome.
 */
export const DEFAULT_ANIMATION_TIMINGS: Readonly<AnimationTimings> = Object.freeze({
  initialDrop: 420,
  matchGlow: 220,
  explosion: 280,
  clear: 0,
  gravity: 310,
  refill: 360,
  chainUpdate: 180,
  betweenCascades: 110
});

export const REDUCED_MOTION_TIMINGS: Readonly<AnimationTimings> = Object.freeze({
  initialDrop: 100,
  matchGlow: 120,
  explosion: 125,
  clear: 0,
  gravity: 55,
  refill: 100,
  chainUpdate: 70,
  betweenCascades: 55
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
