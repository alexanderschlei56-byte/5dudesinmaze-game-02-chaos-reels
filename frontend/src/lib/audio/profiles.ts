import type { AudioCue, SynthProfile, SynthVoice } from './types';

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const voice = (wave: SynthVoice['wave'], startHz: number, endHz: number, gain: number, delayMs = 0): SynthVoice => ({ wave, startHz, endHz, gain, delayMs });
const profile = (durationMs: number, masterGain: number, voices: SynthVoice[]): SynthProfile => ({ durationMs, masterGain, voices });

export function resolveSynthProfile(cue: AudioCue): SynthProfile {
  if (cue.id === 'drop') return profile(150, .11, [voice('sine', 360, 150, .75), voice('triangle', 180, 110, .35, 20)]);
  if (cue.id === 'match') return profile(130, .10, [voice('sine', 520, 760, .7), voice('triangle', 780, 980, .3, 22)]);
  if (cue.id === 'impact') return profile(190, .13, [voice('sawtooth', 170, 55, .5), voice('triangle', 95, 48, .48, 12)]);
  if (cue.id === 'refill') return profile(120, .08, [voice('sine', 240, 430, .7)]);

  if (cue.id === 'chain') {
    const chain = Math.max(1, Math.min(7, Math.floor(cue.value ?? 1)));
    const base = 300 + chain * 65;
    return profile(150, .10 + chain * .008, [voice('triangle', base, base * 1.16, .8), voice('sine', base * 1.5, base * 1.62, .3, 18)]);
  }

  if (cue.id === 'multiplier') {
    const value = Math.max(2, cue.value ?? 2);
    const lift = Math.min(2.2, 1 + Math.log2(value) * .22);
    return profile(190, .12, [voice('square', 350 * lift, 530 * lift, .38), voice('sine', 700 * lift, 920 * lift, .55, 24)]);
  }

  if (cue.id === 'special_blast') return profile(210, .14, [voice('square', 120, 52, .38), voice('sawtooth', 90, 42, .44, 8)]);

  if (cue.id === 'chaos_meter') {
    const intensity = clamp01(cue.intensity ?? .5);
    return profile(80, .06, [voice('sine', 540 + intensity * 240, 610 + intensity * 300, .65)]);
  }

  if (cue.id === 'chaos_ready') return profile(260, .12, [voice('triangle', 330, 660, .6), voice('sine', 660, 990, .45, 55)]);

  if (cue.id === 'chaos_event') {
    const variant = cue.variant ?? 'chaos';
    const offset = [...variant].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 140;
    return profile(240, .11, [voice('sawtooth', 210 + offset, 420 + offset, .36), voice('sine', 480 + offset, 720 + offset, .42, 28)]);
  }

  if (cue.id === 'chaos_core') return profile(360, .13, [voice('sine', 150, 300, .55), voice('triangle', 450, 900, .45, 48), voice('sine', 900, 1200, .2, 90)]);

  if (cue.id === 'chaos_run') {
    const intensity = clamp01(cue.intensity ?? .5);
    const base = 260 + intensity * 220;
    return profile(210, .10 + intensity * .04, [voice('triangle', base, base * 1.28, .6), voice('sine', base * 1.6, base * 1.9, .35, 35)]);
  }

  const tierRank: Record<string, number> = { none: 0, big: 1, mega: 2, insane: 3, chaos: 4, jackpot: 5 };
  const step = tierRank[cue.variant ?? 'none'] ?? 0;
  const root = 420 + step * 55;
  return profile(220 + step * 32, .10 + step * .008, [voice('triangle', root, root * 1.25, .55), voice('sine', root * 1.5, root * 2, .38, 45)]);
}

export function resolveMusicIntensity(chain: number, chaosEnergy: number, featureActive: boolean, chaosRun: boolean): number {
  const chainLayer = Math.min(1, Math.max(0, chain) / 7) * .38;
  const chaosLayer = clamp01(chaosEnergy / 100) * .32;
  const featureLayer = chaosRun ? .22 : featureActive ? .16 : 0;
  return clamp01(.08 + chainLayer + chaosLayer + featureLayer);
}
