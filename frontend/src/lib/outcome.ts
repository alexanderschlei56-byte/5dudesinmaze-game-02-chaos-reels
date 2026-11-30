export const SYMBOL_IDS = [
  'plasma',
  'orb',
  'crystal',
  'core',
  'diamond',
  'crown',
  'lightning',
  'comet',
  'wild',
  'bomb',
  'chaos',
  'multiplier',
  'scatter'
] as const;

export const PLAYBACK_MULTIPLIER_VALUES = [2, 3, 5, 10, 25] as const;

export type SymbolId = (typeof SYMBOL_IDS)[number];
export type PlaybackMultiplierValue = (typeof PLAYBACK_MULTIPLIER_VALUES)[number];
export type Cell = SymbolId | null;
export type Board = Cell[][];
export type GravityDirection = 'down' | 'up';

export type Position = {
  row: number;
  col: number;
};

export type PlaybackMultiplierActivation = {
  position: Position;
  value: PlaybackMultiplierValue;
};

export type PlaybackWin = {
  symbol: SymbolId;
  cells: Position[];
  amount: number;
};

export type PlaybackCascade = {
  id: string;
  gravity: GravityDirection;
  boardBefore: Board;
  boardAfterRemoval: Board;
  boardAfterRefill: Board;
  removedCells: Position[];
  multipliers?: PlaybackMultiplierActivation[];
  wins?: PlaybackWin[];
  chainMultiplier?: number;
  specialMultiplier?: number;
};

export type PlaybackSequence = {
  id: string;
  initialBoard: Board;
  cascades: PlaybackCascade[];
};

export type PlaybackPhaseHooks = {
  onDropComplete?: (board: Board) => void;
  onCascadeStart?: (cascade: PlaybackCascade, index: number) => void;
  onHighlightComplete?: (cascade: PlaybackCascade, index: number) => void;
  onRemovalComplete?: (cascade: PlaybackCascade, index: number) => void;
  onGravityComplete?: (cascade: PlaybackCascade, index: number) => void;
  onRefillComplete?: (cascade: PlaybackCascade, index: number) => void;
};

export type PlaybackOptions = {
  motionScale?: number;
  hooks?: PlaybackPhaseHooks;
};

export function positionKey(position: Position): string {
  return `${position.row}:${position.col}`;
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

export function assertBoard(board: Board, label = 'board'): void {
  if (board.length !== 7 || board.some((row) => row.length !== 7)) {
    throw new Error(`${label} must be exactly 7x7`);
  }

  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      const cell = board[row]?.[col];
      if (cell !== null && !SYMBOL_IDS.includes(cell as SymbolId)) {
        throw new Error(`${label}[${row}][${col}] has an unknown symbol: ${String(cell)}`);
      }
    }
  }

  for (let col = 0; col < 7; col += 1) {
    let scatterCount = 0;
    for (let row = 0; row < 7; row += 1) {
      if (board[row]?.[col] === 'scatter') scatterCount += 1;
    }
    if (scatterCount > 1) {
      throw new Error(`${label} reel ${col + 1} contains more than one scatter symbol`);
    }
  }
}

export function assertPlaybackSequence(sequence: PlaybackSequence): void {
  assertBoard(sequence.initialBoard, `${sequence.id}.initialBoard`);

  for (const cascade of sequence.cascades) {
    assertBoard(cascade.boardBefore, `${cascade.id}.boardBefore`);
    assertBoard(cascade.boardAfterRemoval, `${cascade.id}.boardAfterRemoval`);
    assertBoard(cascade.boardAfterRefill, `${cascade.id}.boardAfterRefill`);

    const removed = new Set(cascade.removedCells.map(positionKey));

    for (const position of cascade.removedCells) {
      if (position.row < 0 || position.row > 6 || position.col < 0 || position.col > 6) {
        throw new Error(`${cascade.id} contains an out-of-range removed cell`);
      }
      if (cascade.boardAfterRemoval[position.row]?.[position.col] !== null) {
        throw new Error(`${cascade.id} removed cell ${positionKey(position)} must be null after removal`);
      }
    }

    const multiplierPositions = new Set<string>();
    for (const activation of cascade.multipliers ?? []) {
      const { position, value } = activation;
      const key = positionKey(position);
      if (position.row < 0 || position.row > 6 || position.col < 0 || position.col > 6) {
        throw new Error(`${cascade.id} contains an out-of-range multiplier activation`);
      }
      if (!PLAYBACK_MULTIPLIER_VALUES.includes(value)) {
        throw new Error(`${cascade.id} multiplier ${String(value)}x is unsupported`);
      }
      if (cascade.boardBefore[position.row]?.[position.col] !== 'multiplier') {
        throw new Error(`${cascade.id} multiplier activation ${key} must point to a multiplier symbol`);
      }
      if (!removed.has(key)) {
        throw new Error(`${cascade.id} multiplier activation ${key} must be removed by the cascade`);
      }
      if (multiplierPositions.has(key)) {
        throw new Error(`${cascade.id} contains duplicate multiplier activation ${key}`);
      }
      multiplierPositions.add(key);
    }
  }
}
