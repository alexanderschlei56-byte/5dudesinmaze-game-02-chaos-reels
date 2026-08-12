import type {
  Board,
  PlaybackCascade,
  PlaybackOptions,
  PlaybackPhase,
  PlaybackSequence
} from './outcome';

export const PRESENTATION_STATES = [
  'idle',
  'spin',
  'board_drop',
  'match',
  'explosion',
  'cascade',
  'chain_update',
  'chaos_ready',
  'chaos_event',
  'chaos_core',
  'chaos_run',
  'return_to_idle'
] as const;

export type PresentationState = (typeof PRESENTATION_STATES)[number];
export type PlaybackScope = 'base' | 'chaos_event' | 'chaos_core' | 'chaos_run';

export type FeatureSequence = {
  sequence: PlaybackSequence;
  scope: PlaybackScope;
};

export type ChaosEventPresentation = {
  event: string;
  sequence?: PlaybackSequence;
};

export type ChaosCorePresentation = {
  outcome: string;
  sequences?: PlaybackSequence[];
};

export type ChaosRunPresentationRound = {
  round: number;
  level: number;
  livesAfter: number;
  sequence?: PlaybackSequence;
};

export type PresentationOutcome = {
  id: string;
  totalWin: number;
  chaosMeter: number;
  chaosThresholdReached: boolean;
  baseSequence: PlaybackSequence;
  chaosEvent?: ChaosEventPresentation;
  chaosCore?: ChaosCorePresentation;
  chaosRun?: {
    rounds: ChaosRunPresentationRound[];
  };
};

export type PresentationSnapshot = {
  state: PresentationState;
  outcomeId?: string;
  scope?: PlaybackScope;
  cascadeIndex?: number;
  chain?: number;
  totalWin?: number;
  chaosMeter?: number;
  featureLabel?: string;
  runRound?: number;
  runLevel?: number;
  runLives?: number;
};

export type PresentationAdapter = {
  showBoard: (board: Board) => void;
  playSequence: (sequence: PlaybackSequence, options?: PlaybackOptions) => Promise<void>;
  sleep: (milliseconds: number) => Promise<void>;
  onSnapshot: (snapshot: PresentationSnapshot) => void;
};

const ALLOWED_TRANSITIONS: Readonly<Record<PresentationState, readonly PresentationState[]>> = {
  idle: ['spin'],
  spin: ['board_drop', 'return_to_idle'],
  board_drop: ['match', 'chaos_ready', 'chaos_event', 'chaos_core', 'chaos_run', 'return_to_idle'],
  match: ['explosion'],
  explosion: ['cascade'],
  cascade: ['chain_update'],
  chain_update: ['match', 'chaos_ready', 'chaos_event', 'chaos_core', 'chaos_run', 'return_to_idle'],
  chaos_ready: ['chaos_event', 'chaos_core', 'chaos_run', 'return_to_idle'],
  chaos_event: ['match', 'chaos_core', 'chaos_run', 'return_to_idle'],
  chaos_core: ['match', 'chaos_run', 'return_to_idle'],
  chaos_run: ['match', 'chaos_run', 'return_to_idle'],
  return_to_idle: ['idle']
};

function mapPlaybackPhase(phase: PlaybackPhase): PresentationState {
  if (phase === 'match') return 'match';
  if (phase === 'explosion') return 'explosion';
  return 'cascade';
}

export class PresentationMachine {
  private state: PresentationState = 'idle';
  private generation = 0;
  private running = false;

  constructor(private readonly adapter: PresentationAdapter) {
    this.adapter.onSnapshot({ state: 'idle' });
  }

  get currentState(): PresentationState {
    return this.state;
  }

  get isRunning(): boolean {
    return this.running;
  }

  cancel(): void {
    this.generation += 1;
    this.running = false;
    this.state = 'idle';
    this.adapter.onSnapshot({ state: 'idle' });
  }

  private transition(next: PresentationState, patch: Omit<PresentationSnapshot, 'state'> = {}): void {
    if (next !== this.state && !ALLOWED_TRANSITIONS[this.state].includes(next)) {
      throw new Error(`Invalid presentation transition: ${this.state} -> ${next}`);
    }
    this.state = next;
    this.adapter.onSnapshot({ state: next, ...patch });
  }

  private async runSequence(
    sequence: PlaybackSequence,
    scope: PlaybackScope,
    outcome: PresentationOutcome,
    generation: number,
    motionScale: number
  ): Promise<void> {
    await this.adapter.playSequence(sequence, {
      motionScale,
      onPhase: async (phase, cascade) => {
        if (generation !== this.generation) return;
        this.transition(mapPlaybackPhase(phase), {
          outcomeId: outcome.id,
          scope,
          cascadeIndex: cascade.index ?? sequence.cascades.indexOf(cascade) + 1,
          totalWin: outcome.totalWin,
          chaosMeter: outcome.chaosMeter
        });
      },
      onCascadeComplete: async (cascade) => {
        if (generation !== this.generation) return;
        const index = sequence.cascades.indexOf(cascade) + 1;
        this.transition('chain_update', {
          outcomeId: outcome.id,
          scope,
          cascadeIndex: index,
          chain: index,
          totalWin: outcome.totalWin,
          chaosMeter: outcome.chaosMeter
        });
      }
    });
  }

  async run(outcome: PresentationOutcome, motionScale = 1): Promise<void> {
    if (this.running) throw new Error('Presentation machine is already running');
    if (this.state !== 'idle') throw new Error(`Presentation machine must start from idle, got ${this.state}`);

    const generation = ++this.generation;
    this.running = true;

    try {
      this.transition('spin', { outcomeId: outcome.id, totalWin: 0, chaosMeter: 0 });
      await this.adapter.sleep(90 * motionScale);
      if (generation !== this.generation) return;

      this.transition('board_drop', {
        outcomeId: outcome.id,
        scope: 'base',
        totalWin: 0,
        chaosMeter: 0
      });
      this.adapter.showBoard(outcome.baseSequence.initialBoard);
      await this.adapter.sleep(80 * motionScale);
      if (generation !== this.generation) return;

      await this.runSequence(outcome.baseSequence, 'base', outcome, generation, motionScale);
      if (generation !== this.generation) return;

      if (outcome.chaosThresholdReached) {
        this.transition('chaos_ready', {
          outcomeId: outcome.id,
          chaosMeter: outcome.chaosMeter,
          totalWin: outcome.totalWin,
          featureLabel: 'CHAOS READY'
        });
        await this.adapter.sleep(260 * motionScale);
      }

      if (outcome.chaosEvent) {
        this.transition('chaos_event', {
          outcomeId: outcome.id,
          totalWin: outcome.totalWin,
          chaosMeter: outcome.chaosMeter,
          featureLabel: outcome.chaosEvent.event.toUpperCase().replaceAll('_', ' ')
        });
        await this.adapter.sleep(220 * motionScale);
        if (outcome.chaosEvent.sequence) {
          await this.runSequence(outcome.chaosEvent.sequence, 'chaos_event', outcome, generation, motionScale);
        }
      }

      if (outcome.chaosCore) {
        this.transition('chaos_core', {
          outcomeId: outcome.id,
          totalWin: outcome.totalWin,
          chaosMeter: outcome.chaosMeter,
          featureLabel: `CHAOS CORE · ${outcome.chaosCore.outcome.toUpperCase().replaceAll('_', ' ')}`
        });
        await this.adapter.sleep(260 * motionScale);
        for (const sequence of outcome.chaosCore.sequences ?? []) {
          if (generation !== this.generation) return;
          await this.runSequence(sequence, 'chaos_core', outcome, generation, motionScale);
        }
      }

      if (outcome.chaosRun) {
        for (const round of outcome.chaosRun.rounds) {
          if (generation !== this.generation) return;
          this.transition('chaos_run', {
            outcomeId: outcome.id,
            totalWin: outcome.totalWin,
            chaosMeter: outcome.chaosMeter,
            featureLabel: 'CHAOS RUN',
            runRound: round.round,
            runLevel: round.level,
            runLives: round.livesAfter
          });
          await this.adapter.sleep(170 * motionScale);
          if (round.sequence) {
            await this.runSequence(round.sequence, 'chaos_run', outcome, generation, motionScale);
          }
        }
      }

      if (generation !== this.generation) return;
      this.transition('return_to_idle', {
        outcomeId: outcome.id,
        totalWin: outcome.totalWin,
        chaosMeter: outcome.chaosMeter
      });
      await this.adapter.sleep(120 * motionScale);
      if (generation !== this.generation) return;
      this.transition('idle', {
        outcomeId: outcome.id,
        totalWin: outcome.totalWin,
        chaosMeter: outcome.chaosMeter
      });
    } finally {
      if (generation === this.generation) this.running = false;
    }
  }
}
