import {
  BOARD_SIZE,
  SCATTER_MAX_PER_REEL,
  SCATTER_PAYTABLE,
  SCATTER_TRIGGER_COUNT,
} from "./config.js";
import { drawMultiplierValue, type RandomSource } from "./rng.js";
import type {
  Board,
  BombActivation,
  ChaosSymbolActivation,
  ClusterWin,
  MultiplierActivation,
  Position,
  ScatterTrigger,
} from "./types.js";

function positionIndex(position: Position): number {
  return position.row * BOARD_SIZE + position.col;
}

function sortPositions(positions: Position[]): Position[] {
  return [...positions].sort((a, b) => positionIndex(a) - positionIndex(b));
}

export function uniquePositions(positions: Position[]): Position[] {
  const seen = new Set<number>();
  const unique: Position[] = [];
  for (const position of positions) {
    const index = positionIndex(position);
    if (seen.has(index)) continue;
    seen.add(index);
    unique.push(position);
  }
  return sortPositions(unique);
}

export function findTriggeredBombs(board: Board, clusters: ClusterWin[]): BombActivation[] {
  const clusterCells = clusters.flatMap((cluster) => cluster.cells);
  const bombs: BombActivation[] = [];

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if (board[row]?.[col] !== "bomb") continue;
      const isAdjacent = clusterCells.some(
        (cell) => Math.abs(cell.row - row) <= 1 && Math.abs(cell.col - col) <= 1,
      );
      if (!isAdjacent) continue;

      const blastCells: Position[] = [];
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const blastRow = row + dr;
          const blastCol = col + dc;
          if (blastRow < 0 || blastRow >= BOARD_SIZE || blastCol < 0 || blastCol >= BOARD_SIZE) continue;
          blastCells.push({ row: blastRow, col: blastCol });
        }
      }

      bombs.push({ position: { row, col }, blastCells: sortPositions(blastCells) });
    }
  }

  return bombs;
}

export function findActivatedMultipliers(
  board: Board,
  bombs: BombActivation[],
  rng: RandomSource,
): MultiplierActivation[] {
  const blastCells = uniquePositions(bombs.flatMap((bomb) => bomb.blastCells));
  const multiplierPositions = blastCells.filter(
    (position) => board[position.row]?.[position.col] === "multiplier",
  );

  return multiplierPositions.map((position) => ({
    position,
    value: drawMultiplierValue(rng),
  }));
}

export function findActivatedChaosSymbols(
  board: Board,
  clusters: ClusterWin[],
  bombs: BombActivation[],
): ChaosSymbolActivation[] {
  const referenceCells = uniquePositions([
    ...clusters.flatMap((cluster) => cluster.cells),
    ...bombs.flatMap((bomb) => bomb.blastCells),
  ]);
  const activations: ChaosSymbolActivation[] = [];

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if (board[row]?.[col] !== "chaos") continue;
      const isAdjacent = referenceCells.some(
        (cell) => Math.abs(cell.row - row) <= 1 && Math.abs(cell.col - col) <= 1,
      );
      if (isAdjacent) activations.push({ position: { row, col } });
    }
  }

  return activations;
}

export function combinedSpecialMultiplier(activations: MultiplierActivation[]): number {
  return activations.reduce((product, activation) => product * activation.value, 1);
}

export function findScatterTrigger(board: Board): ScatterTrigger | null {
  const positions: Position[] = [];

  for (let col = 0; col < BOARD_SIZE; col += 1) {
    const reelPositions: Position[] = [];
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      if (board[row]?.[col] === "scatter") reelPositions.push({ row, col });
    }
    if (reelPositions.length > SCATTER_MAX_PER_REEL) {
      throw new Error(`Reel ${col + 1} contains more than ${SCATTER_MAX_PER_REEL} scatter symbol`);
    }
    positions.push(...reelPositions);
  }

  if (positions.length < SCATTER_TRIGGER_COUNT) return null;
  const tableEntry = SCATTER_PAYTABLE[positions.length] ?? SCATTER_PAYTABLE[BOARD_SIZE];
  if (!tableEntry) throw new Error(`Missing scatter paytable entry for ${positions.length} scatters`);
  return {
    positions: sortPositions(positions),
    count: positions.length,
    pay: tableEntry.pay,
    freeSpins: tableEntry.freeSpins,
  };
}

export function buildRemovalMask(
  clusters: ClusterWin[],
  bombs: BombActivation[],
  chaosSymbols: ChaosSymbolActivation[] = [],
): Position[] {
  return uniquePositions([
    ...clusters.flatMap((cluster) => cluster.cells),
    ...bombs.flatMap((bomb) => bomb.blastCells),
    ...chaosSymbols.map((activation) => activation.position),
  ]);
}
