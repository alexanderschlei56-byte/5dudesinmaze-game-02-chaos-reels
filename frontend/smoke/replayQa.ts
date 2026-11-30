import { MAX_WIN_MULTIPLIER } from '../../math/src/config.js';
import './orderedBook';
import { createMockRgsTransport } from '../src/lib/mockRgs';
import { FIXED_STAKE_ROUND } from '../src/lib/mockStakeRound';
import type { Board, PlaybackOptions, PlaybackSequence } from '../src/lib/outcome';
import { StakeRgsClient, type StakeLaunchParams } from '../src/lib/rgs';
import { fetchStakeReplay, isStakeReplayLaunch, parseStakeReplayLaunch } from '../src/lib/stakeReplay';
import { roundToPresentation, StakeGameSession } from '../src/lib/stakeSession';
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
assert(initialized.activeRound?.payoutMultiplier === 8.2, 'wallet wire must use decimal bet multiples');
assert(initialized.resumeOutcome.replay?.payoutMultiplier === 820, 'wallet adapter must normalize decimal bet multiples into book units');

const bareWalletRound = roundToPresentation({ ...initialized.activeRound, state: FIXED_STAKE_ROUND.events });
assert(bareWalletRound.totalWin === 8.2, 'the live RGS event array must validate without a book wrapper');

const first = await playOnce(initialized.resumeOutcome);
const second = await playOnce(initialized.resumeOutcome);

assert(JSON.stringify(first.snapshots) === JSON.stringify(second.snapshots), 'same authoritative outcome must produce identical presentation snapshots');
assert(JSON.stringify(first.board) === JSON.stringify(second.board), 'same authoritative outcome must produce identical final board');
assert(JSON.stringify(first.audio) === JSON.stringify(second.audio), 'same authoritative outcome must produce identical presentation audio cues');
assert(first.snapshots.at(-1)?.state === 'idle', 'replay must end in idle state');
assert(first.board !== null, 'replay must leave a final board');

await session.settleIfActive();
assert(!client.isRoundActive(), 'resumed replay round must settle exactly once after playback');

const publicUrl = new URL('https://game.example.test/?replay=true&game=game-id&version=1&mode=BASE&event=401&rgs_url=rgs.example.test&amount=2000000&currency=EUR');
publicUrl.searchParams.set('sessionID', 'not-for-replay');
assert(isStakeReplayLaunch(publicUrl.href), 'public replay must take precedence even if the URL includes a session');
const replayLaunch = parseStakeReplayLaunch(publicUrl.href);
assert(replayLaunch.amount === 2_000_000 && replayLaunch.currency === 'EUR', 'replay must preserve the optional bet display metadata');
const replayPayload = {
  payoutMultiplier: 8.2,
  costMultiplier: 1.5,
  state: FIXED_STAKE_ROUND.events
};
let publicRequests = 0;
const replay = await fetchStakeReplay(replayLaunch, async (input, init) => {
  publicRequests += 1;
  assert(input === 'https://rgs.example.test/bet/replay/game-id/1/BASE/401', 'public replay must use the documented path without a session query');
  assert(init?.method === 'GET' && init.credentials === 'omit' && init.body === undefined, 'public replay must be an anonymous read');
  return Response.json(replayPayload);
});
assert(replay.costMultiplier === 1.5 && replay.payoutMultiplier === 8.2, 'public replay must preserve decimal multipliers');
assert(replay.outcome.replay?.payoutMultiplier === 820, 'public replay must convert the API multiplier to book units');
assert(replay.outcome.totalWin === 8.2 && replay.outcome.replay.simulationId === '401', 'public replay must preserve the recorded result and event ID');
assert(JSON.stringify(await playOnce(replay.outcome)) === JSON.stringify(await playOnce(replay.outcome)), 'public replay must produce the same playback on repeat');
assert(publicRequests === 1, 'repeat playback must reuse the loaded event without calling the RGS again');

const wrapped = await fetchStakeReplay(replayLaunch, async () => Response.json({
  ...replayPayload,
  state: { events: replayPayload.state }
}));
assert(JSON.stringify(wrapped.outcome) === JSON.stringify(replay.outcome), 'book wrappers must produce the same outcome as a bare event stream');

async function rejectsReplay(load: () => Promise<unknown>, message: string): Promise<void> {
  try {
    await load();
  } catch (error) {
    assert(error instanceof Error && error.message.includes(message), `expected replay error containing ${message}`);
    return;
  }
  throw new Error(`Replay QA expected failure containing ${message}`);
}

await rejectsReplay(async () => {
  const missingEvent = new URL(publicUrl);
  missingEvent.searchParams.delete('event');
  return parseStakeReplayLaunch(missingEvent.href);
}, 'parameter: event');
await rejectsReplay(() => fetchStakeReplay(replayLaunch, async () => new Response(null, { status: 404 })), '(404)');
await rejectsReplay(() => fetchStakeReplay(replayLaunch, async () => Response.json({ ...replayPayload, payoutMultiplier: 0 })), 'payoutMultiplier mismatch');
await rejectsReplay(() => fetchStakeReplay(replayLaunch, async () => Response.json({ ...replayPayload, state: {} })), 'events array');
await rejectsReplay(async () => roundToPresentation({
  ...initialized.activeRound!,
  state: { events: FIXED_STAKE_ROUND.events, payoutMultiplier: 821 }
}), 'payoutMultiplier mismatch between RGS and book');
await rejectsReplay(async () => roundToPresentation({
  ...initialized.activeRound!,
  payoutMultiplier: 8.201
}), 'hundredths of the bet');

const maxWinFinal = {
  index: FIXED_STAKE_ROUND.events.length - 1,
  type: 'final',
  totalWin: MAX_WIN_MULTIPLIER,
  finalChaosEnergy: initialized.resumeOutcome.finalChaosEnergy,
  finalBoard: initialized.resumeOutcome.finalBoard,
  capped: true
};
const cappedBook = [...FIXED_STAKE_ROUND.events.slice(0, -1), maxWinFinal];
cappedBook[maxWinFinal.index - 2] = Object.assign({}, cappedBook[maxWinFinal.index - 2], { winAfter: MAX_WIN_MULTIPLIER });
cappedBook[maxWinFinal.index - 1] = Object.assign({}, cappedBook[maxWinFinal.index - 1], { winAfter: MAX_WIN_MULTIPLIER });
const maxWinReplay = await fetchStakeReplay(replayLaunch, async () => Response.json({
  ...replayPayload,
  payoutMultiplier: MAX_WIN_MULTIPLIER,
  state: cappedBook
}));
assert(maxWinReplay.outcome.totalWin === MAX_WIN_MULTIPLIER && maxWinReplay.outcome.replay?.capped, 'the exact math cap must load as a capped replay');

await rejectsReplay(() => fetchStakeReplay(replayLaunch, async () => Response.json({
  ...replayPayload,
  payoutMultiplier: MAX_WIN_MULTIPLIER + 0.01,
  state: cappedBook
})), 'payoutMultiplier exceeds the maximum win');
await rejectsReplay(() => fetchStakeReplay(replayLaunch, async () => Response.json({
  ...replayPayload,
  payoutMultiplier: MAX_WIN_MULTIPLIER,
  state: [...cappedBook.slice(0, -1), { ...maxWinFinal, totalWin: MAX_WIN_MULTIPLIER + 0.001 }]
})), 'totalWin exceeds the maximum win');
await rejectsReplay(() => fetchStakeReplay(replayLaunch, async () => Response.json({
  ...replayPayload,
  payoutMultiplier: MAX_WIN_MULTIPLIER,
  state: [...cappedBook.slice(0, -1), { ...maxWinFinal, capped: false }]
})), 'capped must match the maximum win');

const overstatedCascade = cappedBook.slice();
overstatedCascade[1] = Object.assign({}, cappedBook[1], { winAfter: MAX_WIN_MULTIPLIER + 0.001 });
await rejectsReplay(() => fetchStakeReplay(replayLaunch, async () => Response.json({
  ...replayPayload,
  payoutMultiplier: MAX_WIN_MULTIPLIER,
  state: overstatedCascade
})), 'winAfter exceeds the maximum win');

console.log('CHAOS REELS deterministic RGS replay QA: PASS');
