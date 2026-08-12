<script lang="ts">
  import BoardStage from './lib/BoardStage.svelte';
  import { FULL_CHAOS_PRESENTATION, PRESENTATION_DEMOS } from './lib/mockPresentation';
  import type { Board, PlaybackOptions, PlaybackSequence } from './lib/outcome';
  import type { PresentationSnapshot, BoardPlaybackPort } from './lib/stateMachine';
  import { SpinPresentationMachine } from './lib/stateMachine';
  import { BET_LEVELS, type HudState } from './lib/types';

  type BoardStageApi = BoardPlaybackPort & {
    playSequence: (sequence: PlaybackSequence, options?: PlaybackOptions) => Promise<void>;
    showBoard: (board: Board) => void;
  };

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
  let showInfo = false;
  let fastMode = false;
  let selectedScenarioId = FULL_CHAOS_PRESENTATION.id;
  let boardStage: BoardStageApi | undefined;
  let machine: SpinPresentationMachine | null = null;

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

  function changeBet(direction: -1 | 1) {
    if (hud.spinning) return;
    const current = BET_LEVELS.findIndex((value) => value === hud.bet);
    const next = Math.min(BET_LEVELS.length - 1, Math.max(0, current + direction));
    hud = { ...hud, bet: BET_LEVELS[next] ?? hud.bet };
  }

  function showSelectedInitialBoard() {
    if (hud.spinning || !boardStage) return;
    machine = null;
    presentation = { ...INITIAL_PRESENTATION };
    hud = { ...hud, win: 0, chain: 0, chaosEnergy: 0, spinning: false };
    boardStage.showBoard(selectedOutcome().base.sequence.initialBoard);
  }

  async function mockSpin() {
    if (hud.spinning || !boardStage) return;

    try {
      const player = ensureMachine();
      await player.play(selectedOutcome(), { motionScale: fastMode ? 0.22 : 1 });
    } catch (error) {
      console.error('Presentation playback failed', error);
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.code !== 'Space' || event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target?.matches('input, textarea, select, button')) return;
    event.preventDefault();
    void mockSpin();
  }
</script>

<svelte:window onkeydown={onKeydown} />

<main class="game-shell">
  <header class="topbar">
    <div class="brand">
      <span class="eyebrow">5DUDESinMAZE</span>
      <strong>CHAOS REELS</strong>
    </div>

    <div class="top-actions">
      <button
        class:active={fastMode}
        class="icon-button"
        type="button"
        aria-pressed={fastMode}
        disabled={hud.spinning}
        onclick={() => (fastMode = !fastMode)}
      >
        FAST
      </button>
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
    <div class:error={Boolean(presentation.error)} class="state-badge" aria-live="polite">
      <span>{presentation.featureLabel ?? 'READY'}</span>
      <strong>{presentation.state.replaceAll('_', ' ').toUpperCase()}</strong>
    </div>

    <div class:active={hud.chain > 0} class="chain-badge">
      <span>CHAIN</span>
      <strong>{hud.chain > 0 ? `×${hud.chain}` : '—'}</strong>
    </div>
    <div class="board-frame">
      <BoardStage bind:this={boardStage} initialBoard={FULL_CHAOS_PRESENTATION.base.sequence.initialBoard} />
    </div>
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
        <p>The frontend only presents deterministic outcome data. The scenario selector below switches between fixed development fixtures; it is not game RNG.</p>
        <dl>
          <div><dt>RTP target</dt><dd>96.00%</dd></div>
          <div><dt>Max win</dt><dd>10,000×</dd></div>
          <div><dt>Board</dt><dd>7×7</dd></div>
          <div><dt>State</dt><dd>{presentation.state}</dd></div>
        </dl>

        <label class="demo-control">
          <span>FIXED PLAYBACK SCENARIO</span>
          <select bind:value={selectedScenarioId} disabled={hud.spinning} onchange={showSelectedInitialBoard}>
            {#each PRESENTATION_DEMOS as demo}
              <option value={demo.id}>{demo.label}</option>
            {/each}
          </select>
        </label>

        {#if presentation.error}
          <p class="error-copy">Playback validation: {presentation.error}</p>
        {/if}
      </div>
      <button type="button" onclick={() => (showInfo = false)}>CLOSE</button>
    </aside>
  {/if}
</main>
