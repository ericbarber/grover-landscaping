import { NotificationBell } from './NotificationCenter';
import { useEffect, useRef } from 'react';
import type {
  WorkspacePersona,
  WorkspacePersonaId,
  WorkspaceView,
} from '../workspaces/core/types';
import { classifyRouteDate, type CrewRouteOverview } from '../domain/dayPlans';
import { workspaceViewScrollTop } from '../workspaces/core/useWorkspaceViewNavigation';
import { ProductBrand } from './ProductBrand';
import { WorkspaceIcon } from './WorkspaceIcon';

export type MobileWorkspaceView = WorkspaceView;

interface MobileWorkspaceContextInput {
  view: MobileWorkspaceView;
  assignedJobCount: number;
  selectedCustomerName?: string;
  selectedPropertyAddress?: string;
  selectedJobStatus?: string;
  pendingChangeCount: number;
  routeOverview?: CrewRouteOverview;
  personaDescription: string;
  personaLabel: string;
}

export interface MobileWorkspaceContext {
  eyebrow: string;
  title: string;
  detail: string;
}

const workspacePersonaGroups: Array<{
  label: string;
  personaIds: WorkspacePersonaId[];
}> = [
  {
    label: 'Property customers',
    personaIds: ['yard-owner', 'property-manager'],
  },
  {
    label: 'Service teams',
    personaIds: [
      'company-owner',
      'company-manager',
      'crew-lead',
      'crew-member',
      'dispatcher',
      'billing-admin',
    ],
  },
  {
    label: 'Platform support',
    personaIds: ['support'],
  },
  {
    label: 'Other',
    personaIds: ['general'],
  },
];

function WorkspacePersonaOptions({ personas }: { personas: WorkspacePersona[] }) {
  return workspacePersonaGroups.map((group) => {
    const groupedPersonas = group.personaIds
      .map((personaId) => personas.find(({ id }) => id === personaId))
      .filter((persona): persona is WorkspacePersona => Boolean(persona));
    if (groupedPersonas.length === 0) return null;

    return (
      <optgroup key={group.label} label={group.label}>
        {groupedPersonas.map((persona) => (
          <option key={persona.id} value={persona.id}>{persona.label}</option>
        ))}
      </optgroup>
    );
  });
}

export const mobileWorkspaceScrollTop = workspaceViewScrollTop;

export function mobileWorkspaceContext(
  input: MobileWorkspaceContextInput,
): MobileWorkspaceContext {
  switch (input.view) {
    case 'home':
      return {
        eyebrow: input.personaLabel,
        title: 'Home',
        detail: input.personaDescription,
      };
    case 'route':
      return {
        eyebrow: input.routeOverview?.serviceDate
          ? classifyRouteDate(input.routeOverview.serviceDate).label
          : 'Route',
        title: 'Crew route',
        detail: input.pendingChangeCount > 0
          ? `${input.pendingChangeCount} change${input.pendingChangeCount === 1 ? '' : 's'} waiting to sync`
          : input.routeOverview?.source === 'loading' ? 'Loading crew plan'
            : input.routeOverview?.source === 'missing' ? 'No published plan'
              : input.routeOverview?.source === 'unavailable' ? 'Plan unavailable'
                : input.routeOverview?.serviceDate
                  ? classifyRouteDate(input.routeOverview.serviceDate).dateLabel
                  : 'Review the crew plan',
      };
    case 'jobs':
      return {
        eyebrow: 'Field work',
        title: 'Assigned jobs',
        detail: `${input.assignedJobCount} job${input.assignedJobCount === 1 ? '' : 's'} available`,
      };
    case 'job':
      return {
        eyebrow: input.selectedJobStatus?.replace(/_/g, ' ') ?? 'Job detail',
        title: input.selectedCustomerName ?? 'Select a job',
        detail: input.selectedPropertyAddress ?? 'Choose a job from Assigned jobs to begin.',
      };
    case 'manager':
      return {
        eyebrow: input.personaLabel,
        title: 'Operations',
        detail: input.personaDescription,
      };
    case 'customer':
      return {
        eyebrow: input.personaLabel,
        title: input.personaLabel === 'Property manager' ? 'Property portfolio' : 'My yard',
        detail: input.personaDescription,
      };
  }
}

interface MobileWorkspaceHeaderProps extends MobileWorkspaceContextInput {
  activePersonaId: WorkspacePersonaId;
  availablePersonas: WorkspacePersona[];
  onBackToJobs: () => void;
  onPersonaChange: (personaId: WorkspacePersonaId) => void;
  onSignOut?: () => void;
  signedInName: string;
}

export function MobileWorkspaceHeader({
  activePersonaId,
  availablePersonas,
  onBackToJobs,
  onPersonaChange,
  onSignOut,
  signedInName,
  ...input
}: MobileWorkspaceHeaderProps) {
  const context = mobileWorkspaceContext(input);

  return (
    <>
    <header className="sticky top-0 z-30 border-b border-emerald-900 bg-forest px-4 py-2 text-paper lg:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-3">
        <div className="min-w-0 flex-1"><ProductBrand className="text-sand" /></div>
        <NotificationBell />
        {onSignOut ? (
          <details className="group relative shrink-0">
            <summary
              aria-label="Account menu"
              className="grid min-h-11 min-w-11 cursor-pointer list-none place-items-center rounded-xl border border-slate-300 bg-paper text-sm font-black text-emerald-800 [&::-webkit-details-marker]:hidden"
            >
              {signedInName.trim().slice(0, 1).toUpperCase() || 'A'}
            </summary>
            <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-56 rounded-xl border border-slate-200 bg-paper p-3 text-left text-forest shadow-yardfolio-md">
              <p className="truncate text-sm font-black text-slate-900">{signedInName}</p>
              <p className="mt-1 truncate text-xs text-slate-500">{input.personaLabel}</p>
              {availablePersonas.length > 1 ? (
                <label className="mt-3 block text-[0.65rem] font-bold uppercase tracking-wide text-slate-500">
                  Workspace
                  <select
                    aria-label="Active workspace persona"
                    className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-paper px-2 text-sm font-semibold normal-case tracking-normal text-slate-800"
                    onChange={(event) => onPersonaChange(event.target.value as WorkspacePersonaId)}
                    value={activePersonaId}
                  >
                    <WorkspacePersonaOptions personas={availablePersonas} />
                  </select>
                </label>
              ) : null}
              <button
                className="mt-3 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-bold text-slate-700"
                onClick={onSignOut}
                type="button"
              >
                Sign out
              </button>
            </div>
          </details>
        ) : availablePersonas.length > 1 ? (
          <label className="max-w-28 shrink-0 text-right text-[0.65rem] font-bold uppercase tracking-wide text-slate-500">
            <span className="block truncate normal-case tracking-normal text-slate-700">
              {signedInName}
            </span>
            <select
              aria-label="Active workspace persona"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-paper px-2 py-2 text-xs font-semibold normal-case tracking-normal text-slate-800"
              onChange={(event) => onPersonaChange(event.target.value as WorkspacePersonaId)}
              value={activePersonaId}
            >
              <WorkspacePersonaOptions personas={availablePersonas} />
            </select>
          </label>
        ) : (
          <details className="group relative shrink-0">
            <summary aria-label="Account details" className="grid size-11 cursor-pointer list-none place-items-center rounded-full bg-paper font-bold text-forest [&::-webkit-details-marker]:hidden">
              {signedInName.trim().slice(0,1)}
            </summary>
            <div className="absolute right-0 z-50 w-52 rounded-xl bg-paper p-3 text-sm text-forest shadow-yardfolio-md">
              <p className="font-bold">{signedInName}</p><p>{input.personaLabel}</p>
            </div>
          </details>
        )}
      </div>
    </header>
    {!(activePersonaId === 'crew-lead' && input.view === 'home') && <section aria-label="Workspace overview" className="flex items-center gap-3 border-b border-slate-200 bg-paper px-4 py-3 text-forest lg:hidden">
        {input.view === 'job' ? (
          <button
            aria-label="Back to assigned jobs"
            className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-slate-300 bg-paper text-xl font-bold text-slate-800"
            onClick={onBackToJobs}
            type="button"
          >
            <WorkspaceIcon className="size-5" name="back" />
          </button>
        ) : null}
      <div className="min-w-0">
        <p className="text-xs font-bold text-emerald-700">{context.eyebrow}</p>
        <h1 className="break-words text-xl font-black">{context.title}</h1>
        <p className="break-words text-sm">{context.detail}</p>
      </div>
    </section>}
    </>
  );
}

interface MobileWorkspaceNavigationProps {
  activeView: MobileWorkspaceView;
  hasSelectedJob: boolean;
  navigationItems: WorkspacePersona['navigation'];
  onChange: (view: MobileWorkspaceView) => void;
}

interface DesktopWorkspaceNavigationProps extends MobileWorkspaceNavigationProps {
  activePersonaId: WorkspacePersonaId;
  availablePersonas: WorkspacePersona[];
  hasEnvironmentBanner?: boolean;
  onPersonaChange: (personaId: WorkspacePersonaId) => void;
  onSignOut?: () => void;
  personaLabel: string;
  signedInName: string;
}

export function DesktopWorkspaceNavigation({
  activePersonaId,
  activeView,
  availablePersonas,
  hasEnvironmentBanner = false,
  hasSelectedJob,
  navigationItems,
  onChange,
  onPersonaChange,
  onSignOut,
  personaLabel,
  signedInName,
}: DesktopWorkspaceNavigationProps) {
  return (
    <aside className={`fixed bottom-0 left-0 z-30 hidden w-60 flex-col bg-forest px-5 py-8 text-white shadow-yardfolio-md lg:flex ${hasEnvironmentBanner ? 'top-[3.25rem]' : 'top-0'}`}>
      <div className="flex items-center justify-between"><ProductBrand className="text-sand" /><NotificationBell /></div>
      <p className="mt-5 text-[0.68rem] font-black uppercase tracking-[0.16em] text-emerald-200">
        {personaLabel}
      </p>
      <nav aria-label="Desktop workspace" className="mt-7 space-y-1.5">
        {navigationItems.map((item) => {
          const disabled = item.view === 'job' && !hasSelectedJob;
          const active = activeView === item.view;

          return (
            <button
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold transition ${
                active
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-emerald-50 hover:bg-white/10 disabled:text-emerald-950/60'
              }`}
              disabled={disabled}
              key={item.view}
              onClick={() => onChange(item.view)}
              type="button"
            >
              <WorkspaceIcon className="size-5 shrink-0" name={item.icon} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="mt-auto rounded-xl border border-white/10 bg-slate-950/20 p-3">
        <p className="truncate text-sm font-black text-white">{signedInName}</p>
        <p className="mt-1 truncate text-xs text-emerald-100">{personaLabel}</p>
        {availablePersonas.length > 1 ? (
          <label className="mt-3 block text-[0.65rem] font-bold uppercase tracking-wide text-emerald-200">
            Workspace
            <select
              aria-label="Active desktop workspace persona"
              className="mt-1 block min-h-11 w-full rounded-lg border border-white/20 bg-emerald-950 px-2 text-sm font-semibold normal-case tracking-normal text-white"
              onChange={(event) => onPersonaChange(event.target.value as WorkspacePersonaId)}
              value={activePersonaId}
            >
              <WorkspacePersonaOptions personas={availablePersonas} />
            </select>
          </label>
        ) : null}
        {onSignOut ? (
          <button
            className="mt-3 min-h-11 w-full rounded-lg border border-white/20 px-3 text-left text-sm font-bold text-white hover:bg-white/10"
            onClick={onSignOut}
            type="button"
          >
            Sign out
          </button>
        ) : null}
      </div>
    </aside>
  );
}

export function MobileWorkspaceNavigation({
  activeView,
  hasSelectedJob,
  navigationItems,
  onChange,
}: MobileWorkspaceNavigationProps) {
  const navigationRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const navigation = navigationRef.current;
    if (!navigation) return;
    const root = document.documentElement;
    const updateHeight = () => {
      root.style.setProperty(
        '--yardfolio-mobile-workspace-nav-height',
        `${Math.ceil(navigation.getBoundingClientRect().height)}px`,
      );
    };
    updateHeight();
    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(updateHeight);
    observer?.observe(navigation);
    window.addEventListener('resize', updateHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateHeight);
      root.style.removeProperty('--yardfolio-mobile-workspace-nav-height');
    };
  }, [navigationItems.length]);

  return (
    <nav
      aria-label="Mobile workspace"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-paper px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_24px_rgba(15,47,40,0.10)] md:inset-y-0 md:left-0 md:right-auto md:w-24 md:border-r md:border-t-0 md:px-2 md:py-24 md:shadow-yardfolio-md lg:hidden"
      data-mobile-workspace-navigation
      ref={navigationRef}
    >
      <div
        className="mx-auto grid max-w-lg gap-1 md:flex md:h-full md:flex-col md:justify-center"
        style={{ gridTemplateColumns: `repeat(${navigationItems.length}, minmax(0, 1fr))` }}
      >
        {navigationItems.map((item) => {
          const disabled = item.view === 'job' && !hasSelectedJob;
          const active = activeView === item.view;

          return (
            <button
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-12 flex-col items-center justify-center rounded-xl px-1 text-[0.68rem] font-bold md:min-h-16 md:w-full ${
                active
                  ? 'bg-emerald-800 text-white'
                  : 'text-slate-600 hover:bg-slate-100 disabled:text-slate-300'
              }`}
              disabled={disabled}
              key={item.view}
              onClick={() => onChange(item.view)}
              type="button"
            >
              <WorkspaceIcon className="size-5" name={item.icon} />
              <span className="mt-1">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
