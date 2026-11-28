import assert from 'node:assert/strict';
import type { Board, PlaybackOptions, PlaybackSequence, Position } from '../src/lib/outcome';
import { parseStakeRoundToPresentation, type StakeRoundEnvelope } from '../src/lib/stakeEvents';
import { SpinPresentationMachine, type BoardPlaybackPort, type PresentationSnapshot } from '../src/lib/stateMachine';

const emptyWinBoard: Board = Array.from({ length: 7 }, (_, row) =>
  Array.from({ length: 7 }, (_, col) => (row + col) % 2 === 0 ? 'plasma' : 'orb')
);
const clone = (board: Board): Board => board.map((row) => [...row]);
const scatterPositions = [{ row: 0, col: 0 }, { row: 2, col: 4 }, { row: 5, col: 6 }];
const baseBoard = clone(emptyWinBoard);
for (const { row, col } of scatterPositions) baseBoard[row]![col] = 'scatter';
const firstFeatureBoard = clone(emptyWinBoard);
firstFeatureBoard[5] = ['crystal', 'crystal', 'crystal', 'crystal', 'crystal', 'orb', 'plasma'];
firstFeatureBoard[6] = ['diamond', 'diamond', 'wild', 'diamond', 'diamond', 'bomb', 'multiplier'];

type FixtureEvent = { type: string; [key: string]: unknown };
const events: FixtureEvent[] = [];
function add(event: FixtureEvent): void {
  events.push({ ...event, index: events.length });
}

function addFeatureStart(phase: string, id: string, initialBoard: Board, metadata: Record<string, unknown> = {}): void {
  add({ type: 'feature_start', phase, id, label: id, initialBoard, ...metadata });
}

function addFeatureEnd(phase: string, id: string, finalBoard: Board, winAfter: number): void {
  add({ type: 'feature_end', phase, id, finalBoard, winAfter, chaosEnergyAfter: 0 });
}

function addFreeSpinCascade(
  id: string, before: Board, chain: number, winAfter: number, amount: number, symbol: string, removedCells: Position[], hasMultiplier: boolean
): Board {
  const removed = clone(before);
  const refilled = clone(before);
  for (const { row, col } of removedCells) {
    removed[row]![col] = null;
    for (let targetRow = row; targetRow > 0; targetRow -= 1) refilled[targetRow]![col] = before[targetRow - 1]![col];
    refilled[0]![col] = 'comet';
  }
  add({
    type: 'cascade', id, source: 'free_spins', gravity: 'down',
    boardBefore: before, boardAfterRemoval: removed, boardAfterRefill: refilled,
    removedCells, winAfter, chain, chaosEnergyAfter: 0,
    wins: [{ symbol, cells: removedCells.slice(0, 5), amount }],
    chainMultiplier: chain === 1 ? 1 : 1.25, specialMultiplier: hasMultiplier ? 2 : 1,
    ...(hasMultiplier ? { multipliers: [{ position: { row: 6, col: 6 }, value: 2 }] } : {})
  });
  return refilled;
}

add({ type: 'spin_start', contractVersion: '2', initialBoard: baseBoard });
add({ type: 'scatter_award', positions: scatterPositions, freeSpins: 8, winAfter: 2 });
addFeatureStart('free_spins_round', 'free-1', firstFeatureBoard, { spin: 1, spinsRemaining: 7 });
const bottomRow = Array.from({ length: 7 }, (_, col) => ({ row: 6, col }));
const afterFirst = addFreeSpinCascade('free-1-c1', firstFeatureBoard, 1, 5, 3, 'diamond', bottomRow, true);
const afterSecond = addFreeSpinCascade('free-1-c2', afterFirst, 2, 7.5, 2.5, 'crystal', bottomRow.slice(0, 5), false);
addFeatureEnd('free_spins_round', 'free-1', afterSecond, 7.5);
for (let spin = 2; spin <= 8; spin += 1) {
  addFeatureStart('free_spins_round', `free-${spin}`, emptyWinBoard, { spin, spinsRemaining: 8 - spin });
  addFeatureEnd('free_spins_round', `free-${spin}`, emptyWinBoard, 7.5);
}
addFeatureStart('chaos_event', 'top-chaos', emptyWinBoard, {
  eventId: 'gravity_flip', gravity: 'up', transformPositions: Array.from({ length: 7 }, (_, col) => ({ row: 2, col }))
});
addFeatureEnd('chaos_event', 'top-chaos', emptyWinBoard, 7.5);
addFeatureStart('chaos_run_round', 'top-run', emptyWinBoard, { round: 1, level: 0, livesAfter: 2 });
addFeatureEnd('chaos_run_round', 'top-run', emptyWinBoard, 7.5);
addFeatureStart('chaos_core', 'core-intro', emptyWinBoard, { introOnly: true });
addFeatureEnd('chaos_core', 'core-intro', emptyWinBoard, 7.5);
for (const id of ['double-chaos-one', 'double-chaos-two']) {
  addFeatureStart('chaos_event', id, emptyWinBoard, { eventId: 'nuke' });
  addFeatureEnd('chaos_event', id, emptyWinBoard, 7.5);
}
add({ type: 'final', finalBoard: emptyWinBoard, totalWin: 7.5, finalChaosEnergy: 0, capped: false });

const book: StakeRoundEnvelope = { roundId: 'ordered', simulationId: 2, mode: 'BASE', payoutMultiplier: 750, events };
const presentation = parseStakeRoundToPresentation(book);
assert.equal(presentation.replay?.eventContractVersion, '2');
assert.equal(presentation.featureSteps?.filter((step) => step.kind === 'chaos_event').length, 3);
assert.equal(presentation.chaosEvent, undefined);

class TestBoard implements BoardPlaybackPort {
  readonly sequenceIds: string[] = [];
  board: Board | null = null;

  showBoard(board: Board): void { this.board = board; }

  async playSequence(sequence: PlaybackSequence, options?: PlaybackOptions): Promise<void> {
    this.sequenceIds.push(sequence.id);
    this.board = sequence.initialBoard;
    options?.hooks?.onDropComplete?.(this.board);
    for (const [index, cascade] of sequence.cascades.entries()) {
      options?.hooks?.onCascadeStart?.(cascade, index);
      options?.hooks?.onHighlightComplete?.(cascade, index);
      options?.hooks?.onRemovalComplete?.(cascade, index);
      options?.hooks?.onGravityComplete?.(cascade, index);
      this.board = cascade.boardAfterRefill;
      options?.hooks?.onRefillComplete?.(cascade, index);
    }
  }
}

const board = new TestBoard();
const snapshots: PresentationSnapshot[] = [];
const machine = new SpinPresentationMachine(board, (snapshot) => snapshots.push(snapshot));
await machine.play(presentation, { motionScale: 0 });
assert.deepEqual(board.sequenceIds, [
  'ordered:base', 'free-1', 'free-2', 'free-3', 'free-4', 'free-5', 'free-6', 'free-7', 'free-8',
  'top-chaos', 'top-run', 'double-chaos-one', 'double-chaos-two'
]);
const coreIntro = snapshots.findIndex((snapshot) => snapshot.featureVfx?.kind === 'chaos_core');
const run = snapshots.findIndex((snapshot) => snapshot.featureVfx?.kind === 'chaos_run');
const doubleChaos = snapshots.findIndex((snapshot) => snapshot.featureLabel === 'double-chaos-one');
assert.ok(run > 0 && coreIntro > run && doubleChaos > coreIntro, 'top CHAOS RUN, CORE and nested Chaos Events must keep book order');
const transform = snapshots.find((snapshot) => snapshot.featureVfx?.kind === 'gravity_flip')?.featureVfx;
assert.equal(transform?.direction, 'up');
assert.equal(transform?.affectedCells, 7, 'zero-win transform must still use its real affected positions');
assert.ok(snapshots.some((snapshot) => snapshot.state === 'free_spins' && snapshot.win === 5 && snapshot.chain === 1));
assert.ok(snapshots.some((snapshot) => snapshot.state === 'free_spins' && snapshot.win === 7.5 && snapshot.chain === 2));
assert.deepEqual(machine.current.hitPanel.map(({ symbol, count, winMultiplier, multiplierLabel }) => ({ symbol, count, winMultiplier, multiplierLabel })), [
  { symbol: 'crystal', count: 5, winMultiplier: 2.5, multiplierLabel: '1.25×' },
  { symbol: 'diamond', count: 5, winMultiplier: 3, multiplierLabel: '2×' },
  { symbol: 'scatter', count: 3, winMultiplier: 2, multiplierLabel: null }
]);
assert.equal(machine.current.win, 7.5);
assert.deepEqual(board.board, emptyWinBoard);

const malformed = structuredClone(events);
malformed[3]!.wins = [{ symbol: 'diamond', cells: bottomRow.slice(0, 5), amount: 2 }];
assert.throws(() => parseStakeRoundToPresentation({ ...book, events: malformed }), /winning amounts/);

const offIncrement = structuredClone(events);
offIncrement[3]!.wins = [{ symbol: 'diamond', cells: bottomRow.slice(0, 5), amount: 3.01 }];
assert.throws(() => parseStakeRoundToPresentation({ ...book, events: offIncrement }), /0\.10× payout increments/);

const unknownEvent = structuredClone(events);
unknownEvent.find((event) => event.type === 'feature_start' && event.id === 'double-chaos-two')!.eventId = 'unknown';
assert.throws(() => parseStakeRoundToPresentation({ ...book, events: unknownEvent }), /eventId is unsupported/);
