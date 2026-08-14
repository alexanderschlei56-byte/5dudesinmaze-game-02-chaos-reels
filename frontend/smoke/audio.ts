import { cuesForCascadeImpact, cuesForCascadeStart, resolveMusicIntensity } from '../src/lib/audio/cuePlanner';
import { resolveSynthProfile } from '../src/lib/audio/profiles';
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
}

function validateProfiles(): void {
  const cues: AudioCue[] = [
    { id: 'drop' },
    { id: 'match' },
    { id: 'impact' },
    { id: 'chain', value: 6 },
    { id: 'multiplier', value: 25 },
    { id: 'chaos_event', variant: 'gravity_flip', intensity: 0.7 },
    { id: 'chaos_core', intensity: 1 },
    { id: 'chaos_run', intensity: 0.8 },
    { id: 'win', variant: 'chaos', value: 100 }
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
}

class InstantBoardPort implements BoardPlaybackPort {
  showBoard(_board: Board): void {}

  async playSequence(sequence: PlaybackSequence, options: PlaybackOptions = {}): Promise<void> {
    for (const [index, cascade] of sequence.cascades.entries()) {
      options.hooks?.onCascadeStart?.(cascade, index);
      options.hooks?.onHighlightComplete?.(cascade, index);
      options.hooks?.onRemovalComplete?.(cascade, index);
      options.hooks?.onGravityComplete?.(cascade, index);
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
  assert(ids.has('match'), 'full flow must emit match');
  assert(ids.has('impact'), 'full flow must emit impact');
  assert(ids.has('chain'), 'full flow must emit chain');
  assert(ids.has('chaos_ready'), 'full flow must emit chaos ready');
  assert(ids.has('chaos_event'), 'full flow must emit CHAOS event cue');
  assert(ids.has('chaos_core'), 'full flow must emit CHAOS CORE cue');
  assert(ids.has('chaos_run'), 'full flow must emit CHAOS RUN cue');
  assert(machine.current.state === 'idle', 'audio flow must finish without altering state-machine settlement');
}

validateCuePlanning();
validateProfiles();
await validateFullFlow();
console.log('CHAOS REELS deterministic audio smoke: PASS');
