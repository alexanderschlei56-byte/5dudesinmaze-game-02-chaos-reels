import { RENDERER_DEMO_SEQUENCE } from './mockOutcome';
import type { PresentationOutcome } from './presentationMachine';

export const PRESENTATION_DEMO_OUTCOME: PresentationOutcome = {
  id: '5du-50-fixed-presentation-demo-v1',
  totalWin: 42.75,
  chaosMeter: 100,
  chaosThresholdReached: true,
  baseSequence: RENDERER_DEMO_SEQUENCE,
  chaosEvent: {
    event: 'gravity_flip'
  },
  chaosCore: {
    outcome: 'double_chaos'
  },
  chaosRun: {
    rounds: [
      { round: 1, level: 0, livesAfter: 3 },
      { round: 2, level: 1, livesAfter: 3 },
      { round: 3, level: 2, livesAfter: 2 }
    ]
  }
};
