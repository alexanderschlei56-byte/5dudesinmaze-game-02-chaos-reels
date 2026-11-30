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
  RecordedCascade,
  ScatterTrigger,
  SpinResult,
  SpinTraceChaosEvent,
  SpinTraceChaosRun,
  SpinTraceCoreStep,
  SpinTraceFreeSpins,
  SpinTraceSequence,
  SpinTraceStep,
  SymbolId,
  TracedSpinResult,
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

function hasRecordedBoards(cascade: CascadeResult): cascade is RecordedCascade {
  return cascade.boardBefore !== undefined
    && cascade.boardAfterRemoval !== undefined
    && cascade.boardAfterRefill !== undefined;
}

function traceSequence(
  initialBoard: Board,
  sequence: CascadeSequenceResult,
  gravity: GravityDirection,
): SpinTraceSequence {
  const { cascades } = sequence;
  if (!cascades.every(hasRecordedBoards)) {
    throw new Error("Traced cascades require board recording");
  }
  return { ...sequence, initialBoard, gravity, cascades };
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
  trace?: SpinTraceStep[] | SpinTraceCoreStep[],
): ChaosEventResult {
  const event = drawChaosEvent(rng);
  const operation = buildChaosEventOperation(event, sourceBoard, rng);
  const boardBefore = recordBoards ? cloneBoard(sourceBoard) : undefined;
  let boardAfterRemoval: Board | undefined;
  let transformedBoard = cloneBoard(operation.board);
  if (operation.removeCells.length > 0) {
    boardAfterRemoval = removeCells(transformedBoard, operation.removeCells);
    transformedBoard = applyGravityAndRefill(boardAfterRemoval, rng, operation.gravity);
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

  if (trace) {
    const step: SpinTraceChaosEvent = {
      type: "chaos_event",
      event,
      boardBefore: sourceBoard,
      removedCells: operation.removeCells,
      ...(boardAfterRemoval ? { boardAfterRemoval } : {}),
      sequence: traceSequence(transformedBoard, sequence, operation.gravity),
    };
    trace.push(step);
  }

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
  trace?: SpinTraceStep[] | SpinTraceCoreStep[],
): ChaosRunResult {
  let lives = CHAOS_RUN_STARTING_LIVES;
  let level = 0;
  let totalWin = 0;
  const rounds: ChaosRunRound[] = [];
  const tracedRounds: SpinTraceChaosRun["rounds"] | undefined = trace ? [] : undefined;

  for (let round = 1; round <= CHAOS_RUN_MAX_ROUNDS && lives > 0; round += 1) {
    const livesBefore = lives;
    const roundLevel = level;
    const levelMultiplier = CHAOS_RUN_LEVEL_MULTIPLIERS[roundLevel] ?? 1;
    const initialBoard = generateBoard(rng);
    const sequence = resolveCascadeSequence(initialBoard, rng, {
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
    const roundResult = {
      round,
      level: roundLevel,
      livesBefore,
      livesAfter: lives,
      totalWin: sequence.totalWin,
      cascades: sequence.cascades,
    };
    rounds.push(roundResult);
    if (tracedRounds) {
      const { cascades, ...metadata } = roundResult;
      tracedRounds.push({ ...metadata, sequence: traceSequence(initialBoard, sequence, "down") });
    }
    if (totalWin >= MAX_WIN_MULTIPLIER) {
      totalWin = applyMaxWinCap(totalWin);
      break;
    }
  }

  if (trace && tracedRounds) {
    trace.push({ type: "chaos_run", totalWin, finalLevel: level, finalLives: lives, rounds: tracedRounds });
  }
  return { totalWin, rounds, finalLevel: level, finalLives: lives };
}

function resolveFreeSpins(
  trigger: ScatterTrigger,
  rng: RandomSource,
  recordBoards: boolean,
  maxCascades: number,
  specialsEnabled: boolean,
  trace?: SpinTraceStep[],
): { outcome: FreeSpinsResult; finalBoard: Board | undefined } {
  let totalWin = 0;
  let finalBoard: Board | undefined;
  const rounds: FreeSpinsRound[] = [];
  const tracedRounds: SpinTraceFreeSpins["rounds"] | undefined = trace ? [] : undefined;

  for (let spin = 1; spin <= trigger.freeSpins; spin += 1) {
    const initialBoard = generateBoard(rng);
    const sequence = resolveCascadeSequence(initialBoard, rng, {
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
    const roundResult = {
      spin,
      spinsRemaining: trigger.freeSpins - spin,
      totalWin: sequence.totalWin,
      cascades: sequence.cascades,
    };
    rounds.push(roundResult);
    if (tracedRounds) {
      const { cascades, ...metadata } = roundResult;
      tracedRounds.push({ ...metadata, sequence: traceSequence(initialBoard, sequence, "down") });
    }

    if (totalWin >= MAX_WIN_MULTIPLIER) {
      totalWin = applyMaxWinCap(totalWin);
      break;
    }
  }

  if (trace && tracedRounds) trace.push({ type: "free_spins", totalWin, rounds: tracedRounds });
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
  trace?: SpinTraceStep[],
): ChaosCoreResult {
  const outcome = drawChaosCoreOutcome(rng);
  const cascades: CascadeResult[] = [];
  const chaosEvents: ChaosEventResult[] = [];
  let chaosRun: ChaosRunResult | undefined;
  let totalWin = 0;
  let finalBoard = cloneBoard(sourceBoard);
  const steps: SpinTraceCoreStep[] | undefined = trace ? [] : undefined;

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
    steps?.push({ type: "chaos_core_sequence", sequence: traceSequence(wildBoard, sequence, "down") });
  } else if (outcome === "board_rebuild") {
    for (let round = 0; round < CHAOS_CORE_REBUILD_ROUNDS; round += 1) {
      const initialBoard = generateBoard(rng);
      const sequence = resolveCascadeSequence(initialBoard, rng, {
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
      steps?.push({
        type: "chaos_core_sequence",
        sequence: traceSequence(initialBoard, sequence, "down"),
        rebuildRound: round + 1,
      });
    }
  } else if (outcome === "double_chaos") {
    for (let eventIndex = 0; eventIndex < 2; eventIndex += 1) {
      const event = resolveChaosEvent(finalBoard, rng, recordBoards, maxCascades, specialsEnabled, steps);
      chaosEvents.push(event);
      totalWin += event.totalWin;
      finalBoard = event.finalBoard ?? finalBoard;
    }
  } else {
    chaosRun = resolveChaosRun(rng, recordBoards, maxCascades, specialsEnabled, steps);
    totalWin += chaosRun.totalWin;
  }

  const cappedWin = applyMaxWinCap(totalWin);
  if (trace && steps) {
    trace.push({ type: "chaos_core", outcome, boardBefore: sourceBoard, finalBoard, totalWin: cappedWin, steps });
  }
  return {
    outcome,
    totalWin: cappedWin,
    cascades,
    chaosEvents,
    ...(chaosRun ? { chaosRun } : {}),
    finalBoard: cloneBoard(finalBoard),
  };
}

function resolveSpinInternal(seed: string, options: EngineOptions, trace?: SpinTraceStep[]): SpinResult {
  const rng = new SeededRng(seed);
  const recordBoards = options.recordBoards ?? true;
  const maxCascades = options.maxCascades ?? 100;
  const specialsEnabled = options.specialsEnabled ?? true;
  const chaosEnabled = options.chaosEnabled ?? true;
  const coreEnabled = options.coreEnabled ?? true;

  const initialBoard = generateBoard(rng);
  const base = resolveCascadeSequence(initialBoard, rng, {
    source: "base",
    payoutScale: 1,
    gravity: "down",
    recordBoards,
    maxCascades,
    specialsEnabled,
    countChaosEnergy: chaosEnabled,
  });
  trace?.push({ type: "base", sequence: traceSequence(initialBoard, base, "down") });

  const chaosThresholdReached = chaosEnabled && base.chaosThresholdReached;
  const scatterTrigger = specialsEnabled ? findScatterTrigger(base.finalBoard) : null;
  const scatterWin = scatterTrigger?.pay ?? 0;
  if (scatterTrigger) trace?.push({ type: "scatter_award", board: base.finalBoard, trigger: scatterTrigger });
  const resolvedFreeSpins = scatterTrigger
    ? resolveFreeSpins(scatterTrigger, rng, recordBoards, maxCascades, specialsEnabled, trace)
    : undefined;
  const freeSpins = resolvedFreeSpins?.outcome;
  let chaosEvent: ChaosEventResult | undefined;
  let chaosRun: ChaosRunResult | undefined;
  let chaosCore: ChaosCoreResult | undefined;
  let featureBoard = cloneBoard(resolvedFreeSpins?.finalBoard ?? base.finalBoard);

  if (chaosThresholdReached) {
    chaosEvent = resolveChaosEvent(featureBoard, rng, recordBoards, maxCascades, specialsEnabled, trace);
    featureBoard = chaosEvent.finalBoard ?? featureBoard;
    if (shouldTriggerChaosRun(rng)) {
      chaosRun = resolveChaosRun(rng, recordBoards, maxCascades, specialsEnabled, trace);
    }
  }

  if (coreEnabled && shouldTriggerChaosCore(rng)) {
    chaosCore = resolveChaosCore(featureBoard, rng, recordBoards, maxCascades, specialsEnabled, trace);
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

export function resolveSpin(seed: string, options: EngineOptions = {}): SpinResult {
  return resolveSpinInternal(seed, options);
}

export function resolveSpinWithTrace(
  seed: string,
  options: Omit<EngineOptions, "recordBoards"> = {},
): TracedSpinResult {
  const trace: SpinTraceStep[] = [];
  const result = resolveSpinInternal(seed, { ...options, recordBoards: true }, trace);
  return { result, trace };
}
