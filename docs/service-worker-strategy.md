# Production Service Worker Strategy

Grover Field automatically registers `/sw.js` in production builds. Local
Vite development skips automatic registration. Explicit phone enrollment
can also register the worker on a supported secure origin.

The worker uses a versioned shell cache with these boundaries:

- App and marketing navigations try the network first and fall back to the
  cached application shell. Only successful, unredirected HTML from `/` or
  `/app` without a query can refresh that shell.
- Public assets under `/assets/` and `/brand/`, app icons and the manifest use the network first
  with a cached fallback, preventing installed clients from repeatedly loading a
  stale application chunk while they are online.
- API requests, mutations, and cross-origin requests are never intercepted or
  cached.
- The worker excludes deep links from cache writes. A cached response can
  retain its original URL even when the cache key is simply `/`.
- Activation removes older application shell cache versions.
- An installed update waits until the application announces it and the user
  chooses **Update and reload**. The active page reloads only after the new worker
  takes control.

The service worker handles shell recovery and repeat loading. The field
workspace maintains separate IndexedDB queues for visit changes and photos.
It checks current capabilities before replaying queued work on reconnect.
Browser tabs use the window badge API where available. Installed apps send
counts to the worker so a delayed push cannot overwrite a newer read count.

If a route render fails, **Reload application** removes only application shell
caches before reloading. IndexedDB mutation and photo queues are not cleared.

When shell behavior changes incompatibly, increment `CACHE_NAME` in
`frontend/public/sw.js`. Validate with:

```bash
node --check frontend/public/sw.js
npm --prefix frontend run typecheck:e2e
npm --prefix frontend run test:e2e:production-pwa
```

The production check builds the site, starts a dedicated preview, waits for
worker control and inspects both cached request and response URLs after a
report visit. It then checks the owner landing page without a network.
