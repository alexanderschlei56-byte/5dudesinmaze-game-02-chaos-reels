import assert from 'node:assert/strict';
import {
  CHAOS_METER_THRESHOLD,
  MAX_WIN_MULTIPLIER,
  applyMaxWinCap,
  buildChaosEventOperation,
  buildRemovalMask,
  chainChaosEnergy,
  chainMultiplier,
  clusterChaosEnergy,
  findTriggeredBombs,
  findWinningClusters,
  resolveSpin,
} from '../math/dist/index.js';

function emptyBoard() {
  return Array.from({ length: 7 }, () => Array.from({ length: 7 }, () => null));
}

function cloneBoard(board) {
  return board.map((row) => [...row]);
}

class FixedRng {
  constructor(values) {
    this.values = [...values];
    this.index = 0;
  }

  next() {
    const value = this.values[this.index] ?? this.values.at(-1) ?? 0;
    this.index += 1;
    return value;
  }
}

function testMultipleSimultaneousClusters() {
  const board = emptyBoard();
  for (let col = 0; col < 5; col += 1) board[0][col] = 'plasma';
  for (let col = 2; col < 7; col += 1) board[6][col] = 'orb';

  const clusters = findWinningClusters(board, false);
  assert.equal(clusters.length, 2, 'two independent clusters must resolve in the same cascade');
  assert.deepEqual(clusters.map((cluster) => cluster.symbol).sort(), ['orb', 'plasma']);
  assert.ok(clusters.every((cluster) => cluster.size === 5));
}

function testWildHighestValueAssignment() {
  const board = emptyBoard();
  board[3][3] = 'wild';

  board[3][0] = 'plasma';
  board[3][1] = 'plasma';
  board[3][2] = 'plasma';
  board[2][2] = 'plasma';

  board[3][4] = 'comet';
  board[3][5] = 'comet';
  board[3][6] = 'comet';
  board[2][4] = 'comet';

  const clusters = findWinningClusters(board, true);
  assert.equal(clusters.length, 1, 'one shared Wild may only be assigned once');
  assert.equal(clusters[0].symbol, 'comet', 'shared Wild must choose the higher-value legal cluster');
  assert.equal(clusters[0].wildCells.length, 1);
  assert.deepEqual(clusters[0].wildCells[0], { row: 3, col: 3 });
}

function testOverlappingBombBlastsAndChainReactor() {
  const board = emptyBoard();
  for (let col = 1; col <= 5; col += 1) board[3][col] = 'plasma';
  board[2][2] = 'bomb';
  board[2][4] = 'bomb';

  const clusters = findWinningClusters(board, false);
  assert.equal(clusters.length, 1);
  const bombs = findTriggeredBombs(board, clusters);
  assert.equal(bombs.length, 2, 'both bombs adjacent to the winning cluster must trigger');

  const removal = buildRemovalMask(clusters, bombs);
  const naiveCellCount = clusters[0].cells.length + bombs.reduce((sum, bomb) => sum + bomb.blastCells.length, 0);
  assert.ok(removal.length < naiveCellCount, 'overlapping cluster/bomb blast cells must be de-duplicated');
  assert.equal(new Set(removal.map(({ row, col }) => `${row}:${col}`)).size, removal.length);

  const reactor = buildChaosEventOperation('chain_reactor', board, new FixedRng([0]));
  assert.ok(reactor.removeCells.some(({ row, col }) => row === 2 && col === 2));
  assert.ok(reactor.removeCells.some(({ row, col }) => row === 2 && col === 4));
  assert.equal(new Set(reactor.removeCells.map(({ row, col }) => `${row}:${col}`)).size, reactor.removeCells.length);
}

function testGravityFlip() {
  const board = emptyBoard();
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 7; col += 1) board[row][col] = (row + col) % 2 === 0 ? 'plasma' : 'orb';
  }

  const operation = buildChaosEventOperation('gravity_flip', board, new FixedRng([0.51]));
  assert.equal(operation.gravity, 'up');
  assert.equal(operation.removeCells.length, 7, 'Gravity Flip must clear exactly one complete row');
  assert.equal(new Set(operation.removeCells.map(({ row }) => row)).size, 1, 'Gravity Flip removal must be one row');
  assert.deepEqual(operation.board, board, 'Gravity Flip must not silently mutate symbols before removal');
}

function testMutation() {
  const board = emptyBoard();
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 7; col += 1) board[row][col] = col < 4 ? 'plasma' : 'orb';
  }
  const original = cloneBoard(board);
  const operation = buildChaosEventOperation('mutation', board, new FixedRng([0, 0]));

  assert.deepEqual(board, original, 'Mutation must not mutate the supplied source board in place');
  assert.ok(operation.board.flat().every((cell) => cell === 'orb'), 'fixed RNG mutation must convert the selected source symbol consistently');
  assert.equal(operation.removeCells.length, 0, 'Mutation is a transform, not an implicit clear');
}

function testChaosSwapIsReversible() {
  const board = Array.from({ length: 7 }, (_, row) =>
    Array.from({ length: 7 }, (_, col) => ((row * 7 + col) % 2 === 0 ? 'plasma' : 'orb'))
  );
  board[0][0] = 'comet';
  board[0][6] = 'crown';
  board[6][0] = 'diamond';
  board[6][6] = 'lightning';

  const horizontal = buildChaosEventOperation('chaos_swap', board, new FixedRng([0]));
  assert.equal(horizontal.board[0][0], board[0][6]);
  const horizontalBack = buildChaosEventOperation('chaos_swap', horizontal.board, new FixedRng([0]));
  assert.deepEqual(horizontalBack.board, board, 'applying the same horizontal swap twice must restore the board');

  const vertical = buildChaosEventOperation('chaos_swap', board, new FixedRng([0.9]));
  assert.deepEqual(vertical.board[0], board[6]);
  const verticalBack = buildChaosEventOperation('chaos_swap', vertical.board, new FixedRng([0.9]));
  assert.deepEqual(verticalBack.board, board, 'applying the same vertical swap twice must restore the board');
}

function testChainSevenChaosInvariant() {
  assert.equal(chainMultiplier(1), 1);
  assert.equal(chainMultiplier(2), 1.25);
  assert.equal(chainMultiplier(3), 1.5);
  assert.equal(chainMultiplier(4), 2);
  assert.equal(chainMultiplier(5), 3);
  assert.equal(chainMultiplier(6), 5);
  assert.equal(chainMultiplier(7), 5, 'Chain 7+ keeps the approved 5x payout multiplier while triggering CHAOS');

  let minimumPossibleMeterAtChainSeven = 0;
  for (let index = 1; index <= 7; index += 1) {
    minimumPossibleMeterAtChainSeven += clusterChaosEnergy(5) + chainChaosEnergy(index);
  }
  assert.ok(
    minimumPossibleMeterAtChainSeven >= CHAOS_METER_THRESHOLD,
    'seven valid minimum clusters must mathematically imply CHAOS even before the explicit index >= 7 engine guard'
  );
}

function findFeatureSeed(predicate, label, limit = 20_000) {
  for (let i = 0; i < limit; i += 1) {
    const seed = `5du-57-${label}:${i}`;
    const result = resolveSpin(seed, { recordBoards: true });
    if (predicate(result)) return { seed, result };
  }
  throw new Error(`Unable to find deterministic ${label} fixture within ${limit} seeds`);
}

function testRealEngineCoreAndRunReplay() {
  const core = findFeatureSeed(
    (result) => Boolean(
      result.chaosCore && (
        result.chaosCore.cascades.length > 0 ||
        result.chaosCore.chaosEvents.some((event) => event.cascades.length > 0) ||
        result.chaosCore.chaosRun?.rounds.some((round) => round.cascades.length > 0)
      )
    ),
    'core-cascade'
  );
  assert.deepEqual(resolveSpin(core.seed, { recordBoards: true }), core.result, 'CHAOS CORE cascade outcome must replay exactly');

  const run = findFeatureSeed(
    (result) => Boolean(
      result.chaosRun?.rounds.some((round) => round.cascades.length > 0) ||
      result.chaosCore?.chaosRun?.rounds.some((round) => round.cascades.length > 0)
    ),
    'chaos-run'
  );
  assert.deepEqual(resolveSpin(run.seed, { recordBoards: true }), run.result, 'CHAOS RUN outcome must replay exactly');
}

function testHardCapBoundaries() {
  assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER - 0.01), MAX_WIN_MULTIPLIER - 0.01);
  assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER), MAX_WIN_MULTIPLIER);
  assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER + 0.01), MAX_WIN_MULTIPLIER);
  assert.equal(applyMaxWinCap(Number.MAX_SAFE_INTEGER), MAX_WIN_MULTIPLIER);
}

testMultipleSimultaneousClusters();
testWildHighestValueAssignment();
testOverlappingBombBlastsAndChainReactor();
testGravityFlip();
testMutation();
testChaosSwapIsReversible();
testChainSevenChaosInvariant();
testRealEngineCoreAndRunReplay();
testHardCapBoundaries();

process.stdout.write('5DU-57 feature edge-case QA: PASS\n');
