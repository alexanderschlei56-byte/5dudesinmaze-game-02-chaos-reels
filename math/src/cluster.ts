import { BOARD_SIZE, MIN_CLUSTER_SIZE, clusterPayout } from "./config.js";
import {
  NORMAL_SYMBOLS,
  type Board,
  type ClusterWin,
  type NormalSymbol,
  type Position,
} from "./types.js";

const NORMAL_SET = new Set<string>(NORMAL_SYMBOLS);
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function isNormalSymbol(value: string | null): value is NormalSymbol {
  return value !== null && NORMAL_SET.has(value);
}

function key(row: number, col: number): string {
  return `${row}:${col}`;
}

export function findWinningClusters(board: Board): ClusterWin[] {
  const visited = new Set<string>();
  const wins: ClusterWin[] = [];

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const start = board[row]?.[col] ?? null;
      if (!isNormalSymbol(start) || visited.has(key(row, col))) continue;

      const cells: Position[] = [];
      const queue: Position[] = [{ row, col }];
      visited.add(key(row, col));

      for (let cursor = 0; cursor < queue.length; cursor += 1) {
        const current = queue[cursor]!;
        cells.push(current);

        for (const [dr, dc] of DIRECTIONS) {
          const nextRow = current.row + dr;
          const nextCol = current.col + dc;
          if (
            nextRow < 0 ||
            nextRow >= BOARD_SIZE ||
            nextCol < 0 ||
            nextCol >= BOARD_SIZE
          ) {
            continue;
          }
          if (visited.has(key(nextRow, nextCol))) continue;
          if (board[nextRow]?.[nextCol] !== start) continue;
          visited.add(key(nextRow, nextCol));
          queue.push({ row: nextRow, col: nextCol });
        }
      }

      if (cells.length >= MIN_CLUSTER_SIZE) {
        wins.push({
          symbol: start,
          cells,
          size: cells.length,
          basePayout: clusterPayout(start, cells.length),
        });
      }
    }
  }

  return wins;
}
