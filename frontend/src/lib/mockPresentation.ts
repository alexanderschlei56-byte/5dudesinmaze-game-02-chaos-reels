import { RENDERER_DEMO_SEQUENCE } from './mockOutcome';
import { PARSED_STAKE_ROUND_PRESENTATION } from './mockStakeRound';
import type { PlaybackSequence } from './outcome';
import { assertSpinPresentationOutcome, type SpinPresentationOutcome } from './presentation';

const downCascade = RENDERER_DEMO_SEQUENCE.cascades[0];
const upCascade = RENDERER_DEMO_SEQUENCE.cascades[1];

if (!downCascade || !upCascade) {
  throw new Error('Renderer demo fixture must contain down and up cascades');
}

const DOWN_SEQUENCE: PlaybackSequence = {
  id: '5du-50-base-down',
  initialBoard: downCascade.boardBefore,
  cascades: [downCascade]
};

const UP_SEQUENCE: PlaybackSequence = {
  id: '5du-50-feature-up',
  initialBoard: upCascade.boardBefore,
  cascades: [upCascade]
};

const FINAL_BOARD = upCascade.boardAfterRefill;

function staticSequence(id: string): PlaybackSequence {
  return { id, initialBoard: FINAL_BOARD, cascades: [] };
}

export const BASE_ONLY_PRESENTATION: SpinPresentationOutcome = {
  id: 'base-only',
  base: {
    sequence: RENDERER_DEMO_SEQUENCE,
    cascades: [
      { winAfter: 0.8, chain: 1, chaosEnergyAfter: 24 },
      { winAfter: 2.4, chain: 2, chaosEnergyAfter: 48 }
    ]
  },
  totalWin: 2.4,
  finalChaosEnergy: 48,
  finalBoard: FINAL_BOARD
};

export const CHAOS_EVENT_PRESENTATION: SpinPresentationOutcome = {
  id: 'chaos-event',
  base: {
    sequence: DOWN_SEQUENCE,
    cascades: [{ winAfter: 1.1, chain: 1, chaosEnergyAfter: 100 }]
  },
  chaosEvent: {
    id: 'gravity-flip',
    label: 'CHAOS EVENT · GRAVITY FLIP',
    sequence: UP_SEQUENCE,
    winAfter: 8.2,
    chaosEnergyAfter: 100
  },
  totalWin: 8.2,
  finalChaosEnergy: 100,
  finalBoard: FINAL_BOARD
};

export const CHAOS_CORE_PRESENTATION: SpinPresentationOutcome = {
  id: 'chaos-core',
  base: {
    sequence: DOWN_SEQUENCE,
    cascades: [{ winAfter: 1.4, chain: 1, chaosEnergyAfter: 100 }]
  },
  chaosCore: {
    id: 'wild-burst',
    label: 'CHAOS CORE · WILD BURST',
    sequence: UP_SEQUENCE,
    winAfter: 18.6,
    chaosEnergyAfter: 100
  },
  totalWin: 18.6,
  finalChaosEnergy: 100,
  finalBoard: FINAL_BOARD
};

export const CHAOS_RUN_PRESENTATION: SpinPresentationOutcome = {
  id: 'chaos-run',
  base: {
    sequence: DOWN_SEQUENCE,
    cascades: [{ winAfter: 1.2, chain: 1, chaosEnergyAfter: 100 }]
  },
  chaosEvent: {
    id: 'nuke',
    label: 'CHAOS EVENT · NUKE',
    sequence: UP_SEQUENCE,
    winAfter: 7.8,
    chaosEnergyAfter: 100
  },
  chaosRun: {
    id: 'chaos-run-demo',
    rounds: [
      {
        id: 'run-round-1',
        label: 'CHAOS RUN ROUND 1',
        round: 1,
        level: 1,
        livesAfter: 3,
        sequence: staticSequence('run-round-1-board'),
        winAfter: 9.4,
        chaosEnergyAfter: 100
      },
      {
        id: 'run-round-2',
        label: 'CHAOS RUN ROUND 2',
        round: 2,
        level: 2,
        livesAfter: 3,
        sequence: staticSequence('run-round-2-board'),
        winAfter: 12.7,
        chaosEnergyAfter: 100
      },
      {
        id: 'run-round-3',
        label: 'CHAOS RUN ROUND 3',
        round: 3,
        level: 3,
        livesAfter: 2,
        sequence: staticSequence('run-round-3-board'),
        winAfter: 15.9,
        chaosEnergyAfter: 100
      }
    ]
  },
  totalWin: 15.9,
  finalChaosEnergy: 100,
  finalBoard: FINAL_BOARD
};

export const FULL_CHAOS_PRESENTATION: SpinPresentationOutcome = {
  id: 'full-chaos-flow',
  base: {
    sequence: DOWN_SEQUENCE,
    cascades: [{ winAfter: 1.5, chain: 1, chaosEnergyAfter: 100 }]
  },
  chaosEvent: {
    id: 'gravity-flip',
    label: 'CHAOS EVENT · GRAVITY FLIP',
    sequence: UP_SEQUENCE,
    winAfter: 7.2,
    chaosEnergyAfter: 100
  },
  chaosCore: {
    id: 'double-chaos',
    label: 'CHAOS CORE · DOUBLE CHAOS',
    sequence: staticSequence('core-board'),
    winAfter: 12.8,
    chaosEnergyAfter: 100
  },
  chaosRun: {
    id: 'full-chaos-run',
    rounds: [
      {
        id: 'full-run-1',
        label: 'CHAOS RUN ROUND 1',
        round: 1,
        level: 2,
        livesAfter: 3,
        sequence: staticSequence('full-run-board-1'),
        winAfter: 16.1,
        chaosEnergyAfter: 100
      },
      {
        id: 'full-run-2',
        label: 'CHAOS RUN ROUND 2',
        round: 2,
        level: 3,
        livesAfter: 2,
        sequence: staticSequence('full-run-board-2'),
        winAfter: 21.4,
        chaosEnergyAfter: 100
      }
    ]
  },
  totalWin: 21.4,
  finalChaosEnergy: 100,
  finalBoard: FINAL_BOARD
};

export const PRESENTATION_DEMOS = [
  { id: 'base-only', label: 'Base only', outcome: BASE_ONLY_PRESENTATION },
  { id: 'chaos-event', label: 'Chaos Event', outcome: CHAOS_EVENT_PRESENTATION },
  { id: 'chaos-core', label: 'Chaos Core', outcome: CHAOS_CORE_PRESENTATION },
  { id: 'chaos-run', label: 'Chaos Run', outcome: CHAOS_RUN_PRESENTATION },
  { id: 'full-chaos-flow', label: 'Full Chaos flow', outcome: FULL_CHAOS_PRESENTATION },
  { id: 'parsed-stake-round', label: 'Parsed Stake round', outcome: PARSED_STAKE_ROUND_PRESENTATION }
] as const;

for (const demo of PRESENTATION_DEMOS) {
  assertSpinPresentationOutcome(demo.outcome);
}
