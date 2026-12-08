import { CrewLeadHome } from './CrewLeadHome';
import type { CrewRouteOverview } from '../domain/dayPlans';
import type { WorkspacePersona, WorkspaceView } from '../workspaces/core/types';
import {
  homeContinuityStatus,
  homeGreeting,
  homeProgressSummary,
  homePriorityStatus,
  homeRouteIsCurrent,
  personaHomeHeadline,
  personaHomePromise,
  personaProgressLanguage,
  workspaceHomeActions,
} from '../workspaces/features/home/workspaceHome';
import type { CustomerPortalReadState } from '../workspaces/features/customer/customerWorkspace';
import type { ManagerTodayQueueItem } from '../domain/managerTodayQueue';
import {
  OWNER_ACQUISITION_PATH,
  OWNER_CARE_SETUP_RESUME_PATH,
} from '../domain/ownerAcquisitionRoute';
import { ProductBrand } from './ProductBrand';
import { ManagerTodayQueue, type ManagerTodayQueueState } from './ManagerTodayQueue';
import { WorkspaceIcon } from './WorkspaceIcon';
import { WorkspaceStatusBadge, WorkspaceStatusNotice } from './WorkspaceStatus';

export function WorkspaceHomePanel({
  assignedJobCount,
  completedJobCount,
  hasSelectedJob,
  hasWorkspaceRole,
  managerTodayQueue,
  onOpen,
  onOpenStop,
  pendingChangeCount,
  persona,
  portalReadState = 'ready',
  routeOverview = { source: 'loading', totalStops: 0, completedStops: 0 },
  signedInName,
}: {
  assignedJobCount: number;
  completedJobCount: number;
  hasSelectedJob: boolean;
  hasWorkspaceRole: boolean;
  managerTodayQueue?: {
    items: ManagerTodayQueueItem[];
    state: ManagerTodayQueueState;
    onOpenAll: () => void;
    onOpenItem: (item: ManagerTodayQueueItem) => void;
  };
  onOpenStop?: (id: string) => void;
  onOpen: (view: WorkspaceView) => void;
  pendingChangeCount: number;
  persona: WorkspacePersona;
  portalReadState?: CustomerPortalReadState;
  routeOverview?: CrewRouteOverview;
  signedInName: string;
}) {
  if (!hasWorkspaceRole) {
    return (
      <section className="mx-auto grid max-w-3xl gap-4 lg:grid-cols-2" aria-labelledby="workspace-access-heading">
        <WorkspaceStatusNotice
          detail="This signed-in account has no active organization membership. Ask an organization owner to send a new invitation or restore the membership before opening protected work."
          role="alert"
          title="No active workspace role"
          tone="warning"
        />
        <article className="yardfolio-card p-5 text-sm text-slate-600">
          <p className="yardfolio-eyebrow">Signed-in identity</p>
          <h2 className="mt-2 font-display text-2xl font-black text-forest" id="workspace-access-heading">
            {signedInName}
          </h2>
          <p className="mt-2 leading-6">
            Workspace navigation remains limited to Home until active access is assigned and verified.
          </p>
        </article>
      </section>
    );
  }

  if (persona.id === 'crew-lead') {
    return <CrewLeadHome route={routeOverview} pending={pendingChangeCount} onOpen={onOpen} onOpenStop={onOpenStop} />;
  }
  const actions = workspaceHomeActions(persona, hasSelectedJob);
  const primaryAction = actions[0];
  const secondaryActions = actions.slice(1);
  const now = new Date();
  const isCrew = persona.id === 'crew-member';
  const progressSummary = homeProgressSummary({
    assignedJobCount,
    completedJobCount,
    hasWorkspaceRole,
    personaId: persona.id,
    portalReadState,
    routeOverview,
  });
  const displayedTotal = progressSummary.total;
  const displayedCompleted = progressSummary.completed;
  const continuityStatus = homeContinuityStatus(persona.id, portalReadState, routeOverview);
  const ownerSetupRecommended = persona.id === 'yard-owner'
    && portalReadState === 'access_required';
  const secondaryWorkspaceActions = ownerSetupRecommended ? actions : secondaryActions;
  const progressAvailable = progressSummary.state === 'ready';
  const progress = progressAvailable && displayedTotal > 0
    ? Math.min(100, Math.round((displayedCompleted / displayedTotal) * 100))
    : 0;
  const firstName = signedInName.split(/[\s@]/)[0] || signedInName;
  const progressLanguage = personaProgressLanguage(persona);
  const priorityStatus = homePriorityStatus({
    assignedJobCount: displayedTotal,
    completedJobCount: displayedCompleted,
    itemPlural: progressLanguage.itemPlural,
    itemSingular: progressLanguage.itemSingular,
    pendingChangeCount,
  });
  const visibleStatus = pendingChangeCount > 0 ? priorityStatus : continuityStatus ?? priorityStatus;
  const routeIsCurrent = homeRouteIsCurrent(persona.id, routeOverview);
  const actionDescription = isCrew && !routeIsCurrent
    ? 'Check the route date and ask a manager for a current plan.'
    : primaryAction?.description;
  const alertAction = pendingChangeCount > 0
    ? actions.find((action) => action.view === 'jobs') ?? primaryAction
    : primaryAction;

  return (
    <section className="grid gap-4 lg:grid-cols-12">
      {managerTodayQueue ? (
        <div className="lg:col-span-12">
          <ManagerTodayQueue {...managerTodayQueue} />
        </div>
      ) : null}
      <article className="relative min-h-[10.5rem] overflow-hidden rounded-2xl bg-emerald-950 p-4 text-white shadow-yardfolio-md lg:hidden">
        <img
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center"
          src="/brand/yardfolio-landscape-home-hero.webp"
        />
        <span className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/70 to-emerald-950/10" />
        <span className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-slate-950/80 to-transparent" />
        <div className="relative flex min-h-[8.5rem] flex-col">
          <div className="flex items-center justify-between gap-3">
            <ProductBrand className="text-sand" />
            <p className="rounded-lg border border-white/15 bg-slate-950/30 px-2.5 py-1 text-xs font-semibold text-slate-100 backdrop-blur-sm">
              {now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
            </p>
          </div>
          <div className="mt-auto max-w-sm">
            <p className="text-xs font-semibold text-emerald-200">
              {homeGreeting(now.getHours())}, {firstName}
            </p>
            <h2 className="mt-1 max-w-sm font-display text-2xl font-bold leading-tight tracking-tight">
              {personaHomeHeadline(persona)}
            </h2>
            <p className="mt-1 line-clamp-2 max-w-sm text-xs font-medium leading-5 text-slate-100">
              {personaHomePromise(persona)}
            </p>
          </div>
        </div>
      </article>

      {ownerSetupRecommended ? (
        <a
          className="group flex min-h-24 w-full items-center justify-between gap-4 rounded-2xl bg-emerald-800 p-4 text-left text-white shadow-lg shadow-emerald-950/15 lg:col-span-4"
          href={OWNER_CARE_SETUP_RESUME_PATH}
        >
          <span>
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-200">
              Recommended next
            </span>
            <span className="mt-1 block text-xl font-black">Continue care setup</span>
            <span className="mt-1 block text-xs leading-5 text-emerald-100">
              Review your property, provider connection, and any proposal waiting for you.
            </span>
          </span>
          <span
            aria-hidden="true"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15 text-2xl transition-transform group-hover:translate-x-1"
          >
            <WorkspaceIcon className="size-6" name="forward" />
          </span>
        </a>
      ) : primaryAction ? (
        <button
          className="group flex min-h-24 w-full items-center justify-between gap-4 rounded-2xl bg-emerald-800 p-4 text-left text-white shadow-lg shadow-emerald-950/15 lg:col-span-4"
          onClick={() => onOpen(primaryAction.view)}
          type="button"
        >
          <span>
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-200">
              Recommended next
            </span>
            <span className="mt-1 block text-xl font-black">{primaryAction.label}</span>
            <span className="mt-1 block text-xs leading-5 text-emerald-100">
              {actionDescription}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15 text-2xl transition-transform group-hover:translate-x-1"
          >
            <WorkspaceIcon className="size-6" name="forward" />
          </span>
        </button>
      ) : null}

      <article className="yardfolio-card p-4 lg:col-span-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
              {progressLanguage.eyebrow}
            </p>
            <p className="mt-1 text-2xl font-black text-slate-950">
              {progressAvailable ? `${displayedCompleted} of ${displayedTotal}` : 'Not available'}
            </p>
            {progressAvailable ? (
              <p className="mt-0.5 text-xs font-semibold text-slate-500">
                {progressLanguage.completed}
              </p>
            ) : null}
          </div>
          {progressAvailable ? <p className="text-lg font-black text-emerald-800">{progress}%</p> : null}
        </div>
        {progressAvailable ? (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
        ) : null}
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600">
            {progressAvailable
              ? isCrew ? `${displayedTotal} on this plan` : `${displayedTotal} ${progressLanguage.total}`
              : 'Awaiting a verified read'}
          </span>
          <WorkspaceStatusBadge tone={pendingChangeCount > 0 || !progressAvailable || (isCrew && !routeIsCurrent) ? 'warning' : 'success'}>
            {pendingChangeCount > 0
              ? `${pendingChangeCount} waiting to sync`
              : !progressAvailable ? 'Status unverified'
                : isCrew && routeOverview.source === 'local' ? 'Local preview'
                  : isCrew && !routeIsCurrent ? 'Read only'
                    : isCrew ? 'Route loaded'
                      : persona.id === 'yard-owner' ? 'Visits loaded' : 'Everything synced'}
          </WorkspaceStatusBadge>
        </div>
      </article>

      <WorkspaceStatusNotice
        className="lg:col-span-4"
        detail={visibleStatus.detail}
        title={visibleStatus.title}
        tone={visibleStatus.tone === 'attention'
          ? 'warning'
          : visibleStatus.tone === 'complete'
            ? 'success'
            : 'info'}
      >
        {ownerSetupRecommended ? (
          <a
            className="inline-flex min-h-11 items-center rounded-lg border border-current/25 bg-white/70 px-3 py-2 text-xs font-black"
            href={OWNER_CARE_SETUP_RESUME_PATH}
          >
            Open care setup
          </a>
        ) : alertAction ? (
          <button
            className="min-h-11 rounded-lg border border-current/25 bg-white/70 px-3 py-2 text-xs font-black"
            onClick={() => onOpen(alertAction.view)}
            type="button"
          >
            {pendingChangeCount > 0 ? `Review ${alertAction.label}` : `Open ${alertAction.label}`}
          </button>
        ) : null}
      </WorkspaceStatusNotice>

      {secondaryWorkspaceActions.length > 0 || persona.id === 'yard-owner' ? (
        <section className="yardfolio-card p-4 lg:col-span-12">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">
            Your workspace
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {secondaryWorkspaceActions.map((action) => (
              <button
                className="min-h-24 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left"
                key={action.view}
                onClick={() => onOpen(action.view)}
                type="button"
              >
                <WorkspaceIcon className="size-5 text-emerald-800" name={action.icon} />
                <span className="mt-2 block text-sm font-black text-slate-900">{action.label}</span>
                <span className="mt-1 line-clamp-2 block text-xs leading-4 text-slate-500">
                  {action.description}
                </span>
              </button>
            ))}
            {!ownerSetupRecommended ? (
              <a
                className="min-h-24 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left"
                href={OWNER_ACQUISITION_PATH}
              >
                <WorkspaceIcon className="size-5 text-emerald-800" name="forward" />
                <span className="mt-2 block text-sm font-black text-slate-900">
                  Set up or connect care
                </span>
                <span className="mt-1 line-clamp-2 block text-xs leading-4 text-slate-500">
                  Add a property, prepare its care brief, or continue a provider connection.
                </span>
              </a>
            ) : null}
          </div>
        </section>
      ) : null}
    </section>
  );
}
