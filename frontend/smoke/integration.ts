import { AnimationController } from '../src/lib/animation/AnimationController';
import { planCascadeMotion } from '../src/lib/animation/boardMotion';
import { getWinPresentationProfile, WIN_PRESENTATION_THRESHOLDS } from '../src/lib/animation/winPresentation';
import { createMockRgsTransport } from '../src/lib/mockRgs';
import { formatStakeMoney } from '../src/lib/money';
import type { Board, PlaybackOptions, PlaybackSequence } from '../src/lib/outcome';
import { parseRgsRound, resolvePaidLaunch, StakeRgsClient, type StakeLaunchParams } from '../src/lib/rgs';
import { StakeGameSession } from '../src/lib/stakeSession';
import { SpinPresentationMachine, type BoardPlaybackPort, type PresentationSnapshot } from '../src/lib/stateMachine';

const launch: StakeLaunchParams = {
  sessionID: 'ci-smoke-session',
  lang: 'en',
  device: 'desktop',
  rgsUrl: 'https://mock.rgs.local'
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Integration smoke assertion failed: ${message}`);
}

assert(formatStakeMoney(0.01 * 0.1, 'USD', 'en-US') === '$0.001', 'A sub-cent payout must remain visible');
assert(formatStakeMoney(1, 'USD', 'en-US') === '$1.00', 'Whole USD amounts retain two digits');
assert(formatStakeMoney(0.001, 'XGC', 'en-US') === '0.001 GC', 'Social amounts retain precision and their unit');

function emptyBoard(): Board {
  return Array.from({ length: 7 }, () => Array.from({ length: 7 }, () => null));
}

function runWinPresentationSmoke(): void {
  const cases = [
    [9.99, 'none'],
    [10, 'big'],
    [24.99, 'big'],
    [25, 'mega'],
    [49.99, 'mega'],
    [50, 'insane'],
    [99.99, 'insane'],
    [100, 'chaos'],
    [249.99, 'chaos'],
    [250, 'jackpot']
  ] as const;

  for (const [win, expectedTier] of cases) {
    const profile = getWinPresentationProfile(win);
    assert(profile.tier === expectedTier, `${win}x should resolve to ${expectedTier}, got ${profile.tier}`);
    assert(profile.holdMs <= 480, `${expectedTier} presentation must stay short and non-suspenseful`);
  }
  const max = WIN_PRESENTATION_THRESHOLDS.max;
  assert(getWinPresentationProfile(max).tier === 'max', 'the mathematical cap must have a distinct max-win presentation');
  assert(getWinPresentationProfile(max - 0.01).tier === 'jackpot', 'wins below the cap must keep the existing tier');
}

async function runAnimationControllerSmoke(): Promise<void> {
  const boardBefore = emptyBoard();
  boardBefore[0]![0] = 'plasma';
  boardBefore[1]![0] = 'orb';

  const boardAfterRemoval = emptyBoard();
  boardAfterRemoval[0]![0] = 'plasma';
  boardAfterRemoval[1]![0] = 'orb';

  const boardAfterRefill = emptyBoard();
  boardAfterRefill[0]![0] = 'crystal';
  boardAfterRefill[1]![0] = 'core';
  boardAfterRefill[2]![0] = 'diamond';
  boardAfterRefill[3]![0] = 'crown';
  boardAfterRefill[4]![0] = 'lightning';
  boardAfterRefill[5]![0] = 'plasma';
  boardAfterRefill[6]![0] = 'orb';

  const plan = planCascadeMotion(boardAfterRemoval, boardAfterRefill, 'down');
  assert(plan.survivorMoves.length === 2, 'animation gravity plan should preserve two survivors');
  assert(plan.spawnPositions.length === 5, 'animation refill plan should create five symbols');
  assert(plan.boardAfterGravity[5]?.[0] === 'plasma', 'plasma survivor should land at row 5');
  assert(plan.boardAfterGravity[6]?.[0] === 'orb', 'orb survivor should land at row 6');

  const sequence: PlaybackSequence = {
    id: 'animation-smoke',
    initialBoard: boardBefore,
    cascades: [
      {
        id: 'animation-smoke-c1',
        gravity: 'down',
        boardBefore,
        boardAfterRemoval,
        boardAfterRefill,
        removedCells: []
      }
    ]
  };

  const phases: string[] = [];
  const done = async () => undefined;
  const controller = new AnimationController({
    drop: done,
    match: done,
    explode: done,
    clear: done,
    gravity: done,
    refill: done,
    chain: done,
    pause: async () => undefined
  });

  await controller.play(sequence, {
    motionScale: 0,
    onPhase: (event) => phases.push(event.phase)
  });

  assert(
    phases.join(',') === 'drop,match,explode,clear,gravity,refill,chain,complete',
    `animation phase order should be deterministic, got ${phases.join(',')}`
  );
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

async function runFreshRoundSmoke(): Promise<void> {
  const client = new StakeRgsClient(launch, createMockRgsTransport());
  const session = new StakeGameSession(client);
  const initialized = await session.initialize();

  assert(initialized.balance.amount === 1_000_000_000, 'authenticate balance should be 1000.000000');
  assert(initialized.balance.currency === 'EUR', 'authenticate currency should be EUR');
  assert(initialized.activeRound === null, 'fresh authenticate must not return an active round');
  assert(initialized.config.betLevels.includes(1_000_000), '1.000000 bet level should be available');

  const result = await session.play(1_000_000, 'BASE');
  assert(result.round.active, 'mock play should return an active round');
  assert(result.balance.amount === 999_000_000, 'play should debit the base bet before settlement');
  assert(result.outcome.replay?.roundId === '51001', 'parsed outcome should preserve RGS betID as round ID');
  assert(result.outcome.replay?.payoutMultiplier === 820, 'parsed outcome should preserve 8.20x payout multiplier');

  const activation = result.outcome.base.sequence.cascades[0]?.multipliers?.[0];
  assert(activation?.value === 5, 'server multiplier activation should preserve 5x value');
  assert(activation.position.row === 4 && activation.position.col === 1, 'server multiplier activation should preserve position');

  const board = new InstantBoardPort();
  const snapshots: PresentationSnapshot[] = [];
  const machine = new SpinPresentationMachine(board, (snapshot) => snapshots.push(snapshot));
  await machine.play(result.outcome, { motionScale: 0 });

  assert(machine.current.state === 'idle', 'presentation must return to idle');
  assert(machine.current.win === 8.2, 'presentation must end at the RGS supplied total win');
  assert(snapshots.some((snapshot) => snapshot.state === 'chaos_event'), 'parsed round should traverse chaos_event state');
  assert(
    snapshots.some((snapshot) => snapshot.featureLabel?.includes('MULTIPLIER · 5×')),
    'presentation should surface the server supplied 5x multiplier feedback'
  );
  assert(
    snapshots.some((snapshot) => snapshot.state === 'settle' && snapshot.featureLabel === 'RESULT'),
    'sub-10x win should use normal result presentation'
  );
  assert(board.board !== null, 'presentation should leave a deterministic final board');

  const megaOutcome = structuredClone(result.outcome);
  if (!megaOutcome.chaosEvent || !megaOutcome.replay) throw new Error('win presentation smoke requires chaos event fixture');
  megaOutcome.chaosEvent.winAfter = 25;
  megaOutcome.totalWin = 25;
  megaOutcome.replay.payoutMultiplier = 2500;
  const megaSnapshots: PresentationSnapshot[] = [];
  const megaMachine = new SpinPresentationMachine(new InstantBoardPort(), (snapshot) => megaSnapshots.push(snapshot));
  await megaMachine.play(megaOutcome, { motionScale: 0 });
  assert(
    megaSnapshots.some((snapshot) => snapshot.state === 'settle' && snapshot.featureLabel === 'MEGA · 25.00×'),
    '25x outcome should present MEGA tier'
  );

  await session.recordPresentationProgress('presentation_complete');
  const settled = await session.settleIfActive();
  assert(settled !== null, 'active round should settle after playback');
  assert(settled.amount === 1_007_200_000, 'settled balance should include 8.20x payout on 1.00 base bet');
  assert(!client.isRoundActive(), 'client must mark round inactive after end-round');
}

async function runResumeSmoke(): Promise<void> {
  const client = new StakeRgsClient(launch, createMockRgsTransport({ resumeActiveRound: true }));
  const session = new StakeGameSession(client);
  const initialized = await session.initialize();

  assert(initialized.activeRound?.active === true, 'authenticate should surface the mock active round');
  assert(initialized.resumeOutcome !== null, 'active round must parse into a resume presentation');
  assert(initialized.resumeOutcome?.replay?.roundId === '51001', 'resume outcome must preserve round identity');
  assert(initialized.resumeOutcome?.base.sequence.cascades[0]?.multipliers?.[0]?.value === 5, 'resume should preserve multiplier activation');

  const board = new InstantBoardPort();
  const machine = new SpinPresentationMachine(board, () => undefined);
  await machine.play(initialized.resumeOutcome, { motionScale: 0 });
  const settled = await session.settleIfActive();

  assert(settled !== null, 'resumed active round should be endable after deterministic playback');
  assert(!client.isRoundActive(), 'resumed round must be inactive after settlement');
}

async function rejects(task: () => unknown, expected: string): Promise<void> {
  try {
    await task();
  } catch (error) {
    assert(error instanceof Error && error.message.includes(expected), `expected an error containing ${expected}`);
    return;
  }
  throw new Error(`Expected a failure containing ${expected}`);
}

async function runLaunchAndPlayRecoverySmoke(): Promise<void> {
  const bareUrl = 'https://game.example/?sandbox=1';
  await rejects(() => resolvePaidLaunch(bareUrl, false), 'from your game operator');
  await rejects(() => resolvePaidLaunch(`${bareUrl}&sessionID=partial`, true), 'rgs_url');
  await rejects(() => resolvePaidLaunch(`${bareUrl}&rgs_url=rgs.example`, true), 'sessionID');
  assert(resolvePaidLaunch(bareUrl, true) === null, 'sandbox launch must explicitly opt in');
  assert(resolvePaidLaunch(`${bareUrl}&sessionID=valid&rgs_url=rgs.example`, true)?.sessionID === 'valid', 'Stake launch must take precedence over sandbox');
  assert(parseRgsRound({ active: true, mode: 'BASE', betID: 7, event: null }).event === undefined, 'nullable Stake replay progress must be accepted');

  const transport = createMockRgsTransport();
  let playRequests = 0;
  const client = new StakeRgsClient(launch, async (input, init) => {
    const response = await transport(input, init);
    if (String(input).endsWith('/wallet/play')) {
      playRequests++;
      throw new Error('Lost play response');
    }
    return response;
  });
  const session = new StakeGameSession(client);
  await session.initialize();
  await rejects(() => session.play(1_000_000), 'Lost play response');
  await rejects(() => session.play(1_000_000), 'already active');
  const resumed = await session.initialize();
  assert(resumed.activeRound?.betID === 51001 && playRequests === 1, 'reauthentication must recover the committed round without a second play');
  await session.settleIfActive();
  assert(!client.isRoundActive(), 'a recovered round must settle normally');
}

runWinPresentationSmoke();
await runAnimationControllerSmoke();
await runFreshRoundSmoke();
await runResumeSmoke();
await runLaunchAndPlayRecoverySmoke();
console.log('CHAOS REELS Stake + animation + multiplier + win presentation integration smoke: PASS');
