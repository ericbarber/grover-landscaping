import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const ownerReviewer = process.env.GROVER_INBOX_OWNER ?? 'property-owner';

test.skip(
  process.env.GROVER_DISPOSABLE_INBOX !== '1',
  'Requires a separate seeded review database with push sending disabled.',
);

test('authorized completion is readable, persistent, and isolated across accounts', async ({
  page,
  request,
  baseURL,
}) => {
  const owner = { 'x-yardfolio-local-reviewer': ownerReviewer };
  const unrelated = { 'x-yardfolio-local-reviewer': 'organization-owner' };
  const url = baseURL + '/me/notifications';
  const initial = await (await request.get(url, { headers: owner })).json();
  const record = initial.items.find(
    (item: { category: string }) => item.category === 'completion',
  );
  expect(record).toBeTruthy();
  const setRead = (read: boolean) =>
    request.put(url + '/' + record.id, { headers: owner, data: { read } });
  await request.put(url + '/all', { headers: owner, data: { read: true } });
  await setRead(false);
  try {
    await page.goto('/app');
    await page
      .getByRole('combobox', { name: 'Local reviewer account' })
      .selectOption(ownerReviewer);
    const bell = page
      .getByRole('button', { name: /Notifications, .* unread/ })
      .filter({ visible: true });
    await bell.click();
    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByText('Yard service completed').first(),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Unread', exact: true }).click();
    await dialog
      .getByRole('button', { name: /Yard service completed/ })
      .first()
      .click();
    await expect(dialog.getByText('Visit status · completed')).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await (await request.get(url, { headers: owner })).json()
          ).items.find((r: { id: string }) => r.id === record.id).is_read,
      )
      .toBe(true);
    await dialog.getByRole('button', { name: 'Back to notifications' }).click();
    await expect(dialog.getByText('You’re all caught up.')).toBeVisible();
    await dialog.getByRole('button', { name: 'All notifications' }).click();
    await dialog
      .getByRole('button', { name: 'Mark unread', exact: true })
      .first()
      .click();
    await expect(
      dialog.getByRole('button', { name: 'Mark all as read' }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Mark all as read' }).click();
    await expect(dialog.getByText('0 unread', { exact: true })).toBeVisible();
    expect(
      (
        await request.get(url + '/' + record.id, { headers: unrelated })
      ).status(),
    ).toBe(404);
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  } finally {
    for (const row of initial.items)
      await request.put(url + '/' + row.id, {
        headers: owner,
        data: { read: row.is_read },
      });
  }
});

test('shared mobile header reflows across profiles and the completion inbox is reachable', async ({
  page,
}) => {
  const evidence = process.env.GROVER_SCREENSHOT_DIR;
  if (evidence) await mkdir(evidence, { recursive: true });
  await page.goto('/app');
  const profiles = page.getByRole('combobox', {
    name: 'Local reviewer account',
  });
  await expect(profiles).toBeVisible();
  const roles = await profiles
    .locator('option')
    .evaluateAll((nodes) => nodes.map((n) => (n as HTMLOptionElement).value));
  expect(roles.length).toBeGreaterThan(1);
  for (const role of roles) {
    if ((await profiles.inputValue()) !== role) {
      await Promise.all([
        page.waitForEvent('load'),
        profiles.selectOption(role),
      ]);
    }
    await expect(profiles).toHaveValue(role);
    const bell = page
      .getByRole('button', { name: /Notifications, .* unread/ })
      .filter({ visible: true });
    await expect(bell).toBeVisible();
    await page.setViewportSize({ width: 320, height: 700 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(321);
    if (role === 'organization-owner' && evidence) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({
        path: path.join(evidence, 'organization-header-390.png'),
      });
    }
  }
  await profiles.selectOption(ownerReviewer);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole('button', { name: /Notifications, .* unread/ })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByText('Yard service completed').first(),
  ).toBeVisible();
  if (evidence)
    await page.screenshot({
      path: path.join(evidence, 'owner-notifications-390.png'),
    });
  await dialog.getByText('Notification settings', { exact: true }).click();
  await expect(
    dialog.getByLabel('Completed visits', { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  expect(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
});

test.describe('controlled network responses', () => {
  test.use({ serviceWorkers: 'block' });
  test('foreground announcements dismiss independently and the inbox recovers after disconnect', async ({
    page,
  }) => {
    await page.goto('/app');
    await page
      .getByRole('combobox', { name: 'Local reviewer account' })
      .selectOption(ownerReviewer);
    const bell = page
      .getByRole('button', { name: /Notifications, .* unread/ })
      .filter({ visible: true });
    const initial = await (
      await page.request.get('/me/notifications', {
        headers: { 'x-yardfolio-local-reviewer': ownerReviewer },
      })
    ).json();
    await expect(bell).toHaveAccessibleName(
      `Notifications, ${initial.unread} unread`,
    );
    let offline = false;
    await page.route('**/me/notifications', async (route) => {
      if (offline) {
        await route.abort();
        return;
      }
      const original = await route.fetch();
      const data = await original.json();
      const extra = {
        ...data.items[0],
        id: '56745674-0000-4000-8000-000000000001',
      };
      await route.fulfill({
        json: {
          ...data,
          items: [extra, ...data.items],
          unread_items: [extra, ...data.unread_items],
          unread: data.unread + 1,
        },
      });
    });
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    const banner = page.getByRole('complementary', { name: 'New activity' });
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Dismiss' }).click();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(bell).toHaveAccessibleName(
      `Notifications, ${initial.unread + 1} unread`,
    );
    await expect(banner).not.toBeVisible();
    offline = true;
    await bell.click();
    await expect(
      page.getByText('Notifications are unavailable.'),
    ).toBeVisible();
    offline = false;
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect(
      page
        .getByRole('dialog')
        .getByText(`${initial.unread + 1} unread`, { exact: true }),
    ).toBeVisible();
  });
});

test('read state reconciles in an independently signed-in client on resume', async ({
  browser,
  baseURL,
  request,
}) => {
  const owner = { 'x-yardfolio-local-reviewer': ownerReviewer };
  const url = baseURL + '/me/notifications';
  const initial = await (await request.get(url, { headers: owner })).json();
  const item = initial.items[0];
  const ctx = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await ctx.newPage();
    await page.goto('/app');
    await page
      .getByRole('combobox', { name: 'Local reviewer account' })
      .selectOption(ownerReviewer);
    const bell = page
      .getByRole('button', { name: /Notifications, .* unread/ })
      .filter({ visible: true });
    await expect(bell).toHaveAccessibleName(
      `Notifications, ${initial.unread} unread`,
    );
    await request.put(url + '/' + item.id, {
      headers: owner,
      data: { read: !item.is_read },
    });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(bell).toHaveAccessibleName(
      `Notifications, ${initial.unread + (item.is_read ? 1 : -1)} unread`,
    );
  } finally {
    await request.put(url + '/' + item.id, {
      headers: owner,
      data: { read: item.is_read },
    });
    await ctx.close();
  }
});

test('device preferences persist and revoked or unrelated visits reveal no details', async ({
  page,
  request,
  baseURL,
}) => {
  const owner = { 'x-yardfolio-local-reviewer': ownerReviewer };
  const endpoint = baseURL + '/me/notifications';
  const data = await (await request.get(endpoint, { headers: owner })).json();
  await page.goto('/app');
  const roles = page.getByRole('combobox', { name: 'Local reviewer account' });
  await roles.selectOption(ownerReviewer);
  await expect(roles).toHaveValue(ownerReviewer);
  await page.goto('/app?notification=' + data.items[0].id);
  await expect(page.getByText('Visit status · completed')).toBeVisible();
  await page.getByRole('button', { name: 'Back to notifications' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Notification settings', { exact: true }).click();
  try {
    const choice = dialog.getByLabel('Completed visits', { exact: true });
    await choice.click();
    await expect
      .poll(
        async () =>
          (await (await request.get(endpoint, { headers: owner })).json())
            .preferences.completion,
      )
      .toBe(!data.preferences.completion);
    const forbidden = await request.put(endpoint + '/preferences', {
      headers: owner,
      data: { ...data.preferences, zone: 'NoSuch/Timezone' },
    });
    expect(forbidden.status()).toBe(400);
  } finally {
    await request.put(endpoint + '/preferences', {
      headers: owner,
      data: data.preferences,
    });
    await request.put(endpoint + '/' + data.items[0].id, {
      headers: owner,
      data: { read: data.items[0].is_read },
    });
  }
  await dialog.getByRole('button', { name: 'Close' }).click();
  await roles.selectOption('organization-owner');
  await expect(roles).toHaveValue('organization-owner');
  await page.goto('/app?notification=' + data.items[0].id);
  await expect(
    page.getByText('This visit is unavailable or you no longer have access.'),
  ).toBeVisible();
  await expect(
    page.getByRole('dialog').getByText(data.items[0].property, { exact: true }),
  ).toHaveCount(0);
});
