import type { FeatureVfxProfile } from '../animation/featureVfx';
import type { WinPresentationProfile } from '../animation/winPresentation';
import type { PlaybackCascade } from '../outcome';
import type { AudioCue } from './types';

export function cuesForCascadeStart(cascade: PlaybackCascade): AudioCue[] {
  const cues: AudioCue[] = [{ id: 'match' }];

  for (const activation of cascade.multipliers ?? []) {
    cues.push({ id: 'multiplier', value: activation.value });
  }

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
