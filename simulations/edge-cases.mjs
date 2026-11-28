import assert from "node:assert/strict";
import {
  BOARD_SIZE,
  MAX_WIN_MULTIPLIER,
  applyMaxWinCap,
  findScatterTrigger,
  generateBoard,
  resolveSpin,
  resolveSpinWithTrace,
  SeededRng,
  settleStakePayout,
  simulate,
  STAKE_PAYOUT_MULTIPLIER_SCALE,
} from "../math/dist/index.js";

assert.equal(applyMaxWinCap(0), 0);
assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER - 0.01), MAX_WIN_MULTIPLIER - 0.01);
assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER), MAX_WIN_MULTIPLIER);
assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER + 1), MAX_WIN_MULTIPLIER);
assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER * 100), MAX_WIN_MULTIPLIER);

const stakeSettlementCases = [
  [0, 0], [0.04, 0], [0.04999975, 0], [0.05, 10], [0.05000025, 10],
  [1.24999975, 120], [1.25, 130], [1.25000025, 130], [1.286, 130],
  [96.44999999999999, 9650], [9999.94999975, 999990], [9999.95, 1000000],
  [MAX_WIN_MULTIPLIER, 1000000], [MAX_WIN_MULTIPLIER + 1, 1000000],
];
for (const [rawWin, payout] of stakeSettlementCases) assert.equal(settleStakePayout(rawWin), payout, `Settlement of ${rawWin}×`);
assert.throws(() => settleStakePayout(-1), /non-negative/);
assert.throws(() => settleStakePayout(Infinity), /finite/);

const settlementSeedPrefix = "chaos-reels-settlement-report";
const settlementSpins = 128;
const reported = simulate(settlementSpins, settlementSeedPrefix);
const outcomes = Array.from({ length: settlementSpins }, (_, id) =>
  resolveSpin(`${settlementSeedPrefix}:${id}`, { recordBoards: false }));
const paid = outcomes.map(({ totalWin }) => settleStakePayout(totalWin));
const totalPayoutUnits = paid.reduce((total, payout) => total + payout, 0);
const nonZeroHits = paid.filter((payout) => payout > 0).length;
const maxWinUnits = settleStakePayout(MAX_WIN_MULTIPLIER);
assert.equal(reported.totalWin, outcomes.reduce((total, { totalWin }) => total + totalWin, 0));
assert.deepEqual(reported.stakeSettlement, {
  payoutMultiplierScale: STAKE_PAYOUT_MULTIPLIER_SCALE,
  totalPayoutUnits,
  rtp: totalPayoutUnits / (STAKE_PAYOUT_MULTIPLIER_SCALE * settlementSpins),
  nonZeroHits,
  nonZeroHitRate: nonZeroHits / settlementSpins,
  maxWinCapHits: paid.filter((payout) => payout === maxWinUnits).length,
  maxObservedWin: Math.max(...paid) / STAKE_PAYOUT_MULTIPLIER_SCALE,
  winBandRates: Object.fromEntries([1, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000].map((band) => [
    `atLeast${band}x`, paid.filter((payout) => payout >= band * STAKE_PAYOUT_MULTIPLIER_SCALE).length / settlementSpins,
  ])),
});

const scatterBoard = Array.from({ length: BOARD_SIZE }, () =>
  Array.from({ length: BOARD_SIZE }, () => "plasma"),
);
scatterBoard[0][0] = "scatter";
scatterBoard[2][3] = "scatter";
scatterBoard[6][6] = "scatter";
const scatterTrigger = findScatterTrigger(scatterBoard);
assert.equal(scatterTrigger?.count, 3);
assert.equal(scatterTrigger?.pay, 2);
assert.equal(scatterTrigger?.freeSpins, 8);

const invalidScatterBoard = scatterBoard.map((row) => [...row]);
invalidScatterBoard[4][0] = "scatter";
assert.throws(
  () => findScatterTrigger(invalidScatterBoard),
  /contains more than 1 scatter symbol/,
);

const replaySeeds = [
  "edge-replay-base",
  "edge-replay-chaos",
  "edge-replay-core",
  "edge-replay-run",
  "edge-replay-specials",
];

for (const seed of replaySeeds) {
  const first = resolveSpin(seed, { recordBoards: true });
  const second = resolveSpin(seed, { recordBoards: true });
  assert.deepEqual(second, first, `Replay mismatch for ${seed}`);

  const compact = resolveSpin(seed, { recordBoards: false });
  assert.equal(compact.totalWin, first.totalWin, `recordBoards changed payout for ${seed}`);
  assert.equal(compact.chaosMeter, first.chaosMeter, `recordBoards changed Chaos Meter for ${seed}`);
  assert.equal(compact.capped, first.capped, `recordBoards changed cap state for ${seed}`);
  assert.ok(first.totalWin <= MAX_WIN_MULTIPLIER, `Max-win overflow for ${seed}`);
}

const scatterCoreSeed = "chaos-reels-post-scatter-boards-241309";
const recordedScatterCore = resolveSpin(scatterCoreSeed, { recordBoards: true });
const compactScatterCore = resolveSpin(scatterCoreSeed, { recordBoards: false });
assert.ok(recordedScatterCore.freeSpins?.finalBoard, "Seed must include a recorded Free Spins result");
assert.equal(recordedScatterCore.chaosCore?.outcome, "wild_burst");
assert.equal(compactScatterCore.freeSpins?.finalBoard, undefined, "Compact result must omit the Free Spins board");
assert.equal(compactScatterCore.chaosCoreWin, recordedScatterCore.chaosCoreWin, "CHAOS CORE must use the last Free Spins board in both modes");
assert.equal(compactScatterCore.totalWin, recordedScatterCore.totalWin, "Recording boards must not change the paid result");

function assertFullBoard(board) {
  assert.equal(board.length, BOARD_SIZE);
  for (const row of board) {
    assert.equal(row.length, BOARD_SIZE);
    assert.ok(row.every((symbol) => symbol !== null));
  }
}

function assertTraceSequence(sequence) {
  assertFullBoard(sequence.initialBoard);
  assertFullBoard(sequence.finalBoard);
  let previousBoard = sequence.initialBoard;
  for (const cascade of sequence.cascades) {
    assert.deepEqual(cascade.boardBefore, previousBoard);
    assertFullBoard(cascade.boardAfterRefill);
    for (const { row, col } of cascade.removedCells) {
      assert.equal(cascade.boardAfterRemoval[row][col], null);
    }
    previousBoard = cascade.boardAfterRefill;
  }
  assert.deepEqual(sequence.finalBoard, previousBoard);
}

function traceFixture(seed) {
  const { result, trace } = resolveSpinWithTrace(seed);
  assert.deepEqual(result, resolveSpin(seed), `Tracing changed recorded results for ${seed}`);
  const compact = resolveSpin(seed, { recordBoards: false });
  for (const key of ["totalWin", "baseWin", "scatterWin", "freeSpinsWin", "chaosEventWin", "chaosRunWin", "chaosCoreWin", "capped"]) {
    assert.equal(compact[key], result[key], `${key} diverged in compact mode for ${seed}`);
  }
  assert.ok(!("trace" in result) && !("trace" in compact));
  assert.equal(compact.finalBoard, undefined);
  assert.ok(compact.cascades.every((cascade) => !cascade.boardBefore && !cascade.boardAfterRefill));
  assert.equal(trace[0].type, "base");
  assertTraceSequence(trace[0].sequence);
  return trace;
}

const noWinTrace = traceFixture("stake-publisher-audit-1");
assert.equal(noWinTrace.length, 1);
assert.equal(noWinTrace[0].sequence.cascades.length, 0);
assert.equal(noWinTrace[0].sequence.totalWin, 0);

const scatterTrace = traceFixture(scatterCoreSeed);
assert.deepEqual(scatterTrace.map(({ type }) => type), ["base", "scatter_award", "free_spins", "chaos_core"]);
const [, scatterAward, freeSpins, scatterCore] = scatterTrace;
assert.deepEqual(scatterAward.board, scatterTrace[0].sequence.finalBoard);
assert.deepEqual(scatterAward.trigger, recordedScatterCore.scatterTrigger);
assert.equal(freeSpins.rounds.length, scatterAward.trigger.freeSpins);
assert.ok(freeSpins.rounds.some((round) => round.sequence.cascades.length === 0));
for (const round of freeSpins.rounds) assertTraceSequence(round.sequence);
assert.deepEqual(scatterCore.boardBefore, freeSpins.rounds.at(-1).sequence.finalBoard);

const doubleChaos = traceFixture("stake-publisher-audit-63").find((step) => step.type === "chaos_core");
assert.equal(doubleChaos.outcome, "double_chaos");
assert.deepEqual(doubleChaos.steps.map(({ event }) => event), ["chaos_swap", "chain_reactor"]);
for (const step of doubleChaos.steps) assertTraceSequence(step.sequence);
assert.deepEqual(doubleChaos.steps[1].boardBefore, doubleChaos.steps[0].sequence.finalBoard);

const noWinRebuildTrace = traceFixture("stake-publisher-audit-2686");
assert.equal(noWinRebuildTrace[0].sequence.cascades.length, 0);
const noWinRebuild = noWinRebuildTrace.find((step) => step.type === "chaos_core");
assert.equal(noWinRebuild.totalWin, 0);
assert.notDeepEqual(noWinRebuild.finalBoard, noWinRebuildTrace[0].sequence.initialBoard);
assert.ok(noWinRebuild.steps.every((step) => step.sequence.cascades.length === 0));
for (const step of noWinRebuild.steps) assertTraceSequence(step.sequence);

const rebuild = traceFixture("stake-publisher-audit-21054").find((step) => step.type === "chaos_core");
assert.equal(rebuild.outcome, "board_rebuild");
assert.deepEqual(rebuild.steps.map(({ rebuildRound }) => rebuildRound), [1, 2, 3]);
assert.notDeepEqual(rebuild.steps[0].sequence.finalBoard, rebuild.steps[1].sequence.initialBoard);
for (const step of rebuild.steps) assertTraceSequence(step.sequence);

const nestedCoreRun = traceFixture("stake-publisher-audit-33010").find((step) => step.type === "chaos_core");
assert.equal(nestedCoreRun.outcome, "chaos_run");
assert.equal(nestedCoreRun.steps[0].type, "chaos_run");
for (const round of nestedCoreRun.steps[0].rounds) {
  assertTraceSequence(round.sequence);
  assert.equal(round.sequence.cascades.length, 0);
  assert.equal(round.livesAfter, round.livesBefore - 1);
}

const runBeforeCore = traceFixture("stake-publisher-audit-132950");
assert.deepEqual(runBeforeCore.map(({ type }) => type), ["base", "chaos_event", "chaos_run", "chaos_core"]);

const gravityFlip = traceFixture("stake-publisher-audit-1573").find((step) => step.type === "chaos_event");
assert.equal(gravityFlip.event, "gravity_flip");
assert.equal(gravityFlip.sequence.gravity, "up");
assert.equal(gravityFlip.removedCells.length, BOARD_SIZE);
assertTraceSequence(gravityFlip.sequence);
for (const { row, col } of gravityFlip.removedCells) assert.equal(gravityFlip.boardAfterRemoval[row][col], null);

for (let i = 0; i < 5000; i += 1) {
  const result = resolveSpin(`edge-range:${i}`, { recordBoards: false });
  assert.ok(result.totalWin >= 0, `Negative payout at edge-range:${i}`);
  assert.ok(result.totalWin <= MAX_WIN_MULTIPLIER, `Max-win overflow at edge-range:${i}`);
  if (result.capped) {
    assert.equal(result.totalWin, MAX_WIN_MULTIPLIER, `Capped spin did not end at hard cap: edge-range:${i}`);
  }
}

const scatterRng = new SeededRng("edge-scatter-column-limit");
for (let i = 0; i < 1000; i += 1) {
  const board = generateBoard(scatterRng);
  for (let col = 0; col < BOARD_SIZE; col += 1) {
    let scatterCount = 0;
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      if (board[row][col] === "scatter") scatterCount += 1;
    }
    assert.ok(scatterCount <= 1, `Generated board contains multiple scatters on reel ${col + 1}`);
  }
}

process.stdout.write("Edge-case validation passed: deterministic replay, ordered outcome tracing, recordBoards invariance, non-negative payouts, and 10,000x hard-cap invariants.\n");
