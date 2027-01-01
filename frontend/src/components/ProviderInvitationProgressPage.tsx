import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiRequestError } from '../api/apiError';
import {
  fetchProviderDisclosureAccess,
  fetchProviderFirstVisit,
  fetchProviderInvitationProgress,
  previewProviderInvitation,
  proposeProviderFirstVisit,
  verifyProviderInvitationRecipient,
  type ProviderDisclosureAccess,
  type ProviderInvitationRecipientEntry,
  type ProviderInvitationProgress,
} from '../api/providerInvitationClient';
import { firstVisitWindowLabel, type OwnerProviderFirstVisit } from '../domain/initialServiceProposals';
import { useAuth } from '../auth/AuthProvider';
import { providerInvitationTokenFromFragment } from '../domain/providerInvitationRoute';
import { ProductBrand } from './ProductBrand';
import { APP_DISPLAY_NAME } from '../appIdentity';
import { ProviderAssessmentWorkspace } from './ProviderAssessmentWorkspace';
import { ProviderConnectionJourney } from './ProviderConnectionJourney';
import { ProviderInvitationConnectionPanel } from './ProviderInvitationConnectionPanel';

// Reuse identical class strings to keep the distribution budget stable.
const providerErrorClass = 'mt-5 rounded-xl border border-rose-300 bg-rose-50 p-4';
const providerFieldClass = 'mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-3 font-normal';
const providerEyebrowClass = 'text-xs font-black uppercase tracking-wide text-sky-800';
const providerNoticeClass = 'mt-6 rounded-2xl border border-sky-200 bg-sky-50 p-5';
const providerActionClass = 'yardfolio-button-primary mt-4 disabled:opacity-60';

function message(error: unknown): string {
  if (error instanceof ApiRequestError || error instanceof Error) return error.message;
  return 'Provider invitation progress could not be loaded.';
}

function actionLabel(action: string): string {
  return {
    complete_organization_check: 'Complete provider organization check',
    acknowledge_withheld_data: 'Review the limited-response boundary',
    respond_to_limited_request: 'Review the limited request',
    wait_for_owner: 'Wait for the owner’s next decision',
    review_owner_approved_details: 'Review the owner-approved assessment details',
    contact_owner: 'Contact the owner about renewed access',
    complete_provider_setup: 'Continue customer and property onboarding',
    request_new_invitation: 'Ask the owner for a new invitation',
    none: 'No further action on this invitation',
  }[action] ?? 'Review invitation status';
}

function disclosureCategoryLabel(category: string): string {
  return {
    exact_address: 'Exact service address',
    yard_brief: 'Yard care brief',
    selected_yard_photos: 'Selected yard photographs',
    owner_contact: 'Owner contact',
    access_considerations: 'Access considerations',
  }[category] ?? category.split('_').join(' ');
}

export function ProviderInvitationProgressPage() {
  const auth = useAuth();
  const [token, setToken] = useState('');
  const [progress, setProgress] = useState<ProviderInvitationProgress | null>(null);
  const [preview, setPreview] = useState<ProviderInvitationRecipientEntry | null>(null);
  const [disclosure, setDisclosure] = useState<ProviderDisclosureAccess | null>(null);
  const [disclosureError, setDisclosureError] = useState<string | null>(null);
  const [firstVisit, setFirstVisit] = useState<OwnerProviderFirstVisit | null>(null);
  const [firstVisitError, setFirstVisitError] = useState<string | null>(null);
  const [windowStart, setWindowStart] = useState('');
  const [windowEnd, setWindowEnd] = useState('');
  const [arrivalNote, setArrivalNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstVisitKeys = useRef(new Map<string, string>());

  async function loadProgress(value: string) {
    setLoading(true);
    setError(null);
    try {
      const loadedProgress = await fetchProviderInvitationProgress(value);
      setProgress(loadedProgress);
      if (loadedProgress.progressStage === 'relationship_activated'
        && loadedProgress.activationId) {
        try {
          setFirstVisit(await fetchProviderFirstVisit(value, loadedProgress.activationId));
          setFirstVisitError(null);
        } catch (visitError) {
          setFirstVisit(null);
          setFirstVisitError(message(visitError));
        }
      } else {
        setFirstVisit(null);
        setFirstVisitError(null);
      }
      if (['assessment_access_ready', 'assessment_access_closed'].includes(loadedProgress.progressStage)) {
        try {
          setDisclosure(await fetchProviderDisclosureAccess(value));
          setDisclosureError(null);
        } catch (accessError) {
          setDisclosure(null);
          setDisclosureError(message(accessError));
        }
      } else {
        setDisclosure(null);
        setDisclosureError(null);
      }
    } catch (loadError) {
      setProgress(null);
      setDisclosure(null);
      setFirstVisit(null);
      setError(message(loadError));
    } finally {
      setLoading(false);
    }
  }

  async function inspectInvitation(value: string) {
    setLoading(true);
    setError(null);
    setProgress(null);
    setDisclosure(null);
    setFirstVisit(null);
    try {
      const loadedPreview = await previewProviderInvitation(value);
      setPreview(loadedPreview);
      if (loadedPreview.recipientEmailChecked) await loadProgress(value);
    } catch (loadError) {
      setPreview(null);
      setError(message(loadError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const fragmentToken = providerInvitationTokenFromFragment(window.location.hash);
    if (!fragmentToken) return;
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    setToken(fragmentToken);
    void inspectInvitation(fragmentToken);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = token.trim();
    if (!value) {
      setError('Open the invitation link again or enter the invitation code.');
      return;
    }
    void inspectInvitation(value);
  }

  async function verifyRecipient() {
    setLoading(true);
    setError(null);
    try {
      setPreview(await verifyProviderInvitationRecipient(token));
      await loadProgress(token);
    } catch (verificationError) {
      setError(message(verificationError));
    } finally {
      setLoading(false);
    }
  }

  async function proposeFirstVisit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!firstVisit) return;
    const start = new Date(windowStart).getTime();
    const end = new Date(windowEnd).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start
      || end - start > 4 * 60 * 60 * 1000) {
      setFirstVisitError('Choose a future arrival window of four hours or less.');
      return;
    }
    const keyId = `${firstVisit.activationId}:${firstVisit.currentVersion}:window`;
    const idempotencyKey = firstVisitKeys.current.get(keyId)
      ?? `provider-first-visit-${crypto.randomUUID()}`;
    firstVisitKeys.current.set(keyId, idempotencyKey);
    setLoading(true);
    setFirstVisitError(null);
    try {
      const updated = await proposeProviderFirstVisit(token, firstVisit, {
        startEpochSeconds: Math.floor(start / 1000),
        endEpochSeconds: Math.floor(end / 1000),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        customerSafeArrivalNote: arrivalNote.trim() || undefined,
      }, idempotencyKey);
      firstVisitKeys.current.delete(keyId);
      setFirstVisit(updated);
      setWindowStart('');
      setWindowEnd('');
      setArrivalNote('');
    } catch (visitError) {
      try {
        setFirstVisit(await fetchProviderFirstVisit(token, firstVisit.activationId));
      } catch {
        // Keep the last known lifecycle while showing the original write error.
      }
      setFirstVisitError(`${message(visitError)} Reloaded status is shown when available.`);
    } finally {
      setLoading(false);
    }
  }

  function firstVisitWorkspace() {
    if (!progress || progress.progressStage !== 'relationship_activated') return null;
    if (firstVisitError && !firstVisit) return <div className={providerErrorClass} role="alert"><strong>First-visit status was not loaded.</strong><p className="mt-1 text-sm leading-6">{firstVisitError}</p></div>;
    if (!firstVisit) return <p className="mt-5 rounded-xl bg-white p-4 text-sm font-semibold text-slate-600">Loading first-visit status…</p>;
    const canPropose = ['awaiting_provider', 'change_requested'].includes(firstVisit.status);
    return <section aria-labelledby="provider-first-visit-title" className="mt-5 rounded-2xl border border-sky-200 bg-sky-50 p-5" id="provider-first-visit"><p className="text-xs font-black uppercase tracking-[0.16em] text-sky-800">Customer appointment</p><h3 className="mt-2 text-xl font-black" id="provider-first-visit-title">Plan the first visit separately</h3>{firstVisitError ? <p className="mt-3 rounded-xl border border-rose-300 bg-white p-3 text-sm font-semibold text-rose-900" role="alert">{firstVisitError}</p> : null}{firstVisit.status === 'proposed' ? <div className="mt-4 rounded-xl bg-white p-4"><strong>Waiting for owner confirmation</strong><p className="mt-2 font-display text-lg font-bold">{firstVisitWindowLabel(firstVisit)}</p>{firstVisit.customerSafeArrivalNote ? <p className="mt-2 text-sm text-slate-600">{firstVisit.customerSafeArrivalNote}</p> : null}</div> : null}{firstVisit.status === 'confirmed' ? <div className="mt-4 rounded-xl bg-emerald-950 p-4 text-white"><strong>Owner confirmed version {firstVisit.currentVersion}</strong><p className="mt-2 font-display text-lg font-bold">{firstVisitWindowLabel(firstVisit)}</p><p className="mt-2 text-sm text-emerald-100">Now continue mobilization separately. This confirmation did not assign a crew, create a route stop, or release a work order.</p></div> : null}{firstVisit.status === 'change_requested' ? <div className="mt-4 rounded-xl border border-amber-300 bg-white p-4"><strong>The owner requested another window</strong><p className="mt-2 text-sm leading-6 text-slate-700">{firstVisit.ownerCustomerSafeNote}</p></div> : null}{canPropose ? <form className="mt-4 grid gap-4 rounded-xl bg-white p-4 sm:grid-cols-2" onSubmit={proposeFirstVisit}><label className="text-sm font-bold">Arrival window starts<input className={providerFieldClass} onChange={(event) => setWindowStart(event.target.value)} required type="datetime-local" value={windowStart} /></label><label className="text-sm font-bold">Arrival window ends<input className={providerFieldClass} onChange={(event) => setWindowEnd(event.target.value)} required type="datetime-local" value={windowEnd} /></label><label className="text-sm font-bold sm:col-span-2">Owner-visible preparation note<textarea className="mt-2 min-h-24 w-full rounded-xl border border-slate-300 p-3 font-normal" maxLength={1000} onChange={(event) => setArrivalNote(event.target.value)} placeholder="For example: Please unlock the side gate and keep pets inside." value={arrivalNote} /></label><p className="text-xs font-semibold leading-5 text-slate-500 sm:col-span-2">This sends only the customer-facing appointment window. Crew, route, work-order, payment, and private production planning remain separate.</p><button className="yardfolio-button-primary sm:col-span-2 disabled:opacity-60" disabled={loading} type="submit">{loading ? 'Saving window…' : firstVisit.status === 'change_requested' ? 'Propose replacement window' : 'Propose first-visit window'}</button></form> : null}</section>;
  }

  return (
    <main className="min-h-screen bg-bone text-slate-950">
      <header className="bg-emerald-950 text-white">
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
          <a aria-label={`${APP_DISPLAY_NAME} home`} className="inline-flex rounded-lg text-sand focus:outline-none focus:ring-2 focus:ring-sky" href="/"><ProductBrand /></a>
          <p className="mt-8 text-xs font-black uppercase tracking-[0.2em] text-sand">Provider invitation</p>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-5xl">Review your connection progress</h1>
          <p className="mt-4 max-w-2xl leading-7 text-emerald-100">This page confirms your own invitation steps. It does not grant yard details, pricing, proposal, crew assignment, or permission to begin work.</p>
        </div>
      </header>
      <div className="mx-auto grid max-w-4xl gap-5 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="yardfolio-card p-5 sm:p-8" aria-labelledby="provider-progress-title">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-700">Verified business email</p>
          <h2 className="mt-2 text-2xl font-black" id="provider-progress-title">Invitation status</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Signed in as <strong>{auth.verifiedEmail ?? 'an unverified account'}</strong>. The invited mailbox must match before any progress is returned.</p>
          <form className="mt-6" onSubmit={submit}>
            <label className="block" htmlFor="provider-invitation-token">
              <span className="text-sm font-bold">Invitation code</span>
              <span className="mt-1 block text-xs leading-5 text-slate-500">A link may fill this once. It is removed from the browser address immediately and is never stored by this page.</span>
              <input autoComplete="off" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 font-mono text-sm focus:border-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-100" id="provider-invitation-token" onChange={(event) => setToken(event.target.value)} spellCheck={false} type="password" value={token} />
            </label>
            <button className={providerActionClass} disabled={loading || !auth.verifiedEmail} type="submit">{loading ? 'Checking progress…' : 'Check invitation progress'}</button>
          </form>
          {error ? <div className={providerErrorClass} role="alert"><strong>Progress was not loaded.</strong><p className="mt-1 text-sm leading-6">{error}</p></div> : null}
          {preview && !progress ? <section aria-labelledby="provider-limited-preview-title" className={providerNoticeClass}><p className={providerEyebrowClass}>Limited invitation preview</p><h3 className="mt-2 text-xl font-black" id="provider-limited-preview-title">{preview.providerName ?? 'Provider connection request'}</h3>{preview.canReviewLimitedRequest ? <><p className="mt-3 text-sm leading-6 text-slate-700">{preview.ownerName} shared a limited request for {preview.coarseArea}. Goals: {preview.careGoals.join(', ')}. Cadence: {preview.cadence?.split('_').join(' ')}.</p><p className="mt-3 text-xs font-bold leading-5 text-slate-500">Still private: {preview.stillPrivateCategories.map(disclosureCategoryLabel).join(', ')}.</p>{!preview.recipientEmailChecked ? <button className={providerActionClass} disabled={loading || !auth.verifiedEmail} onClick={() => void verifyRecipient()} type="button">{loading ? 'Checking email…' : `Continue as ${auth.verifiedEmail ?? 'the invited email'}`}</button> : null}</> : <p className="mt-3 text-sm font-semibold text-slate-700">This invitation is {preview.status.split('_').join(' ')} and cannot be reopened from this link.</p>}</section> : null}
          {progress ? (
            <article className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5" aria-live="polite" id="provider-invitation-status">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-wide text-emerald-800">{progress.progressStage === 'relationship_activated' ? 'Relationship active' : progress.closed ? 'Invitation closed' : 'Current step'}</p><h3 className="mt-2 text-xl font-black">{progress.statusLabel}</h3></div><span className="rounded-full bg-white px-3 py-1 text-xs font-black uppercase tracking-wide text-slate-700">{progress.progressStage === 'relationship_activated' ? 'Provider setup' : progress.closed ? 'Closed' : 'Limited access'}</span></div>
              {progress.responseLabel ? <p className="mt-4 text-sm leading-6 text-slate-700">{progress.responseLabel}</p> : null}
              {progress.progressStage === 'relationship_activated' ? <p className="mt-4 rounded-xl bg-white p-4 text-sm font-semibold leading-6 text-emerald-950">The owner completed the separate activation step. Continue customer and property onboarding; no first visit, payment, route, schedule, or crew assignment was created.</p> : null}
              <p className="mt-4 border-t border-emerald-200 pt-4 text-sm"><strong>Safe next step:</strong> {actionLabel(progress.nextAction)}</p>
              {!progress.closed ? <ul className="mt-4 grid gap-2 text-xs text-slate-700 sm:grid-cols-3"><li>Email checked: <strong>{progress.recipientEmailChecked ? 'Yes' : 'No'}</strong></li><li>Organization checked: <strong>{progress.organizationRelationshipChecked ? 'Yes' : 'Not yet'}</strong></li><li>Limited response: <strong>{progress.opportunityResponseCapability ? 'Available' : 'Not available'}</strong></li></ul> : null}
            </article>
          ) : null}
          {progress ? <ProviderConnectionJourney disclosure={disclosure} firstVisit={firstVisit} progress={progress} /> : null}
          {progress ? <ProviderInvitationConnectionPanel progress={progress} token={token} onReload={() => loadProgress(token)} /> : null}
          {firstVisitWorkspace()}
          {disclosureError ? <div className={providerErrorClass} role="alert"><strong>Assessment details were not loaded.</strong><p className="mt-1 text-sm leading-6">{disclosureError} Your recorded invitation response is unchanged.</p></div> : null}
          {disclosure ? (
            <section className={providerNoticeClass} aria-labelledby="provider-assessment-title" id="provider-assessment-access">
              <p className={providerEyebrowClass}>Owner-approved assessment access</p>
              <h3 className="mt-2 text-xl font-black" id="provider-assessment-title">{disclosure.canAccess ? disclosure.propertyName : 'Assessment access ended'}</h3>
              {!disclosure.canAccess ? <p className="mt-3 text-sm leading-6 text-slate-700">The owner-approved details are no longer available. Contact the owner if a new assessment review is needed.</p> : <>
                <p className="mt-2 text-sm text-slate-600">For {disclosure.organizationName} · Brief version {disclosure.briefVersion} · Ends {disclosure.expiresAtEpochSeconds ? new Date(disclosure.expiresAtEpochSeconds * 1000).toLocaleString() : 'at the owner-approved deadline'}</p>
                <div className="mt-5 grid gap-4">
                  {disclosure.exactAddress ? <div className="rounded-xl bg-white p-4"><strong>Service address</strong><p className="mt-1 text-sm">{disclosure.exactAddress}</p></div> : null}
                  {disclosure.yardBrief ? <div className="rounded-xl bg-white p-4"><strong>Yard brief</strong><p className="mt-2 text-sm">Areas: {disclosure.yardBrief.yardAreas.join(', ')}</p><p className="mt-1 text-sm">Goals: {disclosure.yardBrief.careGoals.join(', ')}</p><p className="mt-1 text-sm">Cadence: {disclosure.yardBrief.cadencePreference.split('_').join(' ')}</p></div> : null}
                  {disclosure.selectedYardPhotos ? <div className="rounded-xl bg-white p-4"><strong>Selected photographs</strong><ul className="mt-3 grid gap-3 sm:grid-cols-2">{disclosure.selectedYardPhotos.map((photo) => <li key={photo.mediaId}>{(photo.thumbnailUrl ?? photo.displayUrl).startsWith('local://') ? <div aria-label={`${photo.fileLabel} — owner-selected yard view`} className="grid aspect-video w-full place-items-center rounded-lg bg-slate-100 text-sm font-bold text-slate-500">Private local preview</div> : <img alt={`${photo.fileLabel} — owner-selected yard view`} className="aspect-video w-full rounded-lg bg-slate-100 object-cover" src={photo.thumbnailUrl ?? photo.displayUrl} />}<span className="mt-1 block break-all text-xs font-semibold">{photo.fileLabel}</span></li>)}</ul></div> : null}
                  {disclosure.ownerContact ? <div className="rounded-xl bg-white p-4"><strong>Owner contact</strong><p className="mt-1 text-sm">{disclosure.ownerContact}</p></div> : null}
                  {disclosure.accessConsiderations ? <div className="rounded-xl bg-white p-4"><strong>Access considerations</strong><p className="mt-1 whitespace-pre-wrap text-sm">{disclosure.accessConsiderations}</p></div> : null}
                </div>
                <p className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-bold leading-6">{disclosure.authorityBoundary}</p>
                <ProviderAssessmentWorkspace
                  access={disclosure}
                  onChange={setDisclosure}
                  onReload={() => loadProgress(token)}
                  token={token}
                />
              </>}
            </section>
          ) : null}
        </section>
        <aside className="rounded-2xl bg-emerald-950 p-6 text-white shadow-yardfolio-md lg:self-start" aria-label="Provider data boundary">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-sand">Still withheld</p>
          <h2 className="mt-3 text-xl font-black">{disclosure?.canAccess ? 'Outside this approval' : 'No active owner approval'}</h2>
          <ul className="mt-5 space-y-3 text-sm leading-6 text-emerald-100">{(disclosure?.withheldCategories ?? ['exact_address', 'yard_brief', 'selected_yard_photos', 'owner_contact', 'access_considerations']).map((category) => <li key={category}>{disclosureCategoryLabel(category)}</li>)}<li>Pricing and work authority</li></ul>
        </aside>
      </div>
    </main>
  );
}
