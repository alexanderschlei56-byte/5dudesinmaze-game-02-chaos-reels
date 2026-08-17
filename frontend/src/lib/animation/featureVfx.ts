export const CHAOS_EVENT_VFX_IDS = ['nuke', 'mutation', 'gravity_flip', 'chaos_swap', 'chain_reactor', 'overcharge'] as const;

export type ChaosEventVfxId = (typeof CHAOS_EVENT_VFX_IDS)[number];
export type FeatureVfxKind = ChaosEventVfxId | 'chaos_core' | 'chaos_run' | 'free_spins';
export type FeatureVfxMotion = 'radial' | 'morph' | 'vertical' | 'swap' | 'rings' | 'electric' | 'vortex' | 'level';
export type FeatureVfxDirection = 'up' | 'down';

export type FeatureVfxProfile = {
  kind: FeatureVfxKind;
  label: string;
  motion: FeatureVfxMotion;
  primary: string;
  secondary: string;
  intensity: number;
  pulseScale: number;
  durationMs: number;
  focusX?: number;
  focusY?: number;
  direction?: FeatureVfxDirection;
  affectedCells?: number;
};

const CHAOS_EVENT_PROFILES: Record<ChaosEventVfxId, FeatureVfxProfile> = {
  nuke: { kind: 'nuke', label: 'NUKE', motion: 'radial', primary: '#ff9b42', secondary: '#fff0c7', intensity: 0.86, pulseScale: 1.14, durationMs: 320 },
  mutation: { kind: 'mutation', label: 'MUTATION', motion: 'morph', primary: '#63ff77', secondary: '#b8ff5a', intensity: 0.72, pulseScale: 1.08, durationMs: 300 },
  gravity_flip: { kind: 'gravity_flip', label: 'GRAVITY FLIP', motion: 'vertical', primary: '#6ec8ff', secondary: '#8d71ff', intensity: 0.78, pulseScale: 1.10, durationMs: 300 },
  chaos_swap: { kind: 'chaos_swap', label: 'CHAOS SWAP', motion: 'swap', primary: '#ff58dd', secondary: '#8b5cff', intensity: 0.76, pulseScale: 1.09, durationMs: 280 },
  chain_reactor: { kind: 'chain_reactor', label: 'CHAIN REACTOR', motion: 'rings', primary: '#9b6cff', secondary: '#ffb45c', intensity: 0.84, pulseScale: 1.13, durationMs: 320 },
  overcharge: { kind: 'overcharge', label: 'OVERCHARGE', motion: 'electric', primary: '#58d8ff', secondary: '#c35cff', intensity: 0.90, pulseScale: 1.15, durationMs: 300 }
};

export function resolveChaosEventVfx(id: string): FeatureVfxProfile {
  if (!CHAOS_EVENT_VFX_IDS.includes(id as ChaosEventVfxId)) throw new Error(`Unsupported CHAOS event VFX id: ${id}`);
  return { ...CHAOS_EVENT_PROFILES[id as ChaosEventVfxId] };
}

export function resolveChaosCoreVfx(): FeatureVfxProfile {
  return { kind: 'chaos_core', label: 'CHAOS CORE', motion: 'vortex', primary: '#b45cff', secondary: '#ffd36a', intensity: 1, pulseScale: 1.18, durationMs: 420 };
}

export function resolveChaosRunVfx(level: number, livesAfter: number): FeatureVfxProfile {
  if (!Number.isInteger(level) || level < 0) throw new Error('CHAOS RUN level must be a non-negative integer');
  if (!Number.isInteger(livesAfter) || livesAfter < 0 || livesAfter > 3) throw new Error('CHAOS RUN livesAfter must be between 0 and 3');
  const escalation = Math.min(1, level / 5);
  return {
    kind: 'chaos_run',
    label: `CHAOS RUN · L${level} · ${livesAfter} LIFE${livesAfter === 1 ? '' : 'S'}`,
    motion: 'level',
    primary: '#8f5cff',
    secondary: '#ff5bd7',
    intensity: 0.58 + escalation * 0.42,
    pulseScale: 1.06 + escalation * 0.10,
    durationMs: 260 + Math.round(escalation * 80)
  };
}

export function resolveFreeSpinsVfx(spin: number, spinsRemaining: number): FeatureVfxProfile {
  if (!Number.isInteger(spin) || spin < 1) throw new Error('Free Spins spin must be a positive integer');
  if (!Number.isInteger(spinsRemaining) || spinsRemaining < 0) {
    throw new Error('Free Spins spinsRemaining must be a non-negative integer');
  }
  return {
    kind: 'free_spins',
    label: `FREE SPINS · ${spin}`,
    motion: 'vortex',
    primary: '#7cff3b',
    secondary: '#d7ff5a',
    intensity: 0.82,
    pulseScale: 1.12,
    durationMs: 320
  };
}
