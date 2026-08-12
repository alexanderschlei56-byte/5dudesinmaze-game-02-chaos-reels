<script lang="ts">
  import { onDestroy } from 'svelte';
  import BoardStage from './lib/BoardStage.svelte';
  import { PRESENTATION_DEMO_OUTCOME } from './lib/mockPresentation';
  import type { Board, PlaybackOptions, PlaybackSequence } from './lib/outcome';
  import {
    PresentationMachine,
    type PresentationSnapshot
  } from './lib/presentationMachine';
  import { BET_LEVELS, type HudState } from './lib/types';

  type BoardStageApi = {
    showBoard: (board: Board) => void;
    playSequence: (sequence: PlaybackSequence, options?: PlaybackOptions) => Promise<void>;
    cancelPlayback: () => void;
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

  let showInfo = false;
  let boardStage: BoardStageApi | undefined;
  let machine: PresentationMachine | undefined;
  let presentation: PresentationSnapshot = { state: 'idle' };

  function sleep(milliseconds: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  }

  function syncPresentation(snapshot: PresentationSnapshot) {
    presentation = snapshot;
    const isIdle = snapshot.state === 'idle';

    hud = {
      ...hud,
      spinning: !isIdle,
      chain: snapshot.chain ?? (isIdle ? 0 : hud.chain),
      chaosEnergy: snapshot.chaosMeter ?? hud.chaosEnergy,
      win: isIdle && snapshot.totalWin !== undefined ? snapshot.totalWin : hud.win
    };
  }

  function getMachine(): PresentationMachine {
    if (!boardStage) throw new Error('Board renderer is not ready');
    if (machine) return machine;

    machine = new PresentationMachine({
      showBoard: (board) => boardStage?.showBoard(board),
      playSequence: async (sequence, options) => {
        if (!boardStage) throw new Error('Board renderer is not ready');
        await boardStage.playSequence(sequence, options);
      },
      cancelPlayback: () => boardStage?.cancelPlayback(),
      sleep,
      onSnapshot: syncPresentation
    });

    return machine;
  }

  function changeBet(direction: -1 | 1) {
    if (hud.spinning) return;
    const current = BET_LEVELS.findIndex((value) => value === hud.bet);
    const next = Math.min(BET_LEVELS.length - 1, Math.max(0, current + direction));
    hud = { ...hud, bet: BET_LEVELS[next] ?? hud.bet };
  }

  async function mockSpin() {
    if (!boardStage) return;
    const presentationMachine = getMachine();
    if (presentationMachine.isRunning) return;

    hud = { ...hud, win: 0, chain: 0, chaosEnergy: 0 };
    await presentationMachine.run(PRESENTATION_DEMO_OUTCOME, 0.65);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.code !== 'Space' || event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target?.matches('input, textarea, select, button')) return;
    event.preventDefault();
    void mockSpin();
  }

  function isFeatureState(state: PresentationSnapshot['state']): boolean {
    return state === 'chaos_ready' || state === 'chaos_event' || state === 'chaos_core' || state === 'chaos_run';
  }

  onDestroy(() => machine?.cancel());
</script>

<svelte:window onkeydown={onKeydown} />

<main class="game-shell">
  <header class="topbar">
    <div class="brand">
      <span class="eyebrow">5DUDESinMAZE</span>
      <strong>CHAOS REELS</strong>
    </div>

    <div class="top-actions">
      <div class="state-badge" aria-live="polite">{presentation.state.replaceAll('_', ' ')}</div>
      <button
        class="icon-button"
        type="button"
        aria-pressed={!hud.soundEnabled}
        aria-label="Toggle sound"
        onclick={() => (hud = { ...hud, soundEnabled: !hud.soundEnabled })}
      >
        {hud.soundEnabled ? 'SOUND' : 'MUTED'}
      </button>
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
    <div class:active={hud.chain > 0} class="chain-badge">
      <span>CHAIN</span>
      <strong>{hud.chain > 0 ? `×${hud.chain}` : '—'}</strong>
    </div>

    <div class="board-frame">
      <BoardStage bind:this={boardStage} initialBoard={PRESENTATION_DEMO_OUTCOME.baseSequence.initialBoard} />
    </div>

    {#if isFeatureState(presentation.state)}
      <div class="feature-overlay" aria-live="assertive">
        <span>{presentation.state.replaceAll('_', ' ')}</span>
        <strong>{presentation.featureLabel ?? 'CHAOS'}</strong>
        {#if presentation.state === 'chaos_run'}
          <small>
            ROUND {presentation.runRound ?? '—'} · LEVEL {presentation.runLevel ?? '—'} · LIVES {presentation.runLives ?? '—'}
          </small>
        {/if}
      </div>
    {/if}
  </section>

  <footer class="hud">
    <div class="stat balance"><span>BALANCE</span><strong>{hud.balance.toFixed(2)}</strong></div>

    <div class="bet-control">
      <button type="button" aria-label="Decrease bet" disabled={hud.spinning} onclick={() => changeBet(-1)}>−</button>
      <div class="stat"><span>BET</span><strong>{hud.bet.toFixed(2)}</strong></div>
      <button type="button" aria-label="Increase bet" disabled={hud.spinning} onclick={() => changeBet(1)}>+</button>
    </div>

    <button class="spin-button" type="button" disabled={hud.spinning} onclick={() => void mockSpin()}>
      <span>{hud.spinning ? '...' : 'SPIN'}</span>
    </button>

    <div class="stat win"><span>WIN</span><strong>{hud.win.toFixed(2)}</strong></div>
  </footer>

  {#if showInfo}
    <aside class="info-panel" aria-label="Game information">
      <div>
        <span class="eyebrow">DEVELOPMENT SHELL</span>
        <h2>Game Info</h2>
        <p>Rules, RTP, max win, symbol payouts and feature descriptions are connected to production rules data in the dedicated integration task.</p>
        <dl>
          <div><dt>RTP target</dt><dd>96.00%</dd></div>
          <div><dt>Max win</dt><dd>10,000×</dd></div>
          <div><dt>Board</dt><dd>7×7</dd></div>
        </dl>
      </div>
      <button type="button" onclick={() => (showInfo = false)}>CLOSE</button>
    </aside>
  {/if}
</main>
