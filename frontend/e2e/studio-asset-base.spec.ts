import { expect, test } from '@playwright/test';
import { FIXED_STAKE_ROUND } from '../src/lib/mockStakeRound';
import { STAKE_PAYOUT_MULTIPLIER_SCALE } from '../src/lib/stakeEvents';

const studioPath = '/studio-game/v1/';
const expectedArt = [
  'backgrounds/chaos-world.webp',
  'board/chaos-board.webp',
  'symbols/uploaded-symbols-12.webp',
  'symbols/scatter-symbol.webp',
  'ui/hit-panel-frame.webp'
];

test('the production build loads its artwork from the Studio version directory', async ({ page, baseURL }) => {
  const assetsLoaded = new Set<string>();
  const unexpectedRootAssets: string[] = [];
  const replayRequests: string[] = [];
  const walletRequests: string[] = [];

  await page.route((url) => url.pathname.startsWith('/assets/'), async (route) => {
    unexpectedRootAssets.push(new URL(route.request().url()).pathname);
    await route.abort();
  });

  // Serve the same build under a nested mount, as Studio does for published versions.
  await page.route((url) => url.pathname.startsWith(studioPath), async (route) => {
    const sourceUrl = new URL(route.request().url());
    sourceUrl.pathname = `/${sourceUrl.pathname.slice(studioPath.length)}`;
    const response = await route.fetch({ url: sourceUrl.href });
    await route.fulfill({ response });
  });

  await page.route('**/studio-rgs/bet/replay/**', (route) => {
    replayRequests.push(route.request().method());
    return route.fulfill({ json: {
      costMultiplier: 1,
      payoutMultiplier: FIXED_STAKE_ROUND.payoutMultiplier / STAKE_PAYOUT_MULTIPLIER_SCALE,
      state: FIXED_STAKE_ROUND.events
    } });
  });
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.includes('/wallet/')) walletRequests.push(request.url());
  });

  page.on('response', (response) => {
    const path = new URL(response.url()).pathname;
    const assetPath = `${studioPath}assets/`;
    if (path.startsWith(assetPath) && response.ok() && response.headers()['content-type']?.startsWith('image/')) {
      assetsLoaded.add(path.slice(assetPath.length));
    }
  });

  const launch = new URL(studioPath, baseURL);
  launch.search = new URLSearchParams({
    replay: 'true', game: 'asset-test', version: '1', mode: 'BASE', event: '401',
    rgs_url: new URL('/studio-rgs', baseURL).href
  }).toString();
  await page.goto(launch.href);

  await expect(page.getByRole('button', { name: 'PLAY', exact: true })).toBeEnabled();
  await expect(page.locator('.board-frame canvas')).toBeVisible();
  await expect.poll(() => [...assetsLoaded].sort()).toEqual([...expectedArt].sort());
  expect(unexpectedRootAssets).toEqual([]);
  await page.getByRole('button', { name: 'FAST' }).click();
  await page.getByRole('button', { name: 'PLAY', exact: true }).click();
  const playAgain = page.getByRole('button', { name: 'PLAY AGAIN' });
  await expect(playAgain).toBeEnabled();
  await expect(page.locator('.stat.win strong')).toHaveText('8.20×');
  await playAgain.click();
  await expect(playAgain).toBeEnabled();
  await expect(page.locator('.stat.win strong')).toHaveText('8.20×');
  expect(replayRequests).toEqual(['GET']);
  expect(walletRequests).toEqual([]);
});
