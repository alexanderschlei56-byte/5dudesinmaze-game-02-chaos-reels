import {
  BOARD_SIZE,
  CHAOS_BOMB_ENERGY,
  CHAOS_CORE_OUTCOME_WEIGHTS,
  CHAOS_CORE_OUTCOME_WEIGHT_TOTAL,
  CHAOS_CORE_TRIGGER_RATE,
  CHAOS_CORE_WILD_COUNT,
  CHAOS_EVENT_PAYOUT_SCALE,
  CHAOS_EVENT_WEIGHTS,
  CHAOS_EVENT_WEIGHT_TOTAL,
  CHAOS_MULTIPLIER_ENERGY,
  CHAOS_RUN_TRIGGER_RATE,
  CHAOS_SYMBOL_ENERGY,
  CHAOS_WILD_ENERGY,
  chainChaosEnergy,
  clusterChaosEnergy,
} from "./config.js";
import type { RandomSource } from "./rng.js";
import {
  CHAOS_CORE_OUTCOMES,
  CHAOS_EVENT_IDS,
  NORMAL_SYMBOLS,
  type Board,
  type BombActivation,
  type ChaosCoreOutcome,
  type ChaosEventId,
  type ChaosSymbolActivation,
  type ClusterWin,
  type GravityDirection,
  type MultiplierActivation,
  type Position,
} from "./types.js";
import { uniquePositions } from "./specials.js";

export interface ChaosEventOperation {
  event: ChaosEventId;
  board: Board;
  removeCells: Position[];
  gravity: GravityDirection;
  payoutScale: number;
}

function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

function randomIndex(rng: RandomSource, length: number): number {
  if (length <= 0) return 0;
  return Math.min(length - 1, Math.floor(rng.next() * length));
}

function chooseDistinctPositions(
  positions: Position[],
  count: number,
  rng: RandomSource,
): Position[] {
  const pool = [...positions];
  const chosen: Position[] = [];
  while (pool.length > 0 && chosen.length < count) {
    const index = randomIndex(rng, pool.length);
    const [position] = pool.splice(index, 1);
    if (position) chosen.push(position);
  }
  return chosen;
}

function nukeCells(rng: RandomSource): Position[] {
  const centerRow = randomIndex(rng, BOARD_SIZE);
  const centerCol = randomIndex(rng, BOARD_SIZE);
  const cells: Position[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      const row = centerRow + dr;
      const col = centerCol + dc;
      if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) continue;
      cells.push({ row, col });
    }
  }
  return uniquePositions(cells);
}

export function calculateCascadeChaosEnergy(
  cascadeIndex: number,
  clusters: ClusterWin[],
  bombs: BombActivation[],
  multipliers: MultiplierActivation[],
  chaosSymbols: ChaosSymbolActivation[],
): number {
  const clusterEnergy = clusters.reduce(
    (sum, cluster) => sum + clusterChaosEnergy(cluster.size),
    0,
  );
  const wildEnergy = clusters.reduce(
    (sum, cluster) => sum + cluster.wildCells.length * CHAOS_WILD_ENERGY,
    0,
  );

  return (
    clusterEnergy +
    wildEnergy +
    bombs.length * CHAOS_BOMB_ENERGY +
    multipliers.length * CHAOS_MULTIPLIER_ENERGY +
    chaosSymbols.length * CHAOS_SYMBOL_ENERGY +
    chainChaosEnergy(cascadeIndex)
  );
}

export function drawChaosEvent(rng: RandomSource): ChaosEventId {
  let roll = rng.next() * CHAOS_EVENT_WEIGHT_TOTAL;
  for (const event of CHAOS_EVENT_IDS) {
    roll -= CHAOS_EVENT_WEIGHTS[event];
    if (roll < 0) return event;
  }
  return CHAOS_EVENT_IDS[CHAOS_EVENT_IDS.length - 1]!;
}

export function drawChaosCoreOutcome(rng: RandomSource): ChaosCoreOutcome {
  let roll = rng.next() * CHAOS_CORE_OUTCOME_WEIGHT_TOTAL;
  for (const outcome of CHAOS_CORE_OUTCOMES) {
    roll -= CHAOS_CORE_OUTCOME_WEIGHTS[outcome];
    if (roll < 0) return outcome;
  }
  return CHAOS_CORE_OUTCOMES[CHAOS_CORE_OUTCOMES.length - 1]!;
}

export function shouldTriggerChaosRun(rng: RandomSource): boolean {
  return rng.next() < CHAOS_RUN_TRIGGER_RATE;
}

export function shouldTriggerChaosCore(rng: RandomSource): boolean {
  return rng.next() < CHAOS_CORE_TRIGGER_RATE;
}

export function buildChaosEventOperation(
  event: ChaosEventId,
  sourceBoard: Board,
  rng: RandomSource,
): ChaosEventOperation {
  const board = cloneBoard(sourceBoard);
  let removeCells: Position[] = [];
  let gravity: GravityDirection = "down";
  let payoutScale = CHAOS_EVENT_PAYOUT_SCALE;

  if (event === "nuke") {
    removeCells = nukeCells(rng);
  } else if (event === "gravity_flip") {
    const row = randomIndex(rng, BOARD_SIZE);
    removeCells = Array.from({ length: BOARD_SIZE }, (_, col) => ({ row, col }));
    gravity = "up";
  } else if (event === "mutation") {
    const counts = new Map<string, number>();
    for (const row of board) {
      for (const cell of row) {
        if (cell && NORMAL_SYMBOLS.includes(cell as (typeof NORMAL_SYMBOLS)[number])) {
          counts.set(cell, (counts.get(cell) ?? 0) + 1);
        }
      }
    }
    const present = NORMAL_SYMBOLS.filter((symbol) => (counts.get(symbol) ?? 0) > 0);
    if (present.length >= 2) {
      const source = present[randomIndex(rng, present.length)]!;
      const targets = present.filter((symbol) => symbol !== source);
      const target = targets[randomIndex(rng, targets.length)]!;
      for (let row = 0; row < BOARD_SIZE; row += 1) {
        for (let col = 0; col < BOARD_SIZE; col += 1) {
          if (board[row]?.[col] === source) board[row]![col] = target;
        }
      }
    }
  } else if (event === "chaos_swap") {
    if (rng.next() < 0.5) {
      for (let row = 0; row < BOARD_SIZE; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          const mirror = BOARD_SIZE - 1 - col;
          const left = board[row]?.[col] ?? null;
          board[row]![col] = board[row]?.[mirror] ?? null;
          board[row]![mirror] = left;
        }
      }
    } else {
      for (let row = 0; row < 3; row += 1) {
        const mirror = BOARD_SIZE - 1 - row;
        const top = [...board[row]!];
        board[row] = [...board[mirror]!];
        board[mirror] = top;
      }
    }
  } else if (event === "chain_reactor") {
    const bombs: Position[] = [];
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        if (board[row]?.[col] === "bomb") bombs.push({ row, col });
      }
    }
    if (bombs.length === 0) {
      removeCells = nukeCells(rng);
    } else {
      const blastCells: Position[] = [];
      for (const bomb of bombs) {
        for (let dr = -1; dr <= 1; dr += 1) {
          for (let dc = -1; dc <= 1; dc += 1) {
            const row = bomb.row + dr;
            const col = bomb.col + dc;
            if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) continue;
            blastCells.push({ row, col });
          }
        }
      }
      removeCells = uniquePositions(blastCells);
    }
  } else if (event === "overcharge") {
    const normalCells: Position[] = [];
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const value = board[row]?.[col] ?? null;
        if (value && NORMAL_SYMBOLS.includes(value as (typeof NORMAL_SYMBOLS)[number])) {
          normalCells.push({ row, col });
        }
      }
    }
    for (const position of chooseDistinctPositions(normalCells, 3, rng)) {
      board[position.row]![position.col] = "wild";
    }
    payoutScale *= 2;
  }

  return { event, board, removeCells: uniquePositions(removeCells), gravity, payoutScale };
}

export function buildChaosCoreWildBoard(sourceBoard: Board, rng: RandomSource): Board {
  const board = cloneBoard(sourceBoard);
  const normalCells: Position[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const value = board[row]?.[col] ?? null;
      if (value && NORMAL_SYMBOLS.includes(value as (typeof NORMAL_SYMBOLS)[number])) {
        normalCells.push({ row, col });
      }
    }
  }

  for (const position of chooseDistinctPositions(normalCells, CHAOS_CORE_WILD_COUNT, rng)) {
    board[position.row]![position.col] = "wild";
  }
  return board;
}
