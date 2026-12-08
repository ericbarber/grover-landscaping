import { classifyRouteDate, type CrewRouteOverview } from '../domain/dayPlans';
import { homeContinuityStatus } from '../workspaces/features/home/workspaceHome';
import type { WorkspaceView } from '../workspaces/core/types';

export function CrewLeadHome({ route, pending, onOpen, onOpenStop }: {
  route: CrewRouteOverview;
  pending: number;
  onOpen: (view: WorkspaceView) => void;
  onOpenStop?: (id: string) => void;
}) {
  const date = classifyRouteDate(route.serviceDate ?? '');
  const verified = route.source === 'api';
  const current = verified && date.kind === 'today';
  const checkAssignments = verified && date.kind === 'past' || route.source === 'missing';
  const stop = current ? route.nextStop : undefined;
  const status = homeContinuityStatus('crew-lead', 'ready', route)!;
  const heading = stop ? stop.customerName : verified && date.kind === 'past'
    ? 'No current route' : status.title;
  const description = verified && date.kind === 'past'
    ? 'Ask your manager for today’s route before starting stops.' : status.detail;

  return <section className="mx-auto w-full max-w-3xl space-y-3" aria-labelledby="crew-home-title">
    <article className="yardfolio-card p-5 sm:p-6">
      <p className="text-sm font-bold text-emerald-800">{stop ? 'Next stop' : 'Crew route'}</p>
      <h1 id="crew-home-title" className="mt-1 break-words font-display text-3xl font-bold text-forest">{heading}</h1>
      <p className="mt-2 text-base leading-6 text-slate-700">{stop ? stop.propertyAddress : description}</p>
      {verified && <p className="mt-4 text-sm font-semibold text-slate-600">
        {date.kind === 'past' ? 'Past route · ' : ''}{date.dateLabel} · {route.completedStops} of {route.totalStops} stops finished
      </p>}
      {route.source !== 'loading' && <div className="mt-4 flex flex-wrap gap-2">
        {checkAssignments && <button className="yardfolio-button-primary" onClick={() => onOpen('jobs')}>View assigned jobs</button>}
        {stop && onOpenStop && <button className="yardfolio-button-primary" onClick={() => onOpenStop(stop.jobId)}>Open visit</button>}
        <button className={checkAssignments || (stop && onOpenStop) ? 'yardfolio-button-secondary' : 'yardfolio-button-primary'} onClick={() => onOpen('route')}>
          {verified && date.kind === 'past' ? 'View past route' : 'Open route'}
        </button>
      </div>}
    </article>
    {pending > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
      <p role="status" className="font-semibold">{pending} {pending === 1 ? 'change is' : 'changes are'} waiting to sync</p>
      <button className="yardfolio-button-secondary mt-2" onClick={() => onOpen('jobs')}>Review pending changes</button>
    </div>}
  </section>;
}
