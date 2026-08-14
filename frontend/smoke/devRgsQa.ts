import { createDevStakeRound } from '../src/lib/mockStakeRound';
import { createMockRgsTransport } from '../src/lib/mockRgs';
import { parseStakeRoundToPresentation } from '../src/lib/stakeEvents';

const expected = [8.2, 2.6, 13.4, 0.9, 27.5];

for (let index = 0; index < expected.length; index += 1) {
  const round = createDevStakeRound(index);
  const parsed = parseStakeRoundToPresentation(round);
  if (parsed.totalWin !== expected[index]) {
    throw new Error(`DEV round ${index} expected ${expected[index]}x but got ${parsed.totalWin}x`);
  }
}

const first = createDevStakeRound(0);
const sixth = createDevStakeRound(5);
if (JSON.stringify(first.events) !== JSON.stringify(sixth.events)) {
  throw new Error('DEV round cycle must repeat deterministically after five variants');
}

const transport = createMockRgsTransport();
const observed: number[] = [];

for (let index = 0; index < expected.length; index += 1) {
  const play = await transport('https://mock.rgs.local/wallet/play', {
    method: 'POST',
    body: JSON.stringify({ amount: 1_000_000, mode: 'BASE' })
  });
  if (!play.ok) throw new Error(`DEV play ${index} failed with ${play.status}`);
  const payload = await play.json() as { round?: { payoutMultiplier?: number } };
  observed.push((payload.round?.payoutMultiplier ?? -1) / 100);

  const end = await transport('https://mock.rgs.local/wallet/end-round', {
    method: 'POST',
    body: JSON.stringify({})
  });
  if (!end.ok) throw new Error(`DEV end-round ${index} failed with ${end.status}`);
}

if (JSON.stringify(observed) !== JSON.stringify(expected)) {
  throw new Error(`DEV RGS payout cycle mismatch: ${JSON.stringify(observed)}`);
}

console.log('DEV RGS QA PASS', observed.join(', '));
