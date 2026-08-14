import { createDevStakeRound } from './mockStakeRound';
import type { RgsTransport } from './rgs';
import type { StakeRoundEnvelope } from './stakeEvents';

const API_SCALE = 1_000_000;

export type MockRgsOptions = {
  resumeActiveRound?: boolean;
};

export function createMockRgsTransport(options: MockRgsOptions = {}): RgsTransport {
  let balance = 1000 * API_SCALE;
  let active = Boolean(options.resumeActiveRound);
  let currentAmount = API_SCALE;
  let eventMarker = '';
  let playSequence = 0;
  let currentRound: StakeRoundEnvelope = createDevStakeRound(playSequence);

  const round = () => ({
    betID: 51_001 + playSequence,
    amount: currentAmount,
    payoutMultiplier: currentRound.payoutMultiplier,
    active,
    mode: currentRound.mode,
    event: eventMarker || undefined,
    state: {
      id: currentRound.simulationId,
      events: currentRound.events,
      payoutMultiplier: currentRound.payoutMultiplier
    }
  });

  const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });

  return async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};

    if (url.pathname.endsWith('/wallet/authenticate')) {
      return json({
        balance: { amount: balance, currency: 'EUR' },
        config: {
          minBet: 200_000,
          maxBet: 10_000_000,
          stepBet: 200_000,
          defaultBetLevel: 1_000_000,
          betLevels: [200_000, 400_000, 600_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000],
          jurisdiction: {
            socialCasino: false,
            disabledFullscreen: false,
            disabledTurbo: false,
            disabledSuperTurbo: false,
            disabledAutoplay: true,
            disabledSlamstop: false,
            disabledSpacebar: false,
            disabledBuyFeature: true,
            displayNetPosition: false,
            displayRTP: true,
            displaySessionTimer: false,
            minimumRoundDuration: 0
          }
        },
        round: active ? round() : null
      });
    }

    if (url.pathname.endsWith('/wallet/play')) {
      if (active) return json({ code: 'ERR_VAL', message: 'Round already active' }, 400);
      const amount = body.amount;
      if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) {
        return json({ code: 'ERR_VAL', message: 'Invalid mock amount' }, 400);
      }
      if (amount > balance) return json({ code: 'ERR_IPB', message: 'Insufficient balance' }, 400);

      currentRound = createDevStakeRound(playSequence);
      currentAmount = amount;
      balance -= amount;
      active = true;
      eventMarker = '';
      return json({ balance: { amount: balance, currency: 'EUR' }, round: round() });
    }

    if (url.pathname.endsWith('/wallet/end-round')) {
      if (!active) return json({ code: 'ERR_VAL', message: 'No active round' }, 400);
      const winMultiple = currentRound.payoutMultiplier / 100;
      balance += Math.round(currentAmount * winMultiple);
      active = false;
      playSequence += 1;
      return json({ balance: { amount: balance, currency: 'EUR' } });
    }

    if (url.pathname.endsWith('/wallet/balance')) {
      return json({ balance: { amount: balance, currency: 'EUR' } });
    }

    if (url.pathname.endsWith('/bet/event')) {
      const marker = body.event;
      if (typeof marker !== 'string' || !marker) return json({ code: 'ERR_VAL', message: 'Invalid event marker' }, 400);
      eventMarker = marker;
      return json({ event: marker });
    }

    return json({ code: 'ERR_VAL', message: `Unknown mock endpoint: ${url.pathname}` }, 400);
  };
}
