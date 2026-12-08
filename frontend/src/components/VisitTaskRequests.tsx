import { useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '../api/authenticatedFetch';
import { API_BASE_URL } from '../api/baseUrl';
import { createOwnerIntakeMediaUpload, uploadOwnerIntakeMediaFile, completeOwnerIntakeMediaUpload, type OwnerIntakeMedia } from '../api/ownerAcquisitionClient';
import { createOfflineMutationId } from '../domain/offlineMutationQueue';
import { ServicePhotoPreview } from './ServicePhotoPreview';

export interface TaskRequest {
  id: string;
  title: string;
  status: 'requested' | 'picked_up' | 'completed';
  reference_url?: string;
  delivered_report_path?: string;
}

const ownerStatus = {
  requested: 'Waiting for your crew',
  picked_up: 'On the crew’s visit checklist',
  completed: 'Work complete',
};
type Props = { property: string; photos: OwnerIntakeMedia[]; connected: boolean } | { job: string; onLoaded: (rows: TaskRequest[]) => void; onPickup: (id: string) => Promise<void> };

export function VisitTaskRequests(props: Props) {
  const owner = 'property' in props;
  const path = owner ? `/owner-properties/${encodeURIComponent(props.property)}/task-requests` : `/jobs/${encodeURIComponent(props.job)}/task-requests`;
  const [composing, setComposing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<TaskRequest[]>([]);
  const [version, refresh] = useState(0);
  const [title, setTitle] = useState('');
  const [newPhotos, setNewPhotos] = useState<OwnerIntakeMedia[]>([]);
  const [media, setMedia] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const retry = useRef<string | undefined>(undefined);
  useEffect(() => {
    const onResume = () => {
      if (document.visibilityState === 'visible') refresh(value => value + 1);
    };
    document.addEventListener('visibilitychange', onResume);
    return () => document.removeEventListener('visibilitychange', onResume);
  }, []);
  const onLoaded = owner ? undefined : props.onLoaded;
  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    void authenticatedFetch(API_BASE_URL + path, { signal: request.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const result = await response.json() as TaskRequest[];
      if (!request.signal.aborted) { setRows(result); onLoaded?.(result); }
    }).catch(() => { if (!request.signal.aborted) setStatus('Could not load task requests. Refresh to try again.'); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [path, version, onLoaded]);

  async function write(id?: string) {
    setBusy(true);
    retry.current ??= createOfflineMutationId();
    try {
      const response = await authenticatedFetch(API_BASE_URL + path + (id ? `/${encodeURIComponent(id)}/pick-up` : ''), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: id ? undefined : JSON.stringify({title,media_id:media,request_id:retry.current}),
      });
      if (!response.ok) throw new Error();
      setStatus(owner ? 'Request sent. Your crew can now pick it up.' : 'Request added to this visit.');
      setComposing(false);
      setTitle(''); setMedia(''); retry.current = undefined;
      refresh((value) => value + 1);
      if ('onPickup' in props && id) {
        try {
          await props.onPickup(id);
        } catch {
          setStatus('Request picked up. Reopen this visit to load the new checklist item.');
        }
      }
    } catch {
      setStatus(owner ? 'Task could not be confirmed. Check that the photo is ready and this property has an active provider.' : 'Pickup could not be confirmed. Refresh and check the assignment and visit status.');
    } finally { setBusy(false); }
  }

  const readyPhotos = owner ? [...props.photos, ...newPhotos].filter(photo => photo.status === 'ready') : [];
  const visibleRows = owner ? rows : rows.filter(row => row.status === 'requested');
  if (!owner && visibleRows.length === 0 && !status) return null;
  return <section aria-label="Owner task requests" className="my-4 rounded-xl border bg-white p-4">
    <h3 className="text-lg font-bold">{owner ? 'Your requests' : 'Requests from the yard owner'}</h3>
    {owner && props.connected && !composing && <button className="yardfolio-button-primary mt-3" onClick={() => setComposing(true)}>Request yard work</button>}
    {owner && !props.connected && <p>Connect a yard care crew to send a request for this property.</p>}
    {owner && composing && <form className="mt-2 grid gap-3" onSubmit={event => { event.preventDefault(); if (!busy && media && title.trim()) void write(); }}>
      <label>What needs attention?<input className="block min-h-11 w-full rounded border p-2" disabled={busy} required maxLength={160} value={title} onChange={(event) => {setTitle(event.target.value);retry.current=undefined;}} /></label>
      {readyPhotos.length > 0 && <label>Reference photo<select className="block min-h-11 w-full rounded border" disabled={busy} value={media} onChange={(event) => {setMedia(event.target.value);retry.current=undefined;}}>
        <option value="">Choose a ready property photo</option>
        {readyPhotos.map((photo) => <option key={photo.mediaId} value={photo.mediaId}>{photo.fileName}</option>)}
      </select></label>}
      <label>Add a reference photo<input className="block py-2" type="file" accept="image/jpeg,image/png,image/gif,image/webp" disabled={busy} onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value='';
        if (!file) return;
        setBusy(true);
        try {
          const upload = await createOwnerIntakeMediaUpload(props.property,file,'irrigation_or_concern');
          await uploadOwnerIntakeMediaFile(upload,file);
          const photo = await completeOwnerIntakeMediaUpload(props.property,upload.media.mediaId,file);
          if (photo.status !== 'ready') throw new Error();
          setNewPhotos((current) => [...current,photo]); setMedia(photo.mediaId); retry.current=undefined;
          setStatus('Reference photo ready. Share the task when you are ready.');
        } catch {setStatus('Photo could not be confirmed as ready. Check the property brief and connection before retrying.');}
        finally {setBusy(false);}
      }} /></label>
      <p className="text-sm">Sending shares this request and photo with the crew connected to this yard.</p>
      <button disabled={busy || !media || !title.trim()} type="submit" className="yardfolio-button-primary disabled:opacity-50">Send request and photo</button>
      <button type="button" className="yardfolio-button-secondary" disabled={busy} onClick={() => setComposing(false)}>Cancel</button>
    </form>}
    {owner && !loading && !status && !composing && !rows.length && <p className="mt-3 text-sm">You have no requests for this yard yet.</p>}
    {owner && loading && <p role="status">Loading requests…</p>}
    {visibleRows.map((row) => <article className="mt-3 rounded-xl border p-3" key={row.id}>
      <h4 className="font-semibold">{row.title}</h4>
      <p>{owner ? ownerStatus[row.status] : 'Available for this visit'}</p>
      {owner && row.status === 'completed' && !row.delivered_report_path && <p className="text-sm">Your crew’s photo will appear in the reviewed service report.</p>}
      <details><summary className="cursor-pointer py-3 font-semibold">Owner’s reference photo</summary><ServicePhotoPreview original={row.reference_url} label={`Owner reference for ${row.title}`} /></details>
      {owner && row.delivered_report_path && <a className="inline-block min-h-11 py-2 underline" href={row.delivered_report_path}>View crew photos in the delivered report</a>}
      {!owner && row.status === 'requested' && <button className="yardfolio-button-primary" type="button" disabled={busy} onClick={() => void write(row.id)}>Pick up request</button>}
    </article>)}
    <p role="status" className="text-sm">{status}</p>
    {(owner || status) && <button className="min-h-11 underline" type="button" onClick={() => {setStatus('');refresh((value) => value+1);}}>Refresh requests</button>}
  </section>;
}
