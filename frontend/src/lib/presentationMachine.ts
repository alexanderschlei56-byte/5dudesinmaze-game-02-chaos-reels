import type {
  Board,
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
  cancelPlayback: () => void;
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

function featureLabel(value: string): string {
  return value.toUpperCase().replaceAll('_', ' ');
}

function assertOutcome(outcome: PresentationOutcome): void {
  if (!outcome.id) throw new Error('Presentation outcome requires an id');
  if (!Number.isFinite(outcome.totalWin) || outcome.totalWin < 0) {
    throw new Error('Presentation outcome totalWin must be non-negative');
  }
  if (!Number.isFinite(outcome.chaosMeter) || outcome.chaosMeter < 0) {
    throw new Error('Presentation outcome chaosMeter must be non-negative');
  }
  if (outcome.chaosRun) {
    let expectedRound = 1;
    for (const round of outcome.chaosRun.rounds) {
      if (round.round !== expectedRound) {
        throw new Error(`CHAOS RUN round ${round.round} is out of sequence; expected ${expectedRound}`);
      }
      if (round.level < 0 || round.livesAfter < 0) {
        throw new Error('CHAOS RUN level/lives cannot be negative');
      }
      expectedRound += 1;
    }
  }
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
    this.adapter.cancelPlayback();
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

  private isCurrent(generation: number): boolean {
    return generation === this.generation;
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
        if (!this.isCurrent(generation)) return;
        this.transition(mapPlaybackPhase(phase), {
          outcomeId: outcome.id,
          scope,
          cascadeIndex: cascade.index,
          chain: cascade.chainMultiplier,
          totalWin: outcome.totalWin,
          chaosMeter: outcome.chaosMeter
        });
      },
      onCascadeComplete: async (cascade) => {
        if (!this.isCurrent(generation)) return;
        this.transition('chain_update', {
          outcomeId: outcome.id,
          scope,
          cascadeIndex: cascade.index,
          chain: cascade.chainMultiplier,
          totalWin: outcome.totalWin,
          chaosMeter: outcome.chaosMeter
        });
      }
    });
  }

  async run(outcome: PresentationOutcome, motionScale = 1): Promise<void> {
    if (this.running) throw new Error('Presentation machine is already running');
    if (this.state !== 'idle') throw new Error(`Presentation machine must start from idle, got ${this.state}`);
    assertOutcome(outcome);

    const generation = ++this.generation;
    const scale = Math.max(0, motionScale);
    this.running = true;

    try {
      this.transition('spin', { outcomeId: outcome.id, totalWin: 0, chaosMeter: 0, chain: 0 });
      await this.adapter.sleep(90 * scale);
      if (!this.isCurrent(generation)) return;

      this.transition('board_drop', {
        outcomeId: outcome.id,
        scope: 'base',
        totalWin: 0,
        chaosMeter: 0,
        chain: 0
      });
      this.adapter.showBoard(outcome.baseSequence.initialBoard);
      await this.adapter.sleep(80 * scale);
      if (!this.isCurrent(generation)) return;

      await this.runSequence(outcome.baseSequence, 'base', outcome, generation, scale);
      if (!this.isCurrent(generation)) return;

      if (outcome.chaosThresholdReached) {
        this.transition('chaos_ready', {
          outcomeId: outcome.id,
          chaosMeter: outcome.chaosMeter,
          totalWin: outcome.totalWin,
          featureLabel: 'CHAOS READY'
        });
        await this.adapter.sleep(260 * scale);
        if (!this.isCurrent(generation)) return;
      }

      if (outcome.chaosEvent) {
        this.transition('chaos_event', {
          outcomeId: outcome.id,
          totalWin: outcome.totalWin,
          chaosMeter: outcome.chaosMeter,
          featureLabel: featureLabel(outcome.chaosEvent.event)
        });
        await this.adapter.sleep(220 * scale);
        if (!this.isCurrent(generation)) return;
        if (outcome.chaosEvent.sequence) {
          await this.runSequence(outcome.chaosEvent.sequence, 'chaos_event', outcome, generation, scale);
          if (!this.isCurrent(generation)) return;
        }
      }

      if (outcome.chaosCore) {
        this.transition('chaos_core', {
          outcomeId: outcome.id,
          totalWin: outcome.totalWin,
          chaosMeter: outcome.chaosMeter,
          featureLabel: `CHAOS CORE · ${featureLabel(outcome.chaosCore.outcome)}`
        });
        await this.adapter.sleep(260 * scale);
        if (!this.isCurrent(generation)) return;

        for (const sequence of outcome.chaosCore.sequences ?? []) {
          await this.runSequence(sequence, 'chaos_core', outcome, generation, scale);
          if (!this.isCurrent(generation)) return;
        }
      }

      if (outcome.chaosRun) {
        for (const round of outcome.chaosRun.rounds) {
          if (!this.isCurrent(generation)) return;
          this.transition('chaos_run', {
            outcomeId: outcome.id,
            totalWin: outcome.totalWin,
            chaosMeter: outcome.chaosMeter,
            featureLabel: 'CHAOS RUN',
            runRound: round.round,
            runLevel: round.level,
            runLives: round.livesAfter
          });
          await this.adapter.sleep(170 * scale);
          if (!this.isCurrent(generation)) return;
          if (round.sequence) {
            await this.runSequence(round.sequence, 'chaos_run', outcome, generation, scale);
            if (!this.isCurrent(generation)) return;
          }
        }
      }

      this.transition('return_to_idle', {
        outcomeId: outcome.id,
        totalWin: outcome.totalWin,
        chaosMeter: outcome.chaosMeter,
        chain: 0
      });
      await this.adapter.sleep(120 * scale);
      if (!this.isCurrent(generation)) return;

      this.transition('idle', {
        outcomeId: outcome.id,
        totalWin: outcome.totalWin,
        chaosMeter: outcome.chaosMeter,
        chain: 0
      });
    } finally {
      if (this.isCurrent(generation)) this.running = false;
    }
  }
}
