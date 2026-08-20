<script lang="ts">
  import { onMount, tick } from 'svelte';
  import './integration.css';
  import BoardStage from './lib/BoardStage.svelte';
  import FeatureVfxOverlay from './lib/FeatureVfxOverlay.svelte';
  import HitPanel from './lib/HitPanel.svelte';
  import { FULL_CHAOS_PRESENTATION } from './lib/mockPresentation';
  import { createMockRgsTransport } from './lib/mockRgs';
  import type { Board, PlaybackOptions, PlaybackSequence } from './lib/outcome';
  import type { SpinPresentationOutcome } from './lib/presentation';
  import {
    StakeRgsClient,
    apiAmountToDisplay,
    hasStakeLaunchParams,
    parseStakeLaunchParams,
    type RgsConfig,
    type RgsJurisdiction,
    type RgsRound,
    type StakeLaunchParams
  } from './lib/rgs';
  import { StakeGameSession } from './lib/stakeSession';
  import type { PresentationSnapshot, BoardPlaybackPort } from './lib/stateMachine';
  import { SpinPresentationMachine } from './lib/stateMachine';
  import {
    BOARD_LABEL,
    CHAIN_MULTIPLIERS,
    CLUSTER_BUCKET_LABELS,
    GAME_RTP,
    MAX_WIN,
    PAYTABLE,
    RULES,
    SCATTER_PAYTABLE
  } from './lib/gameInfo';
  import type { HudState } from './lib/types';

  type BoardStageApi = BoardPlaybackPort & {
    playSequence: (sequence: PlaybackSequence, options?: PlaybackOptions) => Promise<void>;
    showBoard: (board: Board) => void;
  };

  type ConnectionMode = 'booting' | 'stake' | 'mock' | 'error';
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

  const DEV_LAUNCH: StakeLaunchParams = {
    sessionID: 'development-session',
    lang: 'en',
    device: 'desktop',
    rgsUrl: 'https://mock.rgs.local'
  };

  const TURBO_MOTION_SCALE = 0.42;

  let hud: HudState = {
    balance: 0,
    bet: 1,
    win: 0,
    chaosEnergy: 0,
    chain: 0,
    soundEnabled: true,
    spinning: false
  };

  let presentation: PresentationSnapshot = { ...INITIAL_PRESENTATION };
  let connectionMode: ConnectionMode = 'booting';
  let runtimeError: string | null = null;
  let networkBusy = false;
  let showInfo = false;
  let infoTab: InfoTab = 'rules';
  let fastMode = false;
  let boardStage: BoardStageApi | undefined;
  let machine: SpinPresentationMachine | null = null;
  let stakeSession: StakeGameSession | null = null;
  let rgsConfig: RgsConfig | null = null;
  let jurisdiction: RgsJurisdiction | null = null;
  let launchParams: StakeLaunchParams | null = null;
  let betLevelsApi: number[] = [1_000_000];
  let selectedBetApi = 1_000_000;
  let currency = 'USD';
  let lastOutcome: SpinPresentationOutcome | null = null;
  let lastRound: RgsRound | null = null;

  function currentBetDisplay(): number {
    return apiAmountToDisplay(selectedBetApi);
  }

  function syncPresentation(snapshot: PresentationSnapshot) {
    presentation = snapshot;
    hud = {
      ...hud,
      win: snapshot.win * currentBetDisplay(),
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
      rgsConfig = config;
      jurisdiction = config.jurisdiction;
      betLevelsApi = chooseBetLevels(config);
      const preferred = betLevelsApi.includes(config.defaultBetLevel) ? config.defaultBetLevel : betLevelsApi[0];
      if (preferred !== undefined) selectedBetApi = preferred;
      if (config.jurisdiction.disabledTurbo) fastMode = false;
    }
    hud = {
      ...hud,
      balance: apiAmountToDisplay(balanceAmount),
      bet: currentBetDisplay()
    };
  }

  function formatMoney(amount: number): string {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(amount);
    } catch {
      return `${amount.toFixed(2)} ${currency}`;
    }
  }

  function changeBet(direction: -1 | 1) {
    if (hud.spinning || networkBusy || betLevelsApi.length === 0) return;
    const current = Math.max(0, betLevelsApi.indexOf(selectedBetApi));
    const next = Math.min(betLevelsApi.length - 1, Math.max(0, current + direction));
    const selected = betLevelsApi[next];
    if (selected === undefined) return;
    selectedBetApi = selected;
    hud = { ...hud, bet: currentBetDisplay(), win: 0 };
  }

  function resetPresentationForBoard(board: Board) {
    machine = null;
    presentation = { ...INITIAL_PRESENTATION };
    hud = { ...hud, win: 0, chain: 0, chaosEnergy: 0, spinning: false };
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
    await player.play(outcome, {
      motionScale: fastMode && !jurisdiction?.disabledTurbo ? TURBO_MOTION_SCALE : 1
    });

    try {
      await session.recordPresentationProgress('presentation_complete');
    } catch (error) {
      console.warn('Unable to record Stake presentation progress', error);
    }

    await waitForMinimumRoundDuration(startedAt);
    const settled = await session.settleIfActive();
    if (settled) applyWalletState(settled.amount, settled.currency);
  }

  async function spin() {
    if (networkBusy || hud.spinning || connectionMode === 'booting' || connectionMode === 'error') return;
    const session = stakeSession;
    if (!session) return;

    networkBusy = true;
    runtimeError = null;
    const startedAt = Date.now();

    try {
      hud = { ...hud, win: 0, chain: 0, chaosEnergy: 0 };
      const result = await session.play(selectedBetApi, 'BASE');
      lastRound = result.round;
      applyWalletState(result.balance.amount, result.balance.currency);
      await presentAndSettle(result.outcome, startedAt);
    } catch (error) {
      runtimeError = error instanceof Error ? error.message : String(error);
      console.error('Stake spin failed', error);
    } finally {
      networkBusy = false;
      hud = { ...hud, spinning: false };
    }
  }

  async function resumeActiveRound(round: RgsRound, outcome: SpinPresentationOutcome) {
    networkBusy = true;
    lastRound = round;
    if (round.amount && Number.isSafeInteger(round.amount) && round.amount > 0) {
      selectedBetApi = round.amount;
      hud = { ...hud, bet: currentBetDisplay() };
    }
    try {
      await presentAndSettle(outcome, null);
    } finally {
      networkBusy = false;
    }
  }

  async function bootstrap() {
    runtimeError = null;
    connectionMode = 'booting';
    networkBusy = true;
    machine = null;

    try {
      await tick();
      const isStakeLaunch = hasStakeLaunchParams(window.location.href);
      const launch = isStakeLaunch ? parseStakeLaunchParams(window.location.href) : DEV_LAUNCH;
      launchParams = launch;
      const mockResume = !isStakeLaunch && new URL(window.location.href).searchParams.get('mockResume') === '1';
      const client = isStakeLaunch
        ? new StakeRgsClient(launch)
        : new StakeRgsClient(launch, createMockRgsTransport({ resumeActiveRound: mockResume }));
      const session = new StakeGameSession(client);
      stakeSession = session;
      const initialized = await session.initialize();
      applyWalletState(initialized.balance.amount, initialized.balance.currency, initialized.config);
      connectionMode = isStakeLaunch ? 'stake' : 'mock';

      if (initialized.activeRound && initialized.resumeOutcome) {
        resetPresentationForBoard(initialized.resumeOutcome.base.sequence.initialBoard);
        await resumeActiveRound(initialized.activeRound, initialized.resumeOutcome);
      } else {
        resetPresentationForBoard(FULL_CHAOS_PRESENTATION.base.sequence.initialBoard);
      }
    } catch (error) {
      connectionMode = 'error';
      runtimeError = error instanceof Error ? error.message : String(error);
      console.error('Stake session bootstrap failed', error);
    } finally {
      networkBusy = false;
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.code !== 'Space' || event.repeat || jurisdiction?.disabledSpacebar) return;
    const target = event.target as HTMLElement | null;
    if (target?.matches('input, textarea, select, button')) return;
    event.preventDefault();
    void spin();
  }

  onMount(() => {
    void bootstrap();
  });
</script>

<svelte:window onkeydown={onKeydown} />

<main class="game-shell">
  <header class="topbar">
    <div class="brand">
      <span class="eyebrow">5DUDESinMAZE · {connectionMode === 'stake' ? 'STAKE' : connectionMode === 'mock' ? 'DEV RGS' : 'CONNECTING'}</span>
      <strong>CHAOS REELS</strong>
    </div>

    <div class="top-actions">
      <button
        class:active={fastMode}
        class="icon-button"
        type="button"
        aria-pressed={fastMode}
        disabled={hud.spinning || networkBusy || Boolean(jurisdiction?.disabledTurbo)}
        title={jurisdiction?.disabledTurbo ? 'Turbo disabled by jurisdiction' : 'Toggle faster presentation'}
        onclick={() => (fastMode = !fastMode)}
      >FAST</button>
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
    <div class="meter-labels"><span>CHAOS METER</span><strong>{hud.chaosEnergy}/100</strong></div>
    <div class="meter-track"><div class="meter-fill" style={`width: ${Math.min(100, hud.chaosEnergy)}%`}></div></div>
  </section>

  <section class="playfield" aria-label="Game area">
    <FeatureVfxOverlay profile={presentation.featureVfx ?? null} />
    <div class:error={Boolean(presentation.error || runtimeError)} class="state-badge" aria-live="polite">
      <span>{runtimeError ? 'RGS / PLAYBACK ERROR' : presentation.featureLabel ?? (networkBusy ? 'RGS' : 'READY')}</span>
      <strong>{runtimeError ? 'CHECK INFO' : networkBusy && presentation.state === 'idle' ? 'REQUEST' : presentation.state.replaceAll('_', ' ').toUpperCase()}</strong>
    </div>

    <div class:active={hud.chain > 0} class="chain-badge"><span>CHAIN</span><strong>{hud.chain > 0 ? `×${hud.chain}` : '—'}</strong></div>
    <div class="hit-panel-slot">
      <HitPanel hitPanel={presentation.hitPanel} bet={currentBetDisplay()} formatAmount={formatMoney} />
    </div>
    <div class="board-frame">
      <BoardStage bind:this={boardStage} initialBoard={FULL_CHAOS_PRESENTATION.base.sequence.initialBoard} />
      <span class="board-portal-vortex" aria-hidden="true"></span>
    </div>
  </section>

  <footer class="hud">
    <div class="stat balance"><span>BALANCE</span><strong>{formatMoney(hud.balance)}</strong></div>

    <div class="bet-control">
      <button type="button" aria-label="Decrease bet" disabled={hud.spinning || networkBusy || betLevelsApi.length < 2} onclick={() => changeBet(-1)}>−</button>
      <div class="stat"><span>BET</span><strong>{formatMoney(hud.bet)}</strong></div>
      <button type="button" aria-label="Increase bet" disabled={hud.spinning || networkBusy || betLevelsApi.length < 2} onclick={() => changeBet(1)}>+</button>
    </div>

    <button class="spin-button" type="button" disabled={hud.spinning || networkBusy || connectionMode === 'booting' || connectionMode === 'error'} onclick={() => void spin()}>
      <span>{networkBusy || hud.spinning ? '...' : 'SPIN'}</span>
    </button>

    <div class="stat win"><span>WIN</span><strong>{formatMoney(hud.win)}</strong></div>
  </footer>

  {#if showInfo}
    <aside class="info-panel integration-panel" aria-label="Game information">
      <div>
        <span class="eyebrow">{connectionMode === 'stake' ? 'LIVE RGS SESSION' : connectionMode === 'mock' ? 'DETERMINISTIC MOCK RGS' : 'SESSION ERROR'}</span>
        <h2>CHAOS REELS</h2>

        <nav class="info-tabs" aria-label="Game information sections">
          <button class:active={infoTab === 'rules'} type="button" onclick={() => (infoTab = 'rules')}>RULES</button>
          <button class:active={infoTab === 'paytable'} type="button" onclick={() => (infoTab = 'paytable')}>PAYS</button>
          <button class:active={infoTab === 'settings'} type="button" onclick={() => (infoTab = 'settings')}>SETTINGS</button>
          <button class:active={infoTab === 'replay'} type="button" onclick={() => (infoTab = 'replay')}>REPLAY</button>
        </nav>

        {#if infoTab === 'rules'}
          <dl class="facts">
            {#if !jurisdiction || jurisdiction.displayRTP}<div><dt>RTP</dt><dd>{GAME_RTP.toFixed(2)}%</dd></div>{/if}
            <div><dt>Max win</dt><dd>{MAX_WIN.toLocaleString()}×</dd></div>
            <div><dt>Board</dt><dd>{BOARD_LABEL}</dd></div>
            <div><dt>Connection</dt><dd>{connectionMode}</dd></div>
          </dl>
          <ul class="rules-list">{#each RULES as rule}<li>{rule}</li>{/each}</ul>
          <div class="chain-list">
            {#each CHAIN_MULTIPLIERS as item}<span>C{item.cascade}: <strong>{item.multiplier}×</strong></span>{/each}
          </div>
        {:else if infoTab === 'paytable'}
          <p class="muted-copy">Pays shown are bet multipliers for connected clusters before current-cascade chain/special multipliers.</p>
          <div class="paytable-wrap">
            <table class="paytable cluster-paytable">
              <thead><tr><th>Symbol</th>{#each CLUSTER_BUCKET_LABELS as bucket}<th>{bucket}</th>{/each}</tr></thead>
              <tbody>
                {#each PAYTABLE as row}
                  <tr><th>{row.symbol}</th>{#each row.pays as pay}<td>{pay.toFixed(2)}×</td>{/each}</tr>
                {/each}
              </tbody>
            </table>
          </div>
          <p class="muted-copy">Scatter pays are counted anywhere on the 7 reels and also trigger Free Spins.</p>
          <div class="paytable-wrap">
            <table class="paytable scatter-paytable">
              <thead><tr><th>Scatter</th><th>Pay</th><th>Free Spins</th></tr></thead>
              <tbody>
                {#each SCATTER_PAYTABLE as row}
                  <tr><th>{row.count}</th><td>{row.pay.toFixed(2)}×</td><td>{row.freeSpins}</td></tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else if infoTab === 'settings'}
          <dl class="facts">
            <div><dt>Sound</dt><dd>{hud.soundEnabled ? 'On' : 'Off'}</dd></div>
            <div><dt>Fast</dt><dd>{jurisdiction?.disabledTurbo ? 'Disabled by jurisdiction' : fastMode ? 'On' : 'Off'}</dd></div>
            <div><dt>Language</dt><dd>{launchParams?.lang ?? '—'}</dd></div>
            <div><dt>Device</dt><dd>{launchParams?.device ?? '—'}</dd></div>
            <div><dt>Currency</dt><dd>{currency}</dd></div>
          </dl>
          <div class="settings-actions">
            <button type="button" onclick={() => (hud = { ...hud, soundEnabled: !hud.soundEnabled })}>SOUND {hud.soundEnabled ? 'OFF' : 'ON'}</button>
            <button type="button" disabled={Boolean(jurisdiction?.disabledTurbo) || hud.spinning || networkBusy} onclick={() => (fastMode = !fastMode)}>FAST {fastMode ? 'OFF' : 'ON'}</button>
            {#if connectionMode === 'error'}<button type="button" onclick={() => void bootstrap()}>RECONNECT</button>{/if}
          </div>
        {:else}
          {#if lastOutcome?.replay}
            <dl class="facts replay-facts">
              <div><dt>Round</dt><dd>{lastOutcome.replay.roundId}</dd></div>
              <div><dt>Simulation</dt><dd>{String(lastOutcome.replay.simulationId)}</dd></div>
              <div><dt>Mode</dt><dd>{lastOutcome.replay.mode}</dd></div>
              <div><dt>Payout</dt><dd>{(lastOutcome.replay.payoutMultiplier / 100).toFixed(2)}×</dd></div>
              <div><dt>Contract</dt><dd>v{lastOutcome.replay.eventContractVersion}</dd></div>
              <div><dt>Cap</dt><dd>{lastOutcome.replay.capped ? 'Reached' : 'No'}</dd></div>
              {#if lastRound?.event}<div><dt>RGS progress</dt><dd>{lastRound.event}</dd></div>{/if}
            </dl>
          {:else}
            <p class="muted-copy">No completed or resumed round is loaded yet.</p>
          {/if}
        {/if}

        {#if runtimeError}<p class="error-copy">{runtimeError}</p>{/if}
      </div>
      <button type="button" onclick={() => (showInfo = false)}>CLOSE</button>
    </aside>
  {/if}
</main>
