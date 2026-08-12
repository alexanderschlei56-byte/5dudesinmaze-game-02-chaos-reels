import {
  DisplayAmount,
  RGSClient,
  type AuthenticateConfig,
  type Balance,
  type JurisdictionFlags,
  type Round
} from 'stake-engine';
import { adaptRoundState, type AdaptedRoundState } from './rgsOutcomeAdapter';

export const BASE_GAME_MODE = 'base';

export type StakeSessionSnapshot = {
  balance: Balance;
  config: AuthenticateConfig;
  flags: JurisdictionFlags;
  selectedBet: number;
  activeRound: Round | null;
};

export type StakePlayResult = AdaptedRoundState & {
  round: Round;
  balanceAfterPlay: Balance;
  roundStartedAt: number;
};

export function isStakeLaunchUrl(url: string): boolean {
  const parsed = new URL(url);
  return Boolean(parsed.searchParams.get('sessionID') && parsed.searchParams.get('rgs_url'));
}

export function resolveDefaultBet(config: AuthenticateConfig): number {
  const levels = [...config.betLevels].sort((a, b) => a - b);
  if (levels.length === 0) throw new Error('Stake authenticate returned no betLevels');

  // Current SDK docs describe defaultBetLevel as an index. Older payloads may expose
  // the raw amount, so support both representations without inventing a new bet value.
  if (Number.isInteger(config.defaultBetLevel)) {
    const indexed = levels[config.defaultBetLevel];
    if (indexed !== undefined) return indexed;
  }
  if (levels.includes(config.defaultBetLevel)) return config.defaultBetLevel;
  return levels[0]!;
}

export function formatStakeAmount(balance: Balance): string {
  return DisplayAmount(balance, { trimDecimalForIntegers: false });
}

export function formatStakeBet(amount: number, balance: Balance): string {
  return DisplayAmount({ amount, currency: balance.currency }, { trimDecimalForIntegers: false });
}

export class StakeSession {
  private readonly client: ReturnType<typeof RGSClient>;
  private snapshot: StakeSessionSnapshot | null = null;

  constructor(url: string) {
    this.client = RGSClient({ url, enforceBetLevels: true });
  }

  get current(): StakeSessionSnapshot {
    if (!this.snapshot) throw new Error('Stake session is not authenticated');
    return {
      ...this.snapshot,
      config: { ...this.snapshot.config, betLevels: [...this.snapshot.config.betLevels] },
      flags: { ...this.snapshot.flags }
    };
  }

  async authenticate(): Promise<StakeSessionSnapshot> {
    const response = await this.client.Authenticate();
    const selectedBet = resolveDefaultBet(response.config);
    this.snapshot = {
      balance: response.balance,
      config: response.config,
      flags: response.jurisdictionFlags,
      selectedBet,
      activeRound: response.round?.active ? response.round : null
    };
    return this.current;
  }

  selectBet(amount: number): StakeSessionSnapshot {
    const current = this.current;
    if (!current.config.betLevels.includes(amount)) {
      throw new Error('Selected amount is not an authenticated Stake bet level');
    }
    if (current.activeRound) throw new Error('Bet cannot change while a round is active');
    this.snapshot = { ...current, selectedBet: amount };
    return this.current;
  }

  adaptActiveRound(): StakePlayResult | null {
    const current = this.current;
    if (!current.activeRound) return null;
    const adapted = adaptRoundState(current.activeRound.state, current.activeRound);
    return {
      ...adapted,
      round: current.activeRound,
      balanceAfterPlay: current.balance,
      // For a resumed round the original start instant is unavailable to the frontend.
      // Starting the jurisdiction timer again is conservative: it can only lengthen playback.
      roundStartedAt: performance.now()
    };
  }

  async play(): Promise<StakePlayResult> {
    const current = this.current;
    if (current.activeRound) throw new Error('An active Stake round must be resumed before a new play');

    const roundStartedAt = performance.now();
    const response = await this.client.Play({ amount: current.selectedBet, mode: BASE_GAME_MODE });

    // Persist the server round before parsing its game-specific state. If schema validation
    // fails, the client remains blocked on this active round rather than allowing a second bet.
    this.snapshot = {
      ...current,
      balance: response.balance,
      activeRound: response.round.active ? response.round : null
    };

    const adapted = adaptRoundState(response.round.state, response.round);
    return {
      ...adapted,
      round: response.round,
      balanceAfterPlay: response.balance,
      roundStartedAt
    };
  }

  async settle(result: StakePlayResult): Promise<StakeSessionSnapshot> {
    const current = this.current;
    if (!result.round.active) {
      this.snapshot = { ...current, activeRound: null };
      return this.current;
    }

    const minimumMs = Math.max(0, current.flags.minimumRoundDuration || 0);
    const elapsedMs = performance.now() - result.roundStartedAt;
    const remainingMs = Math.max(0, minimumMs - elapsedMs);
    if (remainingMs > 0) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, remainingMs));
    }

    const response = await this.client.EndRound();
    this.snapshot = {
      ...current,
      balance: response.balance,
      activeRound: null
    };
    return this.current;
  }
}
