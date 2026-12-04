import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../api/authenticatedFetch';
import { API_BASE_URL } from '../api/baseUrl';

type Alert = { id: string; property: string; completed_at: string };

async function deviceRequest(path: string, method: string, endpoint: string) {
  const response = await authenticatedFetch(API_BASE_URL + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint }),
  });
  if (!response.ok) throw new Error(response.status === 429 ? 'Enable this device first, then allow one minute between tests.' : 'The server could not complete the phone notification request.');
}

function PhoneAlerts() {
  const secure = window.isSecureContext;
  const supported = secure && 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window;
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  useEffect(() => {
    if (!supported) return;
    let active = true;
    void authenticatedFetch(API_BASE_URL + '/me/phone-push').then(async r => {
      if (r.ok) { const config = await r.json(); if (active) setKey(config.public_key || ''); }
    }).catch(() => {});
    void navigator.serviceWorker.getRegistration().then(async reg => {
      const subscription = await reg?.pushManager.getSubscription();
      if (active) setSubscribed(Boolean(subscription));
    }).catch(() => {});
    return () => { active = false; };
  }, [supported]);

  async function act(action: 'preview' | 'enable' | 'test' | 'disable') {
    setBusy(true);
    try {
      if ((action === 'preview' || action === 'enable') && await Notification.requestPermission() !== 'granted') {
        throw new Error('Allow notifications in your browser or device settings to continue.');
      }
      await navigator.serviceWorker.register('/sw.js');
      const reg = await navigator.serviceWorker.ready;
      if (action === 'preview') {
        await reg.showNotification('Grover notification preview', { body: 'This device can display yard care alerts.', tag: 'grover-preview', icon: '/app-icon-192.png' });
        setMessage('Device preview requested. Check your notification center.');
      } else {
        let subscription = await reg.pushManager.getSubscription();
        if (action === 'enable') {
          const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
          subscription ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
          await deviceRequest('/me/phone-push', 'POST', subscription.endpoint);
          setSubscribed(true);
          setMessage('Phone alerts enabled for this account.');
        } else if (subscription && action === 'disable') {
          await deviceRequest('/me/phone-push', 'DELETE', subscription.endpoint);
          await subscription.unsubscribe();
          setSubscribed(false);
          setMessage('Phone alerts turned off on this device.');
        } else if (subscription) {
          await deviceRequest('/me/phone-push/test', 'POST', subscription.endpoint);
          setMessage('The push service accepted the test. Check your notification center.');
        } else { setSubscribed(false); setMessage('Enable phone alerts first.'); }
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to update phone alerts.'); }
    finally { setBusy(false); }
  }
  return <details className="mt-4">
    <summary className="min-h-11 cursor-pointer font-bold">Phone notifications</summary>
    {!secure ? <p>Open Grover over trusted HTTPS to enable phone alerts.</p> : !supported ? <p>On iPhone, add Grover to your Home Screen and open it there. Use a browser that supports Web Push.</p> : <>
      <p className="text-sm">Phone alerts keep visit details private until you open Grover.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => void act('preview')} className="yardfolio-button-secondary">Preview on this device</button>
        {key && <button disabled={busy} onClick={() => void act('enable')} className="yardfolio-button-primary">Enable phone alerts</button>}
        {key && subscribed && <button disabled={busy} onClick={() => void act('test')} className="yardfolio-button-secondary">Send test push</button>}
        {subscribed && <button disabled={busy} onClick={() => void act('disable')} className="yardfolio-button-secondary">Turn off phone alerts</button>}
      </div>
      {!key && <p className="text-sm">Remote push is unavailable on this server.</p>}
    </>}
    <p role="status">{message}</p>
  </details>;
}

export function CompletedVisitAlerts() {
  const [rows, setRows] = useState<Alert[]>([]);
  const [state, setState] = useState('Loading visit alerts…');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response = await authenticatedFetch(API_BASE_URL + '/me/completed-visits', {signal: abort.signal});
        if (!response.ok) throw new Error();
        const alerts: Alert[] = await response.json();
        if (!Array.isArray(alerts)) throw new Error();
        if (!abort.signal.aborted) { setRows(alerts); setState(alerts.length ? '' : 'No new completed visits.'); }
      } catch { if (!abort.signal.aborted) { setRows([]); setState('Visit alerts are unavailable.'); } }
      if (!abort.signal.aborted) timer = setTimeout(() => void load(), 30000);
    }
    void load();
    return () => { abort.abort(); clearTimeout(timer); };
  }, [revision]);
  return <section aria-label="Completed visits" className="mt-4 rounded-2xl border border-emerald-200 bg-white p-5 text-forest">
    <h2 className="text-xl font-bold">Completed visits</h2>
    <PhoneAlerts />
    <p role="status">{state || (rows.length === 1 ? "1 completed visit" : rows.length + " completed visits")}</p>
    {state.includes('unavailable') && <button className="yardfolio-button-secondary" onClick={() => setRevision(v => v + 1)}>Retry alerts</button>}
    <ul className="divide-y">{rows.map(row => <li className="py-2" key={row.id}>
      <strong>Job completed</strong> · {row.property}
      <small className="block">{new Date(row.completed_at).toLocaleString()}</small>
    </li>)}</ul>
  </section>;
}
