import { expect, test } from '@playwright/test';

test('production worker controls the app and restores the shell offline', async ({
  context,
  page,
}) => {
  await page.goto('/for-yard-owners');
  await expect(page.getByRole('heading', {
    name: 'Know what happened—without chasing an update.',
  })).toBeVisible();

  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return Boolean(registration.active && navigator.serviceWorker.controller);
  })).toBe(true);

  // The initial document loads before registration. Revisit once under worker
  // control so the hashed production assets are available for offline recovery.
  await page.reload();
  await expect(page.getByRole('heading', {
    name: 'Know what happened—without chasing an update.',
  })).toBeVisible();

  await expect.poll(() => page.evaluate(async () => {
    const cacheNames = await caches.keys();
    const shellCacheName = cacheNames.find((name) => name.includes('-field-shell-'));
    if (!shellCacheName) return false;

    const requests = await (await caches.open(shellCacheName)).keys();
    const paths = requests.map((request) => new URL(request.url).pathname);
    return paths.includes('/')
      && paths.includes('/manifest.webmanifest')
      && paths.some((path) => path.startsWith('/assets/') && path.endsWith('.js'));
  })).toBe(true);

  await page.goto('/report-view/private-report-value');
  await expect(page.getByRole('heading', { name: 'Unable to open this completion report' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remind me in a week' })).toHaveCount(0);
  const storedUrls = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const key of await cache.keys()) {
        urls.push(key.url, (await cache.match(key))!.url);
      }
    }
    return urls;
  });
  expect(storedUrls.join(' ')).not.toContain('private-report-value');

  await context.setOffline(true);
  await page.goto('/for-yard-owners', { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', {
    name: 'Know what happened—without chasing an update.',
  })).toBeVisible();
  await expect(page.getByTestId('marketing-hero')
    .getByRole('link', { name: 'Create my private yard' })).toBeVisible();
});
