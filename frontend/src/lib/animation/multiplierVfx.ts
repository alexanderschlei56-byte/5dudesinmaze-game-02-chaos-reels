import { positionKey, type PlaybackCascade } from '../outcome';

export type MultiplierVfxProfile = {
  values: number[];
  combined: number;
  label: string | null;
  pulseScale: number;
  positions: Set<string>;
};

export function getMultiplierVfxProfile(cascade: PlaybackCascade): MultiplierVfxProfile {
  const activations = cascade.multipliers ?? [];
  const values = activations.map((activation) => activation.value);
  const combined = values.reduce((product, value) => product * value, 1);
  const maxValue = values.length > 0 ? Math.max(...values) : 1;
  const intensity = Math.min(1, Math.log2(maxValue) / Math.log2(25));

  let label: string | null = null;
  if (values.length === 1) {
    label = `MULTIPLIER · ${values[0]}×`;
  } else if (values.length > 1) {
    label = `MULTIPLIERS · ${values.join('× · ')}× = ${combined}×`;
  }

  return {
    values,
    combined,
    label,
    pulseScale: 1.16 + intensity * 0.14,
    positions: new Set(activations.map((activation) => positionKey(activation.position)))
  };
}

export function formatCascadeFeedback(cascade: PlaybackCascade, chainLabel: string): string {
  const multiplier = getMultiplierVfxProfile(cascade);
  return multiplier.label ? `${multiplier.label} · ${chainLabel}` : chainLabel;
}
