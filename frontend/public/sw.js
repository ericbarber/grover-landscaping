const CACHE_NAME = 'yardfolio-field-shell-v3';
const SHELL_ASSETS = ['/', '/manifest.webmanifest', '/app-icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS)),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names
          .filter((name) => name.includes('-field-shell-') && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      ))
      .then(() => self.clients.claim()),
  );
});

// Serialize badge writes so an older delivery cannot restore an already-read count.
let badgeQueue = Promise.resolve();
function reconcileBadge(count, asOf) {
  if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(asOf) || !self.navigator.setAppBadge) return Promise.resolve();
  badgeQueue = badgeQueue.catch(() => {}).then(async () => {
    const cache = await caches.open('grover-badge-state');
    const key = '/__grover_badge_clock';
    const previous = await cache.match(key);
    if (previous && Number(await previous.text()) > asOf) return;
    if (count) await self.navigator.setAppBadge(count);
    else await self.navigator.clearAppBadge();
    await cache.put(key,new Response(String(asOf)));
  });
  return badgeQueue.catch(() => {});
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'INBOX_BADGE') event.waitUntil(reconcileBadge(event.data.count,event.data.asOf));
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // A cached Response also retains its original URL. Never save a deep link
    // or let a direct API navigation replace the offline application shell.
    if (!/^\/(?:$|app(?:\/|$)|for-|providers\/start|diagnostics|auth\/callback|organization-invitations\/|report-view\/|bid-review\/)/.test(url.pathname)) return;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && !response.redirected && !url.search
            && (url.pathname === '/' || url.pathname === '/app')
            && response.headers.get('content-type')?.startsWith('text/html')) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(async () => (
          await caches.match('/')
          ?? Response.error()
        )),
    );
    return;
  }

  if (!['script', 'style', 'image', 'font', 'manifest'].includes(request.destination)) return;
  if (url.search || !/^\/(?:assets\/|brand\/|app-icon[.-]|manifest\.webmanifest$)/.test(url.pathname)) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok && !response.redirected) {
        const copy = response.clone();
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    } catch {
      return await caches.match(request) ?? Response.error();
    }
  })());
});

self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json(); } catch { /* Older subscriptions use a generic update. */ }
  const id = typeof payload?.event === 'string' && /^[0-9a-f-]{36}$/i.test(payload.event) ? payload.event : 'inbox';
  const notification = self.registration.showNotification('Grover visit update', {
    body: 'Open Grover to see your visit update.',
    icon: '/app-icon-192.png',
    tag: 'grover-' + id,
    data: { id },
  });
  const badge = reconcileBadge(payload?.unread,payload?.as_of);
  const refresh = self.clients.matchAll({type:'window'}).then(clients =>
    clients.forEach(client=>client.postMessage({type:'GROVER_ACTIVITY'})));
  event.waitUntil(Promise.all([notification, badge, refresh]));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const id = event.notification.data?.id;
  const target = typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? id : 'inbox';
  const url = new URL('/app?notification='+target,self.location.origin);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window'});
    const app = windows.find(client=>new URL(client.url).pathname==='/app');
    if (app) {
      const opened = await app.navigate(url.href).catch(()=>null);
      if (opened) { await opened.focus(); return; }
    }
    await self.clients.openWindow(url.href);
  })());
});
