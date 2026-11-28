import type { Page } from '@playwright/test';
import { createMockRgsTransport } from '../src/lib/mockRgs';

export async function openStakeFixture(page: Page, options: { loseFirstPlayResponse?: boolean } = {}) {
  const transport = createMockRgsTransport();
  const baseUrl = new URL('/qa-rgs', 'http://127.0.0.1:4173');
  const requests: string[] = [];

  await page.route('**/qa-rgs/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(baseUrl.pathname.length);
    requests.push(path);
    const response = await transport(request.url(), {
      method: request.method(),
      body: request.postData() ?? undefined
    });
    if (path === '/wallet/play' && options.loseFirstPlayResponse) {
      options.loseFirstPlayResponse = false;
      await route.abort('failed');
      return;
    }
    await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() });
  });

  const query = new URLSearchParams({ sessionID: 'browser-qa-session', rgs_url: baseUrl.href });
  await page.goto(`/?${query}`);
  return requests;
}
