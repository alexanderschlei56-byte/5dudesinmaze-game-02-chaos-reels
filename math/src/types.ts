export const NORMAL_SYMBOLS = [
  "plasma",
  "orb",
  "crystal",
  "core",
  "diamond",
  "crown",
  "lightning",
  "comet",
] as const;

export const SPECIAL_SYMBOLS = ["wild", "bomb", "chaos", "multiplier", "scatter"] as const;

export const CHAOS_EVENT_IDS = [
  "nuke",
  "mutation",
  "gravity_flip",
  "chaos_swap",
  "chain_reactor",
  "overcharge",
] as const;

export const CHAOS_CORE_OUTCOMES = [
  "wild_burst",
  "board_rebuild",
  "double_chaos",
  "chaos_run",
] as const;

export type NormalSymbol = (typeof NORMAL_SYMBOLS)[number];
export type SpecialSymbol = (typeof SPECIAL_SYMBOLS)[number];
export type SymbolId = NormalSymbol | SpecialSymbol;
export type ChaosEventId = (typeof CHAOS_EVENT_IDS)[number];
export type ChaosCoreOutcome = (typeof CHAOS_CORE_OUTCOMES)[number];
export type Cell = SymbolId | null;
export type Board = Cell[][];
export type GravityDirection = "down" | "up";
export type CascadeSource = "base" | "chaos_event" | "chaos_run" | "chaos_core" | "free_spins";

export interface Position {
  row: number;
  col: number;
}

export interface ClusterWin {
  symbol: NormalSymbol;
  cells: Position[];
  wildCells: Position[];
  size: number;
  basePayout: number;
}

export interface BombActivation {
  position: Position;
  blastCells: Position[];
}

export interface MultiplierActivation {
  position: Position;
  value: number;
}

export interface ScatterTrigger {
  positions: Position[];
  count: number;
  pay: number;
  freeSpins: number;
}

export interface ChaosSymbolActivation {
  position: Position;
}

export interface CascadeResult {
  source: CascadeSource;
  index: number;
  chainMultiplier: number;
  specialMultiplier: number;
  payoutScale: number;
  chaosThresholdReached: boolean;
  chaosEnergy: number;
  clusters: ClusterWin[];
  bombs: BombActivation[];
  multipliers: MultiplierActivation[];
  chaosSymbols: ChaosSymbolActivation[];
  removedCells: Position[];
  rawWin: number;
  cascadeWin: number;
  boardBefore?: Board;
  boardAfterRemoval?: Board;
  boardAfterRefill?: Board;
}

export interface ChaosEventResult {
  event: ChaosEventId;
  totalWin: number;
  cascades: CascadeResult[];
  boardBefore?: Board;
  boardAfterTransform?: Board;
  finalBoard?: Board;
}

export interface ChaosRunRound {
  round: number;
  level: number;
  livesBefore: number;
  livesAfter: number;
  totalWin: number;
  cascades: CascadeResult[];
}

export interface ChaosRunResult {
  totalWin: number;
  rounds: ChaosRunRound[];
  finalLevel: number;
  finalLives: number;
}

export interface FreeSpinsRound {
  spin: number;
  spinsRemaining: number;
  totalWin: number;
  cascades: CascadeResult[];
}

export interface FreeSpinsResult {
  trigger: ScatterTrigger;
  scatterWin: number;
  totalWin: number;
  rounds: FreeSpinsRound[];
  finalBoard?: Board;
}

export interface ChaosCoreResult {
  outcome: ChaosCoreOutcome;
  totalWin: number;
  cascades: CascadeResult[];
  chaosEvents: ChaosEventResult[];
  chaosRun?: ChaosRunResult;
  finalBoard?: Board;
}

export interface SpinResult {
  seed: string;
  totalWin: number;
  capped: boolean;
  chaosThresholdReached: boolean;
  chaosMeter: number;
  baseWin: number;
  scatterWin: number;
  freeSpinsWin: number;
  chaosEventWin: number;
  chaosRunWin: number;
  chaosCoreWin: number;
  cascades: CascadeResult[];
  scatterTrigger?: ScatterTrigger;
  freeSpins?: FreeSpinsResult;
  chaosEvent?: ChaosEventResult;
  chaosRun?: ChaosRunResult;
  chaosCore?: ChaosCoreResult;
  finalBoard?: Board;
}

export interface EngineOptions {
  recordBoards?: boolean;
  maxCascades?: number;
  specialsEnabled?: boolean;
  chaosEnabled?: boolean;
  coreEnabled?: boolean;
}

export type RecordedCascade = CascadeResult & Required<Pick<
  CascadeResult,
  "boardBefore" | "boardAfterRemoval" | "boardAfterRefill"
>>;

export interface SpinTraceSequence {
  initialBoard: Board;
  finalBoard: Board;
  gravity: GravityDirection;
  cascades: RecordedCascade[];
  totalWin: number;
  chaosMeter: number;
  chaosThresholdReached: boolean;
}

export interface SpinTraceChaosEvent {
  type: "chaos_event";
  event: ChaosEventId;
  boardBefore: Board;
  removedCells: Position[];
  boardAfterRemoval?: Board;
  sequence: SpinTraceSequence;
}

export interface SpinTraceChaosRun {
  type: "chaos_run";
  totalWin: number;
  finalLevel: number;
  finalLives: number;
  rounds: (Omit<ChaosRunRound, "cascades"> & { sequence: SpinTraceSequence })[];
}

export interface SpinTraceFreeSpins {
  type: "free_spins";
  totalWin: number;
  rounds: (Omit<FreeSpinsRound, "cascades"> & { sequence: SpinTraceSequence })[];
}

export type SpinTraceCoreStep = SpinTraceChaosEvent | SpinTraceChaosRun | {
  type: "chaos_core_sequence";
  sequence: SpinTraceSequence;
  rebuildRound?: number;
};

export type SpinTraceStep = SpinTraceChaosEvent | SpinTraceChaosRun | SpinTraceFreeSpins | {
  type: "base";
  sequence: SpinTraceSequence;
} | {
  type: "scatter_award";
  board: Board;
  trigger: ScatterTrigger;
} | {
  type: "chaos_core";
  outcome: ChaosCoreOutcome;
  boardBefore: Board;
  finalBoard: Board;
  totalWin: number;
  steps: SpinTraceCoreStep[];
};

export interface TracedSpinResult {
  result: SpinResult;
  trace: SpinTraceStep[];
}

export interface WinBandRates {
  atLeast1x: number;
  atLeast10x: number;
  atLeast25x: number;
  atLeast50x: number;
  atLeast100x: number;
  atLeast250x: number;
  atLeast500x: number;
  atLeast1000x: number;
  atLeast5000x: number;
  atLeast10000x: number;
}

export interface SettlementSummary {
  payoutMultiplierScale: number;
  totalPayoutUnits: number;
  rtp: number;
  nonZeroHits: number;
  nonZeroHitRate: number;
  maxWinCapHits: number;
  maxObservedWin: number;
  winBandRates: WinBandRates;
  maxWinSeed?: string;
}

export interface SimulationSummary {
  spins: number;
  totalBet: number;
  totalWin: number;
  rtp: number;
  hitRate: number;
  averageCascadesPerSpin: number;
  averageWinOnWinningSpin: number;
  chaosThresholdRate: number;
  chaosRunRate: number;
  chaosCoreRate: number;
  wildClusterSpinRate: number;
  bombActivationSpinRate: number;
  multiplierActivationSpinRate: number;
  averageBombActivationsPerSpin: number;
  averageMultiplierActivationsPerSpin: number;
  averageChaosMeter: number;
  baseRtp: number;
  chaosEventRtp: number;
  chaosRunRtp: number;
  chaosCoreRtp: number;
  scatterRtp: number;
  freeSpinsRtp: number;
  scatterTriggerRate: number;
  averageFreeSpinsAwarded: number;
  chaosEventHistogram: Record<string, number>;
  chaosCoreHistogram: Record<string, number>;
  scatterHistogram: Record<string, number>;
  cascadeHistogram: Record<string, number>;
  winBandRates: WinBandRates;
  maxWinCapHits: number;
  maxWinCapHitRate: number;
  maxObservedWin: number;
  stakeSettlement: SettlementSummary;
}

export interface FeatureDeltaSummary {
  spins: number;
  baseRtp: number;
  specialsRtp: number;
  specialsRtpDelta: number;
  baseHitRate: number;
  specialsHitRate: number;
  hitRateDelta: number;
  baseAverageCascades: number;
  specialsAverageCascades: number;
}
