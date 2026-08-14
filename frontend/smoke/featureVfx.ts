import {
  CHAOS_EVENT_VFX_IDS,
  resolveChaosCoreVfx,
  resolveChaosEventVfx,
  resolveChaosRunVfx
} from '../src/lib/animation/featureVfx';
import { FULL_CHAOS_PRESENTATION } from '../src/lib/mockPresentation';
import type { Board, PlaybackOptions, PlaybackSequence } from '../src/lib/outcome';
import { SpinPresentationMachine, type BoardPlaybackPort, type PresentationSnapshot } from '../src/lib/stateMachine';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Feature VFX smoke assertion failed: ${message}`);
}

class InstantBoardPort implements BoardPlaybackPort {
  board: Board | null = null;

  showBoard(board: Board): void {
    this.board = board;
  }

  async playSequence(sequence: PlaybackSequence, options: PlaybackOptions = {}): Promise<void> {
    this.board = sequence.initialBoard;
    for (const [index, cascade] of sequence.cascades.entries()) {
      options.hooks?.onCascadeStart?.(cascade, index);
      options.hooks?.onHighlightComplete?.(cascade, index);
      options.hooks?.onRemovalComplete?.(cascade, index);
      this.board = cascade.boardAfterRefill;
      options.hooks?.onGravityComplete?.(cascade, index);
    }
  }
}

function validateProfiles(): void {
  const eventProfiles = CHAOS_EVENT_VFX_IDS.map((id) => resolveChaosEventVfx(id));
  assert(new Set(eventProfiles.map((profile) => profile.motion)).size === 6, 'all six CHAOS events need distinct motion signatures');

  for (const profile of eventProfiles) {
    assert(profile.durationMs > 0 && profile.durationMs <= 420, `${profile.kind} duration must stay short`);
    assert(profile.intensity > 0 && profile.intensity <= 1, `${profile.kind} intensity must be normalized`);
  }

  const core = resolveChaosCoreVfx();
  assert(core.kind === 'chaos_core', 'CHAOS CORE kind must be explicit');
  assert(core.motion === 'vortex', 'CHAOS CORE must use its own vortex signature');

  const low = resolveChaosRunVfx(1, 3);
  const high = resolveChaosRunVfx(5, 1);
  assert(high.intensity > low.intensity, 'CHAOS RUN intensity must rise with the supplied level');
  assert(high.pulseScale > low.pulseScale, 'CHAOS RUN pulse must rise with the supplied level');
}

async function validateFullFlow(): Promise<void> {
  const snapshots: PresentationSnapshot[] = [];
  const machine = new SpinPresentationMachine(new InstantBoardPort(), (snapshot) => snapshots.push(snapshot));
  await machine.play(FULL_CHAOS_PRESENTATION, { motionScale: 0 });

  assert(snapshots.some((snapshot) => snapshot.featureVfx?.kind === 'gravity_flip'), 'full flow must expose GRAVITY FLIP VFX');
  assert(snapshots.some((snapshot) => snapshot.featureVfx?.kind === 'chaos_core'), 'full flow must expose CHAOS CORE VFX');

  const runProfiles = snapshots
    .filter((snapshot) => snapshot.featureVfx?.kind === 'chaos_run')
    .map((snapshot) => snapshot.featureVfx!);

  assert(runProfiles.length >= 2, 'full flow must expose CHAOS RUN VFX for each round');
  assert(runProfiles.at(-1)!.intensity >= runProfiles[0]!.intensity, 'later supplied CHAOS RUN levels must not reduce visual intensity');
  assert(machine.current.state === 'idle', 'full flow must return to idle');
  assert(machine.current.featureVfx == null, 'feature VFX must clear after playback');
}

validateProfiles();
await validateFullFlow();
console.log('CHAOS REELS feature VFX smoke: PASS');
