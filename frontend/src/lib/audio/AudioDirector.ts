import { buildMusicLayer } from './music';
import { resolveSynthProfile } from './profiles';
import { DEFAULT_AUDIO_SETTINGS, type AudioSettings } from './settings';
import type { AudioCue } from './types';

const MAX_ACTIVE_VOICES = 18;
const LAYERS = ['base', 'chaos', 'bonus'] as const;
type MusicTrack = { source: AudioBufferSourceNode; gain: GainNode };

export class AudioDirector {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTracks = new Map<(typeof LAYERS)[number], MusicTrack>();
  private voices = new Map<OscillatorNode, () => void>();
  private fadeTargets = new WeakMap<AudioParam, number>();
  private settings = DEFAULT_AUDIO_SETTINGS;
  private targetMusicIntensity = 0;
  private bonusMusic = false;
  private pageVisible = true;
  private pendingUnlock: Promise<void> | null = null;

  get isUnlocked(): boolean {
    return this.context?.state === 'running';
  }

  unlock(): Promise<void> {
    if (this.pendingUnlock) return this.pendingUnlock;
    if (this.isUnlocked) return Promise.resolve();
    this.pendingUnlock = this.resumeContext().finally(() => { this.pendingUnlock = null; });
    return this.pendingUnlock;
  }

  setSettings(settings: Readonly<AudioSettings>): void {
    this.settings = settings;
    this.applyMix();
  }

  setMusicState(intensity: number, bonus: boolean): void {
    this.targetMusicIntensity = Math.max(0, Math.min(1, intensity));
    this.bonusMusic = bonus;
    this.applyMusicIntensity();
  }

  setPageVisible(visible: boolean): void {
    this.pageVisible = visible;
    this.applyMix();
  }

  play(cues: readonly AudioCue[]): void {
    if (!this.isUnlocked || !this.pageVisible || this.settings.muted || this.settings.master === 0 || this.settings.sfx === 0) return;
    for (const cue of cues) this.playCue(cue);
  }

  dispose(): void {
    for (const { source, gain } of this.musicTracks.values()) {
      source.stop();
      source.disconnect();
      gain.disconnect();
    }
    this.musicTracks.clear();
    for (const [oscillator, release] of this.voices) {
      oscillator.stop();
      release();
    }

    const context = this.context;
    this.musicGain?.disconnect();
    this.sfxGain?.disconnect();
    this.master?.disconnect();
    this.compressor?.disconnect();
    this.context = null;
    this.master = null;
    this.compressor = null;
    this.musicGain = null;
    this.sfxGain = null;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }

  private async resumeContext(): Promise<void> {
    if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return;

    if (!this.context || this.context.state === 'closed') {
      const context = new window.AudioContext();
      const master = context.createGain();
      const compressor = context.createDynamicsCompressor();
      const musicGain = context.createGain();
      const sfxGain = context.createGain();

      master.gain.value = 0;
      musicGain.gain.value = 0;
      sfxGain.gain.value = 0;
      compressor.threshold.value = -8;
      compressor.knee.value = 8;
      compressor.ratio.value = 16;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.09;
      musicGain.connect(master);
      sfxGain.connect(master);
      master.connect(compressor);
      compressor.connect(context.destination);

      this.context = context;
      this.master = master;
      this.compressor = compressor;
      this.musicGain = musicGain;
      this.sfxGain = sfxGain;
    }

    const context = this.context;
    if (context.state !== 'running') await context.resume();
    if (context !== this.context) return;
    this.applyMix();
    this.startMusic();
  }

  private fade(param: AudioParam, value: number, duration: number): void {
    if (!this.context || this.fadeTargets.get(param) === value) return;
    this.fadeTargets.set(param, value);
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, duration);
  }

  private applyMix(): void {
    if (!this.master || !this.musicGain || !this.sfxGain) return;
    this.fade(this.master.gain, this.settings.muted || !this.pageVisible ? 0 : this.settings.master, 0.012);
    this.fade(this.musicGain.gain, this.settings.music, 0.045);
    this.fade(this.sfxGain.gain, this.settings.sfx, 0.018);
  }

  private applyMusicIntensity(): void {
    const base = this.musicTracks.get('base');
    const chaos = this.musicTracks.get('chaos');
    const bonus = this.musicTracks.get('bonus');
    if (!base || !chaos || !bonus) return;
    this.fade(base.gain.gain, this.bonusMusic ? 0.075 : 0.23, 0.24);
    this.fade(chaos.gain.gain, this.targetMusicIntensity * 0.17, 0.18);
    this.fade(bonus.gain.gain, this.bonusMusic ? 0.24 : 0, 0.22);
  }

  private startMusic(): void {
    const context = this.context;
    if (!context || !this.musicGain || this.musicTracks.size > 0) return;

    for (const layer of LAYERS) {
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = 0;
      source.buffer = buildMusicLayer(context, layer);
      source.loop = true;
      source.connect(gain);
      gain.connect(this.musicGain);
      this.musicTracks.set(layer, { source, gain });
    }

    const startsAt = context.currentTime + 0.025;
    for (const { source } of this.musicTracks.values()) source.start(startsAt);
    this.applyMusicIntensity();
  }

  private playCue(cue: AudioCue): void {
    const context = this.context;
    if (!context || !this.sfxGain || this.voices.size >= MAX_ACTIVE_VOICES) return;

    const profile = resolveSynthProfile(cue);
    const plannedVoices = profile.voices.slice(0, MAX_ACTIVE_VOICES - this.voices.size);
    const bus = context.createGain();
    bus.gain.value = profile.masterGain;
    bus.connect(this.sfxGain);
    let remaining = plannedVoices.length;

    for (const voice of plannedVoices) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + (voice.delayMs ?? 0) / 1000;
      const end = start + profile.durationMs / 1000;

      oscillator.type = voice.wave;
      oscillator.frequency.setValueAtTime(Math.max(1, voice.startHz), start);
      oscillator.frequency.linearRampToValueAtTime(Math.max(1, voice.endHz), end);

      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(voice.gain, Math.min(end, start + 0.012));
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      oscillator.connect(gain);
      gain.connect(bus);
      const release = () => {
        if (!this.voices.delete(oscillator)) return;
        oscillator.onended = null;
        oscillator.disconnect();
        gain.disconnect();
        remaining -= 1;
        if (remaining === 0) bus.disconnect();
      };
      this.voices.set(oscillator, release);
      oscillator.onended = release;
      oscillator.start(start);
      oscillator.stop(end + 0.012);
    }
  }
}
