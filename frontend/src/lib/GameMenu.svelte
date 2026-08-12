<script lang="ts">
  import {
    CHAIN_MULTIPLIERS,
    GAME_RTP,
    MAX_WIN_MULTIPLIER,
    PAYTABLE,
    PAYTABLE_BUCKET_LABELS,
    SPECIAL_RULES,
    rgsDisclaimer,
    ruleCopy,
    uiGuide
  } from './gameInfo';
  import type { ReplayMetadata } from './rgsOutcomeAdapter';

  export type GameMenuTab = 'rules' | 'paytable' | 'settings' | 'replay';

  export let tab: GameMenuTab;
  export let socialCasino = false;
  export let displayRTP = true;
  export let soundEnabled = true;
  export let fastMode = false;
  export let allowFastMode = true;
  export let replay: ReplayMetadata | null = null;
  export let sessionSeconds = 0;
  export let integrationLabel = 'DEV';
  export let onTab: (tab: GameMenuTab) => void;
  export let onClose: () => void;
  export let onToggleSound: () => void;
  export let onToggleFast: () => void;

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${minutes}:${String(remainder).padStart(2, '0')}`;
  };
</script>

<aside class="game-menu" aria-label="Game information and settings">
  <header>
    <div>
      <span>CHAOS REELS</span>
      <strong>GAME MENU</strong>
    </div>
    <button type="button" onclick={onClose}>CLOSE</button>
  </header>

  <nav aria-label="Game menu sections">
    <button class:active={tab === 'rules'} type="button" onclick={() => onTab('rules')}>RULES</button>
    <button class:active={tab === 'paytable'} type="button" onclick={() => onTab('paytable')}>PAYTABLE</button>
    <button class:active={tab === 'settings'} type="button" onclick={() => onTab('settings')}>SETTINGS</button>
    <button class:active={tab === 'replay'} type="button" onclick={() => onTab('replay')}>REPLAY</button>
  </nav>

  <div class="content">
    {#if tab === 'rules'}
      <section>
        <h2>Rules</h2>
        <ul>
          {#each ruleCopy(socialCasino) as rule}
            <li>{rule}</li>
          {/each}
        </ul>

        <h3>Special symbols & features</h3>
        <ul>
          {#each SPECIAL_RULES as rule}<li>{rule}</li>{/each}
        </ul>

        <h3>UI guide</h3>
        <ul>
          {#each uiGuide(socialCasino) as rule}<li>{rule}</li>{/each}
        </ul>

        <p class="disclaimer">{rgsDisclaimer(socialCasino)}</p>

        <div class="facts">
          {#if displayRTP}
            <div><span>RTP</span><strong>{GAME_RTP.toFixed(2)}%</strong></div>
          {/if}
          <div><span>{socialCasino ? 'MAX RESULT' : 'MAX WIN'}</span><strong>{MAX_WIN_MULTIPLIER.toLocaleString('en-US')}×</strong></div>
          <div><span>INTEGRATION</span><strong>{integrationLabel}</strong></div>
        </div>
      </section>
    {:else if tab === 'paytable'}
      <section>
        <h2>Cluster Paytable</h2>
        <p>Values are base-{socialCasino ? 'play' : 'bet'} multipliers before chain and feature modifiers.</p>
        <div class="paytable-scroll">
          <table>
            <thead>
              <tr><th>SYMBOL</th>{#each PAYTABLE_BUCKET_LABELS as bucket}<th>{bucket}</th>{/each}</tr>
            </thead>
            <tbody>
              {#each PAYTABLE as row}
                <tr><th>{row.symbol.toUpperCase()}</th>{#each row.payouts as payout}<td>{payout.toFixed(2)}×</td>{/each}</tr>
              {/each}
            </tbody>
          </table>
        </div>
        <h3>Chain multipliers</h3>
        <div class="chain-grid">
          {#each CHAIN_MULTIPLIERS as item}
            <div><span>CHAIN {item.chain}</span><strong>{item.multiplier.toFixed(2)}×</strong></div>
          {/each}
        </div>
      </section>
    {:else if tab === 'settings'}
      <section>
        <h2>Settings</h2>
        <button class="setting" type="button" onclick={onToggleSound}>
          <span>SOUND</span><strong>{soundEnabled ? 'ON' : 'OFF'}</strong>
        </button>
        {#if allowFastMode}
          <button class="setting" type="button" onclick={onToggleFast}>
            <span>FAST PLAYBACK</span><strong>{fastMode ? 'ON' : 'OFF'}</strong>
          </button>
        {/if}
        <div class="setting passive"><span>SESSION</span><strong>{formatDuration(sessionSeconds)}</strong></div>
      </section>
    {:else}
      <section>
        <h2>Replay data</h2>
        {#if replay}
          <dl class="replay">
            {#if replay.betID !== undefined}<div><dt>{socialCasino ? 'PLAY ID' : 'BET ID'}</dt><dd>{replay.betID}</dd></div>{/if}
            {#if replay.replayEvent}<div><dt>REPLAY EVENT</dt><dd>{replay.replayEvent}</dd></div>{/if}
            {#if replay.roundEvent}<div><dt>ROUND EVENT</dt><dd>{replay.roundEvent}</dd></div>{/if}
            {#if replay.spinId}<div><dt>SPIN ID</dt><dd>{replay.spinId}</dd></div>{/if}
            {#if replay.simulationId !== undefined}<div><dt>SIMULATION</dt><dd>{replay.simulationId}</dd></div>{/if}
            {#if replay.seedRef}<div><dt>SEED REF</dt><dd>{replay.seedRef}</dd></div>{/if}
          </dl>
        {:else}
          <p>No RGS replay metadata has been loaded in this session yet.</p>
        {/if}
      </section>
    {/if}
  </div>
</aside>

<style>
  .game-menu { position:absolute; z-index:10; inset:10px 10px 10px auto; width:min(680px,calc(100vw - 20px)); display:grid; grid-template-rows:auto auto minmax(0,1fr); border:1px solid rgba(255,255,255,.13); border-radius:18px; overflow:hidden; background:rgba(8,11,20,.98); box-shadow:-30px 0 90px rgba(0,0,0,.46); backdrop-filter:blur(18px); }
  header { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:18px 20px 12px; }
  header div { display:flex; flex-direction:column; gap:3px; }
  header span { font-size:9px; letter-spacing:.16em; opacity:.5; }
  header strong { letter-spacing:.08em; }
  button { border:1px solid rgba(255,255,255,.12); background:rgba(22,28,47,.8); color:inherit; border-radius:9px; padding:8px 10px; cursor:pointer; }
  nav { display:flex; gap:5px; padding:0 20px 12px; overflow-x:auto; }
  nav button { flex:0 0 auto; font-size:10px; letter-spacing:.09em; }
  nav button.active { border-color:rgba(124,92,255,.65); background:rgba(92,65,207,.38); }
  .content { min-height:0; overflow:auto; padding:4px 20px 22px; }
  h2 { margin:8px 0 12px; } h3 { margin:22px 0 10px; }
  p, li { color:rgba(247,248,255,.72); line-height:1.5; }
  ul { padding-left:20px; }
  .disclaimer { margin-top:22px; padding:12px; border:1px solid rgba(255,255,255,.08); border-radius:10px; background:rgba(255,255,255,.035); font-size:11px; }
  .facts,.chain-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; margin-top:18px; }
  .facts div,.chain-grid div,.setting,.replay div { border:1px solid rgba(255,255,255,.08); border-radius:10px; background:rgba(255,255,255,.035); }
  .facts div,.chain-grid div { display:flex; flex-direction:column; gap:4px; padding:10px; }
  .facts span,.chain-grid span,.setting span,dt { font-size:9px; letter-spacing:.11em; opacity:.55; }
  .paytable-scroll { overflow:auto; border:1px solid rgba(255,255,255,.08); border-radius:10px; }
  table { border-collapse:collapse; min-width:850px; width:100%; font-variant-numeric:tabular-nums; font-size:11px; }
  th,td { padding:8px; text-align:right; border-bottom:1px solid rgba(255,255,255,.055); }
  th:first-child { position:sticky; left:0; z-index:1; text-align:left; background:#0d1220; }
  thead th { position:sticky; top:0; background:#0d1220; }
  .setting { width:100%; display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; padding:12px; text-align:left; }
  .setting.passive { cursor:default; }
  .replay { display:grid; gap:7px; }
  .replay div { display:flex; justify-content:space-between; gap:16px; padding:10px; }
  dd { margin:0; text-align:right; overflow-wrap:anywhere; }
  @media(max-width:600px){ .game-menu{inset:6px;width:calc(100vw - 12px);} .facts,.chain-grid{grid-template-columns:1fr 1fr;} .content{padding-inline:14px;} header,nav{padding-inline:14px;} }
</style>
