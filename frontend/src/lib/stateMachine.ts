import { formatChainLabel } from './animation/chainVfx';
import {
  resolveChaosCoreVfx,
  resolveChaosEventVfx,
  resolveChaosRunVfx,
  resolveFreeSpinsVfx,
  type FeatureVfxProfile
} from './animation/featureVfx';
import { withFeatureSpatialProfile } from './animation/featureSpatial';
import { formatCascadeFeedback } from './animation/multiplierVfx';
import { formatWinPresentation, getWinPresentationProfile } from './animation/winPresentation';
import {
  cueForFeature,
  cueForWin,
  cuesForCascadeImpact,
  cuesForCascadeStart,
  cuesForChainUpdate,
  cuesForSymbolLand
} from './audio/cuePlanner';
import { playAudioCues, syncAudioMix } from './audio/runtime';
import type { AudioCue } from './audio/types';
import type { Board, PlaybackCascade, PlaybackOptions, PlaybackSequence, SymbolId } from './outcome';
import {
  assertSpinPresentationOutcome,
  type CascadePresentationMeta,
  type FeaturePresentation,
  type OrderedPresentationStep,
  type PresentationState,
  type SpinPresentationOutcome
} from './presentation';

export type BoardPlaybackPort = {
  showBoard: (board: Board) => void;
  playSequence: (sequence: PlaybackSequence, options?: PlaybackOptions) => Promise<void>;
};

export type CascadeHitPanelEntry = {
  cascade: number;
  symbol: SymbolId;
  count: number;
  winMultiplier: number;
  multiplierLabel: string | null;
};

export type PresentationSnapshot = {
  state: PresentationState;
  busy: boolean;
  win: number;
  chain: number;
  chaosEnergy: number;
  featureLabel: string | null;
  hitPanel: CascadeHitPanelEntry[];
  featureVfx?: FeatureVfxProfile | null;
  error: string | null;
};

export type PlayOptions = {
  motionScale?: number;
  beforeResult?: () => Promise<void>;
};

const ALLOWED_TRANSITIONS: Record<PresentationState, readonly PresentationState[]> = {
  idle: ['spin_requested'],
  spin_requested: ['board_drop'],
  board_drop: ['match', 'chaos_ready', 'settle'],
  match: ['explosion'],
  explosion: ['cascade'],
  cascade: ['chain_update'],
  chain_update: ['match', 'chaos_ready', 'settle'],
  chaos_ready: ['free_spins', 'chaos_event', 'chaos_core', 'chaos_run', 'settle'],
  free_spins: ['chaos_event', 'chaos_core', 'chaos_run', 'settle'],
  chaos_event: ['free_spins', 'chaos_core', 'chaos_run', 'settle'],
  chaos_core: ['free_spins', 'chaos_event', 'chaos_run', 'settle'],
  chaos_run: ['free_spins', 'chaos_event', 'chaos_core', 'settle'],
  settle: ['idle']
};

const EMPTY_SNAPSHOT: PresentationSnapshot = {
  state: 'idle',
  busy: false,
  win: 0,
  chain: 0,
  chaosEnergy: 0,
  featureLabel: null,
  hitPanel: [],
  featureVfx: null,
  error: null
};

const HIT_PANEL_SYMBOL_ORDER: SymbolId[] = [
  'scatter',
  'chaos',
  'multiplier',
  'wild',
  'bomb',
  'plasma',
  'orb',
  'crystal',
  'core',
  'diamond',
  'crown',
  'lightning',
  'comet'
];

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function normalizeChaosEventId(id: string): string {
  return id.trim().toLowerCase().replaceAll('-', '_').replaceAll(' ', '_');
}

function formatMultiplierLabel(cascade: PlaybackCascade): string | null {
  const values = (cascade.multipliers ?? []).map((activation) => activation.value);
  if (values.length === 0) return null;
  return values.map((value) => `${value}x`).join(' + ');
}

function prependHitPanelEntry(entries: CascadeHitPanelEntry[], entry: CascadeHitPanelEntry | null): CascadeHitPanelEntry[] {
  if (!entry) return entries;
  return [entry, ...entries].slice(0, 5);
}

function createHitPanelEntry(cascade: PlaybackCascade, cascadeIndex: number, winMultiplier: number): CascadeHitPanelEntry | null {
  const counts = new Map<SymbolId, number>();

  for (const position of cascade.removedCells) {
    const symbol = cascade.boardBefore[position.row]?.[position.col];
    if (!symbol) continue;
    counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
  }

  const items = [...counts.entries()]
    .map(([symbol, count]) => ({ symbol, count }))
    .sort((a, b) =>
      b.count - a.count
      || HIT_PANEL_SYMBOL_ORDER.indexOf(a.symbol) - HIT_PANEL_SYMBOL_ORDER.indexOf(b.symbol)
    );
  const primary = items.find((item) => item.symbol !== 'multiplier') ?? items[0];
  if (!primary) return null;

  return {
    cascade: cascadeIndex + 1,
    symbol: primary.symbol,
    count: primary.count,
    winMultiplier: Math.max(0, winMultiplier),
    multiplierLabel: formatMultiplierLabel(cascade)
  };
}

function addCascadeHits(
  entries: CascadeHitPanelEntry[], cascade: PlaybackCascade, index: number, legacyWin: number
): CascadeHitPanelEntry[] {
  if (!cascade.wins) return prependHitPanelEntry(entries, createHitPanelEntry(cascade, index, legacyWin));

  const active = [cascade.chainMultiplier, cascade.specialMultiplier]
    .filter((value): value is number => value !== undefined && value > 1);
  const multiplierLabel = active.length ? active.map((value) => `${value}×`).join(' · ') : null;
  const hits = cascade.wins.map((win) => ({
    cascade: index + 1,
    symbol: win.symbol,
    count: win.cells.length,
    winMultiplier: win.amount,
    multiplierLabel
  }));
  return [...hits, ...entries].slice(0, 5);
}

function cascadeChainLabel(cascade: PlaybackCascade, chain: number): string {
  return cascade.chainMultiplier === undefined ? formatChainLabel(chain) : `CHAIN ${chain} · ${cascade.chainMultiplier}×`;
}

export class SpinPresentationMachine {
  private snapshot: PresentationSnapshot = { ...EMPTY_SNAPSHOT };

  constructor(
    private readonly board: BoardPlaybackPort,
    private readonly onChange: (snapshot: PresentationSnapshot) => void,
    private readonly onAudio?: (cues: readonly AudioCue[]) => void
  ) {
    this.emit();
  }

  get current(): PresentationSnapshot {
    return { ...this.snapshot };
  }

  private emit(): void {
    this.onChange({ ...this.snapshot });
  }

  private emitAudio(cues: readonly AudioCue[]): void {
    if (cues.length === 0) return;
    (this.onAudio ?? playAudioCues)(cues);
  }

  private patch(patch: Partial<PresentationSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    syncAudioMix(this.snapshot.state, this.snapshot.chain, this.snapshot.chaosEnergy);
    this.emit();
  }

  private transition(next: PresentationState): void {
    const allowed = ALLOWED_TRANSITIONS[this.snapshot.state];
    if (!allowed.includes(next)) {
      throw new Error(`Illegal presentation transition: ${this.snapshot.state} -> ${next}`);
    }
    this.patch({ state: next });
  }

  private forceState(next: PresentationState): void {
    this.patch({ state: next });
  }

  private async playBase(outcome: SpinPresentationOutcome, motionScale: number): Promise<void> {
    const { sequence } = outcome.base;
    await this.board.playSequence(sequence, {
      motionScale,
      hooks: {
        onDropComplete: (board) => this.emitAudio(cuesForSymbolLand(board)),
        onCascadeStart: (cascade, index) => {
          this.transition('match');
          this.emitAudio(cuesForCascadeStart(cascade));
          const meta = outcome.base.cascades[index];
          if (meta) {
            const previousWin = this.snapshot.win;
            const chainLabel = cascadeChainLabel(cascade, meta.chain);
            const special = cascade.specialMultiplier;
            const featureLabel = special === undefined ? formatCascadeFeedback(cascade, chainLabel)
              : special > 1 ? `MULTIPLIER · ${special}× · ${chainLabel}` : chainLabel;
            this.patch({
              chain: meta.chain,
              featureLabel,
              hitPanel: addCascadeHits(this.snapshot.hitPanel, cascade, index, meta.winAfter - previousWin)
            });
          }
        },
        onHighlightComplete: (cascade) => {
          this.transition('explosion');
          this.emitAudio(cuesForCascadeImpact(cascade));
        },
        onRemovalComplete: (cascade) => {
          this.transition('cascade');
          if (cascade.removedCells.length) this.emitAudio([{ id: 'cascade_drop' }]);
        },
        onGravityComplete: (cascade, index) => {
          const meta = outcome.base.cascades[index];
          const previousChaosEnergy = this.snapshot.chaosEnergy;
          this.transition('chain_update');
          if (meta) {
            this.patch({
              win: meta.winAfter,
              chain: meta.chain,
              chaosEnergy: meta.chaosEnergyAfter,
              featureLabel: cascadeChainLabel(cascade, meta.chain)
            });
            this.emitAudio(cuesForChainUpdate(meta.chain, previousChaosEnergy, meta.chaosEnergyAfter));
          }
        },
        onRefillComplete: (cascade) => this.emitAudio(cuesForSymbolLand(cascade.boardAfterRefill, cascade.boardAfterRemoval))
      }
    });
  }

  private async playFeature(
    state: 'chaos_event' | 'chaos_core',
    feature: NonNullable<SpinPresentationOutcome['chaosEvent']>,
    motionScale: number
  ): Promise<void> {
    const baseVfx = state === 'chaos_core'
      ? resolveChaosCoreVfx()
      : resolveChaosEventVfx(normalizeChaosEventId(feature.id));
    const featureVfx = withFeatureSpatialProfile(baseVfx, feature.sequence);

    this.transition(state);
    this.patch({ featureLabel: feature.label, featureVfx });
    this.emitAudio([cueForFeature(featureVfx)]);
    await this.playFeatureBoard(feature, motionScale);
    this.patch({ win: feature.winAfter, chaosEnergy: feature.chaosEnergyAfter, featureVfx: null });
  }

  private async playFeatureBoard(feature: FeaturePresentation, motionScale: number, metadata?: CascadePresentationMeta[]): Promise<void> {
    await this.board.playSequence(feature.sequence, {
      motionScale,
      hooks: {
        onDropComplete: (board) => this.emitAudio(cuesForSymbolLand(board)),
        onCascadeStart: (cascade, index) => {
          const previousWin = this.snapshot.win;
          const meta = metadata?.[index];
          const sequenceWin = meta ? meta.winAfter - previousWin : feature.sequence.cascades.length === 1 ? feature.winAfter - previousWin : 0;
          const cues = cuesForCascadeStart(cascade);
          this.emitAudio(sequenceWin > 0 || cascade.wins?.length ? cues : cues.filter((cue) => cue.id !== 'match'));
          this.patch({
            ...(meta ? { chain: meta.chain } : {}),
            hitPanel: addCascadeHits(this.snapshot.hitPanel, cascade, index, sequenceWin)
          });
        },
        onHighlightComplete: (cascade) => this.emitAudio(cuesForCascadeImpact(cascade)),
        onRemovalComplete: (cascade) => {
          if (cascade.removedCells.length) this.emitAudio([{ id: 'cascade_drop' }]);
        },
        onGravityComplete: (_cascade, index) => {
          const meta = metadata?.[index];
          if (!meta) {
            this.emitAudio([{ id: 'refill' }]);
            return;
          }
          const previousChaosEnergy = this.snapshot.chaosEnergy;
          this.patch({ win: meta.winAfter, chain: meta.chain, chaosEnergy: meta.chaosEnergyAfter });
          this.emitAudio(cuesForChainUpdate(meta.chain, previousChaosEnergy, meta.chaosEnergyAfter));
        },
        onRefillComplete: (cascade) => this.emitAudio(cuesForSymbolLand(cascade.boardAfterRefill, cascade.boardAfterRemoval))
      }
    });
  }

  private async playOrderedSteps(steps: OrderedPresentationStep[], motionScale: number): Promise<void> {
    for (const step of steps) {
      if (step.kind === 'scatter_award') {
        const count = step.positions.length;
        const entry = {
          cascade: 0,
          symbol: 'scatter' as const,
          count,
          winMultiplier: step.winAfter - this.snapshot.win,
          multiplierLabel: null
        };
        const focusX = (step.positions.reduce((sum, position) => sum + position.col + 0.5, 0) / count) * 100 / 7;
        const focusY = (step.positions.reduce((sum, position) => sum + position.row + 0.5, 0) / count) * 100 / 7;
        const featureLabel = `SCATTER · ${step.freeSpins} FREE SPINS`;
        const profile = resolveFreeSpinsVfx(1, step.freeSpins);
        this.patch({
          win: step.winAfter, chain: 0, featureLabel,
          featureVfx: { ...profile, label: featureLabel, focusX, focusY, affectedCells: count },
          hitPanel: prependHitPanelEntry(this.snapshot.hitPanel, entry)
        });
        this.emitAudio([{ id: 'bonus_trigger' }]);
        await delay(profile.durationMs * motionScale);
        continue;
      }

      let state: PresentationState;
      let profile: FeatureVfxProfile;
      let featureLabel = step.label;
      if (step.kind === 'free_spins_round') {
        state = 'free_spins';
        profile = resolveFreeSpinsVfx(step.spin, step.spinsRemaining);
        featureLabel = `FREE SPINS · ${step.spin} · ${step.spinsRemaining} LEFT`;
      } else if (step.kind === 'chaos_run_round') {
        state = 'chaos_run';
        profile = resolveChaosRunVfx(step.level, step.livesAfter);
        featureLabel = `CHAOS RUN · R${step.round} · L${step.level} · ${step.livesAfter} LIFE${step.livesAfter === 1 ? '' : 'S'}`;
      } else if (step.kind === 'chaos_event') {
        state = 'chaos_event';
        profile = resolveChaosEventVfx(step.eventId);
      } else {
        state = 'chaos_core';
        profile = resolveChaosCoreVfx();
      }

      if (this.snapshot.state !== state) this.transition(state);
      const transform = step.kind === 'chaos_event' ? { positions: step.transformPositions, gravity: step.gravity } : undefined;
      const featureVfx = withFeatureSpatialProfile(profile, step.sequence, transform);
      this.patch({ chain: 0, featureLabel, featureVfx });
      if (step.kind === 'chaos_run_round' && step.round === 1) this.emitAudio([{ id: 'bonus_trigger' }]);
      this.emitAudio([cueForFeature(featureVfx)]);
      if (step.kind === 'chaos_core' && step.introOnly) {
        this.board.showBoard(step.sequence.initialBoard);
        await delay(profile.durationMs * motionScale);
      } else {
        await this.playFeatureBoard(step, motionScale, step.cascades);
      }
      this.patch({ win: step.winAfter, chaosEnergy: step.chaosEnergyAfter, featureVfx: null });
      await delay(80 * motionScale);
    }
  }

  async play(outcome: SpinPresentationOutcome, options: PlayOptions = {}): Promise<void> {
    if (this.snapshot.state !== 'idle' || this.snapshot.busy) {
      throw new Error('A spin presentation is already in progress');
    }

    assertSpinPresentationOutcome(outcome);
    const motionScale = Math.max(0, options.motionScale ?? 1);
    let resultHold: Promise<void> | undefined;
    const waitForResult = () => {
      resultHold ??= Promise.resolve().then(options.beforeResult);
      return resultHold;
    };

    try {
      this.patch({ ...EMPTY_SNAPSHOT, busy: true });
      this.transition('spin_requested');
      await delay(60 * motionScale);

      this.transition('board_drop');
      this.patch({ featureLabel: 'SPIN' });
      this.emitAudio([{ id: 'drop' }]);
      await delay(90 * motionScale);
      await this.playBase(outcome, motionScale);

      const hasFeature = Boolean(outcome.featureSteps?.length || outcome.freeSpins || outcome.chaosEvent || outcome.chaosCore || outcome.chaosRun);
      if (hasFeature) {
        this.transition('chaos_ready');
        const firstStep = outcome.featureSteps?.[0];
        if (firstStep?.kind !== 'scatter_award') {
          const featureLabel = firstStep?.label ?? (outcome.freeSpins ? 'FREE SPINS' : 'CHAOS READY');
          this.patch({ featureLabel, chain: 0, featureVfx: null });
          this.emitAudio([{ id: outcome.freeSpins ? 'bonus_trigger' : 'chaos_ready' }]);
          await delay(180 * motionScale);
        }
      }

      if (outcome.featureSteps) await this.playOrderedSteps(outcome.featureSteps, motionScale);

      if (outcome.freeSpins) {
        this.transition('free_spins');
        for (const round of outcome.freeSpins.rounds) {
          const featureVfx = withFeatureSpatialProfile(
            resolveFreeSpinsVfx(round.spin, round.spinsRemaining),
            round.sequence
          );
          this.patch({
            featureLabel: `FREE SPINS · ${round.spin} · ${round.spinsRemaining} LEFT`,
            featureVfx
          });
          this.emitAudio([cueForFeature(featureVfx)]);
          await this.playFeatureBoard(round, motionScale);
          this.patch({ win: round.winAfter, chaosEnergy: round.chaosEnergyAfter, featureVfx: null });
          await delay(80 * motionScale);
        }
      }

      if (outcome.chaosEvent) {
        await this.playFeature('chaos_event', outcome.chaosEvent, motionScale);
      }

      if (outcome.chaosCore) {
        await this.playFeature('chaos_core', outcome.chaosCore, motionScale);
      }

      if (outcome.chaosRun) {
        this.transition('chaos_run');
        this.emitAudio([{ id: 'bonus_trigger' }]);
        for (const round of outcome.chaosRun.rounds) {
          const featureVfx = withFeatureSpatialProfile(
            resolveChaosRunVfx(round.level, round.livesAfter),
            round.sequence
          );
          this.patch({
            featureLabel: `CHAOS RUN · R${round.round} · L${round.level} · ${round.livesAfter} LIFE${round.livesAfter === 1 ? '' : 'S'}`,
            featureVfx
          });
          this.emitAudio([cueForFeature(featureVfx)]);
          await this.playFeatureBoard(round, motionScale);
          this.patch({ win: round.winAfter, chaosEnergy: round.chaosEnergyAfter, featureVfx: null });
          await delay(80 * motionScale);
        }
      }

      if (hasFeature) this.emitAudio([{ id: 'feature_end' }]);
      await waitForResult();
      this.transition('settle');
      this.board.showBoard(outcome.finalBoard);
      const winPresentation = getWinPresentationProfile(outcome.totalWin);
      const winCue = cueForWin(winPresentation, outcome.totalWin);
      this.patch({
        win: outcome.totalWin,
        chaosEnergy: outcome.finalChaosEnergy,
        chain: 0,
        featureLabel: formatWinPresentation(outcome.totalWin),
        featureVfx: null
      });
      if (winCue) this.emitAudio([winCue]);
      await delay(winPresentation.holdMs * motionScale);
      this.transition('idle');
      this.patch({ busy: false, featureLabel: null, featureVfx: null });
      this.emitAudio([{ id: 'round_complete' }]);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        await waitForResult();
      } catch (holdError) {
        this.forceState('idle');
        this.patch({ busy: false, featureVfx: null });
        throw holdError;
      }
      try {
        this.board.showBoard(outcome.finalBoard);
      } catch {
        // A failed renderer cannot prevent the verified result from reaching the HUD.
      }
      this.forceState('settle');
      this.patch({
        busy: true,
        win: outcome.totalWin,
        chaosEnergy: outcome.finalChaosEnergy,
        chain: 0,
        featureLabel: 'PLAYBACK ERROR',
        featureVfx: null,
        error: message
      });
      this.forceState('idle');
      this.patch({ busy: false, featureVfx: null });
      throw error;
    }
  }
}
