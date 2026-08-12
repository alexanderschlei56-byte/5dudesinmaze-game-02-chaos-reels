import { BOARD_SIZE, MIN_CLUSTER_SIZE, clusterPayout } from "./config.js";
import {
  NORMAL_SYMBOLS,
  type Board,
  type ClusterWin,
  type NormalSymbol,
  type Position,
} from "./types.js";

const NORMAL_SET = new Set<string>(NORMAL_SYMBOLS);
const SYMBOL_PRIORITY = new Map<string, number>(
  NORMAL_SYMBOLS.map((symbol, index) => [symbol, index] as const),
);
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

function positionIndex(position: Position): number {
  return position.row * BOARD_SIZE + position.col;
}

function candidateSignature(candidate: ClusterWin): string {
  const first = [...candidate.cells].sort((a, b) => positionIndex(a) - positionIndex(b))[0];
  return `${String(SYMBOL_PRIORITY.get(candidate.symbol) ?? 99).padStart(2, "0")}:${String(
    first ? positionIndex(first) : 99,
  ).padStart(2, "0")}:${String(candidate.size).padStart(2, "0")}`;
}

function findNormalOnlyClusters(board: Board): ClusterWin[] {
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
            nextRow < 0 || nextRow >= BOARD_SIZE || nextCol < 0 || nextCol >= BOARD_SIZE ||
            visited.has(key(nextRow, nextCol)) || board[nextRow]?.[nextCol] !== start
          ) continue;
          visited.add(key(nextRow, nextCol));
          queue.push({ row: nextRow, col: nextCol });
        }
      }

      if (cells.length >= MIN_CLUSTER_SIZE) {
        wins.push({
          symbol: start,
          cells,
          wildCells: [],
          size: cells.length,
          basePayout: clusterPayout(start, cells.length),
        });
      }
    }
  }
  return wins;
}

function findWildCandidates(board: Board): ClusterWin[] {
  const candidates: ClusterWin[] = [];

  for (const symbol of NORMAL_SYMBOLS) {
    const visited = new Set<string>();
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const start = board[row]?.[col] ?? null;
        if ((start !== symbol && start !== "wild") || visited.has(key(row, col))) continue;

        const cells: Position[] = [];
        const wildCells: Position[] = [];
        const queue: Position[] = [{ row, col }];
        let containsNormal = false;
        visited.add(key(row, col));

        for (let cursor = 0; cursor < queue.length; cursor += 1) {
          const current = queue[cursor]!;
          const value = board[current.row]?.[current.col] ?? null;
          cells.push(current);
          if (value === symbol) containsNormal = true;
          if (value === "wild") wildCells.push(current);

          for (const [dr, dc] of DIRECTIONS) {
            const nextRow = current.row + dr;
            const nextCol = current.col + dc;
            if (nextRow < 0 || nextRow >= BOARD_SIZE || nextCol < 0 || nextCol >= BOARD_SIZE) continue;
            if (visited.has(key(nextRow, nextCol))) continue;
            const next = board[nextRow]?.[nextCol] ?? null;
            if (next !== symbol && next !== "wild") continue;
            visited.add(key(nextRow, nextCol));
            queue.push({ row: nextRow, col: nextCol });
          }
        }

        if (containsNormal && cells.length >= MIN_CLUSTER_SIZE) {
          candidates.push({
            symbol,
            cells,
            wildCells,
            size: cells.length,
            basePayout: clusterPayout(symbol, cells.length),
          });
        }
      }
    }
  }

  return candidates;
}

function selectHighestValueWildAssignment(candidates: ClusterWin[]): ClusterWin[] {
  const fixed = candidates.filter((candidate) => candidate.wildCells.length === 0);
  const flexible = candidates
    .filter((candidate) => candidate.wildCells.length > 0)
    .sort((a, b) => b.basePayout - a.basePayout || b.size - a.size || candidateSignature(a).localeCompare(candidateSignature(b)));

  const suffixUpperBound = Array.from({ length: flexible.length + 1 }, () => 0);
  for (let i = flexible.length - 1; i >= 0; i -= 1) {
    suffixUpperBound[i] = suffixUpperBound[i + 1]! + flexible[i]!.basePayout;
  }

  let bestValue = -1;
  let bestSize = -1;
  let bestSignature = "";
  let best: ClusterWin[] = [];

  function visit(index: number, usedWilds: Set<number>, selected: ClusterWin[], value: number, size: number): void {
    if (value + suffixUpperBound[index]! < bestValue) return;
    if (index >= flexible.length) {
      const signature = [...selected].map(candidateSignature).sort().join("|");
      if (
        value > bestValue ||
        (value === bestValue && size > bestSize) ||
        (value === bestValue && size === bestSize && (bestSignature === "" || signature < bestSignature))
      ) {
        bestValue = value;
        bestSize = size;
        bestSignature = signature;
        best = [...selected];
      }
      return;
    }

    const candidate = flexible[index]!;
    const wildIndexes = candidate.wildCells.map(positionIndex);
    if (!wildIndexes.some((wildIndex) => usedWilds.has(wildIndex))) {
      const nextUsed = new Set(usedWilds);
      for (const wildIndex of wildIndexes) nextUsed.add(wildIndex);
      selected.push(candidate);
      visit(index + 1, nextUsed, selected, value + candidate.basePayout, size + candidate.size);
      selected.pop();
    }
    visit(index + 1, usedWilds, selected, value, size);
  }

  visit(0, new Set<number>(), [], 0, 0);
  return [...fixed, ...best].sort((a, b) => candidateSignature(a).localeCompare(candidateSignature(b)));
}

export function findWinningClusters(board: Board, wildsEnabled = false): ClusterWin[] {
  if (!wildsEnabled) return findNormalOnlyClusters(board);
  return selectHighestValueWildAssignment(findWildCandidates(board));
}
