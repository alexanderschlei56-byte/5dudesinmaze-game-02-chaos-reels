import { MAX_WIN_MULTIPLIER } from '../../../../math/src/config.js';

export const WIN_PRESENTATION_THRESHOLDS = Object.freeze({
  big: 10,
  mega: 25,
  insane: 50,
  chaos: 100,
  jackpot: 250,
  max: MAX_WIN_MULTIPLIER
});

export type WinPresentationTier = 'none' | 'big' | 'mega' | 'insane' | 'chaos' | 'jackpot' | 'max';

export type WinPresentationProfile = {
  tier: WinPresentationTier;
  label: string | null;
  minimumMultiplier: number;
  pulseScale: number;
  holdMs: number;
};

export function getWinPresentationProfile(totalWin: number): WinPresentationProfile {
  if (!Number.isFinite(totalWin) || totalWin < 0 || totalWin > MAX_WIN_MULTIPLIER) {
    throw new Error(`totalWin must be between 0 and ${MAX_WIN_MULTIPLIER}`);
  }

  if (totalWin === WIN_PRESENTATION_THRESHOLDS.max) {
    return { tier: 'max', label: 'MAX WIN', minimumMultiplier: MAX_WIN_MULTIPLIER, pulseScale: 1.18, holdMs: 840 };
  }
  if (totalWin >= WIN_PRESENTATION_THRESHOLDS.jackpot) {
    return { tier: 'jackpot', label: 'CHAOS JACKPOT', minimumMultiplier: 250, pulseScale: 1.16, holdMs: 480 };
  }
  if (totalWin >= WIN_PRESENTATION_THRESHOLDS.chaos) {
    return { tier: 'chaos', label: 'CHAOS WIN', minimumMultiplier: 100, pulseScale: 1.14, holdMs: 440 };
  }
  if (totalWin >= WIN_PRESENTATION_THRESHOLDS.insane) {
    return { tier: 'insane', label: 'INSANE', minimumMultiplier: 50, pulseScale: 1.12, holdMs: 400 };
  }
  if (totalWin >= WIN_PRESENTATION_THRESHOLDS.mega) {
    return { tier: 'mega', label: 'MEGA', minimumMultiplier: 25, pulseScale: 1.10, holdMs: 360 };
  }
  if (totalWin >= WIN_PRESENTATION_THRESHOLDS.big) {
    return { tier: 'big', label: 'BIG WIN', minimumMultiplier: 10, pulseScale: 1.08, holdMs: 320 };
  }

  return { tier: 'none', label: null, minimumMultiplier: 0, pulseScale: 1, holdMs: 120 };
}

export function formatWinPresentation(totalWin: number): string {
  const profile = getWinPresentationProfile(totalWin);
  if (!profile.label) return 'RESULT';
  if (profile.tier === 'max') return `${profile.label} · ${totalWin.toLocaleString('en-US')}×`;
  return `${profile.label} · ${totalWin.toFixed(2)}×`;
}
