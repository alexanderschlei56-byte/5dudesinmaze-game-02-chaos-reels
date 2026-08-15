import { resolveSynthProfile } from './profiles';
import type { AudioCue } from './types';

type AudioContextConstructor = new () => AudioContext;
type WebKitAudioWindow = Window & typeof globalThis & {
  webkitAudioContext?: AudioContextConstructor;
};

function resolveAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = window.AudioContext ?? (window as WebKitAudioWindow).webkitAudioContext;
  return candidate ?? null;
}

export class AudioDirector {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicOscillators: OscillatorNode[] = [];
  private muted = false;
  private targetMusicIntensity = 0;

  get isUnlocked(): boolean {
    return Boolean(this.context && this.context.state !== 'closed');
  }

  get isRunning(): boolean {
    return this.context?.state === 'running';
  }

  async unlock(): Promise<boolean> {
    const AudioContextClass = resolveAudioContextConstructor();
    if (!AudioContextClass) return false;

    if (!this.context) {
      const context = new AudioContextClass();
      const master = context.createGain();
      master.gain.value = this.muted ? 0 : 1;
      master.connect(context.destination);

      const musicGain = context.createGain();
      musicGain.gain.value = 0;
      musicGain.connect(master);

      this.context = context;
      this.master = master;
      this.musicGain = musicGain;
      this.startMusicBed();
    }

    if (this.context.state === 'suspended') {
      try {
        await this.context.resume();
      } catch (error) {
        console.warn('Unable to resume CHAOS REELS WebAudio context', error);
      }
    }

    this.applyMute();
    this.applyMusicIntensity();
    return this.context.state === 'running';
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMute();
  }

  setMusicIntensity(intensity: number): void {
    this.targetMusicIntensity = Math.max(0, Math.min(1, intensity));
    this.applyMusicIntensity();
  }

  play(cues: readonly AudioCue[]): void {
    if (!this.context || !this.master || this.context.state !== 'running' || this.muted) return;
    for (const cue of cues) this.playCue(cue);
  }

  playConfirmation(): void {
    this.play([{ id: 'match' }]);
  }

  dispose(): void {
    for (const oscillator of this.musicOscillators) {
      try { oscillator.stop(); } catch { /* already stopped */ }
    }
    this.musicOscillators = [];
    const context = this.context;
    this.context = null;
    this.master = null;
    this.musicGain = null;
    if (context && context.state !== 'closed') void context.close();
  }

  private applyMute(): void {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.015);
  }

  private applyMusicIntensity(): void {
    if (!this.context || !this.musicGain) return;
    const now = this.context.currentTime;
    const gain = this.targetMusicIntensity * 0.045;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(gain, now, 0.08);
  }

  private startMusicBed(): void {
    if (!this.context || !this.musicGain || this.musicOscillators.length > 0) return;

    for (const [frequency, type] of [[55, 'sine'], [82.5, 'triangle']] as const) {
      const oscillator = this.context.createOscillator();
      const voiceGain = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      voiceGain.gain.value = type === 'sine' ? 0.7 : 0.3;
      oscillator.connect(voiceGain);
      voiceGain.connect(this.musicGain);
      oscillator.start();
      this.musicOscillators.push(oscillator);
    }
  }

  private playCue(cue: AudioCue): void {
    if (!this.context || !this.master) return;
    const context = this.context;
    const profile = resolveSynthProfile(cue);
    const bus = context.createGain();
    bus.gain.value = Math.min(0.22, profile.masterGain * 1.35);
    bus.connect(this.master);

    const endAt = context.currentTime + profile.durationMs / 1000 + 0.12;

    for (const voice of profile.voices) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + (voice.delayMs ?? 0) / 1000;
      const end = start + profile.durationMs / 1000;
      const attackEnd = Math.min(end, start + 0.012);

      oscillator.type = voice.wave;
      oscillator.frequency.setValueAtTime(Math.max(1, voice.startHz), start);
      oscillator.frequency.linearRampToValueAtTime(Math.max(1, voice.endHz), end);

      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(voice.gain, attackEnd);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      oscillator.connect(gain);
      gain.connect(bus);
      oscillator.start(start);
      oscillator.stop(end + 0.02);
    }

    window.setTimeout(() => bus.disconnect(), Math.ceil((endAt - context.currentTime) * 1000));
  }
}
