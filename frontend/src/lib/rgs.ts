export const STAKE_API_AMOUNT_SCALE = 1_000_000;

export type StakeDevice = 'desktop' | 'mobile';

export type StakeLaunchParams = {
  sessionID: string;
  lang: string;
  device: StakeDevice;
  rgsUrl: string;
  social?: boolean;
};

export type RgsBalance = {
  amount: number;
  currency: string;
};

export type RgsJurisdiction = {
  socialCasino: boolean;
  disabledFullscreen: boolean;
  disabledTurbo: boolean;
  disabledSuperTurbo: boolean;
  disabledAutoplay: boolean;
  disabledSlamstop: boolean;
  disabledSpacebar: boolean;
  disabledBuyFeature: boolean;
  displayNetPosition: boolean;
  displayRTP: boolean;
  displaySessionTimer: boolean;
  minimumRoundDuration: number;
};

export type RgsConfig = {
  minBet: number;
  maxBet: number;
  stepBet: number;
  defaultBetLevel: number;
  betLevels: number[];
  jurisdiction: RgsJurisdiction;
};

export type RgsRound = {
  betID: number;
  amount?: number;
  payout?: number;
  payoutMultiplier?: number;
  active: boolean;
  mode: string;
  event?: string;
  state: unknown;
};

export type AuthenticateResponse = {
  balance: RgsBalance;
  config: RgsConfig;
  round: RgsRound | null;
};

export type PlayResponse = {
  balance: RgsBalance;
  round: RgsRound;
};

export type EndRoundResponse = {
  balance: RgsBalance;
};

export type BalanceResponse = {
  balance: RgsBalance;
};

export type RgsTransport = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export class RgsApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message);
    this.name = 'RgsApiError';
  }
}

function requiredParam(params: URLSearchParams, key: string): string {
  const value = params.get(key)?.trim();
  if (!value) throw new Error(`Missing Stake launch parameter: ${key}`);
  return value;
}

function normalizeRgsUrl(raw: string): string {
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const url = new URL(candidate);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`Unsupported RGS protocol: ${url.protocol}`);
  }
  return url.href.replace(/\/$/, '');
}

export function parseStakeLaunchParams(url: string): StakeLaunchParams {
  const parsed = new URL(url);
  const params = parsed.searchParams;
  const device = (params.get('device') || 'desktop') as StakeDevice;
  if (device !== 'desktop' && device !== 'mobile') throw new Error(`Unsupported Stake device: ${device}`);

  return {
    sessionID: requiredParam(params, 'sessionID'),
    lang: params.get('lang')?.trim() || 'en',
    device,
    rgsUrl: normalizeRgsUrl(requiredParam(params, 'rgs_url')),
    social: params.get('social') === 'true'
  };
}

export function resolvePaidLaunch(url: string, sandboxEnabled: boolean): StakeLaunchParams | null {
  const params = new URL(url).searchParams;
  if (params.has('sessionID') || params.has('rgs_url')) return parseStakeLaunchParams(url);
  if (sandboxEnabled && params.get('sandbox') === '1') return null;
  throw new Error('Open CHAOS REELS from your game operator to start a session.');
}

export function apiAmountToDisplay(amount: number): number {
  return amount / STAKE_API_AMOUNT_SCALE;
}

export function displayAmountToApi(amount: number): number {
  const scaled = Math.round(amount * STAKE_API_AMOUNT_SCALE);
  if (!Number.isSafeInteger(scaled) || scaled < 0) throw new Error(`Invalid display amount: ${amount}`);
  return scaled;
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value as Record<string, unknown>;
}

function numberValue(record: Record<string, unknown>, key: string, label: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${label}.${key} must be numeric`);
  return value;
}

function booleanValue(record: Record<string, unknown>, key: string, label: string): boolean {
  const value = record[key];
  if (typeof value !== 'boolean') throw new Error(`${label}.${key} must be boolean`);
  return value;
}

function stringValue(record: Record<string, unknown>, key: string, label: string): string {
  const value = record[key];
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label}.${key} must be a non-empty string`);
  return value;
}

function parseBalance(value: unknown): RgsBalance {
  const record = asRecord(value, 'balance');
  const amount = numberValue(record, 'amount', 'balance');
  const currency = stringValue(record, 'currency', 'balance');
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('balance.amount must be a non-negative safe integer');
  return { amount, currency };
}

function parseJurisdiction(value: unknown): RgsJurisdiction {
  const record = asRecord(value, 'config.jurisdiction');
  const minimumRoundDuration = numberValue(record, 'minimumRoundDuration', 'config.jurisdiction');
  if (!Number.isSafeInteger(minimumRoundDuration) || minimumRoundDuration < 0) {
    throw new Error('config.jurisdiction.minimumRoundDuration must be a non-negative integer');
  }
  return {
    socialCasino: booleanValue(record, 'socialCasino', 'config.jurisdiction'),
    disabledFullscreen: booleanValue(record, 'disabledFullscreen', 'config.jurisdiction'),
    disabledTurbo: booleanValue(record, 'disabledTurbo', 'config.jurisdiction'),
    disabledSuperTurbo: booleanValue(record, 'disabledSuperTurbo', 'config.jurisdiction'),
    disabledAutoplay: booleanValue(record, 'disabledAutoplay', 'config.jurisdiction'),
    disabledSlamstop: booleanValue(record, 'disabledSlamstop', 'config.jurisdiction'),
    disabledSpacebar: booleanValue(record, 'disabledSpacebar', 'config.jurisdiction'),
    disabledBuyFeature: booleanValue(record, 'disabledBuyFeature', 'config.jurisdiction'),
    displayNetPosition: booleanValue(record, 'displayNetPosition', 'config.jurisdiction'),
    displayRTP: booleanValue(record, 'displayRTP', 'config.jurisdiction'),
    displaySessionTimer: booleanValue(record, 'displaySessionTimer', 'config.jurisdiction'),
    minimumRoundDuration
  };
}

function parseConfig(value: unknown): RgsConfig {
  const record = asRecord(value, 'config');
  const minBet = numberValue(record, 'minBet', 'config');
  const maxBet = numberValue(record, 'maxBet', 'config');
  const stepBet = numberValue(record, 'stepBet', 'config');
  const defaultBetLevel = numberValue(record, 'defaultBetLevel', 'config');
  const rawLevels = record.betLevels;
  if (!Array.isArray(rawLevels)) throw new Error('config.betLevels must be an array');
  const betLevels = rawLevels.map((level, index) => {
    if (typeof level !== 'number' || !Number.isSafeInteger(level) || level < 0) {
      throw new Error(`config.betLevels[${index}] must be a non-negative integer`);
    }
    return level;
  });
  if (![minBet, maxBet, stepBet, defaultBetLevel].every((value) => Number.isSafeInteger(value) && value >= 0)) {
    throw new Error('Stake bet configuration must use non-negative integer API amounts');
  }
  if (minBet > maxBet || stepBet <= 0) throw new Error('Stake bet configuration has invalid min/max/step values');
  return {
    minBet,
    maxBet,
    stepBet,
    defaultBetLevel,
    betLevels,
    jurisdiction: parseJurisdiction(record.jurisdiction)
  };
}

export function parseRgsRound(value: unknown): RgsRound {
  const record = asRecord(value, 'round');
  const betID = numberValue(record, 'betID', 'round');
  if (!Number.isSafeInteger(betID) || betID < 0) throw new Error('round.betID must be a non-negative integer');
  const round: RgsRound = {
    betID,
    active: booleanValue(record, 'active', 'round'),
    mode: stringValue(record, 'mode', 'round'),
    state: record.state
  };
  if (record.amount !== undefined) round.amount = numberValue(record, 'amount', 'round');
  if (record.payout !== undefined) round.payout = numberValue(record, 'payout', 'round');
  if (record.payoutMultiplier !== undefined) round.payoutMultiplier = numberValue(record, 'payoutMultiplier', 'round');
  if (record.event !== undefined && record.event !== null) round.event = stringValue(record, 'event', 'round');
  return round;
}

function errorMessage(payload: unknown, status: number): { message: string; code?: string } {
  if (typeof payload === 'string' && payload) return { message: payload };
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    const code = [record.code, record.statusCode, record.error].find((value): value is string => typeof value === 'string');
    const message = typeof record.message === 'string'
      ? record.message
      : typeof record.statusMessage === 'string'
        ? record.statusMessage
        : code ?? `RGS request failed (${status})`;
    return { message, ...(code ? { code } : {}) };
  }
  return { message: `RGS request failed (${status})` };
}

export class StakeRgsClient {
  private authenticated = false;
  private config: RgsConfig | null = null;
  private roundActive = false;

  constructor(
    readonly launch: StakeLaunchParams,
    private readonly transport: RgsTransport = (input, init) => fetch(input, init)
  ) {}

  private async post(path: string, body: Record<string, unknown>): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await this.transport(`${this.launch.rgsUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const error = errorMessage(payload, response.status);
        throw new RgsApiError(error.message, response.status, error.code);
      }
      return payload;
    } finally {
      clearTimeout(timeout);
    }
  }

  async authenticate(): Promise<AuthenticateResponse> {
    const payload = asRecord(await this.post('/wallet/authenticate', {
      sessionID: this.launch.sessionID,
      language: this.launch.lang
    }), 'authenticate response');
    const config = parseConfig(payload.config);
    const round = payload.round === null || payload.round === undefined ? null : parseRgsRound(payload.round);
    const balance = parseBalance(payload.balance);
    this.authenticated = true;
    this.config = config;
    this.roundActive = Boolean(round?.active);
    return { balance, config, round };
  }

  async balance(): Promise<BalanceResponse> {
    this.ensureAuthenticated();
    const payload = asRecord(await this.post('/wallet/balance', { sessionID: this.launch.sessionID }), 'balance response');
    return { balance: parseBalance(payload.balance) };
  }

  async play(amount: number, mode: string): Promise<PlayResponse> {
    this.ensureAuthenticated();
    if (this.roundActive) throw new Error('A Stake round is already active');
    this.validateBet(amount);
    if (!mode.trim()) throw new Error('Stake play mode is required');

    // A failed request can still have created a round. Reauthenticate before issuing another play.
    this.roundActive = true;
    const payload = asRecord(await this.post('/wallet/play', {
      sessionID: this.launch.sessionID,
      mode,
      amount
    }), 'play response');
    const round = parseRgsRound(payload.round);
    const balance = parseBalance(payload.balance);
    this.roundActive = round.active;
    return { balance, round };
  }

  async endRound(): Promise<EndRoundResponse> {
    this.ensureAuthenticated();
    if (!this.roundActive) throw new Error('No active Stake round to end');
    const payload = asRecord(await this.post('/wallet/end-round', { sessionID: this.launch.sessionID }), 'end-round response');
    const balance = parseBalance(payload.balance);
    this.roundActive = false;
    return { balance };
  }

  async event(event: string): Promise<string> {
    this.ensureAuthenticated();
    if (!event.trim()) throw new Error('Stake round event marker is required');
    const payload = asRecord(await this.post('/bet/event', {
      sessionID: this.launch.sessionID,
      event
    }), 'event response');
    return stringValue(payload, 'event', 'event response');
  }

  isRoundActive(): boolean {
    return this.roundActive;
  }

  private ensureAuthenticated(): void {
    if (!this.authenticated || !this.config) throw new Error('Stake RGS client is not authenticated');
  }

  private validateBet(amount: number): void {
    const config = this.config;
    if (!config) throw new Error('Stake RGS client is not authenticated');
    if (!Number.isSafeInteger(amount) || amount < config.minBet || amount > config.maxBet) {
      throw new Error(`Bet amount must be between ${config.minBet} and ${config.maxBet}`);
    }
    if (amount % config.stepBet !== 0) throw new Error(`Bet amount must be divisible by ${config.stepBet}`);
    if (config.betLevels.length > 0 && !config.betLevels.includes(amount)) {
      throw new Error('Bet amount is not one of the RGS betLevels');
    }
  }
}
