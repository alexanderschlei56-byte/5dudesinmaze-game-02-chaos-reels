<script lang="ts">
  import { CHAOS_METER_THRESHOLD } from '../../../math/src/config.js';

  export let energy: number;
  export let maxWin = false;

  let value = 0;
  let previous = 0;
  let rising = false;
  let band = 'EMPTY';

  function recordIncrease(next: number): boolean {
    const increased = next > previous;
    previous = next;
    return increased;
  }

  // Charging bands are presentation only. The full mark is the shared Math threshold.
  function visualBand(value: number): string {
    const fraction = value / CHAOS_METER_THRESHOLD;
    if (fraction === 1) return 'OVERLOAD';
    if (fraction >= 0.85) return 'DANGER';
    if (fraction >= 0.65) return 'HIGH';
    if (fraction >= 0.32) return 'BUILDING';
    return fraction > 0 ? 'LOW' : 'EMPTY';
  }

  $: value = Number.isFinite(energy) ? Math.min(CHAOS_METER_THRESHOLD, Math.max(energy, 0)) : 0;
  $: rising = recordIncrease(value);
  $: band = visualBand(value);
</script>

<div
  class="meter-panel"
  class:max-win={maxWin}
  role="meter"
  aria-label="Chaos meter"
  aria-valuemin="0"
  aria-valuemax={CHAOS_METER_THRESHOLD}
  aria-valuenow={value}
  aria-valuetext={`${value} of ${CHAOS_METER_THRESHOLD}, ${band.toLowerCase()}`}
  data-charge={band.toLowerCase()}
>
  <div class="conduit" aria-hidden="true"></div>
  <div class="reservoir">
    <div class="readout">
      <span class="title">CHAOS METER</span>
      <span class="band">{band}</span>
      <strong>{value}<span class="limit">/{CHAOS_METER_THRESHOLD}</span></strong>
    </div>
    <div class="chamber" aria-hidden="true">
      <div class="charge" style:transform={`scaleX(${value / CHAOS_METER_THRESHOLD})`}></div>
      <div class="crack"></div>
      {#key value}
        {#if rising}
          <div class="charge-spark" style:left={`${value / CHAOS_METER_THRESHOLD * 100}%`}></div>
        {/if}
      {/key}
    </div>
  </div>
  <div class="conduit" aria-hidden="true"></div>
</div>

<style>
  .meter-panel {
    --charge-color: #affd6c;
    --signal-color: #d56dff;
    display: grid;
    grid-template-columns: clamp(12px, 4vw, 30px) minmax(0, 1fr) clamp(12px, 4vw, 30px);
    align-items: center;
  }

  .meter-panel[data-charge='building'] { --charge-color: #c7ff82; }
  .meter-panel[data-charge='high'] { --charge-color: #e4bbff; --signal-color: #bf65ff; }
  .meter-panel[data-charge='danger'] { --charge-color: #ffd7a1; --signal-color: #ff693b; }
  .meter-panel[data-charge='overload'], .meter-panel.max-win { --charge-color: #fff1b5; --signal-color: #fd5762; }

  .reservoir {
    min-width: 0;
    position: relative;
    padding: 3px 10px 5px;
    border: 1px solid #806097;
    border-radius: 6px 9px 6px 9px;
    background: linear-gradient(178deg, #342547, #1c1427 65%, #0e0915);
    box-shadow: inset 0 1px #d49bf052, inset 0 -2px #07060d, 0 2px 1px #080711, 0 0 12px #38144a99;
  }

  .conduit {
    min-width: 0;
    block-size: 10px;
    border: 1px solid #6e4b85;
    background:
      repeating-linear-gradient(90deg, #24182e 0 2px, transparent 2px 6px),
      linear-gradient(#372445 0 30%, var(--signal-color) 32% 46%, #563668 48% 62%, #150f20 65%);
    box-shadow: 0 2px #100818, 0 0 8px #d56dff4d;
  }

  .conduit:first-child { border-radius: 8px 2px 2px 8px; }
  .conduit:last-child { border-radius: 2px 8px 8px 2px; }

  .readout {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 8px;
    margin-bottom: 3px;
    color: #e8dcf3;
    font-size: clamp(8px, 1vw, 11px);
    line-height: 1;
    font-weight: 850;
    letter-spacing: .09em;
  }

  .band { color: var(--charge-color); text-align: right; }
  .title, .band { white-space: nowrap; }
  .readout strong { color: var(--charge-color); font-variant-numeric: tabular-nums; }
  .limit { color: #dac4ed; font-size: .82em; }

  .chamber {
    position: relative;
    height: clamp(6px, 1.15vw, 10px);
    overflow: hidden;
    border: 1px solid #8d73aa;
    border-radius: 10px 4px 4px 10px;
    background:
      repeating-linear-gradient(90deg, #bf86df28 0 1px, transparent 1px 10%),
      linear-gradient(#07080b, #121521);
    box-shadow: 0 1px #07060c, inset 0 0 4px #000;
  }

  .charge {
    position: absolute;
    inset: 0;
    transform-origin: 0 50%;
    transition: transform 200ms cubic-bezier(.19, 1, .35, 1);
    background:
      linear-gradient(180deg, #ffffff70, transparent 47%, #0c0a3880 90%),
      linear-gradient(90deg, #83ec38 0%, #a7f65b 37%, #cb79fd 74%, var(--signal-color) 100%);
    box-shadow: 0 0 8px var(--charge-color);
  }

  .crack {
    position: absolute;
    inset: 0;
    background: linear-gradient(115deg, transparent 79%, #faf0ff9c 79.15% 79.45%, transparent 79.6%);
    pointer-events: none;
  }

  .charge-spark {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 58px;
    margin-left: -29px;
    background: linear-gradient(90deg, transparent, #eafedfbc 44%, transparent 63%);
    animation: spark 260ms ease-out both;
  }

  .max-win .reservoir {
    border-color: #ffd578;
    box-shadow: inset 0 0 0 1px #e0674460, 0 0 18px #f77b4080;
  }

  @keyframes spark { from { opacity: .8; } to { opacity: 0; } }

  @media (min-aspect-ratio: 4/5) and (max-height: 520px) {
    .readout { font-size: 7px; gap: 5px; }
    .reservoir { padding: 2px 6px 3px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .charge { transition: none; }
    .charge-spark { display: none; }
  }
</style>
