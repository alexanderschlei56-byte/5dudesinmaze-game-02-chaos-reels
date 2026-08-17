import { expect, test } from '@playwright/test';

test('boots with the supplied board and symbols without a playback error', async ({ page }) => {
  await page.goto('/');

  await expect.poll(async () => {
    return page.locator('.game-shell').evaluate((shell) =>
      getComputedStyle(shell).backgroundImage.includes('/assets/backgrounds/chaos-world.png')
    );
  }, { timeout: 15_000 }).toBe(true);
  const scatterResponse = await page.request.get('/assets/symbols/scatter-symbol.png');
  expect(scatterResponse.ok()).toBe(true);

  const board = page.locator('.board-frame');
  await expect(board.locator('canvas')).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => {
    return (await board.screenshot()).length;
  }, { timeout: 15_000 }).toBeGreaterThan(20_000);
  await expect(page.locator('.state-badge')).not.toContainText('RGS / PLAYBACK ERROR', { timeout: 15_000 });
});
