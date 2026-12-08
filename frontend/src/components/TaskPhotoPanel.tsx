import { ServicePhotoPreview } from './ServicePhotoPreview';
import { useState } from 'react';
import { recordMissedTaskPhoto, type ChecklistItem, type PhotoUploadTicket } from '../api/client';

type Phase = 'before' | 'after';
type Props = {
  item: ChecklistItem;
  jobId: string;
  tickets: PhotoUploadTicket[];
  closed: boolean;
  capturePhase?: Phase;
  checklist?: ChecklistItem[];
  onPhoto: (file: File, phase: Phase, taskId: string) => Promise<void>;
  onSaved?: (taskId: string, note: string) => void;
};

export function TaskPhotoPanel({ item, jobId, tickets, closed, capturePhase, checklist, onPhoto, onSaved }: Props) {
  const [phase, setPhase] = useState<Phase>(capturePhase ?? 'before');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function saveMissed() {
    setBusy(true);
    try {
      await recordMissedTaskPhoto(jobId, item.id, phase, reason.trim());
      onSaved?.(item.id, phase + ': ' + reason.trim());
      setReason('');
      setMessage('Missed capture saved.');
    } catch {
      setMessage('Could not save this note. Check your connection and refresh the task before retrying.');
    } finally {
      setBusy(false);
    }
  }

  const requested = item.id.startsWith('owner_task_');
  const needsResult = requested && !closed && !item.completed && !tickets.some(photo =>
    photo.photoType === 'after' && ['uploaded', 'processed'].includes(photo.status));
  const stages: Phase[] = capturePhase ? [capturePhase] : requested ? ['after', 'before'] : ['before', 'after'];
  return <div className="grid gap-3 px-3 pb-3">
    {capturePhase && <p className="text-sm text-slate-700">{tickets.some(photo => ['uploaded','processed'].includes(photo.status))
      ? 'This visit step is complete. The saved photo stays with its original task.'
      : item.completed ? 'This visit step was previously marked complete.'
      : 'Save a matching photo here or on a service task to complete this visit step.'}</p>}
    {stages.map(stage => {
      const content = <>
        <h4 className="font-semibold capitalize">{requested && stage === 'after' ? 'Crew completion photo' : stage + ' photos'}</h4>
        {tickets.filter(photo => photo.photoType === stage).map(photo => (
          <div key={photo.photoId}>
            {capturePhase && <p className="font-semibold">{checklist?.find(task => task.id === photo.taskId)?.label ?? 'General visit'}</p>}
            <ServicePhotoPreview original={photo.displayUrl} thumbnail={photo.thumbnailUrl} label={item.label + ' · ' + stage + ' photo'} />
            <p className="break-words text-sm">{photo.fileName} · {photo.status.replace(/_/g, ' ')}</p>
          </div>
        ))}
        {!closed && !(capturePhase && item.completed) && <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg px-3 font-semibold focus-within:outline ${stage === 'after' && needsResult ? 'bg-emerald-800 text-white' : 'border border-emerald-700 text-emerald-800'}`}>
          Add {stage} photo
          <input type="file" accept="image/*" capture="environment" className="sr-only"
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void onPhoto(file, stage, item.id);
            }} />
        </label>}
      </>;
      return requested && stage === 'before'
        ? <details key={stage}><summary className="cursor-pointer py-3 font-semibold">Before photos ({tickets.filter(photo => photo.photoType === 'before').length})</summary>{content}</details>
        : <section key={stage}>{content}</section>;
    })}
    {item.missed_photos?.map(note => <p key={note} className="text-sm">Missed capture · {note}</p>)}
    {!closed && !(capturePhase && item.completed) && <details>
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">Couldn’t take a photo?</summary>
      <form className="grid gap-2" onSubmit={event => { event.preventDefault(); void saveMissed(); }}>
        {!capturePhase && <label>Missing photo <select value={phase} onChange={event => setPhase(event.target.value as Phase)}>
          <option value="before">Before</option><option value="after">After</option>
        </select></label>}
        <label>What happened?<textarea required maxLength={500} className="block w-full rounded-lg border p-2"
          value={reason} onChange={event => setReason(event.target.value)} /></label>
        <button className="yardfolio-button-secondary" disabled={busy || !reason.trim()}>Save missed capture</button>
        <p role="status">{busy ? 'Saving…' : message}</p>
      </form>
    </details>}
  </div>;
}
