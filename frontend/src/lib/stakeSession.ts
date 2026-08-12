import { parseStakeRoundToPresentation } from './stakeEvents';
import { rgsRoundToStakeEnvelope } from './rgsRoundAdapter';
import {
  StakeRgsClient,
  apiAmountToDisplay,
  type AuthenticateResponse,
  type RgsBalance,
  type RgsConfig,
  type RgsRound
} from './rgs';
import type { SpinPresentationOutcome } from './presentation';

export type StakeSessionSnapshot = {
  balance: RgsBalance;
  config: RgsConfig;
  activeRound: RgsRound | null;
  resumeOutcome: SpinPresentationOutcome | null;
};

export type StakePlayResult = {
  balance: RgsBalance;
  round: RgsRound;
  outcome: SpinPresentationOutcome;
};

export function roundToPresentation(round: RgsRound): SpinPresentationOutcome {
  return parseStakeRoundToPresentation(rgsRoundToStakeEnvelope(round));
}

export class StakeGameSession {
  private auth: AuthenticateResponse | null = null;

  constructor(readonly client: StakeRgsClient) {}

  async initialize(): Promise<StakeSessionSnapshot> {
    const auth = await this.client.authenticate();
    this.auth = auth;
    const activeRound = auth.round?.active ? auth.round : null;
    const resumeOutcome = activeRound ? roundToPresentation(activeRound) : null;
    return {
      balance: auth.balance,
      config: auth.config,
      activeRound,
      resumeOutcome
    };
  }

  async play(amount: number, mode = 'BASE'): Promise<StakePlayResult> {
    if (!this.auth) throw new Error('Stake game session is not initialized');
    const response = await this.client.play(amount, mode);
    const outcome = roundToPresentation(response.round);
    return { balance: response.balance, round: response.round, outcome };
  }

  async recordPresentationProgress(marker: string): Promise<void> {
    if (!this.client.isRoundActive()) return;
    await this.client.event(marker);
  }

  async settleIfActive(): Promise<RgsBalance | null> {
    if (!this.client.isRoundActive()) return null;
    const response = await this.client.endRound();
    return response.balance;
  }

  async refreshBalance(): Promise<RgsBalance> {
    return (await this.client.balance()).balance;
  }

  getConfig(): RgsConfig {
    if (!this.auth) throw new Error('Stake game session is not initialized');
    return this.auth.config;
  }

  displayBetLevels(): number[] {
    return this.getConfig().betLevels.map(apiAmountToDisplay);
  }
}
