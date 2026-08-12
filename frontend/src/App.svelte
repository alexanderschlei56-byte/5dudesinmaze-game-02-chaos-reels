<script lang="ts">
  import { onMount } from 'svelte';
  import BoardStage from './lib/BoardStage.svelte';
  import GameMenu, { type GameMenuTab } from './lib/GameMenu.svelte';
  import { FULL_CHAOS_PRESENTATION, PRESENTATION_DEMOS } from './lib/mockPresentation';
  import type { Board, PlaybackOptions, PlaybackSequence } from './lib/outcome';
  import { isPublicReplayUrl, loadPublicReplay, type PublicReplayResult } from './lib/publicReplay';
  import type { ReplayMetadata } from './lib/rgsOutcomeAdapter';
  import type { PresentationSnapshot, BoardPlaybackPort } from './lib/stateMachine';
  import { SpinPresentationMachine } from './lib/stateMachine';
  import {
    StakeSession,
    formatStakeAmount,
    formatStakeBet,
    isStakeLaunchUrl,
    type StakePlayResult,
    type StakeSessionSnapshot
  } from './lib/stakeSession';
  import { BET_LEVELS, type HudState } from './lib/types';

  type BoardStageApi = BoardPlaybackPort & {
    playSequence: (sequence: PlaybackSequence, options?: PlaybackOptions) => Promise<void>;
    showBoard: (board: Board) => void;
  };

  type IntegrationMode = 'checking' | 'dev' | 'stake' | 'replay' | 'error';

  const INITIAL_PRESENTATION: PresentationSnapshot = {
    state: 'idle',
    busy: false,
    win: 0,
    chain: 0,
    chaosEnergy: 0,
    featureLabel: null,
    error: null
  };

  let hud: HudState = {
    balance: 1000,
    bet: 1,
    win: 0,
    chaosEnergy: 0,
    chain: 0,
    soundEnabled: true,
    spinning: false
  };

  let presentation: PresentationSnapshot = { ...INITIAL_PRESENTATION };
  let integrationMode: IntegrationMode = 'checking';
  let integrationError: string | null = null;
  let stakeSession: StakeSession | null = null;
  let stakeSnapshot: StakeSessionSnapshot | null = null;
  let replayResult: PublicReplayResult | null = null;
  let replayMetadata: ReplayMetadata | null = null;
  let replayHasPlayed = false;
  let selectedScenarioId = FULL_CHAOS_PRESENTATION.id;
  let showInfo = false;
  let menuTab: GameMenuTab = 'rules';
  let fastMode = false;
  let sessionSeconds = 0;
  let boardStage: BoardStageApi | undefined;
  let machine: SpinPresentationMachine | null = null;
  let lastStakePayout: number | null = null;
  let sessionPlayedRaw = 0;
  let sessionWonRaw = 0;
  const accountedBetIDs = new Set<number>();

  function selectedOutcome() {
    return PRESENTATION_DEMOS.find((demo) => demo.id === selectedScenarioId)?.outcome ?? FULL_CHAOS_PRESENTATION;
  }

  function syncPresentation(snapshot: PresentationSnapshot) {
    presentation = snapshot;
    hud = {
      ...hud,
      win: snapshot.win,
      chain: snapshot.chain,
      chaosEnergy: snapshot.chaosEnergy,
      spinning: snapshot.busy
    };
  }

  function ensureMachine(): SpinPresentationMachine {
    if (!boardStage) throw new Error('Board renderer is not ready');
    if (!machine) machine = new SpinPresentationMachine(boardStage, syncPresentation);
    return machine;
  }

  function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  async function waitForRenderer(timeoutMs = 5000): Promise<void> {
    const started = performance.now();
    while (performance.now() - started < timeoutMs) {
      if (boardStage && document.querySelector('canvas[aria-label*="CHAOS REELS"]')) return;
      await new Promise<void>((resolve) => window.setTimeout(resolve, 25));
    }
    throw new Error('Board renderer did not become ready');
  }

  function currentSocialCasino(): boolean {
    if (integrationMode === 'replay') return replayResult?.request.socialCasino ?? false;
    return stakeSnapshot?.flags.socialCasino ?? false;
  }

  function allowFastMode(): boolean {
    if (integrationMode === 'replay' || integrationMode === 'dev') return true;
    return stakeSnapshot ? !stakeSnapshot.flags.disabledTurbo : false;
  }

  function displayRTP(): boolean {
    if (integrationMode === 'replay' || integrationMode === 'dev') return true;
    return stakeSnapshot?.flags.displayRTP ?? false;
  }

  function balanceText(): string {
    if (integrationMode === 'stake' && stakeSnapshot) return formatStakeAmount(stakeSnapshot.balance);
    return hud.balance.toFixed(2);
  }

  function betText(): string {
    if (integrationMode === 'stake' && stakeSnapshot) {
      return formatStakeBet(stakeSnapshot.selectedBet, stakeSnapshot.balance);
    }
    if (integrationMode === 'replay') return replayResult?.request.amount ?? '—';
    return hud.bet.toFixed(2);
  }

  function winText(): string {
    if (integrationMode === 'replay') {
      return replayResult ? `${replayResult.payoutMultiplier.toFixed(2)}×` : '—';
    }

    if (integrationMode === 'stake' && stakeSnapshot) {
      if (!presentation.busy && lastStakePayout !== null) {
        return formatStakeBet(lastStakePayout, stakeSnapshot.balance);
      }
      const rawWin = Math.max(0, Math.round(stakeSnapshot.selectedBet * presentation.win));
      return formatStakeBet(rawWin, stakeSnapshot.balance);
    }

    return presentation.win.toFixed(2);
  }

  function netPositionText(): string | null {
    if (integrationMode !== 'stake' || !stakeSnapshot?.flags.displayNetPosition) return null;
    return formatStakeBet(sessionWonRaw - sessionPlayedRaw, stakeSnapshot.balance);
  }

  function integrationLabel(): string {
    if (integrationMode === 'stake') return currentSocialCasino() ? 'RGS SESSION' : 'STAKE RGS';
    if (integrationMode === 'replay') return 'PUBLIC REPLAY';
    if (integrationMode === 'checking') return 'CONNECTING';
    if (integrationMode === 'error') return 'ERROR';
    return 'DEV FIXTURE';
  }

  function roundNumber(round: unknown, key: string): number | null {
    if (typeof round !== 'object' || round === null) return null;
    const value = (round as Record<string, unknown>)[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  function accountStakeRound(result: StakePlayResult) {
    const betID = result.replay.betID;
    if (betID === undefined || accountedBetIDs.has(betID)) return;
    accountedBetIDs.add(betID);

    const amount = roundNumber(result.round, 'amount') ?? stakeSnapshot?.selectedBet ?? 0;
    const payout = roundNumber(result.round, 'payout') ?? Math.max(0, Math.round(amount * result.outcome.totalWin));
    sessionPlayedRaw += amount;
    sessionWonRaw += payout;
    lastStakePayout = payout;
  }

  async function playStakeResult(result: StakePlayResult): Promise<void> {
    if (!stakeSession || !stakeSnapshot) throw new Error('Stake session is not ready');
    replayMetadata = result.replay;
    accountStakeRound(result);

    await ensureMachine().play(result.outcome, {
      motionScale: fastMode && allowFastMode() ? 0.45 : 1,
      minimumDurationMs: stakeSnapshot.flags.minimumRoundDuration ?? 0
    });

    stakeSnapshot = await stakeSession.settle(result);
  }

  async function initializeStakeSession(): Promise<void> {
    stakeSession = new StakeSession(window.location.href);
    stakeSnapshot = await stakeSession.authenticate();
    integrationMode = 'stake';
    hud = { ...hud, bet: stakeSnapshot.selectedBet, win: 0 };

    if (stakeSnapshot.activeRound) {
      await waitForRenderer();
      const resumed = stakeSession.adaptActiveRound();
      if (resumed) await playStakeResult(resumed);
    }
  }

  async function initializeReplay(): Promise<void> {
    replayResult = await loadPublicReplay(window.location.href);
    replayMetadata = replayResult.replay;
    integrationMode = 'replay';
    await waitForRenderer();
    boardStage?.showBoard(replayResult.outcome.base.sequence.initialBoard);
  }

  async function initialize(): Promise<void> {
    integrationError = null;
    try {
      if (isPublicReplayUrl(window.location.href)) {
        await initializeReplay();
        return;
      }
      if (isStakeLaunchUrl(window.location.href)) {
        await initializeStakeSession();
        return;
      }
      integrationMode = 'dev';
    } catch (error) {
      integrationError = errorMessage(error);
      if (stakeSession && stakeSnapshot) {
        // Keep the authenticated session visible and blocked if active-round parsing failed.
        integrationMode = 'stake';
      } else if (isPublicReplayUrl(window.location.href)) {
        integrationMode = 'replay';
      } else {
        integrationMode = 'error';
      }
    }
  }

  function changeBet(direction: -1 | 1) {
    if (hud.spinning || integrationMode === 'replay') return;

    if (integrationMode === 'stake') {
      if (!stakeSession || !stakeSnapshot || stakeSnapshot.activeRound) return;
      const levels = [...stakeSnapshot.config.betLevels].sort((a, b) => a - b);
      const current = Math.max(0, levels.indexOf(stakeSnapshot.selectedBet));
      const next = Math.min(levels.length - 1, Math.max(0, current + direction));
      const amount = levels[next];
      if (amount === undefined) return;
      stakeSnapshot = stakeSession.selectBet(amount);
      hud = { ...hud, bet: amount };
      lastStakePayout = null;
      return;
    }

    const current = BET_LEVELS.findIndex((value) => value === hud.bet);
    const next = Math.min(BET_LEVELS.length - 1, Math.max(0, current + direction));
    hud = { ...hud, bet: BET_LEVELS[next] ?? hud.bet };
  }

  function showSelectedInitialBoard() {
    if (hud.spinning || integrationMode !== 'dev' || !boardStage) return;
    machine = null;
    presentation = { ...INITIAL_PRESENTATION };
    hud = { ...hud, win: 0, chain: 0, chaosEnergy: 0, spinning: false };
    boardStage.showBoard(selectedOutcome().base.sequence.initialBoard);
  }

  async function handleDevSpin() {
    await ensureMachine().play(selectedOutcome(), { motionScale: fastMode ? 0.22 : 1 });
  }

  async function handleStakeSpin() {
    if (!stakeSession || !stakeSnapshot) return;
    if (stakeSnapshot.activeRound) {
      integrationError = 'ACTIVE ROUND RECOVERY REQUIRED — reload the game to resume this round.';
      return;
    }

    try {
      const result = await stakeSession.play();
      stakeSnapshot = stakeSession.current;
      await playStakeResult(result);
      integrationError = null;
    } catch (error) {
      try {
        stakeSnapshot = stakeSession.current;
      } catch {
        // Authentication state may not exist if the request failed before auth.
      }
      integrationError = errorMessage(error);
    }
  }

  async function handleReplay() {
    if (!replayResult || hud.spinning) return;
    presentation = { ...INITIAL_PRESENTATION };
    replayHasPlayed = false;
    try {
      await ensureMachine().play(replayResult.outcome, { motionScale: fastMode ? 0.45 : 1 });
      replayHasPlayed = true;
      integrationError = null;
    } catch (error) {
      integrationError = errorMessage(error);
    }
  }

  async function handleSpin() {
    if (hud.spinning || integrationMode === 'checking' || integrationMode === 'error') return;
    if (integrationMode === 'replay') {
      await handleReplay();
      return;
    }
    if (integrationMode === 'stake') {
      await handleStakeSpin();
      return;
    }

    try {
      await handleDevSpin();
      integrationError = null;
    } catch (error) {
      integrationError = errorMessage(error);
    }
  }

  function spinDisabled(): boolean {
    if (hud.spinning || integrationMode === 'checking' || integrationMode === 'error') return true;
    if (integrationMode === 'stake') return !stakeSnapshot || Boolean(stakeSnapshot.activeRound);
    if (integrationMode === 'replay') return !replayResult;
    return false;
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.code !== 'Space' || event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target?.matches('input, textarea, select, button')) return;
    if (integrationMode === 'stake' && stakeSnapshot?.flags.disabledSpacebar) return;
    event.preventDefault();
    void handleSpin();
  }

  onMount(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      sessionSeconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    void initialize();
    return () => window.clearInterval(timer);
  });
</script>

<svelte:window onkeydown={onKeydown} />

<main class="game-shell">
  <header class="topbar">
    <div class="brand">
      <span class="eyebrow">5DUDESinMAZE</span>
      <strong>CHAOS REELS</strong>
    </div>

    <div class="top-actions">
      <div class:stake={integrationMode === 'stake'} class:replay={integrationMode === 'replay'} class="integration-badge">
        {integrationLabel()}
      </div>
      {#if allowFastMode()}
        <button
          class:active={fastMode}
          class="icon-button"
          type="button"
          aria-pressed={fastMode}
          disabled={hud.spinning}
          onclick={() => (fastMode = !fastMode)}
        >FAST</button>
      {/if}
      <button
        class="icon-button"
        type="button"
        aria-pressed={!hud.soundEnabled}
        aria-label="Toggle sound"
        onclick={() => (hud = { ...hud, soundEnabled: !hud.soundEnabled })}
      >{hud.soundEnabled ? 'SOUND' : 'MUTED'}</button>
      <button class="icon-button" type="button" aria-expanded={showInfo} onclick={() => (showInfo = !showInfo)}>INFO</button>
    </div>
  </header>

  <section class="meter-panel" aria-label="Chaos meter">
    <div class="meter-labels">
      <span>CHAOS METER</span>
      <strong>{hud.chaosEnergy}/100</strong>
    </div>
    <div class="meter-track">
      <div class="meter-fill" style={`width: ${Math.min(100, hud.chaosEnergy)}%`}></div>
    </div>
  </section>

  <section class="playfield" aria-label="Game area">
    <div class:error={Boolean(presentation.error || integrationError)} class="state-badge" aria-live="polite">
      <span>{presentation.featureLabel ?? (integrationMode === 'replay' ? 'PUBLIC REPLAY' : 'READY')}</span>
      <strong>{presentation.state.replaceAll('_', ' ').toUpperCase()}</strong>
    </div>

    <div class:active={hud.chain > 0} class="chain-badge">
      <span>CHAIN</span>
      <strong>{hud.chain > 0 ? `×${hud.chain}` : '—'}</strong>
    </div>

    <div class="board-frame">
      <BoardStage bind:this={boardStage} initialBoard={FULL_CHAOS_PRESENTATION.base.sequence.initialBoard} />
    </div>

    {#if integrationError}
      <div class="error-banner" role="alert">
        <strong>{stakeSnapshot?.activeRound ? 'ACTIVE ROUND RECOVERY REQUIRED' : 'INTEGRATION ERROR'}</strong>
        <span>{integrationError}</span>
      </div>
    {/if}
  </section>

  <footer class:replay-mode={integrationMode === 'replay'} class="hud">
    {#if integrationMode !== 'replay'}
      <div class="stat balance"><span>BALANCE</span><strong>{balanceText()}</strong></div>
    {:else}
      <div class="stat balance"><span>REPLAY EVENT</span><strong>{replayResult?.request.event ?? '—'}</strong></div>
    {/if}

    {#if integrationMode !== 'replay'}
      <div class="bet-control">
        <button type="button" aria-label="Decrease play amount" disabled={hud.spinning || integrationMode === 'stake' && Boolean(stakeSnapshot?.activeRound)} onclick={() => changeBet(-1)}>−</button>
        <div class="stat"><span>{currentSocialCasino() ? 'PLAY' : 'BET'}</span><strong>{betText()}</strong></div>
        <button type="button" aria-label="Increase play amount" disabled={hud.spinning || integrationMode === 'stake' && Boolean(stakeSnapshot?.activeRound)} onclick={() => changeBet(1)}>+</button>
      </div>
    {:else}
      <div class="stat replay-amount"><span>REPLAY AMOUNT</span><strong>{betText()}</strong></div>
    {/if}

    <button class="spin-button" type="button" disabled={spinDisabled()} onclick={() => void handleSpin()}>
      <span>{hud.spinning ? '...' : integrationMode === 'replay' ? (replayHasPlayed ? 'AGAIN' : 'PLAY') : 'SPIN'}</span>
    </button>

    <div class="stat win"><span>{currentSocialCasino() ? 'RESULT' : 'WIN'}</span><strong>{winText()}</strong></div>

    {#if netPositionText()}
      <div class="net-position"><span>NET POSITION</span><strong>{netPositionText()}</strong></div>
    {/if}
  </footer>

  {#if integrationMode === 'dev' && showInfo}
    <div class="dev-scenario">
      <label>
        <span>FIXED DEV SCENARIO</span>
        <select bind:value={selectedScenarioId} disabled={hud.spinning} onchange={showSelectedInitialBoard}>
          {#each PRESENTATION_DEMOS as demo}
            <option value={demo.id}>{demo.label}</option>
          {/each}
        </select>
      </label>
    </div>
  {/if}

  {#if showInfo}
    <GameMenu
      tab={menuTab}
      socialCasino={currentSocialCasino()}
      displayRTP={displayRTP()}
      soundEnabled={hud.soundEnabled}
      fastMode={fastMode}
      allowFastMode={allowFastMode()}
      replay={replayMetadata}
      sessionSeconds={stakeSnapshot?.flags.displaySessionTimer || integrationMode === 'dev' ? sessionSeconds : 0}
      integrationLabel={integrationLabel()}
      onTab={(value) => (menuTab = value)}
      onClose={() => (showInfo = false)}
      onToggleSound={() => (hud = { ...hud, soundEnabled: !hud.soundEnabled })}
      onToggleFast={() => { if (allowFastMode() && !hud.spinning) fastMode = !fastMode; }}
    />
  {/if}
</main>
