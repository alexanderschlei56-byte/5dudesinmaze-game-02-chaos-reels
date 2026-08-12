import { adaptPublicReplayState, type AdaptedRoundState } from './rgsOutcomeAdapter';

export type PublicReplayRequest = {
  game: string;
  version: string;
  mode: string;
  event: string;
  rgsUrl: string;
  currency?: string;
  amount?: string;
  socialCasino: boolean;
};

export type PublicReplayResult = AdaptedRoundState & {
  payoutMultiplier: number;
  costMultiplier: number;
  request: PublicReplayRequest;
};

type ReplayResponse = {
  payoutMultiplier: number;
  costMultiplier: number;
  state: unknown;
};

function required(params: URLSearchParams, key: string): string {
  const value = params.get(key)?.trim();
  if (!value) throw new Error(`Replay URL is missing ${key}`);
  return value;
}

export function isPublicReplayUrl(url: string): boolean {
  const parsed = new URL(url);
  return parsed.searchParams.get('replay') === 'true';
}

export function parsePublicReplayRequest(url: string): PublicReplayRequest {
  const parsed = new URL(url);
  if (parsed.searchParams.get('replay') !== 'true') throw new Error('URL is not in replay mode');

  return {
    game: required(parsed.searchParams, 'game'),
    version: required(parsed.searchParams, 'version'),
    mode: required(parsed.searchParams, 'mode'),
    event: required(parsed.searchParams, 'event'),
    rgsUrl: required(parsed.searchParams, 'rgs_url').replace(/\/$/, ''),
    ...(parsed.searchParams.get('currency') ? { currency: parsed.searchParams.get('currency')! } : {}),
    ...(parsed.searchParams.get('amount') ? { amount: parsed.searchParams.get('amount')! } : {}),
    socialCasino: parsed.searchParams.get('social') === 'true'
  };
}

function assertReplayResponse(value: unknown): asserts value is ReplayResponse {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Replay response must be an object');
  }

  const response = value as Record<string, unknown>;
  if (typeof response.payoutMultiplier !== 'number' || !Number.isFinite(response.payoutMultiplier) || response.payoutMultiplier < 0) {
    throw new Error('Replay response has invalid payoutMultiplier');
  }
  if (typeof response.costMultiplier !== 'number' || !Number.isFinite(response.costMultiplier) || response.costMultiplier <= 0) {
    throw new Error('Replay response has invalid costMultiplier');
  }
  if (!('state' in response)) throw new Error('Replay response is missing state');
}

export async function loadPublicReplay(url: string): Promise<PublicReplayResult> {
  const request = parsePublicReplayRequest(url);
  const endpoint = `${request.rgsUrl}/bet/replay/${encodeURIComponent(request.game)}/${encodeURIComponent(request.version)}/${encodeURIComponent(request.mode)}/${encodeURIComponent(request.event)}`;
  const response = await fetch(endpoint, {
    method: 'GET',
    headers: { Accept: 'application/json' }
  });

  if (!response.ok) throw new Error(`Replay request failed with HTTP ${response.status}`);
  const body: unknown = await response.json();
  assertReplayResponse(body);
  const adapted = adaptPublicReplayState(body.state, request.event);

  return {
    ...adapted,
    payoutMultiplier: body.payoutMultiplier,
    costMultiplier: body.costMultiplier,
    request
  };
}
