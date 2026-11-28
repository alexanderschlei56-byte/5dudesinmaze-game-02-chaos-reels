import { resolveFreeSpinsVfx } from '../src/lib/animation/featureVfx';
import { getWinPresentationProfile } from '../src/lib/animation/winPresentation';
import { cueForFeature, cueForWin, cuesForCascadeImpact, cuesForCascadeStart, cuesForSymbolLand, resolveMusicIntensity } from '../src/lib/audio/cuePlanner';
import { buildMusicLayer } from '../src/lib/audio/music';
import { resolveSynthProfile } from '../src/lib/audio/profiles';
import { createAudioSettingsStore, DEFAULT_AUDIO_SETTINGS } from '../src/lib/audio/settings';
import type { AudioCue } from '../src/lib/audio/types';
import { FULL_CHAOS_PRESENTATION } from '../src/lib/mockPresentation';
import type { Board, PlaybackCascade, PlaybackOptions, PlaybackSequence } from '../src/lib/outcome';
import { SpinPresentationMachine, type BoardPlaybackPort } from '../src/lib/stateMachine';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Audio smoke assertion failed: ${message}`);
}

function board(fill: 'plasma' | null = 'plasma'): Board {
  return Array.from({ length: 7 }, () => Array.from({ length: 7 }, () => fill));
}

function validateCuePlanning(): void {
  const before = board();
  before[0]![0] = 'bomb';
  before[0]![1] = 'multiplier';
  const afterRemoval = before.map((row) => [...row]);
  afterRemoval[0]![0] = null;
  afterRemoval[0]![1] = null;

  const cascade: PlaybackCascade = {
    id: 'audio-smoke-cascade',
    gravity: 'down',
    boardBefore: before,
    boardAfterRemoval: afterRemoval,
    boardAfterRefill: board(),
    removedCells: [{ row: 0, col: 0 }, { row: 0, col: 1 }],
    multipliers: [{ position: { row: 0, col: 1 }, value: 5 }]
  };

  const start = cuesForCascadeStart(cascade);
  const impact = cuesForCascadeImpact(cascade);
  assert(start.some((cue) => cue.id === 'match'), 'cascade start must emit match');
  assert(start.some((cue) => cue.id === 'multiplier' && cue.value === 5), 'server multiplier value must be preserved');
  assert(impact.some((cue) => cue.id === 'impact'), 'cascade impact must emit impact');
  assert(impact.some((cue) => cue.id === 'special_blast'), 'removed bomb must emit special blast');
  assert(cuesForCascadeImpact({ ...cascade, removedCells: [] }).length === 0, 'no explosion cue without removed cells');

  before[0]![2] = 'wild';
  before[0]![3] = 'scatter';
  const landed = cuesForSymbolLand(before);
  assert(landed.map((cue) => cue.id).join(',') === 'symbol_land,wild_land,scatter_land', 'initial drop must identify special landings');
  const settled = cuesForSymbolLand(before, before);
  assert(settled.map((cue) => cue.id).join(',') === 'cascade_land', 'retained specials must not repeat their new-symbol cues');
}

function validateProfiles(): void {
  const cues: AudioCue[] = [
    { id: 'ui_hover' },
    { id: 'ui_click' },
    { id: 'menu_open' },
    { id: 'menu_close' },
    { id: 'bet_change', value: -1 },
    { id: 'spin_press' },
    { id: 'drop' },
    { id: 'symbol_land' },
    { id: 'match' },
    { id: 'impact' },
    { id: 'impact', variant: 'medium' },
    { id: 'impact', variant: 'large' },
    { id: 'cascade_drop' },
    { id: 'cascade_land' },
    { id: 'chain', value: 6 },
    { id: 'multiplier', value: 25 },
    { id: 'chaos_event', variant: 'gravity_flip', intensity: 0.7 },
    { id: 'chaos_core', intensity: 1 },
    { id: 'chaos_run', intensity: 0.8 },
    cueForFeature(resolveFreeSpinsVfx(1, 7)),
    { id: 'wild_land' },
    { id: 'scatter_land' },
    { id: 'bonus_trigger' },
    { id: 'feature_end' },
    { id: 'round_complete' },
    { id: 'win_counter_tick', intensity: 0.7 },
    { id: 'win', variant: 'chaos', value: 100 },
    { id: 'win', variant: 'max', value: 10000 }
  ];

  for (const cue of cues) {
    const first = resolveSynthProfile(cue);
    const second = resolveSynthProfile(cue);
    assert(JSON.stringify(first) === JSON.stringify(second), `${cue.id} synth profile must be deterministic`);
    assert(first.durationMs > 0 && first.durationMs <= 500, `${cue.id} must remain a short presentation cue`);
    assert(first.masterGain > 0 && first.masterGain <= 0.2, `${cue.id} master gain must remain bounded`);
  }

  const idle = resolveMusicIntensity('idle', 0, 0);
  const chain = resolveMusicIntensity('chain_update', 5, 60);
  const run = resolveMusicIntensity('chaos_run', 0, 100);
  assert(chain > idle, 'music intensity must rise with visible chain/chaos state');
  assert(run >= chain, 'CHAOS RUN must remain at least as intense as a strong base chain');
  assert(run <= 1, 'music intensity must stay normalized');
  assert(resolveMusicIntensity('free_spins', 0, 0) > idle, 'Free Spins should open the bonus mix');
  assert(cueForFeature(resolveFreeSpinsVfx(1, 7)).id === 'free_spins', 'Free Spins must use a distinct cue');
  assert(cueForWin(getWinPresentationProfile(0), 0) === null, 'no-win result must stay silent');
  assert(cueForWin(getWinPresentationProfile(0.5), 0.5)?.variant === 'small', 'positive sub-bet win must have a small cue');
}

function validateSettings(): void {
  const storage = new Map<string, string>();
  const createStore = () => createAudioSettingsStore(() => ({
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => { storage.set(key, value); }
  }));
  const store = createStore();
  let current = DEFAULT_AUDIO_SETTINGS;
  const unsubscribe = store.subscribe((settings) => { current = settings; });
  assert(current.master === DEFAULT_AUDIO_SETTINGS.master, 'defaults should be applied to a new session');
  store.update({ master: 0.33, music: 2, sfx: -1, muted: true });
  store.update({ master: Number.NaN });
  assert(current.master === 0.33 && current.music === 1 && current.sfx === 0 && current.muted, 'mixer should clamp, preserve and mute correctly');
  assert(Object.isFrozen(current), 'published settings must not be mutable');
  const previous = current;
  unsubscribe();
  store.update({ muted: false });
  assert(current === previous, 'listeners must unsubscribe cleanly');
  const unsubscribeReloaded = createStore().subscribe((settings) => { current = settings; });
  assert(current.master === 0.33 && current.music === 1 && current.sfx === 0 && !current.muted, 'mixer settings must survive a reload');
  unsubscribeReloaded();
  const noStorage = createAudioSettingsStore(() => { throw new Error('Storage unavailable'); });
  noStorage.subscribe((settings) => { current = settings; });
  noStorage.update({ muted: true });
  assert(current.muted, 'mixer must still work with blocked storage');
}

function validateMusic(): void {
  const context = {
    createBuffer: (_channels: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
  } as unknown as BaseAudioContext;
  const layers = (['base', 'chaos', 'bonus'] as const).map((layer) => {
    const samples = buildMusicLayer(context, layer).getChannelData(0);
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    assert(peak > 0.1 && peak < 1, `${layer} loop needs audible signal and headroom, measured ${peak}`);
    assert(Math.abs(samples[0] - samples[samples.length - 1]) < 0.01, `${layer} loop must avoid a click at the seam`);
    return samples.length;
  });
  assert(layers.every((length) => length === layers[0]), 'music layers must stay phase aligned');
}

class InstantBoardPort implements BoardPlaybackPort {
  showBoard(_board: Board): void {}

  async playSequence(sequence: PlaybackSequence, options: PlaybackOptions = {}): Promise<void> {
    options.hooks?.onDropComplete?.(sequence.initialBoard);
    for (const [index, cascade] of sequence.cascades.entries()) {
      options.hooks?.onCascadeStart?.(cascade, index);
      options.hooks?.onHighlightComplete?.(cascade, index);
      options.hooks?.onRemovalComplete?.(cascade, index);
      options.hooks?.onGravityComplete?.(cascade, index);
      options.hooks?.onRefillComplete?.(cascade, index);
    }
  }
}

async function validateFullFlow(): Promise<void> {
  const emitted: AudioCue[] = [];
  const machine = new SpinPresentationMachine(
    new InstantBoardPort(),
    () => undefined,
    (cues) => emitted.push(...cues)
  );

  await machine.play(FULL_CHAOS_PRESENTATION, { motionScale: 0 });
  const ids = new Set(emitted.map((cue) => cue.id));
  assert(ids.has('drop'), 'full flow must emit drop');
  assert(ids.has('symbol_land'), 'initial symbols must make an impact cue');
  assert(ids.has('match'), 'full flow must emit match');
  assert(ids.has('impact'), 'full flow must emit impact');
  assert(ids.has('cascade_drop') && ids.has('cascade_land'), 'cascade cues must follow renderer phases');
  assert(ids.has('chain'), 'full flow must emit chain');
  assert(ids.has('chaos_ready'), 'full flow must emit chaos ready');
  assert(ids.has('chaos_event'), 'full flow must emit CHAOS event cue');
  assert(ids.has('chaos_core'), 'full flow must emit CHAOS CORE cue');
  assert(ids.has('chaos_run'), 'full flow must emit CHAOS RUN cue');
  assert(ids.has('bonus_trigger'), 'CHAOS RUN must sound on its authoritative trigger');
  assert(ids.has('feature_end'), 'feature sequence must emit its end cue');
  assert(emitted.at(-1)?.id === 'round_complete', 'round completion must be the last cue');
  assert(machine.current.state === 'idle', 'audio flow must finish without altering state-machine settlement');
}

validateCuePlanning();
validateProfiles();
validateSettings();
validateMusic();
await validateFullFlow();
console.log('CHAOS REELS deterministic audio smoke: PASS');
