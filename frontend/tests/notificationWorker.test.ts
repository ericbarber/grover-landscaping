import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test, expect, vi } from 'vitest';

const workerSource = readFileSync(
  new URL('../public/sw.js', import.meta.url),
  'utf8',
);

function worker() {
  const handlers = new Map<string, (event: unknown) => void>();
  const state = new Map<string, Response>();
  const showNotification = vi.fn(async () => {});
  const setAppBadge = vi.fn(async () => {});
  const clearAppBadge = vi.fn(async () => {});
  const openWindow = vi.fn(async () => {});
  runInNewContext(workerSource, {
    Response,
    URL,
    caches: {
      open: async () => ({
        match: async (k: string) => state.get(k)?.clone(),
        put: async (k: string, v: Response) => state.set(k, v),
      }),
    },
    self: {
      addEventListener: (key: string, handle: (e: unknown) => void) =>
        handlers.set(key, handle),
      location: { origin: 'https://review.example.test' },
      registration: { showNotification },
      navigator: { setAppBadge, clearAppBadge },
      clients: { matchAll: async () => [], openWindow },
    },
  });
  const dispatch = async (type: string, event: object) => {
    const promises: Promise<unknown>[] = [];
    handlers.get(type)!({
      ...event,
      waitUntil: (p: Promise<unknown>) => promises.push(p),
    });
    await Promise.all(promises);
  };
  return { dispatch, showNotification, setAppBadge, clearAppBadge, openWindow };
}

test('visible push updates the badge without exposing property content or regressing a newer read', async () => {
  const sw = worker();
  const event = '785b1882-24a6-4781-ad1d-858ee50ceeeb';
  const data = {
    json: () => ({ event, unread: 3, as_of: 10, property: 'private address' }),
  };
  await sw.dispatch('push', { data });
  expect(sw.showNotification).toHaveBeenCalledWith(
    'Grover visit update',
    expect.objectContaining({ data: { id: event } }),
  );
  expect(JSON.stringify(sw.showNotification.mock.calls)).not.toContain(
    'private address',
  );
  expect(sw.setAppBadge).toHaveBeenCalledWith(3);
  await sw.dispatch('message', {
    data: { type: 'INBOX_BADGE', count: 0, asOf: 11 },
  });
  await sw.dispatch('push', { data });
  expect(sw.clearAppBadge).toHaveBeenCalledTimes(1);
  expect(sw.setAppBadge).toHaveBeenCalledTimes(1);
  expect(sw.showNotification).toHaveBeenCalledTimes(2);
});

test('generic pushes remain visible and a click can only open the local inbox or a visit', async () => {
  const sw = worker();
  await sw.dispatch('push', {});
  expect(sw.showNotification).toHaveBeenCalledTimes(1);
  const click = (id: string) =>
    sw.dispatch('notificationclick', {
      notification: { data: { id }, close: vi.fn() },
    });
  await click('https://example.org');
  expect(sw.openWindow).toHaveBeenCalledWith(
    'https://review.example.test/app?notification=inbox',
  );
  const id = '785b1882-24a6-4781-ad1d-858ee50ceeeb';
  await click(id);
  expect(sw.openWindow).toHaveBeenCalledWith(
    'https://review.example.test/app?notification=' + id,
  );
});
