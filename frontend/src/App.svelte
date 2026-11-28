<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { STAKE_PAYOUT_INCREMENT, STAKE_PAYOUT_MULTIPLIER_SCALE } from '../../math/src/stakeSettlement.js';
  import './integration.css';
  import BoardStage from './lib/BoardStage.svelte';
  import FeatureVfxOverlay from './lib/FeatureVfxOverlay.svelte';
  import HitPanel from './lib/HitPanel.svelte';
  import ChaosMeter from './lib/ChaosMeter.svelte';
  import WinCelebration from './lib/WinCelebration.svelte';
  import AudioSettings from './lib/audio/AudioSettings.svelte';
  import { playAudioCues } from './lib/audio/runtime';
  import { audioSettings, updateAudioSettings } from './lib/audio/settings';
  import type { Board, PlaybackOptions, PlaybackSequence } from './lib/outcome';
  import type { SpinPresentationOutcome } from './lib/presentation';
  import {
    StakeRgsClient,
    apiAmountToDisplay,
    resolvePaidLaunch,
    type RgsConfig,
    type RgsJurisdiction,
    type RgsRound,
    type StakeLaunchParams
  } from './lib/rgs';
  import { fetchStakeReplay, isStakeReplayLaunch, parseStakeReplayLaunch, type StakeReplayLaunch } from './lib/stakeReplay';
  import { StakeGameSession } from './lib/stakeSession';
  import { CHAOS_REELS_ORDERED_EVENT_CONTRACT_VERSION } from './lib/stakeEvents';
  import { formatStakeMoney } from './lib/money';
  import type { PresentationSnapshot, BoardPlaybackPort } from './lib/stateMachine';
  import { SpinPresentationMachine } from './lib/stateMachine';
  import {
    BOARD_LABEL,
    CHAIN_MULTIPLIERS,
    CLUSTER_BUCKET_LABELS,
    MAX_WIN,
    PAYTABLE,
    RULES,
    SCATTER_PAYTABLE,
    VERIFIED_BASE_RTP
  } from './lib/gameInfo';
  type BoardStageApi = BoardPlaybackPort & {
    playSequence: (sequence: PlaybackSequence, options?: PlaybackOptions) => Promise<void>;
    showBoard: (board: Board) => void;
    waitUntilReady: () => Promise<void>;
  };

  type ConnectionMode = 'booting' | 'stake' | 'sandbox' | 'replay' | 'error';
  type InfoTab = 'rules' | 'paytable' | 'settings' | 'replay';

  const INITIAL_PRESENTATION: PresentationSnapshot = {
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

  const TURBO_MOTION_SCALE = 0.42;
  const EMPTY_BOARD: Board = Array.from({ length: 7 }, () => Array<null>(7).fill(null));
  const SANDBOX_ENABLED = import.meta.env.DEV || import.meta.env.MODE === 'sandbox';

  let presentation: PresentationSnapshot = { ...INITIAL_PRESENTATION };
  let connectionMode: ConnectionMode = 'booting';
  let runtimeError: string | null = null;
  let balance: number | null = null;
  let networkBusy = false;
  let showInfo = false;
  let infoTab: InfoTab = 'rules';
  let fastMode = false;
  let boardStage: BoardStageApi | undefined;
  let machine: SpinPresentationMachine | null = null;
  let stakeSession: StakeGameSession | null = null;
  let jurisdiction: RgsJurisdiction | null = null;
  let launchParams: StakeLaunchParams | null = null;
  let betLevelsApi: number[] = [];
  let selectedBetApi: number | null = null;
  let currency = 'USD';
  let lastOutcome: SpinPresentationOutcome | null = null;
  let lastRound: RgsRound | null = null;
  let replayLaunch: StakeReplayLaunch | null = null;
  let replayCost: number | null = null;
  let replayPlayed = false;
  let replayHasMoney = false;
  let controlsLocked = true;
  let selectedBet = 0;
  let social = false;
  let rendererNeedsReload = false;
  let rendererEpoch = 0;
  let hasSettledBookRules = false;

  const settlementIncrement = (STAKE_PAYOUT_INCREMENT / STAKE_PAYOUT_MULTIPLIER_SCALE).toFixed(2);

  $: replayHasMoney = replayLaunch?.amount !== undefined && replayLaunch.currency !== undefined;
  $: selectedBet = selectedBetApi === null ? 0 : apiAmountToDisplay(selectedBetApi);
  $: controlsLocked = networkBusy || presentation.busy || connectionMode === 'booting' || connectionMode === 'error';
  $: social = Boolean(launchParams?.social || jurisdiction?.socialCasino || replayLaunch?.social || ['XGC', 'XSC'].includes(currency));
  $: hasSettledBookRules = lastOutcome?.replay
    ? lastOutcome.replay.eventContractVersion === CHAOS_REELS_ORDERED_EVENT_CONTRACT_VERSION
    : connectionMode === 'stake';

  function syncPresentation(snapshot: PresentationSnapshot) {
    presentation = snapshot;
  }

  function ensureMachine(): SpinPresentationMachine {
    if (!boardStage) throw new Error('Board renderer is not ready');
    if (!machine) machine = new SpinPresentationMachine(boardStage, syncPresentation);
    return machine;
  }

  function chooseBetLevels(config: RgsConfig): number[] {
    const levels = config.betLevels.filter((amount) =>
      amount >= config.minBet && amount <= config.maxBet && amount % config.stepBet === 0
    );
    if (levels.length > 0) return levels;
    if (config.defaultBetLevel >= config.minBet && config.defaultBetLevel <= config.maxBet && config.defaultBetLevel % config.stepBet === 0) {
      return [config.defaultBetLevel];
    }
    return [config.minBet];
  }

  function applyWalletState(balanceAmount: number, nextCurrency: string, config?: RgsConfig) {
    currency = nextCurrency;
    if (config) {
      jurisdiction = config.jurisdiction;
      betLevelsApi = chooseBetLevels(config);
      const preferred = betLevelsApi.includes(config.defaultBetLevel) ? config.defaultBetLevel : betLevelsApi[0];
      if (preferred !== undefined) selectedBetApi = preferred;
      if (config.jurisdiction.disabledTurbo) fastMode = false;
    }
    balance = apiAmountToDisplay(balanceAmount);
  }

  function formatMoney(amount: number): string {
    return formatStakeMoney(amount, currency);
  }

  function formatWin(multiple: number): string {
    if (connectionMode === 'replay' && !replayHasMoney) return `${multiple.toFixed(2)}×`;
    return selectedBetApi === null ? '—' : formatMoney(multiple * apiAmountToDisplay(selectedBetApi));
  }

  function formatMultiple(amount: number): string {
    return `${amount.toFixed(2)}×`;
  }

  function changeBet(direction: -1 | 1) {
    if (controlsLocked || selectedBetApi === null || connectionMode === 'replay') return;
    const current = Math.max(0, betLevelsApi.indexOf(selectedBetApi));
    const next = Math.min(betLevelsApi.length - 1, Math.max(0, current + direction));
    const selected = betLevelsApi[next];
    if (selected === undefined || selected === selectedBetApi) return;
    selectedBetApi = selected;
    presentation = { ...presentation, win: 0, hitPanel: [] };
    playAudioCues([{ id: 'bet_change' }]);
  }

  function resetPresentationForBoard(board: Board) {
    machine = null;
    presentation = { ...INITIAL_PRESENTATION };
    boardStage?.showBoard(board);
  }

  async function waitForMinimumRoundDuration(startedAt: number | null) {
    if (startedAt === null || !jurisdiction || jurisdiction.minimumRoundDuration <= 0) return;
    const remaining = jurisdiction.minimumRoundDuration - (Date.now() - startedAt);
    if (remaining <= 0) return;
    await new Promise<void>((resolve) => window.setTimeout(resolve, remaining));
  }

  async function presentAndSettle(outcome: SpinPresentationOutcome, startedAt: number | null) {
    const session = stakeSession;
    if (!session) throw new Error('Stake session is not initialized');
    lastOutcome = outcome;
    const player = ensureMachine();
    const beforeResult = () => waitForMinimumRoundDuration(startedAt);
    try {
      await player.play(outcome, {
        motionScale: fastMode && !jurisdiction?.disabledTurbo ? TURBO_MOTION_SCALE : 1,
        beforeResult
      });
    } catch (error) {
      // Only settle after the validated book's final state was successfully restored.
      if (!player.current.error || player.current.state !== 'idle') throw error;
    }

    try {
      await session.recordPresentationProgress('presentation_complete');
    } catch (error) {
      console.warn('Unable to record Stake presentation progress', error);
    }

    const settled = await session.settleIfActive();
    if (settled) applyWalletState(settled.amount, settled.currency);
  }

  async function spin() {
    if (networkBusy || controlsLocked || showInfo) return;
    if (connectionMode === 'replay') {
      if (!lastOutcome) return;
      networkBusy = true;
      try {
        await ensureMachine().play(lastOutcome, { motionScale: fastMode ? TURBO_MOTION_SCALE : 1 });
        replayPlayed = true;
      } catch (error) {
        runtimeError = error instanceof Error ? error.message : String(error);
        connectionMode = 'error';
      } finally {
        networkBusy = false;
      }
      return;
    }
    const session = stakeSession;
    if (!session || selectedBetApi === null) return;

    networkBusy = true;
    playAudioCues([{ id: 'spin_press' }]);
    runtimeError = null;
    const startedAt = Date.now();

    try {
      presentation = { ...INITIAL_PRESENTATION };
      const result = await session.play(selectedBetApi, 'BASE');
      lastRound = result.round;
      applyWalletState(result.balance.amount, result.balance.currency);
      await presentAndSettle(result.outcome, startedAt);
    } catch (error) {
      runtimeError = error instanceof Error ? error.message : String(error);
      connectionMode = 'error';
    } finally {
      networkBusy = false;
    }
  }

  async function resumeActiveRound(round: RgsRound, outcome: SpinPresentationOutcome) {
    networkBusy = true;
    lastRound = round;
    if (round.amount && Number.isSafeInteger(round.amount) && round.amount > 0) {
      selectedBetApi = round.amount;
    }
    try {
      await presentAndSettle(outcome, Date.now());
    } finally {
      networkBusy = false;
    }
  }

  async function bootstrap() {
    runtimeError = null;
    connectionMode = 'booting';
    networkBusy = true;
    machine = null;
    stakeSession = null;
    launchParams = null;
    jurisdiction = null;
    replayLaunch = null;
    replayPlayed = false;
    replayCost = null;
    lastOutcome = null;
    lastRound = null;
    balance = null;
    selectedBetApi = null;
    betLevelsApi = [];

    const url = window.location.href;
    if (rendererNeedsReload) {
      rendererEpoch++;
      rendererNeedsReload = false;
    }

    try {
      const paidLaunch = isStakeReplayLaunch(url) ? null : resolvePaidLaunch(url, SANDBOX_ENABLED);
      await tick();
      if (!boardStage) throw new Error('Board renderer is not ready');
      try {
        await boardStage.waitUntilReady();
      } catch (error) {
        rendererNeedsReload = true;
        throw error;
      }

      if (isStakeReplayLaunch(url)) {
        const launch = parseStakeReplayLaunch(url);
        const replay = await fetchStakeReplay(launch);
        replayLaunch = launch;
        replayCost = replay.costMultiplier;
        selectedBetApi = launch.amount ?? null;
        currency = launch.currency ?? 'USD';
        lastOutcome = replay.outcome;
        resetPresentationForBoard(replay.outcome.base.sequence.initialBoard);
        connectionMode = 'replay';
        return;
      }

      let client: StakeRgsClient;
      if (paidLaunch) {
        launchParams = paidLaunch;
        client = new StakeRgsClient(paidLaunch);
      } else if (SANDBOX_ENABLED) {
        const { createMockRgsTransport } = await import('./lib/mockRgs');
        const mockResume = new URL(url).searchParams.get('mockResume') === '1';
        launchParams = { sessionID: 'development-session', lang: 'en', device: 'desktop', rgsUrl: 'https://mock.rgs.local' };
        client = new StakeRgsClient(launchParams, createMockRgsTransport({ resumeActiveRound: mockResume }));
      } else {
        throw new Error('A Stake session is required.');
      }
      const session = new StakeGameSession(client);
      stakeSession = session;
      const initialized = await session.initialize();
      applyWalletState(initialized.balance.amount, initialized.balance.currency, initialized.config);
      connectionMode = paidLaunch ? 'stake' : 'sandbox';

      if (initialized.activeRound && initialized.resumeOutcome) {
        resetPresentationForBoard(initialized.resumeOutcome.base.sequence.initialBoard);
        await resumeActiveRound(initialized.activeRound, initialized.resumeOutcome);
      } else {
        resetPresentationForBoard(EMPTY_BOARD);
      }
    } catch (error) {
      connectionMode = 'error';
      runtimeError = error instanceof Error ? error.message : String(error);
    } finally {
      networkBusy = false;
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && showInfo) {
      toggleInfo();
      return;
    }
    if (event.code !== 'Space' || event.repeat || jurisdiction?.disabledSpacebar || controlsLocked || showInfo) return;
    const target = event.target as HTMLElement | null;
    if (target?.matches('input, textarea, select, button')) return;
    event.preventDefault();
    void spin();
  }

  function toggleInfo() {
    showInfo = !showInfo;
    playAudioCues([{ id: showInfo ? 'menu_open' : 'menu_close' }]);
  }

  onMount(() => {
    void bootstrap();
  });
</script>

<svelte:window onkeydown={onKeydown} />

<main class="game-shell">
  <header class="topbar">
    <div class="brand">
      <span class="eyebrow" class:mode-label={connectionMode === 'sandbox' || connectionMode === 'replay'}>5DUDESinMAZE{connectionMode === 'sandbox' ? ' · SANDBOX' : connectionMode === 'replay' ? ' · REPLAY' : ''}</span>
      <strong>CHAOS REELS</strong>
    </div>

    <div class="top-actions">
      <button
        class:active={fastMode}
        class="icon-button"
        type="button"
        aria-pressed={fastMode}
        disabled={controlsLocked || Boolean(jurisdiction?.disabledTurbo)}
        title={jurisdiction?.disabledTurbo ? 'Turbo disabled by jurisdiction' : 'Toggle faster presentation'}
        onclick={() => (fastMode = !fastMode)}
      >FAST</button>
      <button
        class="icon-button"
        type="button"
        aria-pressed={$audioSettings.muted}
        aria-label="Toggle sound"
        onclick={() => updateAudioSettings({ muted: !$audioSettings.muted })}
      >{$audioSettings.muted ? 'MUTED' : 'SOUND'}</button>
      <button class="icon-button" type="button" aria-expanded={showInfo} onclick={toggleInfo}>INFO</button>
    </div>
  </header>

  <ChaosMeter energy={presentation.chaosEnergy} maxWin={presentation.state === 'settle' && presentation.win === MAX_WIN && !presentation.error} />

  <section class="playfield" aria-label="Game area">
    <FeatureVfxOverlay profile={presentation.featureVfx ?? null} />
    <WinCelebration totalWin={presentation.win} active={presentation.state === 'settle' && !presentation.error}
      motionScale={fastMode && !jurisdiction?.disabledTurbo ? TURBO_MOTION_SCALE : 1} />
    {#if runtimeError}
      <div class="connection-notice" role="alert">
        <p>{social ? 'The session could not continue. Reconnect to restore your current round.' : runtimeError}</p>
        <button type="button" onclick={() => void bootstrap()}>RECONNECT</button>
      </div>
    {:else}
      <div class="state-badge" aria-live="polite">
        <span>{presentation.error ? 'RESULT RESTORED' : presentation.featureLabel ?? (networkBusy ? 'CONNECTING' : 'READY')}</span>
        <strong>{networkBusy && presentation.state === 'idle' ? 'REQUEST' : presentation.state.replaceAll('_', ' ').toUpperCase()}</strong>
      </div>
    {/if}

    <div class:active={presentation.chain > 0} class="chain-badge"><span>CHAIN</span><strong>{presentation.chain > 0 ? presentation.chain : '—'}</strong></div>
    <div class="hit-panel-slot">
      <HitPanel hitPanel={presentation.hitPanel}
        bet={connectionMode === 'replay' && !replayHasMoney ? 1 : selectedBet}
        formatAmount={connectionMode === 'replay' && !replayHasMoney ? formatMultiple : formatMoney} />
    </div>
    <div class="board-frame">
      {#key rendererEpoch}<BoardStage bind:this={boardStage} initialBoard={EMPTY_BOARD} />{/key}
    </div>
  </section>

  <footer class="hud">
    {#if connectionMode === 'replay'}
      <div class="stat balance"><span>{social ? 'REPLAY' : 'BET REPLAY'}</span><strong>{replayLaunch?.mode}</strong></div>
    {:else}
      <div class="stat balance"><span>BALANCE</span><strong>{balance === null ? '—' : formatMoney(balance)}</strong></div>
    {/if}

    <div class="bet-control">
      {#if connectionMode === 'replay'}
        <div class="stat"><span>{social ? 'PLAY AMOUNT' : 'BET COST'}</span><strong>{replayCost === null ? '—' : replayHasMoney ? formatMoney(selectedBet * replayCost) : formatMultiple(replayCost)}</strong></div>
      {:else}
        <button type="button" aria-label={social ? 'Decrease play amount' : 'Decrease bet'} disabled={controlsLocked || selectedBetApi === null || betLevelsApi.indexOf(selectedBetApi) <= 0} onclick={() => changeBet(-1)}>−</button>
        <div class="stat"><span>{social ? 'PLAY AMOUNT' : 'BET'}</span><strong>{selectedBetApi === null ? '—' : formatMoney(selectedBet)}</strong></div>
        <button type="button" aria-label={social ? 'Increase play amount' : 'Increase bet'} disabled={controlsLocked || selectedBetApi === null || betLevelsApi.indexOf(selectedBetApi) >= betLevelsApi.length - 1} onclick={() => changeBet(1)}>+</button>
      {/if}
    </div>

    <button class="spin-button" type="button" disabled={controlsLocked || showInfo} onclick={() => void spin()}>
      <span>{networkBusy || presentation.busy ? '...' : connectionMode === 'replay' ? (replayPlayed ? 'PLAY AGAIN' : 'PLAY') : 'SPIN'}</span>
    </button>

    <div class="stat win"><span>WIN</span><strong>{formatWin(presentation.win)}</strong></div>
  </footer>

  {#if showInfo}
    <aside class="info-panel integration-panel" aria-label="Game information">
      <div>
        <span class="eyebrow">{connectionMode === 'stake' ? 'LIVE RGS SESSION' : connectionMode === 'sandbox' ? 'DETERMINISTIC SANDBOX' : connectionMode === 'replay' ? 'REPLAY' : 'GAME INFORMATION'}</span>
        <h2>CHAOS REELS</h2>
        <p class="muted-copy">SPIN. MATCH. BREAK EVERYTHING.</p>

        <nav class="info-tabs" aria-label="Game information sections">
          <button class:active={infoTab === 'rules'} type="button" onclick={() => (infoTab = 'rules')}>RULES</button>
          <button class:active={infoTab === 'paytable'} type="button" onclick={() => (infoTab = 'paytable')}>{social ? 'WINS' : 'PAYS'}</button>
          <button class:active={infoTab === 'settings'} type="button" onclick={() => (infoTab = 'settings')}>SETTINGS</button>
          <button class:active={infoTab === 'replay'} type="button" onclick={() => (infoTab = 'replay')}>REPLAY</button>
        </nav>

        {#if infoTab === 'rules'}
          <dl class="facts">
            {#if jurisdiction?.displayRTP && VERIFIED_BASE_RTP !== null}
              <div><dt>Return to player</dt><dd>{VERIFIED_BASE_RTP.toFixed(2)}%</dd></div>
            {/if}
            <div><dt>Max win</dt><dd>{MAX_WIN.toLocaleString()}×</dd></div>
            <div><dt>Board</dt><dd>{BOARD_LABEL}</dd></div>
            <div><dt>Connection</dt><dd>{connectionMode}</dd></div>
          </dl>
          <ul class="rules-list">
            {#each RULES as rule}<li>{rule}</li>{/each}
            {#if hasSettledBookRules}
              <li>The round total is rounded to the nearest {settlementIncrement}× of the {social ? 'base play amount' : 'base bet'}. Halfway values round up.</li>
            {/if}
          </ul>
          <div class="chain-list">
            {#each CHAIN_MULTIPLIERS as item}<span>C{item.cascade}: <strong>{item.multiplier}×</strong></span>{/each}
          </div>
          <h3>Controls</h3>
          <p class="muted-copy">Use − and + to adjust the {social ? 'play amount' : 'bet'}. Spin starts a round. Fast shortens the animation. Sound manages audio.</p>
          <h3>General disclaimer</h3>
          <p class="muted-copy">A malfunction voids all wins and plays. Keep a stable internet connection. If disconnected, reload to finish the current round. Expected return is calculated over many plays. The board and reels are illustrations. The remote game server determines and settles winnings. CHAOS REELS™ © 2026 5DUDESinMAZE.</p>
        {:else if infoTab === 'paytable'}
          <p class="muted-copy">Cluster wins are shown as multiples of the {social ? 'base play amount' : 'base bet'}, before chain and special multipliers.</p>
          {#if hasSettledBookRules}
            <p class="muted-copy">The cluster table shows values before round settlement. The round total uses {settlementIncrement}× increments.</p>
          {/if}
          <div class="paytable-wrap">
            <table class="paytable cluster-paytable">
              <thead><tr><th>Symbol</th>{#each CLUSTER_BUCKET_LABELS as bucket}<th>{bucket}</th>{/each}</tr></thead>
              <tbody>
                {#each PAYTABLE as row}
                  <tr><th>{row.symbol}</th>{#each row.pays as pay}<td>{pay.toFixed(4)}×</td>{/each}</tr>
                {/each}
              </tbody>
            </table>
          </div>
          <p class="muted-copy">Scatters on the final base board can trigger a win and Free Spins.</p>
          <div class="paytable-wrap">
            <table class="paytable scatter-paytable">
              <thead><tr><th>Scatter</th><th>{social ? 'Win' : 'Pay'}</th><th>Free Spins</th></tr></thead>
              <tbody>
                {#each SCATTER_PAYTABLE as row}
                  <tr><th>{row.count}</th><td>{row.pay.toFixed(2)}×</td><td>{row.freeSpins}</td></tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else if infoTab === 'settings'}
          <dl class="facts">
            <div><dt>Fast</dt><dd>{jurisdiction?.disabledTurbo ? 'Disabled by jurisdiction' : fastMode ? 'On' : 'Off'}</dd></div>
            <div><dt>Language</dt><dd>{launchParams?.lang ?? replayLaunch?.lang ?? '—'}</dd></div>
            <div><dt>Device</dt><dd>{launchParams?.device ?? replayLaunch?.device ?? '—'}</dd></div>
            <div><dt>{social ? 'Token' : 'Currency'}</dt><dd>{selectedBetApi === null ? '—' : social && ['XGC', 'XSC'].includes(currency) ? currency.slice(1) : currency}</dd></div>
          </dl>
          <AudioSettings />
          <div class="settings-actions">
            <button type="button" disabled={Boolean(jurisdiction?.disabledTurbo) || controlsLocked} onclick={() => (fastMode = !fastMode)}>FAST {fastMode ? 'OFF' : 'ON'}</button>
          </div>
        {:else}
          {#if lastOutcome?.replay}
            <dl class="facts replay-facts">
              <div><dt>Round</dt><dd>{lastOutcome.replay.roundId}</dd></div>
              <div><dt>Simulation</dt><dd>{String(lastOutcome.replay.simulationId)}</dd></div>
              <div><dt>Mode</dt><dd>{lastOutcome.replay.mode}</dd></div>
              {#if replayLaunch}<div><dt>Version</dt><dd>{replayLaunch.version}</dd></div>{/if}
              <div><dt>{social ? 'Win multiplier' : 'Payout'}</dt><dd>{(lastOutcome.replay.payoutMultiplier / 100).toFixed(2)}×</dd></div>
              <div><dt>Contract</dt><dd>v{lastOutcome.replay.eventContractVersion}</dd></div>
              <div><dt>Cap</dt><dd>{lastOutcome.replay.capped ? 'Reached' : 'No'}</dd></div>
              {#if lastRound?.event}<div><dt>RGS progress</dt><dd>{lastRound.event}</dd></div>{/if}
            </dl>
          {:else}
            <p class="muted-copy">No completed or resumed round is loaded yet.</p>
          {/if}
        {/if}

        {#if runtimeError && !social}<p class="error-copy">{runtimeError}</p>{/if}
      </div>
      <button type="button" onclick={toggleInfo}>CLOSE</button>
    </aside>
  {/if}
</main>
