<script lang="ts">
  import { onMount } from 'svelte';
  import { getWinPresentationProfile, type WinPresentationProfile } from './animation/winPresentation';
  import { playAudioCues } from './audio/runtime';

  export let totalWin: number;
  export let active = false;
  export let motionScale = 1;

  let reducedMotion = false;
  let amount = 0;
  let counterFrame: number | null = null;

  $: profile = active ? getWinPresentationProfile(totalWin) : null;
  $: animateCounter(totalWin, profile, motionScale, reducedMotion);

  function formatAmount(value: number, tier: WinPresentationProfile['tier']): string {
    return tier === 'max' ? Math.round(value).toLocaleString('en-US') : value.toFixed(2);
  }

  function stopCounter(): void {
    if (counterFrame === null) return;
    cancelAnimationFrame(counterFrame);
    counterFrame = null;
  }

  function animateCounter(finalAmount: number, current: WinPresentationProfile | null, scale: number, reduced: boolean): void {
    stopCounter();
    amount = finalAmount;
    if (!current?.label || reduced || scale <= 0 || typeof requestAnimationFrame === 'undefined') return;

    const duration = Math.min(420, current.holdMs * scale * 0.62);
    if (duration < 70) return;
    const from = finalAmount * 0.9;
    amount = from;
    let start: number | null = null;
    let lastTick = 0;
    const update = (time: number) => {
      start ??= time;
      const elapsed = time - start;
      const progress = Math.min(1, elapsed / duration);
      amount = from + (finalAmount - from) * (1 - (1 - progress) ** 2);

      if (elapsed - lastTick >= 70 && progress < 0.95) {
        playAudioCues([{ id: 'win_counter_tick', intensity: progress }]);
        lastTick = elapsed;
      }
      counterFrame = progress < 1 ? requestAnimationFrame(update) : null;
    };
    counterFrame = requestAnimationFrame(update);
  }

  onMount(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { reducedMotion = preference.matches; };
    sync();
    preference.addEventListener('change', sync);
    return () => {
      stopCounter();
      preference.removeEventListener('change', sync);
    };
  });
</script>

<div class="celebration" role="status" aria-atomic="true">
  {#if profile?.label}
    <span class="result-announcement">{profile.label} {formatAmount(totalWin, profile.tier)}×</span>
    <div class="display" data-tier={profile.tier} style:--duration={`${profile.holdMs * motionScale}ms`} style:--punch={profile.pulseScale} aria-hidden="true">
      <div class="field" aria-hidden="true">
        <div class="surge"></div>
        <div class="shockwave"></div>
      </div>
      <div class="counter">
        <span>{profile.label}</span>
        <strong>{formatAmount(amount, profile.tier)}×</strong>
      </div>
    </div>
  {/if}
</div>

<style>
  .celebration {
    position: absolute;
    inset: 0;
    z-index: 6;
    pointer-events: none;
  }

  .result-announcement {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .display {
    --primary: #ad8cff;
    --accent: #d8ff83;
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
  }

  .display[data-tier='mega'] { --primary: #bd78f8; --accent: #ffcf77; }
  .display[data-tier='insane'] { --primary: #f268e7; --accent: #ffdca3; }
  .display[data-tier='chaos'] { --primary: #91ff68; --accent: #e9ffae; }
  .display[data-tier='jackpot'] { --primary: #ff91ee; --accent: #fff296; }
  .display[data-tier='max'] { --primary: #ff9759; --accent: #ffe996; }

  .field {
    position: absolute;
    width: min(var(--board-size), 100%);
    height: min(var(--board-size), 100%);
    overflow: hidden;
    display: grid;
    place-items: center;
    border-radius: min(6%, 24px);
    contain: paint;
  }

  .surge {
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse, var(--primary), transparent 65%);
    animation: surge var(--duration) ease-out both;
  }

  .shockwave {
    width: min(46%, 270px);
    aspect-ratio: 1;
    border: 4px solid var(--accent);
    border-radius: 50%;
    box-shadow: 0 0 24px var(--primary), inset 0 0 12px var(--primary);
    animation: wave var(--duration) ease-out both;
  }

  .display[data-tier='insane'] .surge,
  .display[data-tier='chaos'] .surge,
  .display[data-tier='jackpot'] .surge,
  .display[data-tier='max'] .surge {
    background:
      radial-gradient(ellipse, transparent 15%, var(--primary) 31%, transparent 63%),
      repeating-conic-gradient(from -19deg, transparent 0deg 40deg, var(--accent) 41deg 43deg, transparent 44deg 61deg);
    mask-image: radial-gradient(ellipse, #000 15%, #000 38%, transparent 73%);
  }

  .display[data-tier='max'] .shockwave {
    width: min(59%, 400px);
    border-style: double;
    border-width: 8px;
    box-shadow: 0 0 30px var(--primary), inset 0 0 26px var(--primary);
  }

  .counter {
    position: relative;
    display: grid;
    gap: 4px;
    min-width: min(54%, 220px);
    padding: .58em 1.1em .68em;
    border: 2px solid var(--accent);
    border-radius: 11px 19px 10px 17px;
    background: linear-gradient(176deg, #362644, #150d1b 55%, #0b0710);
    box-shadow: 0 4px 0 #11091d, 0 9px 26px #0b0419c9, 0 0 26px var(--primary), inset 0 0 0 3px #7c4c8952;
    color: #fff9e6;
    text-align: center;
    font-size: clamp(12px, 3.1vmin, 22px);
    line-height: 1.13;
    animation: land max(180ms, calc(var(--duration) / 2)) cubic-bezier(.18,.74,.24,1) both;
  }

  .counter span {
    color: var(--accent);
    font-weight: 950;
    letter-spacing: .1em;
  }

  .counter strong {
    font-size: clamp(24px, 7.5vmin, 62px);
    font-variant-numeric: tabular-nums;
    font-weight: 950;
    letter-spacing: -.05em;
  }

  .display[data-tier='max'] .counter {
    background: linear-gradient(176deg, #57312b, #220f26 55%, #100810);
    border-width: 3px;
  }

  .display[data-tier='max'] .counter::before,
  .display[data-tier='max'] .counter::after {
    position: absolute;
    inset: 12px auto 12px 4px;
    width: 4px;
    content: '';
    border-radius: 2px;
    background: repeating-linear-gradient(#ffce71 0 4px, transparent 5px 9px);
    box-shadow: 0 0 8px #ee684d;
  }

  .display[data-tier='max'] .counter::after { inset: 12px 4px 12px auto; }

  @keyframes land {
    0% { transform: scale(.88); }
    54% { transform: scale(var(--punch)); }
    100% { transform: scale(1); }
  }

  @keyframes surge {
    0% { opacity: .1; transform: scale(.84); }
    36% { opacity: .43; }
    100% { opacity: 0; transform: scale(1.08); }
  }

  @keyframes wave {
    0% { opacity: .6; transform: scale(.45); }
    100% { opacity: 0; transform: scale(2.3); }
  }

  @media (prefers-reduced-motion: reduce) {
    .field { display: none; }
    .counter { animation: none; }
  }
</style>
