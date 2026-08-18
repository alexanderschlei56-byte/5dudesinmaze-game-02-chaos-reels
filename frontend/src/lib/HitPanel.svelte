<script lang="ts">
  import type { SymbolId } from './outcome';
  import type { CascadeHitPanel } from './stateMachine';

  export let hitPanel: CascadeHitPanel | null;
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

  function rowValue(index: number, symbol: SymbolId): string {
    if (!hitPanel) return '';
    if (index === 0 && hitPanel.winMultiplier > 0) return formatAmount(hitPanel.winMultiplier * bet);
    if (symbol === 'multiplier' && hitPanel.multiplierLabel) return hitPanel.multiplierLabel;
    return 'HIT';
  }
</script>

<aside class:empty={!hitPanel} class="hit-panel" aria-label="Current hit information">
  <img class="hit-panel-frame" src="/assets/ui/hit-panel-frame.webp?v=20260818-212917" alt="" draggable="false" />
  <div class="hit-panel-content">
    <div class="hit-panel-title">
      <span>{hitPanel ? `HIT ${hitPanel.cascade}` : 'HITS'}</span>
      <strong>{hitPanel ? (hitPanel.multiplierLabel ? 'MULTI' : 'WIN') : 'READY'}</strong>
    </div>

    <div class="hit-panel-rows">
      {#if hitPanel && hitPanel.items.length > 0}
        {#each hitPanel.items as item, index}
          <div class="hit-row">
            <span class="hit-count">{item.count}</span>
            <span class="hit-symbol" style={symbolStyle(item.symbol)} aria-hidden="true"></span>
            <strong>{rowValue(index, item.symbol)}</strong>
          </div>
        {/each}
      {:else}
        {#each Array(5) as _, index}
          <div class="hit-row placeholder" aria-hidden="true">
            <span class="hit-count">{index === 0 ? '0' : ''}</span>
            <span class="hit-symbol"></span>
            <strong>--</strong>
          </div>
        {/each}
      {/if}
    </div>

    {#if hitPanel?.multiplierLabel}
      <div class="hit-multiplier">MULTI {hitPanel.multiplierLabel}</div>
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
    width: 100%;
    height: 100%;
    object-fit: contain;
    user-select: none;
  }

  .hit-panel-content {
    position: absolute;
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

  .hit-row strong {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: right;
    font-size: clamp(11px, .95vw, 18px);
    font-weight: 950;
    color: #fff7df;
    text-shadow: 0 2px 0 rgba(105, 8, 123, .95), 0 0 8px rgba(255, 255, 255, .28);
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
</style>
