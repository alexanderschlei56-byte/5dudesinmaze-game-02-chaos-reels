export type AudioCueId =
  | 'drop'
  | 'match'
  | 'impact'
  | 'refill'
  | 'chain'
  | 'multiplier'
  | 'special_blast'
  | 'chaos_meter'
  | 'chaos_ready'
  | 'chaos_event'
  | 'chaos_core'
  | 'chaos_run'
  | 'win';

export type AudioCue = {
  id: AudioCueId;
  value?: number;
  variant?: string;
  intensity?: number;
};

export type SynthWave = 'sine' | 'triangle' | 'square' | 'sawtooth';

export type SynthVoice = {
  wave: SynthWave;
  startHz: number;
  endHz: number;
  gain: number;
  delayMs?: number;
};

export type SynthProfile = {
  durationMs: number;
  masterGain: number;
  voices: SynthVoice[];
};
