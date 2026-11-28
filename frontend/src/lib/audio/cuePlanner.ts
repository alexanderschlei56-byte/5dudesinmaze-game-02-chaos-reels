import type { FeatureVfxProfile } from '../animation/featureVfx';
import type { WinPresentationProfile } from '../animation/winPresentation';
import type { Board, PlaybackCascade } from '../outcome';
import type { PresentationState } from '../presentation';
import type { AudioCue } from './types';

export function cuesForCascadeStart(cascade: PlaybackCascade): AudioCue[] {
  if (cascade.removedCells.length === 0) return [];
  const cues: AudioCue[] = [{ id: 'match' }];

  for (const activation of cascade.multipliers ?? []) {
    cues.push({ id: 'multiplier', value: activation.value });
  }

  return cues;
}

export function cuesForCascadeImpact(cascade: PlaybackCascade): AudioCue[] {
  if (cascade.removedCells.length === 0) return [];
  const variant = cascade.removedCells.length >= 15 ? 'large' : cascade.removedCells.length >= 8 ? 'medium' : 'small';
  const cues: AudioCue[] = [{ id: 'impact', variant }];
  const hasSpecialBlast = cascade.removedCells.some(
    (position) => cascade.boardBefore[position.row]?.[position.col] === 'bomb'
  );
  if (hasSpecialBlast) cues.push({ id: 'special_blast' });
  return cues;
}

export function cuesForSymbolLand(board: Board, survivors?: Board): AudioCue[] {
  const count = (source: Board, symbol: 'wild' | 'scatter') => source.reduce(
    (total, row) => total + row.filter((cell) => cell === symbol).length,
    0
  );
  const cues: AudioCue[] = [{ id: survivors ? 'cascade_land' : 'symbol_land' }];
  if (count(board, 'wild') > (survivors ? count(survivors, 'wild') : 0)) cues.push({ id: 'wild_land' });
  if (count(board, 'scatter') > (survivors ? count(survivors, 'scatter') : 0)) cues.push({ id: 'scatter_land' });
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
  if (profile.kind === 'free_spins') return { id: 'free_spins', intensity: profile.intensity };
  return { id: 'chaos_event', variant: profile.kind, intensity: profile.intensity };
}

export function cueForWin(profile: WinPresentationProfile, totalWin: number): AudioCue | null {
  if (totalWin <= 0) return null;
  const variant = profile.tier === 'none' ? (totalWin < 1 ? 'small' : 'normal') : profile.tier;
  return { id: 'win', variant, value: totalWin };
}

export function resolveMusicIntensity(state: PresentationState, chain: number, chaosEnergy: number): number {
  if (state === 'idle' || state === 'settle') return 0;
  const chainLayer = Math.min(Math.max(chain, 0), 7) / 7 * 0.32;
  const chaosLayer = Math.min(Math.max(chaosEnergy, 0), 100) / 100 * 0.48;
  const featureLayer = state === 'chaos_run' || state === 'free_spins'
    ? 0.34
    : state === 'chaos_core'
      ? 0.30
      : state === 'chaos_event' || state === 'chaos_ready'
        ? 0.24
        : 0;
  return Math.min(1, chainLayer + chaosLayer + featureLayer);
}
