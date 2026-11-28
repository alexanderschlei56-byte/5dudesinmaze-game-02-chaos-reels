import {
  BOARD_SIZE,
  CHAOS_CORE_REBUILD_PAYOUT_SCALE,
  CHAOS_CORE_REBUILD_ROUNDS,
  CHAOS_CORE_WILD_PAYOUT_SCALE,
  CHAOS_METER_THRESHOLD,
  CHAOS_RUN_LEVEL_MULTIPLIERS,
  CHAOS_RUN_MAX_LIVES,
  CHAOS_RUN_MAX_ROUNDS,
  CHAOS_RUN_PAYOUT_SCALE,
  CHAOS_RUN_STARTING_LIVES,
  MAX_WIN_MULTIPLIER,
  applyMaxWinCap,
  chainMultiplier,
} from "./config.js";
import { findWinningClusters } from "./cluster.js";
import {
  buildChaosCoreWildBoard,
  buildChaosEventOperation,
  calculateCascadeChaosEnergy,
  drawChaosCoreOutcome,
  drawChaosEvent,
  shouldTriggerChaosCore,
  shouldTriggerChaosRun,
} from "./chaos.js";
import { drawSymbol, SeededRng, type RandomSource } from "./rng.js";
import {
  buildRemovalMask,
  combinedSpecialMultiplier,
  findActivatedChaosSymbols,
  findActivatedMultipliers,
  findScatterTrigger,
  findTriggeredBombs,
} from "./specials.js";
import type {
  Board,
  CascadeResult,
  CascadeSource,
  ChaosCoreResult,
  ChaosEventResult,
  ChaosRunResult,
  ChaosRunRound,
  EngineOptions,
  FreeSpinsResult,
  FreeSpinsRound,
  GravityDirection,
  Position,
  ScatterTrigger,
  SpinResult,
  SymbolId,
} from "./types.js";

interface CascadeSequenceOptions {
  source: CascadeSource;
  payoutScale: number;
  gravity: GravityDirection;
  recordBoards: boolean;
  maxCascades: number;
  specialsEnabled: boolean;
  countChaosEnergy: boolean;
}

interface CascadeSequenceResult {
  totalWin: number;
  chaosMeter: number;
  chaosThresholdReached: boolean;
  cascades: CascadeResult[];
  finalBoard: Board;
}

function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

export function generateBoard(rng: RandomSource): Board {
  const board: Board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null),
  );

  for (let col = 0; col < BOARD_SIZE; col += 1) {
    let hasScatter = false;
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      const symbol = drawSymbol(rng, { allowScatter: !hasScatter });
      board[row]![col] = symbol;
      if (symbol === "scatter") hasScatter = true;
    }
  }

  return board;
}

function drawColumnSymbol(rng: RandomSource, existingSymbols: readonly SymbolId[]): SymbolId {
  return drawSymbol(rng, { allowScatter: !existingSymbols.includes("scatter") });
}

function removeCells(board: Board, positions: Position[]): Board {
  const next = cloneBoard(board);
  for (const position of positions) next[position.row]![position.col] = null;
  return next;
}

function applyGravityAndRefill(
  board: Board,
  rng: RandomSource,
  direction: GravityDirection = "down",
): Board {
  const next: Board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null),
  );

  for (let col = 0; col < BOARD_SIZE; col += 1) {
    const survivors = board
      .map((row) => row[col] ?? null)
      .filter((cell): cell is NonNullable<typeof cell> => cell !== null);

    if (direction === "down") {
      let writeRow = BOARD_SIZE - 1;
      for (let i = survivors.length - 1; i >= 0; i -= 1) {
        next[writeRow]![col] = survivors[i]!;
        writeRow -= 1;
      }
      while (writeRow >= 0) {
        const columnSymbols = next
          .map((row) => row[col])
          .filter((cell): cell is SymbolId => cell !== null);
        next[writeRow]![col] = drawColumnSymbol(rng, columnSymbols);
        writeRow -= 1;
      }
    } else {
      let writeRow = 0;
      for (const survivor of survivors) {
        next[writeRow]![col] = survivor;
        writeRow += 1;
      }
      while (writeRow < BOARD_SIZE) {
        const columnSymbols = next
          .map((row) => row[col])
          .filter((cell): cell is SymbolId => cell !== null);
        next[writeRow]![col] = drawColumnSymbol(rng, columnSymbols);
        writeRow += 1;
      }
    }
  }

  return next;
}

function resolveCascadeSequence(
  initialBoard: Board,
  rng: RandomSource,
  options: CascadeSequenceOptions,
): CascadeSequenceResult {
  let board = cloneBoard(initialBoard);
  let totalWin = 0;
  let chaosMeter = 0;
  let chaosThresholdReached = false;
  const cascades: CascadeResult[] = [];

  for (let index = 1; index <= options.maxCascades; index += 1) {
    const clusters = findWinningClusters(board, options.specialsEnabled);
    if (clusters.length === 0) break;

    const chain = chainMultiplier(index);
    const bombs = options.specialsEnabled ? findTriggeredBombs(board, clusters) : [];
    const multipliers = options.specialsEnabled ? findActivatedMultipliers(board, bombs, rng) : [];
    const chaosSymbols = options.specialsEnabled
      ? findActivatedChaosSymbols(board, clusters, bombs)
      : [];
    const specialMultiplier = options.specialsEnabled
      ? combinedSpecialMultiplier(multipliers)
      : 1;
    const rawWin = clusters.reduce((sum, cluster) => sum + cluster.basePayout, 0);
    const cascadeWin = rawWin * chain * specialMultiplier * options.payoutScale;
    const chaosEnergy = options.countChaosEnergy
      ? calculateCascadeChaosEnergy(index, clusters, bombs, multipliers, chaosSymbols)
      : 0;
    chaosMeter += chaosEnergy;
    if (options.countChaosEnergy && (chaosMeter >= CHAOS_METER_THRESHOLD || index >= 7)) {
      chaosThresholdReached = true;
    }

    const removedCells = buildRemovalMask(clusters, bombs, chaosSymbols);
    const boardBefore = options.recordBoards ? cloneBoard(board) : undefined;
    const removed = removeCells(board, removedCells);
    const boardAfterRemoval = options.recordBoards ? cloneBoard(removed) : undefined;
    board = applyGravityAndRefill(removed, rng, options.gravity);
    const boardAfterRefill = options.recordBoards ? cloneBoard(board) : undefined;

    cascades.push({
      source: options.source,
      index,
      chainMultiplier: chain,
      specialMultiplier,
      payoutScale: options.payoutScale,
      chaosThresholdReached: options.countChaosEnergy && (chaosMeter >= CHAOS_METER_THRESHOLD || index >= 7),
      chaosEnergy,
      clusters,
      bombs,
      multipliers,
      chaosSymbols,
      removedCells,
      rawWin,
      cascadeWin,
      ...(boardBefore ? { boardBefore } : {}),
      ...(boardAfterRemoval ? { boardAfterRemoval } : {}),
      ...(boardAfterRefill ? { boardAfterRefill } : {}),
    });

    totalWin += cascadeWin;
    if (totalWin >= MAX_WIN_MULTIPLIER) {
      totalWin = applyMaxWinCap(totalWin);
      break;
    }
  }

  return { totalWin, chaosMeter, chaosThresholdReached, cascades, finalBoard: board };
}

function resolveChaosEvent(
  sourceBoard: Board,
  rng: RandomSource,
  recordBoards: boolean,
  maxCascades: number,
  specialsEnabled: boolean,
): ChaosEventResult {
  const event = drawChaosEvent(rng);
  const operation = buildChaosEventOperation(event, sourceBoard, rng);
  const boardBefore = recordBoards ? cloneBoard(sourceBoard) : undefined;
  let transformedBoard = cloneBoard(operation.board);
  if (operation.removeCells.length > 0) {
    transformedBoard = applyGravityAndRefill(
      removeCells(transformedBoard, operation.removeCells),
      rng,
      operation.gravity,
    );
  }
  const boardAfterTransform = recordBoards ? cloneBoard(transformedBoard) : undefined;
  const sequence = resolveCascadeSequence(transformedBoard, rng, {
    source: "chaos_event",
    payoutScale: operation.payoutScale,
    gravity: operation.gravity,
    recordBoards,
    maxCascades,
    specialsEnabled,
    countChaosEnergy: false,
  });

  return {
    event,
    totalWin: sequence.totalWin,
    cascades: sequence.cascades,
    ...(boardBefore ? { boardBefore } : {}),
    ...(boardAfterTransform ? { boardAfterTransform } : {}),
    finalBoard: cloneBoard(sequence.finalBoard),
  };
}

function resolveChaosRun(
  rng: RandomSource,
  recordBoards: boolean,
  maxCascades: number,
  specialsEnabled: boolean,
): ChaosRunResult {
  let lives = CHAOS_RUN_STARTING_LIVES;
  let level = 0;
  let totalWin = 0;
  const rounds: ChaosRunRound[] = [];

  for (let round = 1; round <= CHAOS_RUN_MAX_ROUNDS && lives > 0; round += 1) {
    const livesBefore = lives;
    const roundLevel = level;
    const levelMultiplier = CHAOS_RUN_LEVEL_MULTIPLIERS[roundLevel] ?? 1;
    const sequence = resolveCascadeSequence(generateBoard(rng), rng, {
      source: "chaos_run",
      payoutScale: CHAOS_RUN_PAYOUT_SCALE * levelMultiplier,
      gravity: "down",
      recordBoards,
      maxCascades,
      specialsEnabled,
      countChaosEnergy: false,
    });

    if (sequence.cascades.length > 0) {
      level = Math.min(CHAOS_RUN_LEVEL_MULTIPLIERS.length - 1, level + 1);
      if (sequence.cascades.length >= 4) lives = Math.min(CHAOS_RUN_MAX_LIVES, lives + 1);
    } else {
      lives -= 1;
    }

    totalWin += sequence.totalWin;
    rounds.push({
      round,
      level: roundLevel,
      livesBefore,
      livesAfter: lives,
      totalWin: sequence.totalWin,
      cascades: sequence.cascades,
    });
    if (totalWin >= MAX_WIN_MULTIPLIER) {
      totalWin = applyMaxWinCap(totalWin);
      break;
    }
  }

  return { totalWin, rounds, finalLevel: level, finalLives: lives };
}

function resolveFreeSpins(
  trigger: ScatterTrigger,
  rng: RandomSource,
  recordBoards: boolean,
  maxCascades: number,
  specialsEnabled: boolean,
): { outcome: FreeSpinsResult; finalBoard: Board | undefined } {
  let totalWin = 0;
  let finalBoard: Board | undefined;
  const rounds: FreeSpinsRound[] = [];

  for (let spin = 1; spin <= trigger.freeSpins; spin += 1) {
    const sequence = resolveCascadeSequence(generateBoard(rng), rng, {
      source: "free_spins",
      payoutScale: 1,
      gravity: "down",
      recordBoards,
      maxCascades,
      specialsEnabled,
      countChaosEnergy: false,
    });

    totalWin += sequence.totalWin;
    finalBoard = sequence.finalBoard;
    rounds.push({
      spin,
      spinsRemaining: trigger.freeSpins - spin,
      totalWin: sequence.totalWin,
      cascades: sequence.cascades,
    });

    if (totalWin >= MAX_WIN_MULTIPLIER) {
      totalWin = applyMaxWinCap(totalWin);
      break;
    }
  }

  return {
    outcome: {
      trigger,
      scatterWin: trigger.pay,
      totalWin,
      rounds,
      ...(recordBoards && finalBoard ? { finalBoard: cloneBoard(finalBoard) } : {}),
    },
    finalBoard,
  };
}

function resolveChaosCore(
  sourceBoard: Board,
  rng: RandomSource,
  recordBoards: boolean,
  maxCascades: number,
  specialsEnabled: boolean,
): ChaosCoreResult {
  const outcome = drawChaosCoreOutcome(rng);
  const cascades: CascadeResult[] = [];
  const chaosEvents: ChaosEventResult[] = [];
  let chaosRun: ChaosRunResult | undefined;
  let totalWin = 0;
  let finalBoard = cloneBoard(sourceBoard);

  if (outcome === "wild_burst") {
    const wildBoard = buildChaosCoreWildBoard(sourceBoard, rng);
    const sequence = resolveCascadeSequence(wildBoard, rng, {
      source: "chaos_core",
      payoutScale: CHAOS_CORE_WILD_PAYOUT_SCALE,
      gravity: "down",
      recordBoards,
      maxCascades,
      specialsEnabled,
      countChaosEnergy: false,
    });
    cascades.push(...sequence.cascades);
    totalWin += sequence.totalWin;
    finalBoard = sequence.finalBoard;
  } else if (outcome === "board_rebuild") {
    for (let round = 0; round < CHAOS_CORE_REBUILD_ROUNDS; round += 1) {
      const sequence = resolveCascadeSequence(generateBoard(rng), rng, {
        source: "chaos_core",
        payoutScale: CHAOS_CORE_REBUILD_PAYOUT_SCALE,
        gravity: "down",
        recordBoards,
        maxCascades,
        specialsEnabled,
        countChaosEnergy: false,
      });
      cascades.push(...sequence.cascades);
      totalWin += sequence.totalWin;
      finalBoard = sequence.finalBoard;
    }
  } else if (outcome === "double_chaos") {
    for (let eventIndex = 0; eventIndex < 2; eventIndex += 1) {
      const event = resolveChaosEvent(finalBoard, rng, recordBoards, maxCascades, specialsEnabled);
      chaosEvents.push(event);
      totalWin += event.totalWin;
      finalBoard = event.finalBoard ?? finalBoard;
    }
  } else {
    chaosRun = resolveChaosRun(rng, recordBoards, maxCascades, specialsEnabled);
    totalWin += chaosRun.totalWin;
  }

  return {
    outcome,
    totalWin: applyMaxWinCap(totalWin),
    cascades,
    chaosEvents,
    ...(chaosRun ? { chaosRun } : {}),
    finalBoard: cloneBoard(finalBoard),
  };
}

export function resolveSpin(seed: string, options: EngineOptions = {}): SpinResult {
  const rng = new SeededRng(seed);
  const recordBoards = options.recordBoards ?? true;
  const maxCascades = options.maxCascades ?? 100;
  const specialsEnabled = options.specialsEnabled ?? true;
  const chaosEnabled = options.chaosEnabled ?? true;
  const coreEnabled = options.coreEnabled ?? true;

  const base = resolveCascadeSequence(generateBoard(rng), rng, {
    source: "base",
    payoutScale: 1,
    gravity: "down",
    recordBoards,
    maxCascades,
    specialsEnabled,
    countChaosEnergy: chaosEnabled,
  });

  const chaosThresholdReached = chaosEnabled && base.chaosThresholdReached;
  const scatterTrigger = specialsEnabled ? findScatterTrigger(base.finalBoard) : null;
  const scatterWin = scatterTrigger?.pay ?? 0;
  const resolvedFreeSpins = scatterTrigger
    ? resolveFreeSpins(scatterTrigger, rng, recordBoards, maxCascades, specialsEnabled)
    : undefined;
  const freeSpins = resolvedFreeSpins?.outcome;
  let chaosEvent: ChaosEventResult | undefined;
  let chaosRun: ChaosRunResult | undefined;
  let chaosCore: ChaosCoreResult | undefined;
  let featureBoard = cloneBoard(resolvedFreeSpins?.finalBoard ?? base.finalBoard);

  if (chaosThresholdReached) {
    chaosEvent = resolveChaosEvent(featureBoard, rng, recordBoards, maxCascades, specialsEnabled);
    featureBoard = chaosEvent.finalBoard ?? featureBoard;
    if (shouldTriggerChaosRun(rng)) {
      chaosRun = resolveChaosRun(rng, recordBoards, maxCascades, specialsEnabled);
    }
  }

  if (coreEnabled && shouldTriggerChaosCore(rng)) {
    chaosCore = resolveChaosCore(featureBoard, rng, recordBoards, maxCascades, specialsEnabled);
    featureBoard = chaosCore.finalBoard ?? featureBoard;
  }

  const baseWin = base.totalWin;
  const freeSpinsWin = freeSpins?.totalWin ?? 0;
  const chaosEventWin = chaosEvent?.totalWin ?? 0;
  const chaosRunWin = chaosRun?.totalWin ?? 0;
  const chaosCoreWin = chaosCore?.totalWin ?? 0;
  const uncappedTotal = baseWin + scatterWin + freeSpinsWin + chaosEventWin + chaosRunWin + chaosCoreWin;
  const totalWin = applyMaxWinCap(uncappedTotal);

  return {
    seed,
    totalWin,
    capped: uncappedTotal >= MAX_WIN_MULTIPLIER,
    chaosThresholdReached,
    chaosMeter: base.chaosMeter,
    baseWin,
    scatterWin,
    freeSpinsWin,
    chaosEventWin,
    chaosRunWin,
    chaosCoreWin,
    cascades: base.cascades,
    ...(scatterTrigger ? { scatterTrigger } : {}),
    ...(freeSpins ? { freeSpins } : {}),
    ...(chaosEvent ? { chaosEvent } : {}),
    ...(chaosRun ? { chaosRun } : {}),
    ...(chaosCore ? { chaosCore } : {}),
    ...(recordBoards ? { finalBoard: cloneBoard(featureBoard) } : {}),
  };
}
