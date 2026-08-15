import { createDevStakeRound } from '../src/lib/mockStakeRound';
import { createMockRgsTransport } from '../src/lib/mockRgs';
import { parseStakeRoundToPresentation } from '../src/lib/stakeEvents';

const expected = [8.2, 0, 2.6, 13.4, 27.5];

for (let index = 0; index < expected.length; index += 1) {
  const round = createDevStakeRound(index);
  const parsed = parseStakeRoundToPresentation(round);
  if (parsed.totalWin !== expected[index]) {
    throw new Error(`DEV round ${index} expected ${expected[index]}x but got ${parsed.totalWin}x`);
  }
  if (expected[index] === 0 && parsed.base.sequence.cascades.length !== 0) {
    throw new Error('DEV zero-win round must not fake a paid cascade');
  }
}

const first = parseStakeRoundToPresentation(createDevStakeRound(0));
const sixth = parseStakeRoundToPresentation(createDevStakeRound(5));
if (first.totalWin !== sixth.totalWin || JSON.stringify(first.finalBoard) !== JSON.stringify(sixth.finalBoard)) {
  throw new Error('DEV round visual/payout cycle must repeat deterministically after five variants');
}
if (first.replay?.audit?.nonce === sixth.replay?.audit?.nonce) {
  throw new Error('DEV audit nonce must continue advancing across repeated visual variants');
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
