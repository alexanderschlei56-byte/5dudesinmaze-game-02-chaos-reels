<script lang="ts">
  import BoardStage from './lib/BoardStage.svelte';
  import { RENDERER_DEMO_SEQUENCE } from './lib/mockOutcome';
  import type { PlaybackOptions, PlaybackSequence } from './lib/outcome';
  import { BET_LEVELS, type HudState } from './lib/types';

  type BoardStageApi = {
    playSequence: (sequence: PlaybackSequence, options?: PlaybackOptions) => Promise<void>;
  };

  let hud: HudState = {
    balance: 1000,
    bet: 1,
    win: 0,
    chaosEnergy: 36,
    chain: 0,
    soundEnabled: true,
    spinning: false
  };

  let showInfo = false;
  let boardStage: BoardStageApi | undefined;

  async function playRendererSequence() {
    await boardStage?.playSequence(RENDERER_DEMO_SEQUENCE);
  }

  function changeBet(direction: -1 | 1) {
    const current = BET_LEVELS.findIndex((value) => value === hud.bet);
    const next = Math.min(BET_LEVELS.length - 1, Math.max(0, current + direction));
    hud = { ...hud, bet: BET_LEVELS[next] ?? hud.bet };
  }

  async function mockSpin() {
    if (hud.spinning) return;
    hud = { ...hud, spinning: true, win: 0, chain: 0 };

    try {
      await playRendererSequence();
      hud = { ...hud, win: 2.4, chain: 2, chaosEnergy: 48 };
    } finally {
      hud = { ...hud, spinning: false };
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
      <BoardStage bind:this={boardStage} initialBoard={RENDERER_DEMO_SEQUENCE.initialBoard} />
    </div>
  </section>

  <footer class="hud">
    <div class="stat balance"><span>BALANCE</span><strong>{hud.balance.toFixed(2)}</strong></div>

    <div class="bet-control">
      <button type="button" aria-label="Decrease bet" onclick={() => changeBet(-1)}>−</button>
      <div class="stat"><span>BET</span><strong>{hud.bet.toFixed(2)}</strong></div>
      <button type="button" aria-label="Increase bet" onclick={() => changeBet(1)}>+</button>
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
