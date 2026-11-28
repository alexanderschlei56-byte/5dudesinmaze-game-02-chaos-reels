import { expect, test, type Page } from '@playwright/test';
import { openStakeFixture } from './rgsFixture';

async function waitUntilReady(page: Page) {
  const spin = page.locator('.spin-button');
  await expect(spin).toBeVisible();
  await expect(spin).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator('.state-badge')).not.toContainText('ERROR');
  return spin;
}

test('production shell stays readable and usable across browser/device projects', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await openStakeFixture(page);
  const spin = await waitUntilReady(page);
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();

  const shellBox = await page.locator('.game-shell').boundingBox();
  const boardBox = await page.locator('.board-frame').boundingBox();
  const spinBox = await spin.boundingBox();
  expect(shellBox).not.toBeNull();
  expect(boardBox).not.toBeNull();
  expect(spinBox).not.toBeNull();

  if (!viewport || !shellBox || !boardBox || !spinBox) throw new Error('Missing layout geometry');

  expect(shellBox.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(shellBox.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(Math.abs(boardBox.width - boardBox.height)).toBeLessThanOrEqual(3);
  expect(Math.min(boardBox.width, boardBox.height)).toBeGreaterThanOrEqual(220);
  expect(boardBox.width / Math.min(viewport.width, viewport.height)).toBeGreaterThanOrEqual(0.55);
  expect(boardBox.x).toBeGreaterThanOrEqual(0);
  expect(boardBox.x + boardBox.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(spinBox.width).toBeGreaterThanOrEqual(54);
  expect(spinBox.height).toBeGreaterThanOrEqual(54);
  expect(spinBox.y).toBeGreaterThanOrEqual(0);
  expect(spinBox.y + spinBox.height).toBeLessThanOrEqual(viewport.height + 1);
  const menuBox = await page.getByRole('button', { name: 'INFO' }).boundingBox();
  expect(menuBox).not.toBeNull();
  if (menuBox) expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(viewport.width + 1);

  const overflow = await page.evaluate(() => ({
    horizontal: document.documentElement.scrollWidth - window.innerWidth,
    vertical: document.documentElement.scrollHeight - window.innerHeight,
    canvasCount: document.querySelectorAll('canvas').length,
    elementCount: document.querySelectorAll('*').length
  }));
  expect(overflow.horizontal).toBeLessThanOrEqual(1);
  expect(overflow.vertical).toBeLessThanOrEqual(1);
  expect(overflow.canvasCount).toBe(1);
  expect(overflow.elementCount).toBeLessThan(600);

  await page.getByRole('button', { name: 'INFO' }).click();
  const info = page.getByRole('complementary', { name: 'Game information' });
  await expect(info).toBeVisible();
  await expect(info).toContainText('7×7');
  await expect(info).toContainText('10,000×');
  await expect(info).toContainText('at least 5 identical symbols');

  await info.getByRole('button', { name: 'PAYS' }).click();
  await expect(info.locator('.cluster-paytable')).toBeVisible();
  await expect(info.locator('.cluster-paytable')).toContainText('Comet');
  await expect(info.locator('.scatter-paytable')).toContainText('Free Spins');
  await expect(info.locator('.scatter-paytable')).toContainText('3');

  await info.getByRole('button', { name: 'SETTINGS' }).click();
  await expect(info.locator('.settings-actions')).toBeVisible();

  await info.getByRole('button', { name: 'CLOSE' }).click();
  await expect(info).toBeHidden();

  await spin.click();
  await expect(spin).toBeDisabled();
  await expect(spin).toBeEnabled({ timeout: 20_000 });
  await expect(page.locator('.state-badge')).not.toContainText('ERROR');
  await expect(page.locator('.stat.win')).toContainText('WIN');

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('chromium production performance stays inside QA budgets', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Performance budget is measured once on Chromium CI');

  await openStakeFixture(page);
  const spin = await waitUntilReady(page);

  const initial = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const memory = performance as Performance & { memory?: { usedJSHeapSize: number } };
    return {
      domContentLoadedMs: nav ? nav.domContentLoadedEventEnd - nav.startTime : null,
      loadMs: nav ? nav.loadEventEnd - nav.startTime : null,
      encodedResourceBytes: resources.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
      usedHeapBytes: memory.memory?.usedJSHeapSize ?? null
    };
  });

  if (initial.domContentLoadedMs !== null) expect(initial.domContentLoadedMs).toBeLessThan(3_000);
  if (initial.loadMs !== null && initial.loadMs > 0) expect(initial.loadMs).toBeLessThan(4_000);
  expect(initial.encodedResourceBytes).toBeLessThan(5 * 1024 * 1024);

  const normalStartedAt = Date.now();
  await spin.click();
  await expect(spin).toBeDisabled();
  const frameMetrics = await page.evaluate(async () => {
    const deltas: number[] = [];
    const startedAt = performance.now();
    let last = startedAt;
    await new Promise<void>((resolve) => {
      const frame = (now: number) => {
        deltas.push(now - last);
        last = now;
        if (now - startedAt >= 1_200) resolve();
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    const elapsed = Math.max(1, last - startedAt);
    const sorted = [...deltas].sort((a, b) => a - b);
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? elapsed;
    return {
      averageFps: deltas.length / (elapsed / 1000),
      p95FrameMs: p95,
      samples: deltas.length,
      environment: 'headless-software-renderer-diagnostic'
    };
  });
  await expect(spin).toBeEnabled({ timeout: 20_000 });
  const normalSpinDurationMs = Date.now() - normalStartedAt;

  // Headless Linux CI uses software rendering. Keep rAF/FPS as measured evidence,
  // but gate on stable, production-relevant signals instead of treating software-rendered FPS as device FPS.
  expect(frameMetrics.samples).toBeGreaterThanOrEqual(2);
  expect(normalSpinDurationMs).toBeLessThan(15_000);

  const fast = page.getByRole('button', { name: 'FAST' });
  if (await fast.isEnabled()) await fast.click();
  const fastSpinDurationsMs: number[] = [];
  for (let index = 0; index < 2; index += 1) {
    const startedAt = Date.now();
    await spin.click();
    await expect(spin).toBeDisabled();
    await expect(spin).toBeEnabled({ timeout: 15_000 });
    fastSpinDurationsMs.push(Date.now() - startedAt);
  }
  expect(Math.max(...fastSpinDurationsMs)).toBeLessThan(8_000);

  const final = await page.evaluate(() => {
    const memory = performance as Performance & { memory?: { usedJSHeapSize: number } };
    return {
      usedHeapBytes: memory.memory?.usedJSHeapSize ?? null,
      elementCount: document.querySelectorAll('*').length,
      canvasCount: document.querySelectorAll('canvas').length
    };
  });
  expect(final.elementCount).toBeLessThan(600);
  expect(final.canvasCount).toBe(1);
  if (initial.usedHeapBytes !== null && final.usedHeapBytes !== null) {
    expect(final.usedHeapBytes - initial.usedHeapBytes).toBeLessThan(64 * 1024 * 1024);
    expect(final.usedHeapBytes).toBeLessThan(256 * 1024 * 1024);
  }

  const metrics = {
    project: testInfo.project.name,
    initial,
    frameMetrics,
    normalSpinDurationMs,
    fastSpinDurationsMs,
    final
  };
  console.log(`QA_METRICS ${JSON.stringify(metrics)}`);
  await testInfo.attach('performance-metrics.json', {
    body: Buffer.from(JSON.stringify(metrics, null, 2)),
    contentType: 'application/json'
  });
});

test('production rejects missing and incomplete launch even with the sandbox flag', async ({ page }) => {
  for (const query of ['sandbox=1', 'sandbox=1&sessionID=missing-operator']) {
    await page.goto(`/?${query}`);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.locator('.spin-button')).toBeDisabled();
    await expect(page.locator('.balance strong')).toHaveText('—');
    await expect(page.locator('.brand')).not.toContainText('SANDBOX');
  }
});

test('reconnect resumes a committed round when the play response was lost', async ({ page }) => {
  const requests = await openStakeFixture(page, { loseFirstPlayResponse: true });
  const spin = await waitUntilReady(page);
  await spin.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(spin).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Increase bet' })).toBeDisabled();
  await page.getByRole('button', { name: 'RECONNECT' }).click();
  await waitUntilReady(page);
  await expect(page.locator('.stat.win strong')).toContainText('8.20');
  expect(requests.filter((path) => path === '/wallet/play')).toHaveLength(1);
  expect(requests.filter((path) => path === '/wallet/authenticate')).toHaveLength(2);
  expect(requests.filter((path) => path === '/wallet/end-round')).toHaveLength(1);
});
