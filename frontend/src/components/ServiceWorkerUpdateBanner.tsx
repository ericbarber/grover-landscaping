import { useEffect, useState } from 'react';
import { FIELD_APP_DISPLAY_NAME } from '../appIdentity';

export function ServiceWorkerUpdateBanner() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    const handleUpdate = (event: Event) => {
      setRegistration((event as CustomEvent<ServiceWorkerRegistration>).detail);
    };
    window.addEventListener('yardfolio-service-worker-update', handleUpdate);
    return () => window.removeEventListener('yardfolio-service-worker-update', handleUpdate);
  }, []);

  function applyUpdate() {
    const worker = registration?.waiting;
    if (!worker) return;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    });
    worker.postMessage({ type: 'SKIP_WAITING' });
  }

  if (!registration) return null;

  return (
    <aside className="bg-forest px-4 py-3 text-sm text-paper">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-bold">A {FIELD_APP_DISPLAY_NAME} update is ready</p>
          <p className="mt-1 text-sand">
            Finish any unsaved work, then reload into the latest version.
          </p>
        </div>
        <button
          className="min-h-11 rounded-lg border border-white/70 bg-white/10 px-4 font-bold"
          onClick={applyUpdate}
          type="button"
        >
          Update and reload
        </button>
      </div>
    </aside>
  );
}
