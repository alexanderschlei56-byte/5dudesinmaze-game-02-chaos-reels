import { RENDERER_DEMO_SEQUENCE } from './mockOutcome';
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

export const PARSED_STAKE_ROUND_PRESENTATION = parseStakeRoundToPresentation(FIXED_STAKE_ROUND);
