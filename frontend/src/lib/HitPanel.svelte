<script lang="ts">
  import { flip } from 'svelte/animate';
  import { fly } from 'svelte/transition';
  import type { SymbolId } from './outcome';
  import type { CascadeHitPanelEntry } from './stateMachine';

  export let hitPanel: CascadeHitPanelEntry[] = [];
  export let bet = 1;
  export let formatAmount: (amount: number) => string = (amount) => amount.toFixed(2);

  const SYMBOL_SHEET = '/assets/symbols/uploaded-symbols-12.webp?v=584068bd';
  const SCATTER_SYMBOL = '/assets/symbols/scatter-symbol.png?v=20260817-235346';
  const SYMBOL_FRAMES: Record<Exclude<SymbolId, 'scatter'>, { col: number; row: number }> = {
    chaos: { col: 0, row: 0 },
    bomb: { col: 1, row: 0 },
    wild: { col: 2, row: 0 },
    plasma: { col: 3, row: 0 },
    orb: { col: 4, row: 0 },
    crystal: { col: 5, row: 0 },
    core: { col: 0, row: 1 },
    diamond: { col: 1, row: 1 },
    crown: { col: 2, row: 1 },
    lightning: { col: 3, row: 1 },
    comet: { col: 4, row: 1 },
    multiplier: { col: 5, row: 1 }
  };

  function symbolStyle(symbol: SymbolId): string {
    if (symbol === 'scatter') {
      return `background-image: url("${SCATTER_SYMBOL}"); background-size: contain;`;
    }

    const frame = SYMBOL_FRAMES[symbol];
    const x = (frame.col / 5) * 100;
    const y = frame.row * 100;
    return `background-image: url("${SYMBOL_SHEET}"); background-size: 600% 200%; background-position: ${x}% ${y}%;`;
  }

  $: newestHit = hitPanel[0] ?? null;

  function rowValue(entry: CascadeHitPanelEntry): string {
    if (entry.winMultiplier > 0) return formatAmount(entry.winMultiplier * bet);
    if (entry.symbol === 'multiplier' && entry.multiplierLabel) return entry.multiplierLabel;
    return 'HIT';
  }
</script>

<aside class:empty={hitPanel.length === 0} class="hit-panel" aria-label="Current hit information">
  <img class="hit-panel-frame" src="/assets/ui/hit-panel-frame.webp?v=20260818-212917" alt="" draggable="false" />
  <span class="hit-panel-portal-vortex" aria-hidden="true"></span>
  <div class="hit-panel-content">
    <div class="hit-panel-title">
      <span>{hitPanel.length > 0 ? `HITS ${hitPanel.length}` : 'HITS'}</span>
      <strong>{newestHit ? (newestHit.multiplierLabel ? 'MULTI' : 'WIN') : 'READY'}</strong>
    </div>

    <div class="hit-panel-rows">
      {#if hitPanel.length > 0}
        {#each hitPanel as entry, index (entry)}
          <div
            animate:flip={{ duration: 190 }}
            in:fly={{ y: -12, duration: 170 }}
            class:latest={index === 0}
            class="hit-row"
          >
            <span class="hit-count">{entry.count}</span>
            <span class="hit-symbol" style={symbolStyle(entry.symbol)} aria-hidden="true"></span>
            <span class="hit-value">
              <strong>{rowValue(entry)}</strong>
              {#if entry.multiplierLabel}
                <small>{entry.multiplierLabel}</small>
              {/if}
            </span>
          </div>
        {/each}
      {:else}
        {#each Array(5) as _, index}
          <div class="hit-row placeholder" aria-hidden="true">
            <span class="hit-count">{index === 0 ? '0' : ''}</span>
            <span class="hit-symbol"></span>
            <span class="hit-value"><strong>--</strong></span>
          </div>
        {/each}
      {/if}
    </div>

    {#if newestHit?.multiplierLabel}
      <div class="hit-multiplier">MULTI {newestHit.multiplierLabel}</div>
    {/if}
  </div>
</aside>

<style>
  .hit-panel {
    position: relative;
    aspect-ratio: 1086 / 1448;
    pointer-events: none;
    filter: drop-shadow(0 18px 42px rgba(0, 0, 0, .5)) drop-shadow(0 0 18px rgba(124, 255, 59, .18));
  }

  .hit-panel-frame {
    position: absolute;
    inset: 0;
    z-index: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    user-select: none;
  }

  .hit-panel-portal-vortex {
    position: absolute;
    z-index: 1;
    left: 49%;
    top: 17.8%;
    width: 24.5%;
    aspect-ratio: 2.75;
    border-radius: 50%;
    pointer-events: none;
    opacity: .76;
    mix-blend-mode: screen;
    clip-path: ellipse(49% 37% at 50% 50%);
    background:
      radial-gradient(ellipse at center, rgba(242, 255, 164, .58) 0 10%, rgba(154, 255, 112, .46) 15%, rgba(34, 207, 38, .18) 40%, transparent 72%),
      conic-gradient(from 0deg, rgba(154, 255, 112, 0), rgba(154, 255, 112, .76), rgba(14, 142, 26, .16), rgba(242, 255, 164, .58), rgba(154, 255, 112, 0));
    filter: blur(.2px) drop-shadow(0 0 5px rgba(154, 255, 112, .46)) drop-shadow(0 0 10px rgba(154, 255, 112, .26));
    transform: translate(-50%, -50%) rotate(0deg);
    animation: portal-spin 2.9s linear infinite, portal-pulse 1.9s ease-in-out infinite;
  }

  .hit-panel-portal-vortex::before,
  .hit-panel-portal-vortex::after {
    content: "";
    position: absolute;
    inset: 10%;
    border-radius: 50%;
    pointer-events: none;
  }

  .hit-panel-portal-vortex::before {
    border: 2px solid rgba(242, 255, 164, .48);
    filter: blur(.5px);
    animation: portal-ring 1.35s ease-out infinite;
  }

  .hit-panel-portal-vortex::after {
    inset: 22%;
    background: radial-gradient(circle, rgba(255, 255, 220, .95), rgba(154, 255, 112, .44) 38%, transparent 68%);
    animation: portal-core 1.1s ease-in-out infinite;
  }

  .hit-panel-content {
    position: absolute;
    z-index: 2;
    inset: 20.5% 15% 11.5% 18%;
    display: flex;
    flex-direction: column;
  }

  .hit-panel-title {
    position: absolute;
    left: 5%;
    right: 5%;
    top: -7%;
    height: 8%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 5%;
    color: #fff7df;
    text-shadow: 0 2px 0 rgba(65, 8, 92, .9), 0 0 10px rgba(255, 255, 255, .28);
  }

  .hit-panel-title span {
    font-size: clamp(9px, .78vw, 13px);
    font-weight: 950;
    letter-spacing: .06em;
  }

  .hit-panel-title strong {
    font-size: clamp(10px, .88vw, 15px);
    font-weight: 950;
    color: #9aff70;
    white-space: nowrap;
  }

  .hit-panel-rows {
    flex: 1;
    display: grid;
    grid-template-rows: repeat(5, minmax(0, 1fr));
    gap: 5.1%;
    padding: 0 2%;
  }

  .hit-row {
    min-width: 0;
    display: grid;
    grid-template-columns: .85fr .86fr 2.35fr;
    align-items: center;
    gap: 4%;
    padding: 0 5%;
    color: #fff7df;
    opacity: .98;
    transform: translateZ(0);
  }

  .hit-row.latest {
    filter: drop-shadow(0 0 7px rgba(154, 255, 112, .28));
  }

  .hit-count {
    min-width: 0;
    text-align: center;
    font-size: clamp(15px, 1.18vw, 23px);
    font-weight: 950;
    color: #fff7df;
    text-shadow: 0 2px 0 rgba(105, 8, 123, .95), 0 0 8px rgba(255, 255, 255, .32);
  }

  .hit-symbol {
    width: 100%;
    aspect-ratio: 1;
    display: block;
    background-repeat: no-repeat;
    background-position: center;
    filter: drop-shadow(0 0 5px rgba(255, 255, 255, .22));
  }

  .hit-value {
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: center;
    line-height: 1;
  }

  .hit-value strong {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: right;
    font-size: clamp(11px, .95vw, 18px);
    font-weight: 950;
    color: #fff7df;
    text-shadow: 0 2px 0 rgba(105, 8, 123, .95), 0 0 8px rgba(255, 255, 255, .28);
  }

  .hit-value small {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    margin-top: 2px;
    font-size: clamp(7px, .58vw, 10px);
    font-weight: 950;
    color: #9aff70;
    text-shadow: 0 1px 0 rgba(42, 4, 58, .92), 0 0 7px rgba(154, 255, 112, .32);
  }

  .hit-multiplier {
    position: absolute;
    left: 16%;
    right: 14%;
    bottom: 4%;
    padding: 3px 8px;
    border-radius: 8px;
    text-align: center;
    font-size: clamp(9px, .75vw, 12px);
    font-weight: 950;
    color: #9aff70;
    background: rgba(30, 8, 44, .78);
    box-shadow: inset 0 0 12px rgba(124, 255, 59, .2), 0 0 10px rgba(177, 76, 255, .3);
  }

  .empty {
    opacity: .76;
  }

  .placeholder {
    opacity: .45;
  }

  .placeholder .hit-symbol {
    border-radius: 50%;
    background: radial-gradient(circle, rgba(154, 255, 112, .22), rgba(177, 76, 255, .18) 52%, transparent 58%);
    filter: none;
  }

  @keyframes portal-spin {
    to { transform: translate(-50%, -50%) rotate(360deg); }
  }

  @keyframes portal-pulse {
    0%, 100% { opacity: .62; filter: blur(.2px) drop-shadow(0 0 4px rgba(154, 255, 112, .42)) drop-shadow(0 0 8px rgba(154, 255, 112, .22)); }
    50% { opacity: .84; filter: blur(.2px) drop-shadow(0 0 7px rgba(154, 255, 112, .6)) drop-shadow(0 0 14px rgba(154, 255, 112, .34)); }
  }

  @keyframes portal-ring {
    0% { transform: scale(.56); opacity: .85; }
    100% { transform: scale(1.28); opacity: 0; }
  }

  @keyframes portal-core {
    0%, 100% { transform: scale(.85); opacity: .7; }
    50% { transform: scale(1.08); opacity: 1; }
  }

  @media (prefers-reduced-motion: reduce) {
    .hit-panel-portal-vortex,
    .hit-panel-portal-vortex::before,
    .hit-panel-portal-vortex::after {
      animation: none !important;
    }
  }
</style>
