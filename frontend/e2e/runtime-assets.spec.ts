import { expect, test } from '@playwright/test';
import { openStakeFixture } from './rgsFixture';

test('boots with the supplied board and symbols without a playback error', async ({ page }) => {
  await openStakeFixture(page);

  await expect.poll(async () => {
    return page.locator('.game-shell').evaluate((shell) =>
      getComputedStyle(shell).backgroundImage.includes('/assets/backgrounds/chaos-world.webp')
    );
  }, { timeout: 15_000 }).toBe(true);
  const scatterResponse = await page.request.get('/assets/symbols/scatter-symbol.webp');
  expect(scatterResponse.ok()).toBe(true);

  const board = page.locator('.board-frame');
  await expect(board.locator('canvas')).toBeVisible({ timeout: 15_000 });
  const spin = page.locator('.spin-button');
  await expect(spin).toBeEnabled({ timeout: 15_000 });
  await page.getByRole('button', { name: 'FAST' }).click();
  await spin.click();
  await expect(spin).toBeEnabled({ timeout: 15_000 });
  await expect.poll(async () => {
    return (await board.screenshot()).length;
  }, { timeout: 15_000 }).toBeGreaterThan(20_000);
  await expect(page.getByRole('alert')).toBeHidden();
});
