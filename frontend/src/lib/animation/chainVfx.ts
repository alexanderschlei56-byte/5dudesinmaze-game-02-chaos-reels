export type ChainVfxProfile = {
  chain: number;
  multiplier: number;
  label: string;
  pulseScale: number;
  glowAlpha: number;
  chaosTransition: boolean;
};

const CHAIN_MULTIPLIERS = [1, 1.25, 1.5, 2, 3, 5] as const;

export function getChainVfxProfile(chain: number): ChainVfxProfile {
  const safeChain = Math.max(1, Math.floor(chain));

  if (safeChain >= 7) {
    return {
      chain: safeChain,
      multiplier: 5,
      label: 'CHAOS',
      pulseScale: 1.18,
      glowAlpha: 0.95,
      chaosTransition: true
    };
  }

  const multiplier = CHAIN_MULTIPLIERS[safeChain - 1] ?? 1;
  const intensity = (safeChain - 1) / 5;

  return {
    chain: safeChain,
    multiplier,
    label: `${multiplier.toFixed(2)}×`,
    pulseScale: 1.04 + intensity * 0.10,
    glowAlpha: 0.35 + intensity * 0.45,
    chaosTransition: false
  };
}

export function formatChainLabel(chain: number): string {
  const profile = getChainVfxProfile(chain);
  return profile.chaosTransition ? 'CHAIN 7+ · CHAOS' : `CHAIN ${profile.chain} · ${profile.label}`;
}
