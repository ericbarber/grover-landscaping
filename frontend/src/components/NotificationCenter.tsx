import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { authenticatedFetch } from '../api/authenticatedFetch';
import { API_BASE_URL } from '../api/baseUrl';
import { PhoneAlerts } from './CompletedVisitAlerts';
import { inHomeScreenApp } from './HomeScreenGuide';

type Category = 'completion' | 'assignment' | 'schedule';
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Item = {
  id: string;
  property: string;
  occurred_at: string;
  category: Category;
  is_read: boolean;
};
type Preferences = Record<Category, boolean> & {
  quiet_start: string | null;
  quiet_end: string | null;
  zone: string | null;
};
type Inbox = {
  as_of: number;
  snapshot: string;
  items: Item[];
  unread_items: Item[];
  unread: number;
  preferences: Preferences;
};
type Visit = {
  property: string;
  job_id: string;
  status: string;
  scheduled: string | null;
};
const title = {
  completion: 'Yard service completed',
  assignment: 'New visit assignment',
  schedule: 'Visit rescheduled',
};
const labels = {
  completion: 'Completed visits',
  assignment: 'Assigned visits',
  schedule: 'Schedule changes',
};
const BellContext = createContext<{
  count: number | null;
  open: () => void;
} | null>(null);
const endpoint = API_BASE_URL + '/me/notifications';
const actionClass =
  'min-h-11 rounded-xl px-3 font-bold text-emerald-800 hover:bg-emerald-50 focus-visible:outline';
function locationTarget() {
  const value = new URLSearchParams(location.search).get('notification');
  return value === 'inbox' || (value && uuidPattern.test(value)) ? value : '';
}
function applicationBadge(count: number, asOf: number) {
  const worker = navigator.serviceWorker?.controller;
  // A tab can expose the badge API without a working worker badge service.
  if (worker && inHomeScreenApp()) {
    worker.postMessage({ type: 'INBOX_BADGE', count, asOf });
    return;
  }
  if (!navigator.setAppBadge || !navigator.clearAppBadge) return;
  void (count ? navigator.setAppBadge(count) : navigator.clearAppBadge()).catch(
    () => {},
  );
}

export function NotificationBell() {
  const inbox = useContext(BellContext);
  if (!inbox) return null;
  return (
    <button
      type="button"
      aria-label={
        inbox.count === null
          ? 'Notifications'
          : `Notifications, ${inbox.count} unread`
      }
      onClick={inbox.open}
      className="relative grid size-11 shrink-0 place-items-center rounded-full border border-current focus-visible:outline"
    >
      <svg
        aria-hidden="true"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 20a2 2 0 0 0 4 0" />
      </svg>
      {inbox.count !== null && inbox.count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 rounded-full bg-red-700 px-1.5 text-xs font-bold text-white"
        >
          {inbox.count > 99 ? '99+' : inbox.count}
        </span>
      )}
    </button>
  );
}

export function NotificationProvider({
  children,
  actor,
}: {
  children: ReactNode;
  actor: string;
}) {
  const [data, setData] = useState<Inbox | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState(locationTarget);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [banner, setBanner] = useState<Item | null>(null);
  const [visit, setVisit] = useState<Visit | null>(null);
  const [visitError, setVisitError] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = useRef(target);
  selected.current = target;
  const request = useRef<AbortController>();
  const previous = useRef<Set<string>>();
  const mounted = useRef(true);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await authenticatedFetch(endpoint, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const next: Inbox = await response.json();
      if (controller.signal.aborted) return;
      const seen = previous.current;
      const arrival =
        seen && next.items.find((i) => !i.is_read && !seen.has(i.id));
      if (arrival && !document.hidden) setBanner(arrival);
      if (!arrival)
        setBanner((current) =>
          current && next.items.some((i) => i.id === current.id && !i.is_read)
            ? current
            : null,
        );
      previous.current = new Set(next.items.map((i) => i.id));
      setData(next);
      setFailed(false);
      applicationBadge(next.unread, next.as_of);
      const id = selected.current;
      if (id && id !== 'inbox') {
        const detail = await authenticatedFetch(endpoint + '/' + id, {
          signal: controller.signal,
        });
        const current: Visit | null = detail.ok ? await detail.json() : null;
        if (!controller.signal.aborted && selected.current === id) {
          setVisit(current);
          setVisitError(!current);
        }
      }
    } catch {
      if (!controller.signal.aborted) {
        setFailed(true);
        setData(null);
        setBanner(null);
        setVisit(null);
      }
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    if (!actor) return;
    void refresh();
    const update = () => {
      if (!document.hidden) void refresh();
    };
    const timer = window.setInterval(update, 15000);
    const pushed = (e: MessageEvent) => {
      if (e.data?.type === 'GROVER_ACTIVITY') update();
    };
    navigator.serviceWorker?.addEventListener('message', pushed);
    window.addEventListener('online', update);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      mounted.current = false;
      request.current?.abort();
      clearInterval(timer);
      navigator.serviceWorker?.removeEventListener('message', pushed);
      window.removeEventListener('online', update);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [actor, refresh]);
  const navigate = (next: string) => {
    const url = new URL(location.href);
    if (next) url.searchParams.set('notification', next);
    else url.searchParams.delete('notification');
    history.replaceState(history.state, '', url);
    setVisit(null);
    setVisitError(false);
    setMessage('');
    setTarget(next);
    if (next) void refresh();
  };
  useEffect(() => {
    const sync = () => {
      setVisit(null);
      setTarget(locationTarget());
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  useEffect(() => {
    if (target && !dialog.current?.open) dialog.current?.showModal();
    if (!target && dialog.current?.open) dialog.current.close();
  }, [target]);
  useEffect(() => {
    if (!target || target === 'inbox') return;
    const controller = new AbortController();
    async function load() {
      try {
        const options = { signal: controller.signal };
        const response = await authenticatedFetch(
          endpoint + '/' + target,
          options,
        );
        if (!response.ok) throw new Error();
        const detail: Visit = await response.json();
        if (controller.signal.aborted) return;
        setVisit(detail);
        setVisitError(false);
        const saved = await authenticatedFetch(endpoint + '/' + target, {
          ...options,
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ read: true }),
        });
        if (!saved.ok)
          setMessage('Could not save read status. Try again in Notifications.');
        if (!controller.signal.aborted) void refresh();
      } catch {
        if (!controller.signal.aborted) {
          setVisit(null);
          setVisitError(true);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [target, refresh]);
  async function save(path: string, body: unknown) {
    setBusy(true);
    setMessage('');
    try {
      const result = await authenticatedFetch(endpoint + '/' + path, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!result.ok) throw new Error();
      if (mounted.current) await refresh();
    } catch {
      if (mounted.current)
        setMessage('Your change could not be saved. Please try again.');
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  const items = (onlyUnread ? data?.unread_items : data?.items) ?? [];
  return (
    <BellContext.Provider
      value={{ count: data?.unread ?? null, open: () => navigate('inbox') }}
    >
      {children}
      {banner && !target && (
        <aside
          aria-label="New activity"
          className="fixed inset-x-3 top-[calc(4.5rem+env(safe-area-inset-top))] z-40 mx-auto sm:left-auto sm:right-4 flex max-w-md items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-paper p-3 text-forest shadow-lg"
        >
          <button
            className={actionClass}
            onClick={() => {
              navigate(banner.id);
              setBanner(null);
            }}
          >
            {title[banner.category]} · View visit
          </button>
          <button className={actionClass} onClick={() => setBanner(null)}>
            Dismiss
          </button>
        </aside>
      )}
      <span role="status" className="sr-only">
        {banner && !target ? title[banner.category] : ''}
      </span>
      <dialog
        aria-labelledby="notification-title"
        ref={dialog}
        onCancel={() => navigate('')}
        className="notification-dialog"
      >
        <header className="flex items-center justify-between gap-2 border-b border-emerald-100">
          <h2 id="notification-title" className="text-2xl font-bold">
            {target === 'inbox' ? 'Notifications' : 'Visit details'}
          </h2>
          <button className={actionClass} onClick={() => navigate('')}>
            Close
          </button>
        </header>
        {target === 'inbox' ? (
          <>
            <p className="my-3" role="status">
              {failed
                ? 'Notifications are unavailable.'
                : data
                  ? `${data.unread} unread`
                  : 'Loading notifications…'}
            </p>
            {failed && (
              <button className={actionClass} onClick={() => void refresh()}>
                Retry
              </button>
            )}
            {data && (
              <>
                <div className="flex flex-wrap gap-2">
                  {[false, true].map((filter) => (
                    <button
                      key={String(filter)}
                      aria-pressed={onlyUnread === filter}
                      className={'inbox-filter ' + actionClass}
                      onClick={() => setOnlyUnread(filter)}
                    >
                      {filter ? 'Unread' : 'All notifications'}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <h3 className="my-4 font-bold">Recent activity</h3>
                  {data.unread > 0 && (
                    <button
                      disabled={busy}
                      className={actionClass}
                      onClick={() =>
                        void save('all', {
                          read: true,
                          snapshot: data.snapshot,
                        })
                      }
                    >
                      Mark all as read
                    </button>
                  )}
                </div>
                {!items.length && (
                  <p className="rounded-xl bg-emerald-50 p-4">
                    {onlyUnread && !data.unread
                      ? 'You’re all caught up.'
                      : 'No recent notifications to show.'}
                  </p>
                )}
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className={
                        'rounded-xl border border-emerald-100 p-3 ' +
                        (item.is_read ? 'bg-white' : 'bg-emerald-50')
                      }
                    >
                      <button
                        className="block w-full text-left"
                        onClick={() => navigate(item.id)}
                      >
                        <span className="block font-bold">
                          {title[item.category]}
                        </span>
                        <span className="block">
                          {item.category === 'completion'
                            ? 'Service completed at '
                            : 'Scheduled work at '}
                          {item.property}.
                        </span>
                        <time className="text-sm" dateTime={item.occurred_at}>
                          {new Date(item.occurred_at).toLocaleString(
                            undefined,
                            { dateStyle: 'medium', timeStyle: 'short' },
                          )}
                        </time>
                      </button>
                      <div className="flex items-center justify-between text-sm">
                        <span>{item.is_read ? 'Read' : 'Unread'}</span>
                        <button
                          disabled={busy}
                          className={actionClass}
                          onClick={() =>
                            void save(item.id, { read: !item.is_read })
                          }
                        >
                          {item.is_read ? 'Mark unread' : 'Mark read'}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                {items.length === 100 && (
                  <p className="my-2 text-sm">
                    Showing the latest 100 notifications.
                  </p>
                )}
                <details className="mt-5 border-t pt-3">
                  <summary className="min-h-11 cursor-pointer font-bold">
                    Notification settings
                  </summary>
                  <p>
                    Choose which visit updates reach your phone. All activity
                    stays in your inbox.
                  </p>
                  {(['completion', 'assignment', 'schedule'] as const).map(
                    (category) => (
                      <label
                        key={category}
                        className="flex min-h-11 items-center gap-2"
                      >
                        <input
                          type="checkbox"
                          disabled={busy}
                          checked={data.preferences[category]}
                          onChange={(e) =>
                            void save('preferences', {
                              ...data.preferences,
                              [category]: e.target.checked,
                            })
                          }
                        />
                        {labels[category]}
                      </label>
                    ),
                  )}
                  <form
                    key={
                      String(data.preferences.quiet_start) +
                      String(data.preferences.quiet_end)
                    }
                    onSubmit={(e) => {
                      e.preventDefault();
                      const fields = new FormData(e.currentTarget);
                      void save('preferences', {
                        ...data.preferences,
                        quiet_start: fields.get('start') || null,
                        quiet_end: fields.get('end') || null,
                        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                      });
                    }}
                  >
                    <fieldset className="my-3">
                      <legend className="font-bold">Quiet hours</legend>
                      <p className="text-sm">
                        Delay phone alerts during these hours. Clear both times
                        to allow alerts anytime.
                      </p>
                      <div className="flex flex-wrap gap-3">
                        {(['start', 'end'] as const).map((key) => (
                          <label key={key} className="flex flex-col capitalize">
                            {key}
                            <input
                              name={key}
                              type="time"
                              className="min-h-11"
                              defaultValue={
                                data.preferences[
                                  key === 'start' ? 'quiet_start' : 'quiet_end'
                                ] || ''
                              }
                            />
                          </label>
                        ))}
                      </div>
                      <button className={actionClass} disabled={busy}>
                        Save quiet hours
                      </button>
                    </fieldset>
                  </form>
                  <PhoneAlerts />
                </details>
              </>
            )}
          </>
        ) : (
          <>
            <button className={actionClass} onClick={() => navigate('inbox')}>
              Back to notifications
            </button>
            {visit && !failed ? (
              <section>
                <h3 className="text-xl font-bold">{visit.property}</h3>
                <p>Visit status · {visit.status.replace(/_/g, ' ')}</p>
                {visit.scheduled && <p>Scheduled for {visit.scheduled}</p>}
              </section>
            ) : (
              <p role="status">
                {visitError || failed
                  ? 'This visit is unavailable or you no longer have access.'
                  : 'Opening visit…'}
              </p>
            )}
          </>
        )}
        <p role="status">{message}</p>
      </dialog>
    </BellContext.Provider>
  );
}
