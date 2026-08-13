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
 * CHAOS REELS animation timings v1.
 *
 * These values intentionally keep outcome presentation fast. They do not add
 * artificial result delays; the renderer only visualizes an already-resolved
 * deterministic server outcome.
 */
export const DEFAULT_ANIMATION_TIMINGS: Readonly<AnimationTimings> = Object.freeze({
  initialDrop: 320,
  matchGlow: 160,
  explosion: 220,
  clear: 0,
  gravity: 240,
  refill: 260,
  chainUpdate: 120,
  betweenCascades: 90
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
