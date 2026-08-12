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

export const SPECIAL_SYMBOLS = ["wild", "bomb", "chaos", "multiplier"] as const;

export type NormalSymbol = (typeof NORMAL_SYMBOLS)[number];
export type SpecialSymbol = (typeof SPECIAL_SYMBOLS)[number];
export type SymbolId = NormalSymbol | SpecialSymbol;
export type Cell = SymbolId | null;
export type Board = Cell[][];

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

export interface CascadeResult {
  index: number;
  chainMultiplier: number;
  specialMultiplier: number;
  chaosThresholdReached: boolean;
  clusters: ClusterWin[];
  bombs: BombActivation[];
  multipliers: MultiplierActivation[];
  removedCells: Position[];
  rawWin: number;
  cascadeWin: number;
  boardBefore?: Board;
  boardAfterRemoval?: Board;
  boardAfterRefill?: Board;
}

export interface SpinResult {
  seed: string;
  totalWin: number;
  capped: boolean;
  chaosThresholdReached: boolean;
  cascades: CascadeResult[];
  finalBoard?: Board;
}

export interface EngineOptions {
  recordBoards?: boolean;
  maxCascades?: number;
  specialsEnabled?: boolean;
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
  wildClusterSpinRate: number;
  bombActivationSpinRate: number;
  multiplierActivationSpinRate: number;
  averageBombActivationsPerSpin: number;
  averageMultiplierActivationsPerSpin: number;
  cascadeHistogram: Record<string, number>;
  winBandRates: WinBandRates;
  maxObservedWin: number;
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
