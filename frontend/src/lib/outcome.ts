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
  'multiplier'
] as const;

export type SymbolId = (typeof SYMBOL_IDS)[number];
export type Cell = SymbolId | null;
export type Board = Cell[][];
export type GravityDirection = 'down' | 'up';

export type Position = {
  row: number;
  col: number;
};

export type PlaybackCascade = {
  id: string;
  gravity: GravityDirection;
  boardBefore: Board;
  boardAfterRemoval: Board;
  boardAfterRefill: Board;
  removedCells: Position[];
};

export type PlaybackSequence = {
  id: string;
  initialBoard: Board;
  cascades: PlaybackCascade[];
};

export type PlaybackPhaseHooks = {
  onCascadeStart?: (cascade: PlaybackCascade, index: number) => void;
  onHighlightComplete?: (cascade: PlaybackCascade, index: number) => void;
  onRemovalComplete?: (cascade: PlaybackCascade, index: number) => void;
  onGravityComplete?: (cascade: PlaybackCascade, index: number) => void;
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
}

export function assertPlaybackSequence(sequence: PlaybackSequence): void {
  assertBoard(sequence.initialBoard, `${sequence.id}.initialBoard`);

  for (const cascade of sequence.cascades) {
    assertBoard(cascade.boardBefore, `${cascade.id}.boardBefore`);
    assertBoard(cascade.boardAfterRemoval, `${cascade.id}.boardAfterRemoval`);
    assertBoard(cascade.boardAfterRefill, `${cascade.id}.boardAfterRefill`);

    for (const position of cascade.removedCells) {
      if (position.row < 0 || position.row > 6 || position.col < 0 || position.col > 6) {
        throw new Error(`${cascade.id} contains an out-of-range removed cell`);
      }
      if (cascade.boardAfterRemoval[position.row]?.[position.col] !== null) {
        throw new Error(`${cascade.id} removed cell ${positionKey(position)} must be null after removal`);
      }
    }
  }
}
