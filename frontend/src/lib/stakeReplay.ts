import { parseStakeRoundToPresentation } from './stakeEvents';
import type { SpinPresentationOutcome } from './presentation';
import type { RgsTransport, StakeDevice } from './rgs';
import { extractStakeRoundEvents, rgsPayoutToBookMultiplier } from './rgsRoundAdapter';

export type StakeReplayLaunch = {
  game: string;
  version: string;
  mode: string;
  event: string;
  rgsUrl: string;
  amount?: number;
  currency?: string;
  lang?: string;
  device?: StakeDevice;
  social: boolean;
  demo: boolean;
};

export type StakeReplay = {
  outcome: SpinPresentationOutcome;
  costMultiplier: number;
  payoutMultiplier: number;
};

export function isStakeReplayLaunch(url: string): boolean {
  return new URL(url).searchParams.get('replay') === 'true';
}

function requiredReplayParam(params: URLSearchParams, key: string): string {
  const value = params.get(key)?.trim();
  if (!value || value === '.' || value === '..') throw new Error(`Invalid or missing Stake replay parameter: ${key}`);
  return value;
}

function normalizeReplayRgsUrl(value: string): string {
  const url = new URL(value.includes('://') ? value : `https://${value}`);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Invalid Stake replay RGS URL');
  }
  return url.href.replace(/\/+$/, '');
}

export function parseStakeReplayLaunch(url: string): StakeReplayLaunch {
  const params = new URL(url).searchParams;
  if (params.get('replay') !== 'true') throw new Error('Stake replay requires replay=true');

  const rawAmount = params.get('amount');
  const amount = rawAmount === null ? undefined : Number(rawAmount);
  if (rawAmount !== null && (!/^\d+$/.test(rawAmount) || !Number.isSafeInteger(amount))) {
    throw new Error('Stake replay amount must be a non-negative integer in API units');
  }
  const device = params.get('device');
  if (device !== null && device !== 'desktop' && device !== 'mobile') throw new Error('Unsupported Stake replay device');
  const currency = params.get('currency')?.trim();
  const lang = params.get('lang')?.trim();

  return {
    game: requiredReplayParam(params, 'game'),
    version: requiredReplayParam(params, 'version'),
    mode: requiredReplayParam(params, 'mode'),
    event: requiredReplayParam(params, 'event'),
    rgsUrl: normalizeReplayRgsUrl(requiredReplayParam(params, 'rgs_url')),
    ...(amount !== undefined ? { amount } : {}),
    ...(currency ? { currency } : {}),
    ...(lang ? { lang } : {}),
    ...(device !== null ? { device } : {}),
    social: params.get('social') === 'true',
    demo: params.get('demo') === 'true'
  };
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

export async function fetchStakeReplay(launch: StakeReplayLaunch, transport: RgsTransport = fetch): Promise<StakeReplay> {
  const route = [launch.game, launch.version, launch.mode, launch.event].map(encodeURIComponent).join('/');
  const response = await transport(`${launch.rgsUrl}/bet/replay/${route}`, {
    method: 'GET',
    credentials: 'omit',
    signal: AbortSignal.timeout(15_000)
  });
  if (!response.ok) throw new Error(`Unable to load Stake replay (${response.status})`);

  const payload = record(await response.json());
  if (!payload) throw new Error('Stake replay response must be an object');
  const { costMultiplier, payoutMultiplier, state } = payload;
  if (typeof costMultiplier !== 'number' || !Number.isFinite(costMultiplier) || costMultiplier <= 0) {
    throw new Error('Stake replay costMultiplier must be positive');
  }
  if (typeof payoutMultiplier !== 'number') {
    throw new Error('Stake replay payoutMultiplier must be numeric');
  }

  const outcome = parseStakeRoundToPresentation({
    roundId: `replay:${route}`,
    simulationId: launch.event,
    mode: launch.mode,
    payoutMultiplier: rgsPayoutToBookMultiplier(payoutMultiplier),
    events: extractStakeRoundEvents(state)
  });
  return { outcome, costMultiplier, payoutMultiplier };
}
