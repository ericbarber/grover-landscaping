import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { workspacePersonasForRoles } from '../workspaces/core/resolveWorkspace';
import {
  homeGreeting,
  homeContinuityStatus,
  homePriorityStatus,
  homeProgressSummary,
  personaHomeHeadline,
  personaHomePromise,
  personaProgressLanguage,
  workspaceHomeActions,
} from '../workspaces/features/home/workspaceHome';
import { WorkspaceHomePanel } from './WorkspaceHomePanel';

describe('workspace home actions', () => {
  it('shows field shortcuts for crew without duplicating Home', () => {
    const persona = workspacePersonasForRoles(['CrewLead'])[0];
    expect(workspaceHomeActions(persona, true).map((action) => action.view)).toEqual([
      'route',
      'jobs',
      'job',
    ]);
  });

  it('hides job detail until a job is selected', () => {
    const persona = workspacePersonasForRoles(['CrewMember'])[0];
    expect(workspaceHomeActions(persona, false).map((action) => action.view)).toEqual([
      'route',
      'jobs',
    ]);
  });

  it('keeps yard-owner shortcuts customer focused', () => {
    const persona = workspacePersonasForRoles(['PropertyOwner'])[0];
    expect(workspaceHomeActions(persona, false).map((action) => action.view)).toEqual([
      'customer',
    ]);
  });

  it('uses a time-aware welcome without depending on the current clock', () => {
    expect(homeGreeting(8)).toBe('Good morning');
    expect(homeGreeting(14)).toBe('Good afternoon');
    expect(homeGreeting(20)).toBe('Good evening');
  });

  it('gives major personas a focused first-impression headline', () => {
    expect(personaHomeHeadline(workspacePersonasForRoles(['PropertyOwner'])[0]))
      .toBe('Your yard, all in one place.');
    expect(personaHomeHeadline(workspacePersonasForRoles(['CrewLead'])[0]))
      .toBe('A clear plan for the work ahead.');
    expect(personaHomeHeadline(workspacePersonasForRoles(['OrganizationOwner'])[0]))
      .toBe('Run today with confidence.');
  });

  it('connects each major audience to a relevant product promise', () => {
    expect(personaHomePromise(workspacePersonasForRoles(['PropertyOwner'])[0]))
      .toContain('care behind every visit');
    expect(personaHomePromise(workspacePersonasForRoles(['CrewLead'])[0]))
      .toContain('every stop');
    expect(personaHomePromise(workspacePersonasForRoles(['OrganizationOwner'])[0]))
      .toContain('business customers trust');
  });

  it('puts the exact manager service queue before generic workspace summaries', () => {
    const markup = renderToStaticMarkup(createElement(WorkspaceHomePanel, {
      assignedJobCount: 3, completedJobCount: 1, hasSelectedJob: false,
      hasWorkspaceRole: true, onOpen: () => undefined, pendingChangeCount: 0,
      persona: workspacePersonasForRoles(['Manager'])[0], signedInName: 'Manager',
      managerTodayQueue: {
        items: [{
          jobId: 'job-1', customerName: 'Sample Customer', propertyAddress: '123 Oak Street',
          scheduledDate: '2026-10-01', title: 'Completion proof is ready for review',
          detail: 'Review submitted proof.', statusLabel: 'Manager review', tone: 'review',
          workflow: 'report', priority: 1,
        }],
        state: 'ready', onOpenAll: () => undefined, onOpenItem: () => undefined,
      },
    }));

    expect(markup.indexOf('Work that needs your attention'))
      .toBeLessThan(markup.indexOf('Field delivery'));
    expect(markup).toContain('Open report');
  });

  it('shows the route lookup immediately on crew-lead Home', () => {
    const markup = renderToStaticMarkup(createElement(WorkspaceHomePanel, {
      assignedJobCount: 4, completedJobCount: 1, hasSelectedJob: false,
      hasWorkspaceRole: true, onOpen: () => undefined, pendingChangeCount: 0,
      persona: workspacePersonasForRoles(['CrewLead'])[0], signedInName: 'Crew Lead',
    }));

    expect(markup).toContain('Checking your route');
    expect(markup).not.toContain('Recommended next');
    expect(markup).not.toContain('Set up or connect care');
    expect(markup).not.toContain('<span>Plan</span>');
  });

  it('describes progress in language that matches the active persona', () => {
    expect(personaProgressLanguage(workspacePersonasForRoles(['PropertyOwner'])[0]))
      .toEqual({
        eyebrow: 'Service progress', completed: 'visits complete', total: 'scheduled',
        itemSingular: 'visit', itemPlural: 'visits',
      });
    expect(personaProgressLanguage(workspacePersonasForRoles(['CrewLead'])[0]).eyebrow)
      .toBe('Route progress');
    expect(personaProgressLanguage(workspacePersonasForRoles(['OrganizationOwner'])[0]).eyebrow)
      .toBe('Field delivery');
  });

  it('prioritizes unsynced changes over routine progress', () => {
    expect(homePriorityStatus({
      assignedJobCount: 4,
      completedJobCount: 2,
      pendingChangeCount: 1,
    })).toMatchObject({
      tone: 'attention',
      title: 'Sync needs attention',
    });
  });

  it('distinguishes work remaining, a clear schedule, and a completed day', () => {
    expect(homePriorityStatus({
      assignedJobCount: 4,
      completedJobCount: 2,
      pendingChangeCount: 0,
    }).title).toBe('2 jobs remaining');
    expect(homePriorityStatus({
      assignedJobCount: 0,
      completedJobCount: 0,
      pendingChangeCount: 0,
    }).title).toBe('You’re clear for now');
    expect(homePriorityStatus({
      assignedJobCount: 3,
      completedJobCount: 3,
      pendingChangeCount: 0,
    }).tone).toBe('complete');
  });

  it('uses persona language for remaining work', () => {
    expect(homePriorityStatus({
      assignedJobCount: 3,
      completedJobCount: 1,
      itemPlural: 'visits',
      itemSingular: 'visit',
      pendingChangeCount: 0,
    }).title).toBe('2 visits remaining');
  });

  it('uses protected customer progress and withholds it when access is not ready', () => {
    const routeOverview = { source: 'loading' as const, totalStops: 0, completedStops: 0 };
    expect(homeProgressSummary({
      assignedJobCount: 3,
      completedJobCount: 2,
      hasWorkspaceRole: true,
      isLoadingWork: true,
      personaId: 'yard-owner',
      portalReadState: 'ready',
      routeOverview,
    })).toEqual({ completed: 2, state: 'ready', total: 3 });
    expect(homeProgressSummary({
      assignedJobCount: 3,
      completedJobCount: 2,
      hasWorkspaceRole: true,
      personaId: 'yard-owner',
      portalReadState: 'unavailable',
      routeOverview,
    })).toEqual({ completed: 0, state: 'unavailable', total: 0 });
  });

  it('uses the published crew route instead of the general job collection', () => {
    expect(homeProgressSummary({
      assignedJobCount: 8,
      completedJobCount: 7,
      hasWorkspaceRole: true,
      personaId: 'crew-lead',
      portalReadState: 'ready',
      routeOverview: { source: 'api', totalStops: 4, completedStops: 1 },
    })).toEqual({ completed: 1, state: 'ready', total: 4 });
  });

  it('does not turn denied portal access into an empty, clear schedule', () => {
    const routeOverview = { source: 'loading' as const, totalStops: 0, completedStops: 0 };
    expect(homeContinuityStatus('yard-owner', 'access_required', routeOverview)).toMatchObject({
      title: 'Finish connecting your yard', progressAvailable: false,
    });
    const markup = renderToStaticMarkup(createElement(WorkspaceHomePanel, {
      assignedJobCount: 0, completedJobCount: 0, hasSelectedJob: false,
      hasWorkspaceRole: true, onOpen: () => undefined, pendingChangeCount: 0,
      persona: workspacePersonasForRoles(['PropertyOwner'])[0],
      portalReadState: 'access_required', signedInName: 'Yard Owner',
    }));
    expect(markup).toContain('Finish connecting your yard');
    expect(markup).toContain('Status unverified');
    expect(markup).toContain('href="/app/yard-owner?resume=care"');
    expect(markup).toContain('Continue care setup');
    expect(markup).toContain('Complete your property and provider setup');
    expect(markup).toContain('Open care setup');
    expect(markup).not.toContain('Open My yard');
    expect(markup.indexOf('Continue care setup')).toBeLessThan(markup.indexOf('My yard'));
    expect(markup).not.toContain('You’re clear for now');
  });

  it('keeps property and provider setup reachable after portal access is active', () => {
    const markup = renderToStaticMarkup(createElement(WorkspaceHomePanel, {
      assignedJobCount: 2, completedJobCount: 1, hasSelectedJob: false,
      hasWorkspaceRole: true, onOpen: () => undefined, pendingChangeCount: 0,
      persona: workspacePersonasForRoles(['PropertyOwner'])[0],
      portalReadState: 'ready', signedInName: 'Yard Owner',
    }));

    expect(markup).toContain('href="/app/yard-owner"');
    expect(markup).toContain('Set up or connect care');
    expect(markup.indexOf('My yard')).toBeLessThan(markup.indexOf('Set up or connect care'));
  });

  it('withholds Property Manager progress when the protected portfolio read fails', () => {
    const routeOverview = { source: 'loading' as const, totalStops: 0, completedStops: 0 };
    expect(homeContinuityStatus('property-manager', 'access_required', routeOverview)).toMatchObject({
      title: 'Property portfolio access is not active', progressAvailable: false,
    });
    const markup = renderToStaticMarkup(createElement(WorkspaceHomePanel, {
      assignedJobCount: 0, completedJobCount: 0, hasSelectedJob: false,
      hasWorkspaceRole: true, onOpen: () => undefined, pendingChangeCount: 0,
      persona: workspacePersonasForRoles(['PropertyManager'])[0],
      portalReadState: 'access_required', signedInName: 'Property Manager',
    }));
    expect(markup).toContain('Property portfolio access is not active');
    expect(markup).toContain('Status unverified');
    expect(markup).not.toContain('You’re clear for now');
  });

  it('opens only an authenticated current stop from crew-lead Home', () => {
    const today = new Date();
    const serviceDate = [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'), String(today.getDate()).padStart(2,'0')].join('-');
    const nextStop = { jobId: 'job-2', customerName: 'Canyon yard', propertyAddress: '22 Review Lane' };
    const home = (source: 'api' | 'local', date: string) => renderToStaticMarkup(createElement(WorkspaceHomePanel, {
      persona: workspacePersonasForRoles(['CrewLead'])[0], routeOverview: { source, serviceDate: date, nextStop, completedStops: 1, totalStops: 2 },
      signedInName: 'Leah', assignedJobCount: 3, completedJobCount: 1, hasSelectedJob: true, hasWorkspaceRole: true,
      pendingChangeCount: 1, onOpen: () => undefined, onOpenStop: () => undefined,
    }));
    expect(home('api', serviceDate)).toContain('22 Review Lane');
    expect(home('api', serviceDate)).toContain('Open visit');
    expect(home('api', serviceDate)).toContain('Review pending changes');
    expect(home('local', serviceDate)).not.toContain('Open visit');
    expect(home('api', '2020-01-01')).not.toContain('Canyon yard');
  });

  it('uses the loaded route date and stop count instead of assigned-job count', () => {
    const routeOverview = {
      source: 'api' as const, serviceDate: '2026-06-15', totalStops: 2, completedStops: 0,
    };
    expect(homeContinuityStatus('crew-lead', 'ready', routeOverview)).toMatchObject({
      tone: 'attention', progressAvailable: true,
    });
    const markup = renderToStaticMarkup(createElement(WorkspaceHomePanel, {
      assignedJobCount: 3, completedJobCount: 0, hasSelectedJob: false,
      hasWorkspaceRole: true, onOpen: () => undefined, pendingChangeCount: 0,
      persona: workspacePersonasForRoles(['CrewLead'])[0], routeOverview,
      signedInName: 'Crew Lead',
    }));
    expect(markup).toContain('Past route');
    expect(markup).toContain('0 of 2');
    expect(markup).not.toContain('3 stops');
  });
});
