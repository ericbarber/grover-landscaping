import { VisitTaskRequests } from './VisitTaskRequests';
import { PropertyAddressReview, PropertyAerialReference } from './PropertyIntelligencePanels';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiRequestError, isApiErrorCode } from '../api/apiError';
import {
  completeOwnerIntakeMediaUpload,
  createOwnerIntakeMediaUpload,
  createOwnerProperty,
  deleteOwnerIntakeMedia,
  fetchOwnerIntakeMedia,
  fetchOwnerProviderConnectionProgress,
  fetchOwnerProperties,
  fetchOwnerWorkspace,
  fetchOwnerYardBrief,
  saveOwnerWorkspace,
  saveOwnerYardBrief,
  uploadOwnerIntakeMediaFile,
  type CreateOwnerPropertyInput,
  type OwnerProperty,
  type OwnerIntakeMedia,
  type OwnerProviderConnectionProgress,
  type OwnerWorkspace,
  type OwnerYardBrief,
  type SaveOwnerYardBriefInput,
} from '../api/ownerAcquisitionClient';
import { useAuth } from '../auth/AuthProvider';
import { OwnerProviderAssessmentPanel } from './OwnerProviderAssessmentPanel';
import { OwnerProviderDisclosurePanel } from './OwnerProviderDisclosurePanel';
import { OwnerProviderInvitationPanel } from './OwnerProviderInvitationPanel';
import { ProductBrand } from './ProductBrand';
import { APP_DISPLAY_NAME } from '../appIdentity';
import { ownerCareSetupResumeDestination, ownerEntryProperty } from '../domain/ownerAcquisitionRoute';
import { trackMarketingEvent } from '../api/marketingAnalyticsClient';

type PropertyDraft = Omit<CreateOwnerPropertyInput, 'addressConfirmed' | 'authorityAttested'>;
type YardBriefDraft = Omit<SaveOwnerYardBriefInput, 'status'>;
type OwnerSetupStep = 0 | 1 | 2 | 3;

// Shared literal classes keep repeated owner-screen styling consistent.
const stepHeadingClass = 'mt-2 text-2xl font-black outline-none focus-visible:ring-4 focus-visible:ring-emerald-200';
const backButtonClass = 'min-h-12 rounded-xl px-5 font-bold text-slate-700 hover:bg-slate-100';
const stepLabelClass = 'text-xs font-black uppercase tracking-[0.18em] text-emerald-700';
const saveButtonClass = 'min-h-12 rounded-xl bg-emerald-800 px-6 font-black text-white hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60';
const fieldLabelClass = 'text-sm font-bold text-slate-800';
const inlineOptionClass = 'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50';
const stackedOptionClass = 'flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50';
const detailRowClass = 'flex flex-wrap items-start justify-between gap-3';
const photoActionClass = 'min-h-11 rounded-lg border border-emerald-800 px-3 text-xs font-bold text-emerald-900';
const photoEyebrowClass = 'text-xs font-black uppercase tracking-[0.16em] text-amber-800';
const mutedMetaClass = 'font-bold uppercase tracking-wide text-slate-500';
const headingRowClass = 'flex flex-wrap items-start justify-between gap-4';
const stepDescriptionClass = 'mt-2 max-w-2xl text-sm leading-6 text-slate-600';
const fieldHintClass = 'mt-0.5 block text-xs leading-5 text-slate-500';
const sectionActionsClass = 'mt-6 flex flex-wrap gap-3';
const detailDescriptionClass = 'mt-1 text-sm leading-6 text-slate-700';
const photoNoteClass = 'mt-3 text-xs leading-5 text-slate-600';
const detailValueClass = 'mt-1 font-semibold text-slate-800';
const sectionHeadingClass = 'text-sm font-black text-slate-900';

const emptyProperty: PropertyDraft = {
  displayName: 'Home',
  addressLine1: '',
  addressLine2: '',
  city: '',
  region: '',
  postalCode: '',
  countryCode: 'US',
  coarseArea: '',
};

const emptyYardBrief: YardBriefDraft = {
  yardAreas: [],
  careGoals: [],
  cadencePreference: 'provider_recommendation',
  considerations: '',
};

const yardAreaOptions = ['Front yard', 'Back yard', 'Side yards', 'Trees and shrubs', 'Irrigation areas'];
const careGoalOptions = ['Routine upkeep', 'Cleanup and reset', 'Plant health', 'Irrigation concern', 'Seasonal care'];
const shotTypeOptions: Array<{ value: OwnerIntakeMedia['shotType']; label: string; guidance: string }> = [
  { value: 'front_yard', label: 'Front yard overview', guidance: 'Stand back and include the main maintained area.' },
  { value: 'back_yard', label: 'Back yard overview', guidance: 'Show the broad area without photographing neighboring private spaces.' },
  { value: 'side_access', label: 'Side access or gate', guidance: 'Show the path width and gate—not keys, codes, or security details.' },
  { value: 'irrigation_or_concern', label: 'Irrigation or specific concern', guidance: 'Show visible context. A photo does not establish a diagnosis.' },
  { value: 'other', label: 'Another useful view', guidance: 'Add a view that helps explain the owner-authored brief.' },
];

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

function Field({
  id,
  label,
  value,
  onChange,
  autoComplete,
  required = false,
  hint,
  className = '',
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  required?: boolean;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={`block ${className}`} htmlFor={id}>
      <span className={fieldLabelClass}>
        {label}{required ? <span className="text-rose-700"> *</span> : null}
      </span>
      {hint ? <span className={fieldHintClass}>{hint}</span> : null}
      <input
        autoComplete={autoComplete}
        className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-950 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        value={value}
      />
    </label>
  );
}

function Progress({
  activeStep,
  workspace,
  propertyCount,
  briefReady,
  onNavigate,
}: {
  activeStep: OwnerSetupStep;
  workspace: boolean;
  propertyCount: number;
  briefReady: boolean;
  onNavigate: (step: OwnerSetupStep) => void;
}) {
  const steps = [
    { label: 'Your details', complete: workspace, available: true },
    { label: 'Property', complete: propertyCount > 0, available: workspace },
    { label: 'Yard brief', complete: briefReady, available: propertyCount > 0 },
    { label: 'Connect care', complete: false, available: briefReady },
  ] as const;
  return (
    <ol aria-label="Yard setup steps" className="grid grid-cols-4 gap-1 border-b border-slate-200 pb-5">
      {steps.map((step, index) => (
        <li
          className="min-w-0 text-center"
          key={step.label}
        >
          <button
            aria-current={index === activeStep ? 'step' : undefined}
            aria-label={`${step.label}${step.complete ? ', complete' : ''}`}
            className={`group w-full rounded-lg px-1 py-1 text-center disabled:cursor-not-allowed ${
              step.available ? 'hover:bg-emerald-50' : 'opacity-45'
            }`}
            disabled={!step.available}
            onClick={() => onNavigate(index as OwnerSetupStep)}
            type="button"
          >
            <span
              aria-hidden="true"
              className={`mx-auto mb-2 block h-1.5 rounded-full ${
                index === activeStep ? 'bg-[#c99f55]' : step.complete ? 'bg-emerald-600' : 'bg-slate-200'
              }`}
            />
            <span className={`block text-[0.68rem] font-black uppercase tracking-wide sm:text-xs ${
              index === activeStep ? 'text-slate-900' : step.available ? 'text-slate-600' : 'text-slate-400'
            }`}
            >
              {step.label}
            </span>
            <span className="mt-1 hidden text-[0.65rem] font-semibold text-slate-500 sm:block">
              {index === activeStep ? 'Current' : step.complete ? 'Edit' : step.available ? 'Open' : 'Locked'}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function connectionNextActionLabel(nextAction: string): string {
  return {
    wait: 'Wait for delivery',
    review_recipient: 'Review the recipient before creating a new invitation',
    wait_or_withdraw: 'Wait or withdraw this invitation',
    review_question: 'Review the provider’s question',
    review_disclosure: 'Review what you want to share next',
    wait_for_assessment: 'Wait for the provider’s assessment',
    review_connection: 'Review this provider connection',
    choose_another_provider: 'Choose another provider',
    start_new_invitation: 'Review and create a new invitation',
  }[nextAction] ?? 'Review connection details';
}

function ConnectionProgress({
  entries,
  loading,
  error,
  onRefresh,
}: {
  entries: OwnerProviderConnectionProgress[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}) {
  return (
    <div aria-busy={loading} className="mt-7 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
      <div className={detailRowClass}>
        <div>
          <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-800">Connection status</p>
          <h3 className="mt-2 text-xl font-black text-slate-950">Provider connection progress</h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-700">Track invitations without exposing your exact address, photographs, contact details, or access notes.</p>
        </div>
        <button aria-disabled={loading} className="min-h-11 rounded-lg border border-emerald-700 bg-white px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-100 aria-disabled:cursor-wait aria-disabled:opacity-60" onClick={() => { if (!loading) onRefresh(); }} type="button">
          {loading ? 'Refreshing…' : 'Refresh progress'}
        </button>
      </div>
      {error ? (
        <div className="mt-4 rounded-xl border border-rose-300 bg-white p-4" role="alert">
          <strong className="text-rose-950">Connection progress is unavailable.</strong>
          <p className="mt-1 text-sm leading-6 text-rose-900">{error} Existing invitations and responses are unchanged.</p>
        </div>
      ) : loading && entries.length === 0 ? (
        <p className="mt-4 rounded-xl bg-white p-4 text-sm font-semibold text-slate-600" role="status">Loading provider connection progress…</p>
      ) : entries.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-emerald-300 bg-white/70 p-4">
          <strong className="text-slate-900">No provider connection has started.</strong>
          <p className="mt-1 text-sm leading-6 text-slate-600">Your ready brief and photographs remain private. Use the invitation action below when you are ready to connect a company you know.</p>
        </div>
      ) : (
        <ol aria-label="Provider connections" className="mt-5 grid gap-3">
          {entries.map((entry) => (
            <li className={`rounded-xl border bg-white p-4 ${entry.ownerActionRequired ? 'border-amber-400 shadow-sm' : 'border-emerald-200'}`} key={entry.invitationId}>
              <div className={detailRowClass}>
                <div>
                  <strong className="text-base text-slate-950">{entry.providerName}</strong>
                  <p className="mt-1 text-sm font-semibold text-slate-700">{entry.statusLabel}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide ${entry.ownerActionRequired ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>
                  {entry.ownerActionRequired ? 'Your review needed' : 'No action needed'}
                </span>
              </div>
              {entry.responseLabel ? <p className="mt-3 text-sm leading-6 text-slate-700">{entry.responseLabel}</p> : null}
              <dl className="mt-4 grid gap-2 border-t border-slate-200 pt-3 text-xs sm:grid-cols-2">
                <div><dt className={mutedMetaClass}>Safe next step</dt><dd className={detailValueClass}>{connectionNextActionLabel(entry.nextAction)}</dd></div>
                <div><dt className={mutedMetaClass}>Invitation access</dt><dd className={detailValueClass}>{entry.progressStage === 'relationship_activated' ? 'Provider relationship active' : entry.progressStage === 'assessment_access_approved' ? 'Owner-approved assessment details' : entry.progressStage === 'assessment_access_ended' ? 'Assessment access ended' : entry.progressStage === 'contact_closed' || entry.progressStage === 'withdrawn' || entry.progressStage === 'expired' || entry.progressStage === 'declined' ? 'Closed' : 'Limited details only'}</dd></div>
              </dl>
              {entry.progressStage === 'disclosure_decision' ? <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-950"><strong>Nothing new is shared yet.</strong> Provider interest is not a proposal, selection, crew assignment, or permission to start work.</p> : null}
            </li>
          ))}
        </ol>
      )}
      <p aria-live="polite" className="sr-only" role="status">
        {loading ? 'Refreshing provider connection progress.' : error ? 'Provider connection progress could not be refreshed.' : 'Provider connection progress is current.'}
      </p>
    </div>
  );
}

export function YardOwnerAcquisitionPage() {
  const auth = useAuth();
  const prefix = useId();
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const pendingStepFocus = useRef(false);
  const [activeStep, setActiveStep] = useState<OwnerSetupStep>(0);
  const [workspace, setWorkspace] = useState<OwnerWorkspace | null>(null);
  const [properties, setProperties] = useState<OwnerProperty[]>([]);
  const [profileName, setProfileName] = useState('');
  const [property, setProperty] = useState<PropertyDraft>(emptyProperty);
  const [addressConfirmed, setAddressConfirmed] = useState(false);
  const [authorityAttested, setAuthorityAttested] = useState(false);
  const [showPropertyForm, setShowPropertyForm] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [yardBrief, setYardBrief] = useState<OwnerYardBrief | null>(null);
  const [yardBriefDraft, setYardBriefDraft] = useState<YardBriefDraft>(emptyYardBrief);
  const [briefLoading, setBriefLoading] = useState(false);
  const [intakeMedia, setIntakeMedia] = useState<OwnerIntakeMedia[]>([]);
  const [mediaLoadState, setMediaLoadState] = useState<'idle' | 'loading' | 'unavailable'>('idle');
  const [connectionProgress, setConnectionProgress] = useState<OwnerProviderConnectionProgress[]>([]);
  const [connectionLoading, setConnectionLoading] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [shotType, setShotType] = useState<OwnerIntakeMedia['shotType']>('front_yard');
  const [replacesMediaId, setReplacesMediaId] = useState<string | undefined>();
  const [mediaSaving, setMediaSaving] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const propertyLoadVersion = useRef(0);
  const mediaLoadVersion = useRef(0);
  const loadIntakeMedia = useCallback(async (propertyId: string, propertyVersion: number) => {
    if (propertyVersion !== propertyLoadVersion.current) return;
    const version = ++mediaLoadVersion.current;
    const isCurrent = () => propertyVersion === propertyLoadVersion.current && version === mediaLoadVersion.current;
    setMediaLoadState('loading');
    try {
      const photos = await fetchOwnerIntakeMedia(propertyId);
      if (!isCurrent()) return;
      setIntakeMedia(photos);
      setMediaLoadState('idle');
    } catch {
      if (isCurrent()) setMediaLoadState('unavailable');
    }
  }, []);
  const loadSelectedProperty = useCallback(async (propertyId: string) => {
    const version = ++propertyLoadVersion.current;
    setSelectedPropertyId(propertyId);
    setYardBrief(null);
    setYardBriefDraft(emptyYardBrief);
    setIntakeMedia([]);
    setMediaLoadState('idle');
    setConnectionProgress([]);
    setBriefLoading(true);
    setError(null);
    setConnectionLoading(true);
    setConnectionError(null);
    try {
      const progressPromise = fetchOwnerProviderConnectionProgress(propertyId)
        .then((progress) => { if (version === propertyLoadVersion.current) setConnectionProgress(progress); })
        .catch((progressError: unknown) => {
          if (version !== propertyLoadVersion.current) return;
          setConnectionProgress([]);
          setConnectionError(errorMessage(progressError, 'Try again when your connection is available.'));
        });
      const loaded = await fetchOwnerYardBrief(propertyId).catch((loadError: unknown) => {
        if (isApiErrorCode(loadError, 'owner_yard_brief_not_found')) return null;
        throw loadError;
      });
      if (version !== propertyLoadVersion.current) return;
      setYardBrief(loaded);
      setYardBriefDraft(loaded ? {
        yardAreas: loaded.yardAreas,
        careGoals: loaded.careGoals,
        cadencePreference: loaded.cadencePreference,
        considerations: loaded.considerations,
      } : emptyYardBrief);
      if (loaded) await loadIntakeMedia(propertyId, version);
      await progressPromise;
      if (version !== propertyLoadVersion.current) return;
      setMediaFile(null);
      setReplacesMediaId(undefined);
      return { yardBrief: loaded };
    } catch (loadError) {
      if (version === propertyLoadVersion.current) setError(errorMessage(loadError, 'Your private yard brief could not be loaded.'));
    } finally {
      if (version === propertyLoadVersion.current) {
        setBriefLoading(false);
        setConnectionLoading(false);
      }
    }
  }, [loadIntakeMedia]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedWorkspace, loadedProperties] = await Promise.all([
        fetchOwnerWorkspace().catch((loadError: unknown) => {
          if (isApiErrorCode(loadError, 'owner_workspace_not_found')) return null;
          throw loadError;
        }),
        fetchOwnerProperties(),
      ]);
      setWorkspace(loadedWorkspace);
      setProperties(loadedProperties);
      setProfileName(loadedWorkspace?.displayName ?? '');
      setShowPropertyForm(Boolean(loadedWorkspace) && loadedProperties.length === 0);
      setActiveStep(loadedWorkspace ? 1 : 0);
      const first = ownerEntryProperty(window.location.search, loadedProperties);
      if (first) {
        const selected = await loadSelectedProperty(first.propertyId);
        if (selected) {
          const resumeDestination = ownerCareSetupResumeDestination(
            window.location.search,
            loadedProperties.length,
            selected.yardBrief?.status,
          );
          if (resumeDestination) setActiveStep(resumeDestination === 'connect_care' ? 3 : 2);
        }
      }
    } catch (loadError) {
      setError(errorMessage(loadError, 'Your private yard setup could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [loadSelectedProperty]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!pendingStepFocus.current || loading || briefLoading) return;
    stepHeadingRef.current?.focus();
    pendingStepFocus.current = false;
  }, [activeStep, briefLoading, loading]);

  useEffect(() => {
    if (loading || !auth.verifiedEmail) return;
    const stages = ['profile', 'property', 'yard_brief', 'connect_care'] as const;
    trackMarketingEvent('setup_stage_viewed', 'yard_owner', stages[activeStep]);
  }, [activeStep, auth.verifiedEmail, loading]);

  function selectStep(step: OwnerSetupStep) {
    pendingStepFocus.current = true;
    setActiveStep(step);
  }

  async function submitWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileName.trim().length < 2) {
      setError('Enter the name you want providers to see.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveOwnerWorkspace(profileName.trim());
      setWorkspace(saved);
      setShowPropertyForm(properties.length === 0);
      selectStep(1);
      setNotice('Your private profile is saved. Add the yard you want cared for.');
      trackMarketingEvent('setup_stage_completed', 'yard_owner', 'profile');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Your private profile could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  function changeAddressField(field: keyof PropertyDraft, value: string) {
    setProperty((current) => ({ ...current, [field]: value }));
    setAddressConfirmed(false);
    setNotice(null);
  }

  async function submitProperty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!addressConfirmed) {
      setError('Review the address and confirm it is correct before saving.');
      return;
    }
    if (!authorityAttested) {
      setError('Confirm that you are authorized to request care for this property.');
      return;
    }
    setSaving(true);
    try {
      const saved = await createOwnerProperty({
        ...property,
        addressConfirmed,
        authorityAttested,
      });
      setProperties((current) => [saved, ...current]);
      setProperty(emptyProperty);
      setAddressConfirmed(false);
      setAuthorityAttested(false);
      setShowPropertyForm(false);
      ++propertyLoadVersion.current;
      setSelectedPropertyId(saved.propertyId);
      setYardBrief(null);
      setYardBriefDraft(emptyYardBrief);
      setIntakeMedia([]);
      setMediaLoadState('idle');
      setConnectionProgress([]);
      setNotice(`${saved.displayName} is saved privately. No provider can see it yet.`);
      trackMarketingEvent('setup_stage_completed', 'yard_owner', 'property');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Your property could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  async function openYardBrief(propertyId: string) {
    setShowPropertyForm(false);
    setNotice(null);
    selectStep(2);
    await loadSelectedProperty(propertyId);
  }

  function navigateToStep(step: OwnerSetupStep) {
    if (step === 0) {
      selectStep(0);
      setNotice(null);
      setError(null);
      return;
    }
    if (step === 1 && workspace) {
      selectStep(1);
      setNotice(null);
      setError(null);
      return;
    }
    if ((step === 2 || step === 3) && properties.length > 0) {
      const propertyId = selectedPropertyId ?? properties[0].propertyId;
      if (step === 3 && yardBrief?.status !== 'ready') return;
      selectStep(step);
      setShowPropertyForm(false);
      setNotice(null);
      setError(null);
      if (propertyId !== selectedPropertyId) void loadSelectedProperty(propertyId);
    }
  }

  async function refreshConnectionProgress() {
    if (!selectedPropertyId) return;
    setConnectionLoading(true);
    setConnectionError(null);
    try {
      setConnectionProgress(await fetchOwnerProviderConnectionProgress(selectedPropertyId));
    } catch (loadError) {
      setConnectionError(errorMessage(loadError, 'Try again when your connection is available.'));
    } finally {
      setConnectionLoading(false);
    }
  }

  function toggleBriefValue(field: 'yardAreas' | 'careGoals', value: string) {
    setYardBriefDraft((current) => ({
      ...current,
      [field]: current[field].includes(value)
        ? current[field].filter((item) => item !== value)
        : [...current[field], value],
    }));
    setNotice(null);
  }

  async function saveBrief(status: OwnerYardBrief['status']) {
    if (!selectedPropertyId) return;
    if (status === 'ready' && (yardBriefDraft.yardAreas.length === 0 || yardBriefDraft.careGoals.length === 0)) {
      setError('Choose at least one yard area and one care goal before marking the brief ready.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    const propertyVersion = propertyLoadVersion.current;
    try {
      const saved = await saveOwnerYardBrief(selectedPropertyId, { ...yardBriefDraft, status });
      if (propertyVersion !== propertyLoadVersion.current) return;
      setYardBrief(saved);
      setNotice(status === 'ready'
        ? `Yard brief version ${saved.version} is ready and still private.`
        : `Private draft version ${saved.version} is saved.`);
      if (status === 'ready') {
        trackMarketingEvent('setup_stage_completed', 'yard_owner', 'yard_brief_ready');
        await loadIntakeMedia(selectedPropertyId, propertyVersion);
      }
    } catch (saveError) {
      if (propertyVersion === propertyLoadVersion.current) setError(errorMessage(saveError, 'Your private yard brief could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  async function addIntakeMedia() {
    if (!selectedPropertyId || !mediaFile) {
      setError('Choose a photograph before adding it to the private yard brief.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mediaFile.type)) {
      setError('Choose a JPEG, PNG, GIF, or WebP image.');
      return;
    }
    if (mediaFile.size > 20 * 1024 * 1024) {
      setError('Choose an image smaller than 20 MB.');
      return;
    }
    setMediaSaving(true);
    setError(null);
    setNotice(null);
    try {
      const upload = await createOwnerIntakeMediaUpload(
        selectedPropertyId,
        mediaFile,
        shotType,
        replacesMediaId,
      );
      await uploadOwnerIntakeMediaFile(upload, mediaFile);
      const completed = await completeOwnerIntakeMediaUpload(
        selectedPropertyId,
        upload.media.mediaId,
        mediaFile,
      );
      setIntakeMedia(await fetchOwnerIntakeMedia(selectedPropertyId));
      setMediaFile(null);
      setReplacesMediaId(undefined);
      setFileInputKey((current) => current + 1);
      setNotice(completed.status === 'ready'
        ? 'The photograph is saved privately. No provider can see it yet.'
        : 'The photograph is private and still processing. You can leave this page and check again later.');
    } catch (saveError) {
      setError(errorMessage(saveError, 'The private photograph could not be saved. Your brief is unchanged.'));
      if (selectedPropertyId) {
        try { setIntakeMedia(await fetchOwnerIntakeMedia(selectedPropertyId)); } catch { /* preserve the actionable upload error */ }
      }
    } finally {
      setMediaSaving(false);
    }
  }

  async function retryMedia(mediaId: string) {
    if (!selectedPropertyId) return;
    setMediaSaving(true);
    setError(null);
    try {
      const media = await completeOwnerIntakeMediaUpload(
        selectedPropertyId,
        mediaId,
      );
      setIntakeMedia((current) => current.map((item) => item.mediaId === mediaId ? media : item));
      setNotice(media.status === 'ready' ? 'Photo processing is complete.' : 'The photo is still processing privately.');
    } catch (retryError) {
      setError(errorMessage(retryError, 'Photo processing status could not be refreshed.'));
    } finally {
      setMediaSaving(false);
    }
  }

  async function removeMedia(mediaId: string) {
    if (!selectedPropertyId || !window.confirm('Delete this private yard photograph? This cannot be undone.')) return;
    setMediaSaving(true);
    setError(null);
    try {
      await deleteOwnerIntakeMedia(selectedPropertyId, mediaId);
      setIntakeMedia((current) => current.filter((item) => item.mediaId !== mediaId));
      setNotice('The private photograph was deleted.');
    } catch (deleteError) {
      setError(errorMessage(deleteError, 'The private photograph could not be deleted.'));
    } finally {
      setMediaSaving(false);
    }
  }

  const inputId = (name: string) => `${prefix}-${name}`;
  const stepHeadingId = inputId(`step-${activeStep}-title`);
  const selectedProperty = properties.find((item) => item.propertyId === selectedPropertyId);
  const disclosureRelevant = connectionProgress.some((entry) => [
    'disclosure_decision',
    'assessment_access_approved',
    'assessment_access_ended',
    'relationship_activated',
  ].includes(entry.progressStage));
  const assessmentRelevant = connectionProgress.some((entry) => [
    'assessment_access_approved',
    'assessment_access_ended',
    'relationship_activated',
  ].includes(entry.progressStage));

  if (new URLSearchParams(window.location.search).get('view') === 'tasks' && workspace && properties.length && auth.verifiedEmail) {
    return <main className="mx-auto max-w-2xl space-y-4 p-5">
      <a className="underline" href="/app">Return to workspace</a>
      <h1 className="text-3xl font-bold">Tasks for your yard</h1>
      <label>Property<select className="block min-h-11 w-full rounded border p-2" value={selectedPropertyId ?? ''} onChange={(event) => void loadSelectedProperty(event.target.value)}>
        <option value="" disabled>Choose your property</option>
        {properties.map((yard) => <option value={yard.propertyId} key={yard.propertyId}>{yard.displayName} · {yard.addressLine1}</option>)}
      </select></label>
      {briefLoading ? <p role="status">Loading property…</p> : selectedPropertyId && <VisitTaskRequests key={selectedPropertyId} property={selectedPropertyId} connected={Boolean(selectedProperty?.connectedPropertyIds?.length)} photos={intakeMedia} />}
    </main>;
  }

  return (
    <main className="min-h-[calc(100vh-2.6rem)] bg-bone text-slate-950">
      <header className="relative overflow-hidden bg-emerald-950 text-white">
        <div className="absolute inset-0 opacity-20 [background:radial-gradient(circle_at_80%_10%,#fbbf24,transparent_35%)]" />
        <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <a aria-label={`${APP_DISPLAY_NAME} home`} className="rounded-lg text-sand focus:outline-none focus:ring-2 focus:ring-sky" href="/">
            <ProductBrand />
          </a>
          <a className="rounded-lg px-3 py-2 text-sm font-bold text-emerald-100 hover:bg-white/10 hover:text-white" href="/app">
            My workspace
          </a>
        </div>
        <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-4 sm:px-6 lg:px-8">
          <p className="text-xs font-black uppercase tracking-[0.22em] text-amber-300">Private yard setup</p>
          <h1 className="mt-3 max-w-3xl font-display text-3xl font-bold tracking-tight sm:text-5xl">
            Tell us about the yard. You choose who sees it.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-emerald-100 sm:text-lg">
            Start with your property, then build a clear care brief and connect a yard-care company when you are ready.
          </p>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:px-8">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-paper p-5 shadow-yardfolio-md sm:p-8" aria-labelledby={stepHeadingId}>
          <Progress
            activeStep={activeStep}
            briefReady={yardBrief?.status === 'ready'}
            onNavigate={navigateToStep}
            propertyCount={properties.length}
            workspace={Boolean(workspace)}
          />
          <div aria-live="polite" className="mt-6">
            {notice ? <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-950">{notice}</p> : null}
          </div>
          {error ? (
            <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-4" role="alert">
              <p className="font-bold text-rose-950">We couldn’t complete that step.</p>
              <p className="mt-1 text-sm text-rose-900">{error}</p>
              {loading ? null : (
                <button className="mt-3 min-h-11 rounded-lg border border-rose-400 px-4 text-sm font-bold text-rose-950 hover:bg-rose-100" onClick={() => void load()} type="button">
                  Reload my setup
                </button>
              )}
            </div>
          ) : null}

          {loading ? (
            <div className="grid min-h-64 place-items-center" role="status">
              <h2 className="sr-only" id={stepHeadingId}>Loading yard setup</h2>
              <p className="font-bold text-slate-600">Loading your private yard setup…</p>
            </div>
          ) : !auth.verifiedEmail ? (
            <div className="py-8">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-amber-700">Email verification needed</p>
              <h2 className="mt-3 text-2xl font-black outline-none" id={stepHeadingId} ref={stepHeadingRef} tabIndex={-1}>Verify your email before adding a property.</h2>
              <p className="mt-3 max-w-xl leading-7 text-slate-600">
                We use a verified email to protect your private address and return you to this setup safely. Verify through your sign-in account, then refresh access here.
              </p>
              <button className="mt-5 min-h-12 rounded-xl bg-emerald-800 px-5 font-bold text-white hover:bg-emerald-700" onClick={() => void auth.refreshAccess()} type="button">
                I verified my email
              </button>
            </div>
          ) : activeStep === 0 ? (
            <form className="mt-7" onSubmit={(event) => void submitWorkspace(event)}>
              <p className={stepLabelClass}>Step 1 of 4</p>
              <h2 className={stepHeadingClass} id={stepHeadingId} ref={stepHeadingRef} tabIndex={-1}>Create your private profile</h2>
              <p className="mt-2 max-w-2xl leading-7 text-slate-600">
                Your email is verified as <strong className="text-slate-800">{auth.verifiedEmail}</strong>. A provider will see your name only after you approve a connection.
              </p>
              <Field
                autoComplete="name"
                className="mt-6 max-w-xl"
                id={inputId('profile-name')}
                label="Your name"
                onChange={setProfileName}
                required
                value={profileName}
              />
              <div className={sectionActionsClass}>
                <button className="min-h-12 rounded-xl bg-emerald-800 px-6 font-black text-white shadow-sm hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60" disabled={saving} type="submit">
                  {saving ? 'Saving…' : workspace ? 'Save changes and continue' : 'Save and add my property'}
                </button>
                {workspace ? <button className={backButtonClass} onClick={() => navigateToStep(1)} type="button">Cancel</button> : null}
              </div>
            </form>
          ) : (
            <div className="mt-7">
              {activeStep === 1 ? <div className={headingRowClass}>
                <div>
                  <p className={stepLabelClass}>Step 2 of 4</p>
                  <h2 className={stepHeadingClass} id={stepHeadingId} ref={stepHeadingRef} tabIndex={-1}>Your properties</h2>
                  <p className="mt-2 text-sm text-slate-600">Private to {workspace?.displayName ?? 'you'} until a provider connection is approved.</p>
                </div>
                {properties.length > 0 && !showPropertyForm ? (
                  <button className="min-h-11 rounded-xl border border-emerald-800 px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-50" onClick={() => { setShowPropertyForm(true); setSelectedPropertyId(null); }} type="button">
                    Add another property
                  </button>
                ) : null}
              </div> : null}

              {activeStep === 1 && properties.length > 0 ? (
                <ul className="mt-6 grid gap-3" aria-label="Private properties">
                  {properties.map((item) => (
                    <li className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4" key={item.propertyId}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong>{item.displayName}</strong>
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-black uppercase tracking-wide text-emerald-800">{item.addressStatus === 'owner_confirmed' ? 'Address confirmed' : 'Address needs review'}</span>
                      </div>
                      <p className="mt-2 text-sm text-slate-700">{item.addressLine1}{item.addressLine2 ? `, ${item.addressLine2}` : ''}</p>
                      <p className="text-sm text-slate-600">{item.city}, {item.region} {item.postalCode}</p>
                      <button className="mt-3 min-h-11 rounded-xl border border-emerald-800 px-4 text-sm font-bold text-emerald-900 hover:bg-white" onClick={() => void openYardBrief(item.propertyId)} type="button">
                        Build or review yard brief
                      </button>
                      <PropertyAerialReference key={item.version} property={item} />
                    </li>
                  ))}
                </ul>
              ) : null}

              {activeStep === 1 && showPropertyForm ? (
                <form className="mt-7 border-t border-slate-200 pt-7" onSubmit={(event) => void submitProperty(event)}>
                  <h3 className="text-xl font-black">Add a property</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">Use the service address. {APP_DISPLAY_NAME} will not publish it or share it with a provider at this step.</p>
                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <Field className="sm:col-span-2" id={inputId('property-name')} label="Property nickname" onChange={(value) => setProperty((current) => ({ ...current, displayName: value }))} required value={property.displayName} />
                    <Field autoComplete="address-line1" className="sm:col-span-2" id={inputId('address-1')} label="Street address" onChange={(value) => changeAddressField('addressLine1', value)} required value={property.addressLine1} />
                    <Field autoComplete="address-line2" className="sm:col-span-2" id={inputId('address-2')} label="Apartment, suite, or unit" onChange={(value) => changeAddressField('addressLine2', value)} value={property.addressLine2 ?? ''} />
                    <Field autoComplete="address-level2" id={inputId('city')} label="City" onChange={(value) => changeAddressField('city', value)} required value={property.city} />
                    <Field autoComplete="address-level1" id={inputId('region')} label="State or region" onChange={(value) => changeAddressField('region', value)} required value={property.region} />
                    <Field autoComplete="postal-code" id={inputId('postal')} label="ZIP or postal code" onChange={(value) => changeAddressField('postalCode', value)} required value={property.postalCode} />
                    <Field id={inputId('area')} label="General area" hint="Optional, for example Central Phoenix" onChange={(value) => setProperty((current) => ({ ...current, coarseArea: value }))} value={property.coarseArea ?? ''} />
                  </div>
                  <PropertyAddressReview
                    key={JSON.stringify([property.addressLine1, property.addressLine2, property.city, property.region, property.postalCode])}
                    address={{ ...property, addressConfirmed, authorityAttested }}
                  />
                  <fieldset className="mt-6 grid gap-3">
                    <legend className="text-sm font-black text-slate-800">Confirm before saving</legend>
                    <label className={stackedOptionClass}>
                      <input checked={addressConfirmed} className="mt-1 h-5 w-5 accent-emerald-700" onChange={(event) => setAddressConfirmed(event.target.checked)} type="checkbox" />
                      <span className="text-sm leading-6"><strong>I reviewed this address and it is correct.</strong> Editing an address field will require confirmation again.</span>
                    </label>
                    <label className={stackedOptionClass}>
                      <input checked={authorityAttested} className="mt-1 h-5 w-5 accent-emerald-700" onChange={(event) => setAuthorityAttested(event.target.checked)} type="checkbox" />
                      <span className="text-sm leading-6"><strong>I am authorized to request yard care for this property.</strong></span>
                    </label>
                  </fieldset>
                  <div className={sectionActionsClass}>
                    <button className={saveButtonClass} disabled={saving} type="submit">
                      {saving ? 'Saving property…' : 'Save private property'}
                    </button>
                    {properties.length > 0 ? (
                      <button className={backButtonClass} onClick={() => setShowPropertyForm(false)} type="button">Cancel</button>
                    ) : null}
                    <button className={backButtonClass} onClick={() => navigateToStep(0)} type="button">Back to your details</button>
                  </div>
                </form>
              ) : (activeStep === 2 || activeStep === 3) && selectedPropertyId ? (
                <div className="mt-7">
                  {briefLoading ? (
                    <div className="py-8" role="status">
                      <h2 className="sr-only" id={stepHeadingId}>Loading {activeStep === 2 ? 'yard brief' : 'provider connection'}</h2>
                      <p className="font-bold text-slate-600">Loading your private yard brief…</p>
                    </div>
                  ) : (
                    <>
                      {activeStep === 2 ? <>
                      <div className={headingRowClass}>
                        <div>
                          <p className={stepLabelClass}>Step 3 of 4</p>
                          <h2 className={stepHeadingClass} id={stepHeadingId} ref={stepHeadingRef} tabIndex={-1}>Describe the yard and the care you want</h2>
                          <p className={stepDescriptionClass}>This is your starting brief—not a measurement, diagnosis, price, work order, or provider instruction.</p>
                        </div>
                        {yardBrief ? <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black uppercase tracking-wide text-emerald-800">Version {yardBrief.version} · {yardBrief.status}</span> : null}
                      </div>
                      <fieldset className="mt-6">
                        <legend className={sectionHeadingClass}>Which areas need care?</legend>
                        <p className="mt-1 text-xs leading-5 text-slate-500">Choose all that apply. A provider still confirms the actual scope.</p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {yardAreaOptions.map((option) => <label className={inlineOptionClass} key={option}><input checked={yardBriefDraft.yardAreas.includes(option)} className="h-5 w-5 accent-emerald-700" onChange={() => toggleBriefValue('yardAreas', option)} type="checkbox" /><span className="text-sm font-semibold">{option}</span></label>)}
                        </div>
                      </fieldset>
                      <fieldset className="mt-6">
                        <legend className={sectionHeadingClass}>What would you like help with?</legend>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {careGoalOptions.map((option) => <label className={inlineOptionClass} key={option}><input checked={yardBriefDraft.careGoals.includes(option)} className="h-5 w-5 accent-emerald-700" onChange={() => toggleBriefValue('careGoals', option)} type="checkbox" /><span className="text-sm font-semibold">{option}</span></label>)}
                        </div>
                      </fieldset>
                      <div className="mt-6 grid gap-5">
                        <label className="block" htmlFor={inputId('cadence')}><span className={fieldLabelClass}>Preferred care cadence</span><select className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base focus:border-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-100" id={inputId('cadence')} onChange={(event) => setYardBriefDraft((current) => ({ ...current, cadencePreference: event.target.value as OwnerYardBrief['cadencePreference'] }))} value={yardBriefDraft.cadencePreference}><option value="provider_recommendation">I’d like a provider recommendation</option><option value="one_time">One-time care</option><option value="weekly">Weekly</option><option value="every_two_weeks">Every two weeks</option><option value="monthly">Monthly</option></select></label>
                        <label className="block" htmlFor={inputId('considerations')}><span className={fieldLabelClass}>Access, pets, concerns, or priorities</span><span className={fieldHintClass}>Optional. Do not include alarm codes or other secrets.</span><textarea className="mt-2 min-h-32 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base focus:border-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-100" id={inputId('considerations')} maxLength={1500} onChange={(event) => setYardBriefDraft((current) => ({ ...current, considerations: event.target.value }))} value={yardBriefDraft.considerations} /></label>
                      </div>
                      <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-950"><strong className="block">Private until you approve a provider</strong>The exact address and this brief remain in your owner workspace. Saving does not request service or share anything.</div>
                      <div className={sectionActionsClass}>
                        <button className={saveButtonClass} disabled={saving} onClick={() => void saveBrief('ready')} type="button">{saving ? 'Saving…' : 'Save ready brief'}</button>
                        <button className="min-h-12 rounded-xl border border-slate-300 px-5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60" disabled={saving} onClick={() => void saveBrief('draft')} type="button">Save private draft</button>
                        <button className={backButtonClass} disabled={saving || mediaSaving} onClick={() => navigateToStep(1)} type="button">{yardBrief?.status === 'ready' ? 'Finish for now — back to properties' : 'Back to properties'}</button>
                      </div>
                      {yardBrief?.status === 'ready' ? (
                        <p className="mt-3 text-sm leading-6 text-slate-600">
                          Your saved yard brief is available whenever you return. Photographs and connecting a care company are optional.
                        </p>
                      ) : null}
                      {yardBrief?.status === 'ready' && <a href={`/app/yard-owner?view=tasks&property=${encodeURIComponent(selectedPropertyId ?? '')}`} className="yardfolio-button-secondary">Tasks for your yard</a>}
                      {yardBrief?.status === 'ready' || intakeMedia.length > 0 || mediaLoadState !== 'idle' ? (
                        <section
                          aria-labelledby={inputId('photo-title')}
                          className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-5"
                        >
                          <p className={photoEyebrowClass}>
                            Optional photographs
                          </p>
                          <h4 className="mt-2 text-xl font-black text-slate-900" id={inputId('photo-title')}>
                            Add useful views without diagnosing the yard
                          </h4>
                          <p className={detailDescriptionClass}>
                            Photos stay private with this property. They are optional, and you will review them
                            again before sharing with any provider.
                          </p>

                          {mediaLoadState === 'loading' ? (
                            <p className="mt-5 text-sm text-slate-700" role="status">Loading private photographs…</p>
                          ) : mediaLoadState === 'unavailable' ? (
                            <div className="mt-5 rounded-xl border border-amber-300 bg-white p-4">
                              <p className="text-sm text-amber-950" role="alert">
                                Private photographs could not be loaded. Your saved yard brief is unchanged.
                              </p>
                              <button
                                className="mt-3 min-h-11 rounded-lg border border-emerald-800 px-3 text-sm font-bold text-emerald-900 hover:bg-emerald-50"
                                onClick={() => { if (selectedPropertyId) void loadIntakeMedia(selectedPropertyId, propertyLoadVersion.current); }}
                                type="button"
                              >
                                Retry photographs
                              </button>
                            </div>
                          ) : <>
                          {intakeMedia.length > 0 ? (
                            <ul aria-label="Private yard photographs" className="mt-5 grid gap-3">
                              {intakeMedia.map((media) => {
                                const shot = shotTypeOptions.find((option) => option.value === media.shotType);
                                const previewUrl = media.uploadMode === 'local-placeholder'
                                  ? undefined
                                  : media.thumbnailUrl ?? media.displayUrl;
                                return (
                                  <li className="rounded-xl border border-amber-200 bg-white p-4" key={media.mediaId}>
                                    <div className="grid gap-4 sm:grid-cols-[7rem_minmax(0,1fr)]">
                                      {previewUrl ? (
                                        <img
                                          alt={`${shot?.label ?? 'Yard photograph'} preview`}
                                          className="h-28 w-full rounded-lg bg-slate-100 object-cover sm:w-28"
                                          src={previewUrl}
                                        />
                                      ) : (
                                        <div
                                          aria-hidden="true"
                                          className="flex h-28 items-center justify-center rounded-lg bg-slate-100 text-3xl text-slate-400 sm:w-28"
                                        >
                                          ◫
                                        </div>
                                      )}
                                      <div className="min-w-0">
                                        <div className={detailRowClass}>
                                          <div className="min-w-0">
                                            <strong className="block">{shot?.label ?? 'Yard photograph'}</strong>
                                            <span className="mt-1 block break-all text-xs text-slate-500">{media.fileName}</span>
                                            <span className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-black uppercase tracking-wide text-slate-700">
                                              {media.status === 'pending_upload' ? 'Upload incomplete' : media.status}
                                            </span>
                                          </div>
                                          <div className="flex flex-wrap gap-2">
                                            {media.status === 'ready' && yardBrief?.status === 'ready' ? (
                                              <button
                                                className={photoActionClass}
                                                onClick={() => {
                                                  setShotType(media.shotType);
                                                  setReplacesMediaId(media.mediaId);
                                                  setMediaFile(null);
                                                  setFileInputKey((current) => current + 1);
                                                }}
                                                type="button"
                                              >
                                                Replace
                                              </button>
                                            ) : null}
                                            {media.status === 'processing' ? (
                                              <button
                                                className={photoActionClass}
                                                disabled={mediaSaving}
                                                onClick={() => void retryMedia(media.mediaId)}
                                                type="button"
                                              >
                                                Check processing
                                              </button>
                                            ) : null}
                                            <button
                                              className="min-h-11 rounded-lg border border-rose-300 px-3 text-xs font-bold text-rose-800 hover:bg-rose-50"
                                              disabled={mediaSaving}
                                              onClick={() => void removeMedia(media.mediaId)}
                                              type="button"
                                            >
                                              Delete
                                            </button>
                                          </div>
                                        </div>
                                        {media.status === 'pending_upload' ? (
                                          <p className="mt-3 text-xs leading-5 text-amber-900">
                                            The upload did not finish. Delete this entry and add the photo again when ready.
                                          </p>
                                        ) : media.status === 'processing' ? (
                                          <p className={photoNoteClass}>
                                            {APP_DISPLAY_NAME} is checking the image and preparing a private preview. It is not
                                            available for sharing.
                                          </p>
                                        ) : media.status === 'rejected' ? (
                                          <p className="mt-3 text-xs leading-5 text-rose-800">
                                            This file could not be accepted as a safe supported image. Delete it and
                                            choose another photograph.
                                          </p>
                                        ) : media.status === 'replaced' ? (
                                          <p className={photoNoteClass}>
                                            This older photo is no longer active. Delete it when you no longer need it.
                                          </p>
                                        ) : null}
                                      </div>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : (
                            <p className="mt-5 rounded-xl border border-dashed border-amber-300 bg-white/60 p-4 text-sm text-slate-700">
                              No photographs added. Your ready yard brief is complete without them.
                            </p>
                          )}

                          {yardBrief?.status !== 'ready' ? (
                            <p className="mt-5 rounded-xl border border-amber-300 bg-white p-4 text-sm leading-6 text-amber-950">
                              Your latest brief is a draft. Existing photos remain private and deletable; mark the
                              current brief ready before adding or replacing a photo.
                            </p>
                          ) : (
                            <><div className="mt-5 grid gap-4 rounded-xl bg-white p-4 sm:grid-cols-2">
                            <label className="block" htmlFor={inputId('shot-type')}>
                              <span className={fieldLabelClass}>Guided view</span>
                              <select
                                className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                                id={inputId('shot-type')}
                                onChange={(event) => {
                                  setShotType(event.target.value as OwnerIntakeMedia['shotType']);
                                  setReplacesMediaId(undefined);
                                }}
                                value={shotType}
                              >
                                {shotTypeOptions.map((option) => (
                                  <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                              </select>
                              <span className="mt-2 block text-xs leading-5 text-slate-500">
                                {shotTypeOptions.find((option) => option.value === shotType)?.guidance}
                              </span>
                            </label>
                            <label className="block" htmlFor={inputId('photo-file')}>
                              <span className={fieldLabelClass}>Choose photograph</span>
                              <input
                                accept="image/jpeg,image/png,image/gif,image/webp"
                                className="mt-2 block min-h-12 w-full rounded-xl border border-slate-300 bg-white p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-100 file:px-3 file:py-2 file:font-bold file:text-emerald-900"
                                id={inputId('photo-file')}
                                key={fileInputKey}
                                onChange={(event) => setMediaFile(event.target.files?.[0] ?? null)}
                                type="file"
                              />
                            </label>
                            </div>
                          {replacesMediaId ? (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-amber-900">
                              <span>The original stays active until its replacement finishes successfully.</span>
                              <button
                                className="min-h-11 rounded-lg px-3 text-amber-950 hover:bg-white"
                                onClick={() => {
                                  setReplacesMediaId(undefined);
                                  setMediaFile(null);
                                  setFileInputKey((current) => current + 1);
                                }}
                                type="button"
                              >
                                Cancel replacement
                              </button>
                            </div>
                          ) : null}
                            <div className="mt-4 flex flex-wrap gap-3">
                            <button
                              className="min-h-12 rounded-xl bg-emerald-800 px-5 font-black text-white disabled:opacity-60"
                              disabled={mediaSaving || !mediaFile}
                              onClick={() => void addIntakeMedia()}
                              type="button"
                            >
                              {mediaSaving
                                ? 'Saving photograph…'
                                : replacesMediaId
                                  ? 'Upload replacement'
                                  : 'Add private photograph'}
                            </button>
                            <button
                              className="min-h-12 rounded-xl px-4 font-bold text-slate-700 hover:bg-white"
                              onClick={() => {
                                setNotice('Your saved yard brief is ready. Opening this step does not send an invitation or change sharing permissions.');
                                selectStep(3);
                              }}
                              type="button"
                            >
                              Continue to connect care
                            </button>
                            </div></>
                          )}
                          </>}
                        </section>
                      ) : null}
                      </> : <>
                      <p className={stepLabelClass}>Optional next step</p>
                      <h2 className={stepHeadingClass} id={stepHeadingId} ref={stepHeadingRef} tabIndex={-1}>Connect care</h2>
                      <p className={stepDescriptionClass}>When you are ready, invite a yard-care company you know. You can keep using your private yard brief without connecting a company.</p>
                      <button className="min-h-11 rounded-xl px-4 text-sm font-bold text-slate-700 hover:bg-slate-100" onClick={() => navigateToStep(2)} type="button">
                        ← Back to yard brief
                      </button>
                      <ConnectionProgress entries={connectionProgress} error={connectionError} loading={connectionLoading} onRefresh={() => void refreshConnectionProgress()} />
                      {!connectionError && !connectionLoading && selectedProperty && workspace && yardBrief?.status === 'ready' ? (
                        <OwnerProviderInvitationPanel
                          brief={yardBrief}
                          connections={connectionProgress}
                          onChanged={refreshConnectionProgress}
                          property={selectedProperty}
                          workspace={workspace}
                        />
                      ) : null}
                      {!connectionError && !disclosureRelevant ? (
                        <section aria-labelledby={inputId('later-stages-title')} className="mt-7 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                          <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">Later stages</p>
                          <h3 className="mt-2 text-lg font-black text-slate-900" id={inputId('later-stages-title')}>What happens after a company responds?</h3>
                          <ol className="mt-4 grid gap-3 text-sm leading-6 text-slate-600 sm:grid-cols-3">
                            <li><strong className="block text-slate-900">1. Review interest</strong>The company first sees only the limited invitation.</li>
                            <li><strong className="block text-slate-900">2. Approve assessment details</strong>You separately choose whether to share an address, brief details, contact route, access notes, or selected photos.</li>
                            <li><strong className="block text-slate-900">3. Decide on service</strong>A proposal and first service window still require your review.</li>
                          </ol>
                        </section>
                      ) : null}
                      {selectedPropertyId && disclosureRelevant ? <OwnerProviderDisclosurePanel connections={connectionProgress} onChanged={refreshConnectionProgress} propertyId={selectedPropertyId} /> : null}
                      {selectedPropertyId && assessmentRelevant ? <OwnerProviderAssessmentPanel connections={connectionProgress} propertyId={selectedPropertyId} /> : null}
                      </>}
                    </>
                  )}
                </div>
              ) : properties.length > 0 ? (
                <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                  <p className={photoEyebrowClass}>Next step</p>
                  <h3 className="mt-2 font-black text-slate-900">Build the private yard brief</h3>
                  <p className={detailDescriptionClass}>Choose a saved property to describe its areas, goals, cadence, and considerations. Nothing is shared with a provider.</p>
                </div>
              ) : null}
            </div>
          )}
        </section>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start" aria-label="Privacy and process information">
          <section className="rounded-3xl bg-emerald-950 p-6 text-white shadow-xl shadow-emerald-950/10">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-amber-300">Private by default</p>
            <h2 className="mt-3 text-xl font-black">You control each connection.</h2>
            <ul className="mt-5 space-y-4 text-sm leading-6 text-emerald-100">
              <li><strong className="block text-white">Not a public listing</strong>Your exact address stays in your private workspace.</li>
              <li><strong className="block text-white">No crew assignment</strong>You choose a provider company; that company manages its crews.</li>
              <li><strong className="block text-white">Review before sharing</strong>Photos and property details require a separate provider approval.</li>
            </ul>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-black">What happens next?</h2>
            <ol className="mt-4 space-y-3 text-sm leading-6 text-slate-600">
              <li><strong className="text-slate-900">1. Describe the care</strong><br />Create a practical brief for the yard.</li>
              <li><strong className="text-slate-900">2. Connect a company</strong><br />Invite one you know before broader discovery.</li>
              <li><strong className="text-slate-900">3. Agree on service</strong><br />Review an assessment and provider-authored proposal.</li>
            </ol>
          </section>
        </aside>
      </div>
    </main>
  );
}
