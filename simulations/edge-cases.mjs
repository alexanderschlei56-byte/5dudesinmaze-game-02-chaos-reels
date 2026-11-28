import assert from "node:assert/strict";
import {
  BOARD_SIZE,
  MAX_WIN_MULTIPLIER,
  applyMaxWinCap,
  findScatterTrigger,
  generateBoard,
  resolveSpin,
  SeededRng,
} from "../math/dist/index.js";

assert.equal(applyMaxWinCap(0), 0);
assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER - 0.01), MAX_WIN_MULTIPLIER - 0.01);
assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER), MAX_WIN_MULTIPLIER);
assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER + 1), MAX_WIN_MULTIPLIER);
assert.equal(applyMaxWinCap(MAX_WIN_MULTIPLIER * 100), MAX_WIN_MULTIPLIER);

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

process.stdout.write("Edge-case validation passed: deterministic replay, recordBoards invariance, non-negative payouts, and 10,000x hard-cap invariants.\n");
