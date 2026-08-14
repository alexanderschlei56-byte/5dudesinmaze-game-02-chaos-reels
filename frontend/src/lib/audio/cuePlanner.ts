import type { FeatureVfxProfile } from '../animation/featureVfx';
import type { WinPresentationProfile } from '../animation/winPresentation';
import type { PlaybackCascade } from '../outcome';
import type { PresentationState } from '../presentation';
import type { AudioCue } from './types';

export function cuesForCascadeStart(cascade: PlaybackCascade): AudioCue[] {
  const cues: AudioCue[] = [{ id: 'match' }];

  for (const activation of cascade.multipliers ?? []) {
    cues.push({ id: 'multiplier', value: activation.value });
  }

  return cues;
}

export function cuesForCascadeImpact(cascade: PlaybackCascade): AudioCue[] {
  const cues: AudioCue[] = [{ id: 'impact' }];
  const hasSpecialBlast = cascade.removedCells.some(
    (position) => cascade.boardBefore[position.row]?.[position.col] === 'bomb'
  );
  if (hasSpecialBlast) cues.push({ id: 'special_blast' });
  return cues;
}

export function cuesForChainUpdate(
  chain: number,
  previousChaosEnergy: number,
  chaosEnergyAfter: number
): AudioCue[] {
  const cues: AudioCue[] = [
    { id: 'refill' },
    { id: 'chain', value: chain }
  ];

  if (chaosEnergyAfter > previousChaosEnergy && chaosEnergyAfter < 100) {
    cues.push({ id: 'chaos_meter', intensity: chaosEnergyAfter / 100 });
  }

  return cues;
}

export function cueForFeature(profile: FeatureVfxProfile): AudioCue {
  if (profile.kind === 'chaos_core') return { id: 'chaos_core', intensity: profile.intensity };
  if (profile.kind === 'chaos_run') return { id: 'chaos_run', intensity: profile.intensity };
  return { id: 'chaos_event', variant: profile.kind, intensity: profile.intensity };
}

export function cueForWin(profile: WinPresentationProfile, totalWin: number): AudioCue | null {
  if (profile.tier === 'none') return null;
  return { id: 'win', variant: profile.tier, value: totalWin };
}

export function resolveMusicIntensity(state: PresentationState, chain: number, chaosEnergy: number): number {
  const chainLayer = Math.min(Math.max(chain, 0), 7) / 7 * 0.32;
  const chaosLayer = Math.min(Math.max(chaosEnergy, 0), 100) / 100 * 0.48;
  const featureLayer = state === 'chaos_run'
    ? 0.34
    : state === 'chaos_core'
      ? 0.30
      : state === 'chaos_event' || state === 'chaos_ready'
        ? 0.24
        : 0;
  return Math.min(1, chainLayer + chaosLayer + featureLayer);
}
