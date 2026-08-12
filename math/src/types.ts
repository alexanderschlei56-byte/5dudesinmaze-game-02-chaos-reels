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
  size: number;
  basePayout: number;
}

export interface CascadeResult {
  index: number;
  chainMultiplier: number;
  chaosThresholdReached: boolean;
  clusters: ClusterWin[];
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
  maxObservedWin: number;
}
