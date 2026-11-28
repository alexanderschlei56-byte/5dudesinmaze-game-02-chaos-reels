import {
  CHAOS_EVENT_VFX_IDS,
  resolveChaosCoreVfx,
  resolveChaosEventVfx,
  resolveChaosRunVfx
} from '../src/lib/animation/featureVfx';
import { MAX_EXPLOSION_PARTICLES, planExplosion } from '../src/lib/animation/explosionVfx';
import { DEFAULT_ANIMATION_TIMINGS, REDUCED_MOTION_TIMINGS } from '../src/lib/animation/timings';
import { FULL_CHAOS_PRESENTATION } from '../src/lib/mockPresentation';
import { positionKey, type Board, type PlaybackCascade, type PlaybackOptions, type PlaybackSequence } from '../src/lib/outcome';
import type { SpinPresentationOutcome } from '../src/lib/presentation';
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

function validateExplosionPlans(): void {
  const existingCascade = FULL_CHAOS_PRESENTATION.base.sequence.cascades[0];
  assert(existingCascade, 'an authoritative fixture cascade is needed');
  const readKeys = (cascade: PlaybackCascade) => planExplosion(cascade, false).map((origin) => positionKey(origin.position));
  assert(readKeys(existingCascade).join(',') === existingCascade.removedCells.map(positionKey).join(','), 'every removed cell emits one explosion');
  assert(readKeys({ ...existingCascade, removedCells: [] }).length === 0, 'no explosion without removed cells');

  const boardBefore: Board = Array.from({ length: 7 }, (_, row) => [
    'plasma', 'diamond', 'wild', 'chaos', 'bomb', 'multiplier', row === 0 ? 'scatter' : 'orb'
  ]);
  const boardAfterRemoval: Board = boardBefore.map((row) => row.map(() => null));
  const removedCells = boardBefore.flatMap((row, rowIndex) => row.map((_, col) => ({ row: rowIndex, col })));
  const fullBoard = { ...existingCascade, boardBefore, boardAfterRemoval, removedCells };
  const normal = planExplosion(fullBoard, false);
  const reduced = planExplosion(fullBoard, true);

  assert(normal.length === 49 && reduced.length === 49, 'both variants must communicate every removal');
  assert(normal.reduce((sum, origin) => sum + origin.fragments.length, 0) <= MAX_EXPLOSION_PARTICLES, 'full-board explosions must fit the particle budget');
  assert(reduced.every((origin) => origin.fragments.length === 0), 'reduced motion must remove moving particles');
  assert(new Set(normal.map((origin) => origin.profile.motion)).size === 4, 'regular, high, wild and special symbols have distinct effects');
  assert(JSON.stringify(planExplosion(fullBoard, false)) === JSON.stringify(normal), 'explosion plan is deterministic');
  assert(REDUCED_MOTION_TIMINGS.explosion < DEFAULT_ANIMATION_TIMINGS.explosion, 'reduced motion shortens explosions');
}

async function validateNoWinAndErrorRecovery(): Promise<void> {
  const initialBoard = FULL_CHAOS_PRESENTATION.base.sequence.initialBoard;
  const outcome: SpinPresentationOutcome = {
    id: 'no-win',
    base: { sequence: { id: 'no-win-base', initialBoard, cascades: [] }, cascades: [] },
    totalWin: 0,
    finalChaosEnergy: 0,
    finalBoard: initialBoard
  };

  let settleVisible = false;
  let drops = 0;
  const board: BoardPlaybackPort = {
    showBoard: () => undefined,
    playSequence: async (sequence) => {
      assert(sequence.cascades.length === 0, 'no-win round must have no cascades');
      drops += 1;
    }
  };
  const machine = new SpinPresentationMachine(board, (snapshot) => {
    if (snapshot.state === 'settle') settleVisible = true;
  });
  await machine.play(outcome, {
    motionScale: 0,
    beforeResult: async () => {
      assert(drops === 1, 'a no-win round must play one initial drop');
      assert(!settleVisible, 'the result must wait for the configured presentation hold');
    }
  });
  assert(machine.current.state === 'idle' && machine.current.win === 0, 'a no-win round must finish at its authoritative result');

  const rendererError = new Error('Renderer failed');
  let finalBoardAttempted = false;
  let holdCalls = 0;
  const brokenBoard: BoardPlaybackPort = {
    playSequence: async () => { throw rendererError; },
    showBoard: () => {
      finalBoardAttempted = true;
      throw rendererError;
    }
  };
  const recoveringMachine = new SpinPresentationMachine(brokenBoard, () => undefined);
  let caught: unknown;
  try {
    await recoveringMachine.play(outcome, {
      motionScale: 0,
      beforeResult: async () => {
        assert(!finalBoardAttempted, 'recovery must also wait before exposing the final result');
        holdCalls += 1;
      }
    });
  } catch (error) {
    caught = error;
  }
  assert(caught === rendererError && holdCalls === 1 && finalBoardAttempted, 'recovery must preserve the renderer error and hold only once');
  assert(recoveringMachine.current.state === 'idle' && !recoveringMachine.current.busy && recoveringMachine.current.error === rendererError.message, 'a failed renderer must return control with the verified outcome');
}

function assertFocus(snapshot: PresentationSnapshot, label: string): void {
  const profile = snapshot.featureVfx;
  assert(profile, `${label} must contain a feature VFX profile`);
  assert(typeof profile.focusX === 'number' && profile.focusX >= 0 && profile.focusX <= 100, `${label} focusX must map to the board`);
  assert(typeof profile.focusY === 'number' && profile.focusY >= 0 && profile.focusY <= 100, `${label} focusY must map to the board`);
  assert(typeof profile.affectedCells === 'number' && profile.affectedCells >= 0, `${label} affected cell count must be explicit`);
}

async function validateFullFlow(): Promise<void> {
  const snapshots: PresentationSnapshot[] = [];
  const machine = new SpinPresentationMachine(new InstantBoardPort(), (snapshot) => snapshots.push(snapshot));
  await machine.play(FULL_CHAOS_PRESENTATION, { motionScale: 0 });

  const gravitySnapshot = snapshots.find((snapshot) => snapshot.featureVfx?.kind === 'gravity_flip');
  assert(gravitySnapshot, 'full flow must expose GRAVITY FLIP VFX');
  assertFocus(gravitySnapshot, 'GRAVITY FLIP');
  assert((gravitySnapshot.featureVfx?.affectedCells ?? 0) > 0, 'GRAVITY FLIP must derive affected cells from playback');
  assert(gravitySnapshot.featureVfx?.direction === 'up', 'GRAVITY FLIP must use the outcome gravity direction');

  const coreSnapshot = snapshots.find((snapshot) => snapshot.featureVfx?.kind === 'chaos_core');
  assert(coreSnapshot, 'full flow must expose CHAOS CORE VFX');
  assertFocus(coreSnapshot, 'CHAOS CORE');
  assert(coreSnapshot.featureVfx?.affectedCells === 0, 'CHAOS CORE fixture must not fabricate affected cells');
  assert(coreSnapshot.featureVfx?.focusX === 50 && coreSnapshot.featureVfx?.focusY === 50, 'CHAOS CORE without spatial data must use centered fallback');

  const runSnapshots = snapshots.filter((snapshot) => snapshot.featureVfx?.kind === 'chaos_run');
  const runProfiles = runSnapshots.map((snapshot) => snapshot.featureVfx!);
  assert(runProfiles.length >= 2, 'full flow must expose CHAOS RUN VFX for each round');
  for (const [index, snapshot] of runSnapshots.entries()) assertFocus(snapshot, `CHAOS RUN ${index + 1}`);
  assert(runProfiles.at(-1)!.intensity >= runProfiles[0]!.intensity, 'later supplied CHAOS RUN levels must not reduce visual intensity');
  assert(machine.current.state === 'idle', 'full flow must return to idle');
  assert(machine.current.featureVfx == null, 'feature VFX must clear after playback');
}

validateProfiles();
validateExplosionPlans();
await validateNoWinAndErrorRecovery();
await validateFullFlow();
console.log('CHAOS REELS spatial feature VFX smoke: PASS');
