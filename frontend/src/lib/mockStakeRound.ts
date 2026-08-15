import { RENDERER_DEMO_SEQUENCE } from './mockOutcome';
import { type Board, type SymbolId } from './outcome';
import { parseStakeRoundToPresentation, type StakeRoundEnvelope } from './stakeEvents';

const down = RENDERER_DEMO_SEQUENCE.cascades[0];
const up = RENDERER_DEMO_SEQUENCE.cascades[1];

if (!down || !up) throw new Error('Stake round fixture requires two renderer cascades');

export const FIXED_STAKE_ROUND: StakeRoundEnvelope = {
  roundId: 'dev-round-5du-40-001',
  simulationId: 401,
  mode: 'BASE',
  payoutMultiplier: 820,
  events: [
    {
      index: 0,
      type: 'spin_start',
      contractVersion: '1',
      initialBoard: down.boardBefore,
      audit: {
        serverSeedHash: 'development-only-hash',
        clientSeed: 'development-only-client-seed',
        nonce: 1
      }
    },
    {
      index: 1,
      type: 'cascade',
      id: 'base-cascade-1',
      source: 'base',
      gravity: down.gravity,
      boardBefore: down.boardBefore,
      boardAfterRemoval: down.boardAfterRemoval,
      boardAfterRefill: down.boardAfterRefill,
      removedCells: down.removedCells,
      multipliers: down.multipliers,
      winAfter: 1.1,
      chain: 1,
      chaosEnergyAfter: 100
    },
    {
      index: 2,
      type: 'feature_start',
      phase: 'chaos_event',
      id: 'gravity-flip',
      label: 'CHAOS EVENT · GRAVITY FLIP',
      initialBoard: up.boardBefore
    },
    {
      index: 3,
      type: 'cascade',
      id: 'chaos-event-cascade-1',
      source: 'chaos_event',
      gravity: up.gravity,
      boardBefore: up.boardBefore,
      boardAfterRemoval: up.boardAfterRemoval,
      boardAfterRefill: up.boardAfterRefill,
      removedCells: up.removedCells,
      winAfter: 8.2,
      chain: 2,
      chaosEnergyAfter: 100
    },
    {
      index: 4,
      type: 'feature_end',
      phase: 'chaos_event',
      id: 'gravity-flip',
      winAfter: 8.2,
      chaosEnergyAfter: 100,
      finalBoard: up.boardAfterRefill
    },
    {
      index: 5,
      type: 'final',
      totalWin: 8.2,
      finalChaosEnergy: 100,
      finalBoard: up.boardAfterRefill,
      capped: false
    }
  ]
};

const REGULAR_SYMBOL_ORDER: readonly SymbolId[] = [
  'plasma', 'orb', 'crystal', 'core', 'diamond', 'crown', 'lightning', 'comet'
];

const DEV_WIN_VARIANTS = [8.2, 0, 2.6, 13.4, 27.5] as const;

function remapBoard(board: Board, offset: number): Board {
  return board.map((row) => row.map((symbol) => {
    if (symbol === null) return null;
    const index = REGULAR_SYMBOL_ORDER.indexOf(symbol);
    if (index < 0) return symbol;
    return REGULAR_SYMBOL_ORDER[(index + offset) % REGULAR_SYMBOL_ORDER.length] ?? symbol;
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function scaledWin(value: number, scale: number): number {
  return Math.round(value * scale * 100) / 100;
}

function createDevLossRound(sequence: number, variantIndex: number, symbolOffset: number): StakeRoundEnvelope {
  const board = remapBoard(down.boardBefore, symbolOffset);
  return {
    roundId: `dev-round-${String(sequence + 1).padStart(4, '0')}`,
    simulationId: 401_000 + sequence,
    mode: 'BASE',
    payoutMultiplier: 0,
    events: [
      {
        index: 0,
        type: 'spin_start',
        contractVersion: '1',
        initialBoard: board,
        audit: {
          serverSeedHash: 'development-only-hash',
          clientSeed: `development-only-client-seed-${variantIndex + 1}`,
          nonce: sequence + 1
        }
      },
      {
        index: 1,
        type: 'final',
        totalWin: 0,
        finalChaosEnergy: 0,
        finalBoard: board,
        capped: false
      }
    ]
  };
}

/**
 * Deterministic DEV-only round stream used when the game is opened without
 * Stake launch parameters. This intentionally varies local QA spins while
 * keeping every selected round reproducible by its sequence number.
 * Production/Stake outcomes never use this helper.
 */
export function createDevStakeRound(sequence: number): StakeRoundEnvelope {
  const variantIndex = Math.abs(Math.trunc(sequence)) % DEV_WIN_VARIANTS.length;
  const totalWin = DEV_WIN_VARIANTS[variantIndex] ?? DEV_WIN_VARIANTS[0];
  const symbolOffset = variantIndex * 2;

  if (totalWin === 0) {
    return createDevLossRound(sequence, variantIndex, symbolOffset);
  }

  const scale = totalWin / 8.2;
  const events = FIXED_STAKE_ROUND.events.map((event) => {
    if (!isRecord(event)) return event;
    const next: Record<string, unknown> = { ...event };

    for (const key of ['initialBoard', 'boardBefore', 'boardAfterRemoval', 'boardAfterRefill', 'finalBoard'] as const) {
      const value = next[key];
      if (Array.isArray(value)) next[key] = remapBoard(value as Board, symbolOffset);
    }

    if (event.type === 'spin_start' && isRecord(event.audit)) {
      next.audit = {
        ...event.audit,
        clientSeed: `development-only-client-seed-${variantIndex + 1}`,
        nonce: sequence + 1
      };
    }

    if ((event.type === 'cascade' || event.type === 'feature_end') && typeof event.winAfter === 'number') {
      next.winAfter = scaledWin(event.winAfter, scale);
    }

    if (event.type === 'final') {
      next.totalWin = totalWin;
    }

    return next;
  });

  return {
    roundId: `dev-round-${String(sequence + 1).padStart(4, '0')}`,
    simulationId: 401_000 + sequence,
    mode: 'BASE',
    payoutMultiplier: Math.round(totalWin * 100),
    events
  };
}

export const PARSED_STAKE_ROUND_PRESENTATION = parseStakeRoundToPresentation(FIXED_STAKE_ROUND);
