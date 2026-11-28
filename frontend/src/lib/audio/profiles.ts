import type { AudioCue, SynthProfile, SynthVoice } from './types';

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const voice = (wave: SynthVoice['wave'], startHz: number, endHz: number, gain: number, delayMs = 0): SynthVoice => ({ wave, startHz, endHz, gain, delayMs });
const profile = (durationMs: number, masterGain: number, voices: SynthVoice[]): SynthProfile => ({ durationMs, masterGain, voices });

export function resolveSynthProfile(cue: AudioCue): SynthProfile {
  if (cue.id === 'ui_hover') return profile(48, .03, [voice('sine', 580, 540, .5)]);
  if (cue.id === 'ui_click') return profile(68, .07, [voice('triangle', 610, 340, .6)]);
  if (cue.id === 'menu_open') return profile(128, .08, [voice('sine', 285, 510, .6), voice('triangle', 360, 540, .3, 25)]);
  if (cue.id === 'menu_close') return profile(105, .08, [voice('sine', 480, 280, .64), voice('triangle', 290, 120, .3, 28)]);
  if (cue.id === 'bet_change') return profile(75, .07, [voice('triangle', 480, (cue.value ?? 1) > 0 ? 640 : 360, .64)]);
  if (cue.id === 'spin_press') return profile(125, .10, [voice('triangle', 180, 94, .75), voice('sine', 390, 580, .3, 22)]);
  if (cue.id === 'drop') return profile(150, .11, [voice('sine', 360, 150, .75), voice('triangle', 180, 110, .35, 20)]);
  if (cue.id === 'symbol_land') return profile(88, .075, [voice('triangle', 140, 74, .55), voice('sine', 430, 280, .3, 8)]);
  if (cue.id === 'match') return profile(130, .10, [voice('sine', 520, 760, .7), voice('triangle', 780, 980, .3, 22)]);
  if (cue.id === 'impact') {
    const rank = cue.variant === 'large' ? 2 : cue.variant === 'medium' ? 1 : 0;
    return profile(145 + rank * 35, .105 + rank * .015, [
      voice('sawtooth', 210 - rank * 28, 70 - rank * 9, .47),
      voice('triangle', 125 - rank * 16, 54 - rank * 7, .53, 10)
    ]);
  }
  if (cue.id === 'cascade_drop') return profile(112, .07, [voice('triangle', 220, 120, .54)]);
  if (cue.id === 'refill') return profile(120, .08, [voice('sine', 240, 430, .7)]);
  if (cue.id === 'cascade_land') return profile(72, .07, [voice('triangle', 195, 87, .56)]);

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
    if (intensity >= 0.75) return profile(160, .075, [voice('triangle', 360, 660, .45), voice('sine', 490, 590, .4, 56)]);
    return profile(80, .06, [voice('sine', 540 + intensity * 240, 610 + intensity * 300, .65)]);
  }

  if (cue.id === 'chaos_ready') return profile(260, .12, [voice('triangle', 330, 660, .6), voice('sine', 660, 990, .45, 55)]);

  if (cue.id === 'chaos_event') {
    const variant = cue.variant ?? 'chaos';
    const offset = [...variant].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 140;
    return profile(240, .11, [voice('sawtooth', 210 + offset, 420 + offset, .36), voice('sine', 480 + offset, 720 + offset, .42, 28)]);
  }

  if (cue.id === 'chaos_core') return profile(360, .13, [voice('sine', 150, 300, .55), voice('triangle', 450, 900, .45, 48), voice('sine', 900, 1200, .2, 90)]);

  if (cue.id === 'free_spins') return profile(235, .11, [voice('triangle', 440, 548, .56), voice('sine', 660, 740, .42, 45), voice('sine', 880, 980, .36, 94)]);
  if (cue.id === 'wild_land') return profile(185, .075, [voice('triangle', 160, 520, .53), voice('sine', 800, 410, .4, 38)]);
  if (cue.id === 'scatter_land') return profile(153, .075, [voice('square', 225, 390, .3), voice('sine', 586, 740, .51, 32)]);
  if (cue.id === 'bonus_trigger') return profile(320, .13, [voice('triangle', 100, 390, .65), voice('sine', 389, 784, .48, 80), voice('sine', 590, 1047, .39, 144)]);
  if (cue.id === 'feature_end') return profile(190, .08, [voice('triangle', 440, 275, .54), voice('sine', 330, 175, .32, 57)]);
  if (cue.id === 'round_complete') return profile(64, .04, [voice('sine', 192, 124, .49)]);
  if (cue.id === 'win_counter_tick') {
    const pitch = 580 + 270 * clamp01(cue.intensity ?? 0);
    return profile(38, .039, [voice('triangle', pitch, pitch * .94, .50)]);
  }

  if (cue.id === 'chaos_run') {
    const intensity = clamp01(cue.intensity ?? .5);
    const base = 260 + intensity * 220;
    return profile(210, .10 + intensity * .04, [voice('triangle', base, base * 1.28, .6), voice('sine', base * 1.6, base * 1.9, .35, 35)]);
  }

  if (cue.variant === 'small') return profile(120, .08, [voice('sine', 480, 670, .65)]);
  if (cue.variant === 'normal') return profile(175, .09, [voice('triangle', 392, 520, .54), voice('sine', 590, 785, .3, 44)]);
  if (cue.variant === 'max') {
    return profile(495, .16, [
      voice('triangle', 65, 52, .7),
      voice('sine', 131, 196, .38, 25),
      voice('triangle', 262, 392, .45, 100),
      voice('sine', 393, 784, .39, 175),
      voice('sine', 785, 1047, .35, 255)
    ]);
  }

  const tierRank: Record<string, number> = { big: 1, super: 2, mega: 2, insane: 3, epic: 4, chaos: 4, jackpot: 5 };
  const step = tierRank[cue.variant ?? 'none'] ?? 0;
  const root = 420 + step * 55;
  return profile(220 + step * 32, .10 + step * .008, [voice('triangle', root, root * 1.25, .55), voice('sine', root * 1.5, root * 2, .38, 45)]);
}
