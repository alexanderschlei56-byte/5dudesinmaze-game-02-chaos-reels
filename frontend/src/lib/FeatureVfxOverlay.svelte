<script lang="ts">
  import type { FeatureVfxProfile } from './animation/featureVfx';

  export let profile: FeatureVfxProfile | null = null;
</script>

{#if profile}
  {#key `${profile.kind}:${profile.label}:${profile.intensity}`}
    <div
      class={`feature-vfx ${profile.motion}`}
      style={`--vfx-primary:${profile.primary};--vfx-secondary:${profile.secondary};--vfx-intensity:${profile.intensity};--vfx-duration:${profile.durationMs}ms`}
      aria-hidden="true"
    >
      <div class="vfx-layer vfx-a"></div>
      <div class="vfx-layer vfx-b"></div>
      <div class="vfx-layer vfx-c"></div>
    </div>
  {/key}
{/if}

<style>
  .feature-vfx {
    position: absolute;
    z-index: 2;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    border-radius: 18px;
    opacity: calc(.28 + var(--vfx-intensity) * .22);
  }

  .vfx-layer { position: absolute; pointer-events: none; }

  .radial .vfx-a, .radial .vfx-b, .rings .vfx-a, .rings .vfx-b {
    left: 50%; top: 50%; width: 22%; aspect-ratio: 1; border-radius: 50%;
    border: 4px solid var(--vfx-primary); transform: translate(-50%, -50%) scale(.15);
    box-shadow: 0 0 30px var(--vfx-secondary), inset 0 0 24px var(--vfx-primary);
    animation: ring-out var(--vfx-duration) ease-out both;
  }
  .radial .vfx-b, .rings .vfx-b { animation-delay: 70ms; border-color: var(--vfx-secondary); }
  .radial .vfx-c { inset: 25%; border-radius: 50%; background: radial-gradient(circle, var(--vfx-secondary), transparent 68%); animation: burst var(--vfx-duration) ease-out both; }

  .vertical .vfx-a, .vertical .vfx-b {
    left: 0; right: 0; height: 18%;
    background: linear-gradient(180deg, transparent, var(--vfx-primary), var(--vfx-secondary), transparent);
    filter: blur(8px); animation: vertical-sweep var(--vfx-duration) ease-in-out both;
  }
  .vertical .vfx-b { animation-delay: 60ms; opacity: .5; }

  .swap .vfx-a, .swap .vfx-b {
    top: 50%; left: 50%; width: 140%; height: 10%;
    background: linear-gradient(90deg, transparent, var(--vfx-primary), var(--vfx-secondary), transparent);
    filter: blur(8px); transform-origin: center;
    animation: swap-cross var(--vfx-duration) ease-in-out both;
  }
  .swap .vfx-b { transform: translate(-50%, -50%) rotate(90deg); animation-name: swap-cross-b; }

  .morph .vfx-a, .level .vfx-a {
    inset: -20%;
    background: radial-gradient(ellipse at 30% 70%, var(--vfx-primary), transparent 38%), radial-gradient(ellipse at 70% 30%, var(--vfx-secondary), transparent 36%);
    filter: blur(18px); animation: morph-wave var(--vfx-duration) ease-in-out both;
  }
  .morph .vfx-b, .level .vfx-b { inset: 12%; border: 2px solid var(--vfx-primary); border-radius: 28%; animation: soft-pulse var(--vfx-duration) ease-out both; }

  .electric .vfx-a, .electric .vfx-b, .electric .vfx-c {
    left: 8%; right: 8%; height: 3px; top: 32%;
    background: linear-gradient(90deg, transparent, var(--vfx-primary), var(--vfx-secondary), transparent);
    box-shadow: 0 0 16px var(--vfx-primary); transform: rotate(-8deg); animation: electric-slide var(--vfx-duration) ease-out both;
  }
  .electric .vfx-b { top: 52%; transform: rotate(7deg); animation-delay: 45ms; }
  .electric .vfx-c { top: 68%; transform: rotate(-4deg); animation-delay: 90ms; }

  .vortex .vfx-a {
    left: 50%; top: 50%; width: 48%; aspect-ratio: 1; border-radius: 50%;
    background: conic-gradient(from 0deg, transparent, var(--vfx-primary), transparent, var(--vfx-secondary), transparent);
    filter: blur(4px); animation: vortex var(--vfx-duration) cubic-bezier(.2,.7,.2,1) both;
  }
  .vortex .vfx-b { inset: 14%; border-radius: 50%; border: 3px solid var(--vfx-secondary); box-shadow: 0 0 32px var(--vfx-primary); animation: soft-pulse var(--vfx-duration) ease-out both; }

  @keyframes ring-out { to { transform: translate(-50%, -50%) scale(5.4); opacity: 0; } }
  @keyframes burst { 0% { transform: scale(.3); opacity: .9; } 100% { transform: scale(1.8); opacity: 0; } }
  @keyframes vertical-sweep { 0% { transform: translateY(-180%); opacity: 0; } 35% { opacity: .8; } 100% { transform: translateY(620%); opacity: 0; } }
  @keyframes swap-cross { 0% { transform: translate(-120%, -50%) rotate(18deg); opacity: 0; } 35% { opacity: .8; } 100% { transform: translate(20%, -50%) rotate(18deg); opacity: 0; } }
  @keyframes swap-cross-b { 0% { transform: translate(-50%, -120%) rotate(90deg); opacity: 0; } 35% { opacity: .7; } 100% { transform: translate(-50%, 20%) rotate(90deg); opacity: 0; } }
  @keyframes morph-wave { 0% { transform: scale(.7) rotate(-6deg); opacity: 0; } 45% { opacity: .65; } 100% { transform: scale(1.25) rotate(5deg); opacity: 0; } }
  @keyframes soft-pulse { 0% { transform: scale(.82); opacity: 0; } 45% { opacity: .65; } 100% { transform: scale(1.08); opacity: 0; } }
  @keyframes electric-slide { 0% { transform: translateX(-25%) rotate(-8deg) scaleX(.3); opacity: 0; } 45% { opacity: .85; } 100% { transform: translateX(25%) rotate(-8deg) scaleX(1.2); opacity: 0; } }
  @keyframes vortex { 0% { transform: translate(-50%, -50%) scale(.45) rotate(0deg); opacity: 0; } 35% { opacity: .75; } 100% { transform: translate(-50%, -50%) scale(1.35) rotate(180deg); opacity: 0; } }

  @media (prefers-reduced-motion: reduce) {
    .feature-vfx .vfx-layer { animation-duration: 1ms !important; animation-delay: 0ms !important; }
  }
</style>
