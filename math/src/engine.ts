import { BOARD_SIZE, MAX_WIN_MULTIPLIER, chainMultiplier } from "./config.js";
import { findWinningClusters } from "./cluster.js";
import { drawSymbol, SeededRng, type RandomSource } from "./rng.js";
import {
  buildRemovalMask,
  combinedSpecialMultiplier,
  findActivatedMultipliers,
  findTriggeredBombs,
} from "./specials.js";
import type { Board, CascadeResult, EngineOptions, Position, SpinResult } from "./types.js";

function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

export function generateBoard(rng: RandomSource): Board {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => drawSymbol(rng)),
  );
}

function removeCells(board: Board, positions: Position[]): Board {
  const next = cloneBoard(board);
  for (const position of positions) next[position.row]![position.col] = null;
  return next;
}

function applyGravityAndRefill(board: Board, rng: RandomSource): Board {
  const next: Board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null),
  );

  for (let col = 0; col < BOARD_SIZE; col += 1) {
    const survivors = board
      .map((row) => row[col] ?? null)
      .filter((cell): cell is NonNullable<typeof cell> => cell !== null);

    let writeRow = BOARD_SIZE - 1;
    for (let i = survivors.length - 1; i >= 0; i -= 1) {
      next[writeRow]![col] = survivors[i]!;
      writeRow -= 1;
    }

    while (writeRow >= 0) {
      next[writeRow]![col] = drawSymbol(rng);
      writeRow -= 1;
    }
  }

  return next;
}

export function resolveSpin(seed: string, options: EngineOptions = {}): SpinResult {
  const rng = new SeededRng(seed);
  const recordBoards = options.recordBoards ?? true;
  const maxCascades = options.maxCascades ?? 100;
  const specialsEnabled = options.specialsEnabled ?? true;

  let board = generateBoard(rng);
  let totalWin = 0;
  let capped = false;
  let chaosThresholdReached = false;
  const cascades: CascadeResult[] = [];

  for (let index = 1; index <= maxCascades; index += 1) {
    const clusters = findWinningClusters(board, specialsEnabled);
    if (clusters.length === 0) break;

    const chain = chainMultiplier(index);
    const bombs = specialsEnabled ? findTriggeredBombs(board, clusters) : [];
    const multipliers = specialsEnabled ? findActivatedMultipliers(board, bombs, rng) : [];
    const specialMultiplier = specialsEnabled ? combinedSpecialMultiplier(multipliers) : 1;
    const rawWin = clusters.reduce((sum, cluster) => sum + cluster.basePayout, 0);
    const cascadeWin = rawWin * chain * specialMultiplier;
    const removedCells = buildRemovalMask(clusters, bombs);
    const boardBefore = recordBoards ? cloneBoard(board) : undefined;
    const removed = removeCells(board, removedCells);
    const boardAfterRemoval = recordBoards ? cloneBoard(removed) : undefined;
    board = applyGravityAndRefill(removed, rng);
    const boardAfterRefill = recordBoards ? cloneBoard(board) : undefined;

    if (index >= 7) chaosThresholdReached = true;

    cascades.push({
      index,
      chainMultiplier: chain,
      specialMultiplier,
      chaosThresholdReached: index >= 7,
      clusters,
      bombs,
      multipliers,
      removedCells,
      rawWin,
      cascadeWin,
      ...(boardBefore ? { boardBefore } : {}),
      ...(boardAfterRemoval ? { boardAfterRemoval } : {}),
      ...(boardAfterRefill ? { boardAfterRefill } : {}),
    });

    totalWin += cascadeWin;
    if (totalWin >= MAX_WIN_MULTIPLIER) {
      totalWin = MAX_WIN_MULTIPLIER;
      capped = true;
      break;
    }
  }

  return {
    seed,
    totalWin,
    capped,
    chaosThresholdReached,
    cascades,
    ...(recordBoards ? { finalBoard: cloneBoard(board) } : {}),
  };
}
