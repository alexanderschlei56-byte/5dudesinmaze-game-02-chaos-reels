import { expect, test } from '@playwright/test';

test('boots with the supplied board and symbols without a playback error', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('.board-frame canvas')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.state-badge')).not.toContainText('RGS / PLAYBACK ERROR', { timeout: 15_000 });
});
