export type AudioCueId =
  | 'ui_hover'
  | 'ui_click'
  | 'menu_open'
  | 'menu_close'
  | 'bet_change'
  | 'spin_press'
  | 'drop'
  | 'symbol_land'
  | 'match'
  | 'impact'
  | 'cascade_drop'
  | 'refill'
  | 'cascade_land'
  | 'chain'
  | 'multiplier'
  | 'special_blast'
  | 'chaos_meter'
  | 'chaos_ready'
  | 'chaos_event'
  | 'chaos_core'
  | 'chaos_run'
  | 'free_spins'
  | 'wild_land'
  | 'scatter_land'
  | 'bonus_trigger'
  | 'feature_end'
  | 'round_complete'
  | 'win_counter_tick'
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
