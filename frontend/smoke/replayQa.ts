import { createMockRgsTransport } from '../src/lib/mockRgs';
import type { Board, PlaybackOptions, PlaybackSequence } from '../src/lib/outcome';
import { StakeRgsClient, type StakeLaunchParams } from '../src/lib/rgs';
import { StakeGameSession } from '../src/lib/stakeSession';
import { SpinPresentationMachine, type BoardPlaybackPort, type PresentationSnapshot } from '../src/lib/stateMachine';

const launch: StakeLaunchParams = {
  sessionID: 'qa-replay-session',
  lang: 'en',
  device: 'desktop',
  rgsUrl: 'https://mock.rgs.local'
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Replay QA assertion failed: ${message}`);
}

class InstantBoardPort implements BoardPlaybackPort {
  board: Board | null = null;

  showBoard(board: Board): void {
    this.board = structuredClone(board);
  }

  async playSequence(sequence: PlaybackSequence, options: PlaybackOptions = {}): Promise<void> {
    this.board = structuredClone(sequence.initialBoard);
    for (const [index, cascade] of sequence.cascades.entries()) {
      options.hooks?.onCascadeStart?.(cascade, index);
      options.hooks?.onHighlightComplete?.(cascade, index);
      options.hooks?.onRemovalComplete?.(cascade, index);
      this.board = structuredClone(cascade.boardAfterRefill);
      options.hooks?.onGravityComplete?.(cascade, index);
    }
  }
}

async function playOnce(outcome: NonNullable<Awaited<ReturnType<StakeGameSession['initialize']>>['resumeOutcome']>) {
  const board = new InstantBoardPort();
  const snapshots: PresentationSnapshot[] = [];
  const audio: unknown[] = [];
  const machine = new SpinPresentationMachine(
    board,
    (snapshot) => snapshots.push(structuredClone(snapshot)),
    (cues) => audio.push(...structuredClone(cues))
  );
  await machine.play(structuredClone(outcome), { motionScale: 0 });
  return { snapshots, board: board.board, audio };
}

const client = new StakeRgsClient(launch, createMockRgsTransport({ resumeActiveRound: true }));
const session = new StakeGameSession(client);
const initialized = await session.initialize();
assert(initialized.resumeOutcome, 'mock active round must provide a validated resume outcome');

const first = await playOnce(initialized.resumeOutcome);
const second = await playOnce(initialized.resumeOutcome);

assert(JSON.stringify(first.snapshots) === JSON.stringify(second.snapshots), 'same authoritative outcome must produce identical presentation snapshots');
assert(JSON.stringify(first.board) === JSON.stringify(second.board), 'same authoritative outcome must produce identical final board');
assert(JSON.stringify(first.audio) === JSON.stringify(second.audio), 'same authoritative outcome must produce identical presentation audio cues');
assert(first.snapshots.at(-1)?.state === 'idle', 'replay must end in idle state');
assert(first.board !== null, 'replay must leave a final board');

await session.settleIfActive();
assert(!client.isRoundActive(), 'resumed replay round must settle exactly once after playback');

console.log('CHAOS REELS deterministic RGS replay QA: PASS');
