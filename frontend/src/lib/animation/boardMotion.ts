import {
  assertBoard,
  type Board,
  type GravityDirection,
  type Position,
  type SymbolId
} from '../outcome';

export type SurvivorMove = {
  symbol: SymbolId;
  from: Position;
  to: Position;
};

export type CascadeMotionPlan = {
  boardAfterGravity: Board;
  survivorMoves: SurvivorMove[];
  spawnPositions: Position[];
};

function emptyBoard(): Board {
  return Array.from({ length: 7 }, () => Array.from({ length: 7 }, () => null));
}

export function planCascadeMotion(
  boardAfterRemoval: Board,
  boardAfterRefill: Board,
  gravity: GravityDirection
): CascadeMotionPlan {
  assertBoard(boardAfterRemoval, 'boardAfterRemoval');
  assertBoard(boardAfterRefill, 'boardAfterRefill');

  const boardAfterGravity = emptyBoard();
  const survivorMoves: SurvivorMove[] = [];

  for (let col = 0; col < 7; col += 1) {
    const survivors: Array<{ row: number; symbol: SymbolId }> = [];

    for (let row = 0; row < 7; row += 1) {
      const symbol = boardAfterRemoval[row]?.[col];
      if (symbol) survivors.push({ row, symbol });
    }

    const count = survivors.length;
    const targetRows = survivors.map((_, index) =>
      gravity === 'down' ? 7 - count + index : index
    );

    survivors.forEach((survivor, index) => {
      const targetRow = targetRows[index];
      if (targetRow === undefined) return;

      boardAfterGravity[targetRow]![col] = survivor.symbol;
      survivorMoves.push({
        symbol: survivor.symbol,
        from: { row: survivor.row, col },
        to: { row: targetRow, col }
      });
    });
  }

  const spawnPositions: Position[] = [];

  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      const settled = boardAfterGravity[row]?.[col];
      const finalSymbol = boardAfterRefill[row]?.[col];

      if (settled !== null && settled !== finalSymbol) {
        throw new Error(
          `Refill mismatch at ${row}:${col}: settled ${settled} but final board contains ${String(finalSymbol)}`
        );
      }

      if (settled === null && finalSymbol !== null) {
        spawnPositions.push({ row, col });
      }
    }
  }

  return {
    boardAfterGravity,
    survivorMoves,
    spawnPositions
  };
}
