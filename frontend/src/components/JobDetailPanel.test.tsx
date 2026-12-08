import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { JobDetail, PhotoUploadTicket } from '../api/client';
import { JobDetailPanel } from './JobDetailPanel';

const job: JobDetail = {
  id: 'job-1',
  organizationId: 'organization-1',
  customerName: 'North Yard',
  propertyAddress: '101 North Street',
  scheduledDate: '2026-09-30',
  status: 'scheduled',
  beforePhotos: 0,
  afterPhotos: 0,
  checklistItems: 2,
  completedChecklistItems: 0,
  checklist: [
    { id: 'trim', label: 'Trim shrubs', completed: false },
    { id: 'cleanup', label: 'Clean work area', completed: false },
  ],
};

function render(overrides: Partial<Parameters<typeof JobDetailPanel>[0]> = {}) {
  return renderToStaticMarkup(createElement(JobDetailPanel, {
    job,
    executionEnabled: true,
    fieldEvidenceEnabled: true,
    isLoading: false,
    uploadTickets: [],
    reportSnapshot: null,
    addOns: [],
    onStart: async () => undefined,
    onComplete: async () => undefined,
    onChecklistItemChange: async () => undefined,
    onPhotoSelected: async () => undefined,
    onAddOnStatusChange: async () => undefined,
    onStartReportReview: async () => undefined,
    onRequestReportChanges: async () => undefined,
    onResubmitReport: async () => undefined,
    onDeliverReport: async () => undefined,
    onQueueReportDeliveryNotification: async () => undefined,
    reportActionStatus: null,
    reportEnabled: false,
    requestedWorkflow: 'overview',
    ...overrides,
  }));
}

describe('JobDetailPanel', () => {
  it('renders the selected field workflow and evidence state', () => {
    const markup = render();

    expect(markup).toContain('North Yard');
    expect(markup).toContain('Start Job');
    expect(markup).toContain('2 photos needed');
    expect(markup).toContain('Start this job when the crew is ready to begin.');
    expect(markup).toContain('Tasks');
    expect(markup).toContain('Photos');
  });

  it('counts a saved task photo once toward its visit capture step', () => {
    const visit = { ...job, checklist: [
      { id: 'service', label: 'Complete service', completed: false },
      { id: job.id + '_after_photos', label: 'Capture after photos', completed: false },
    ] };
    const photo: PhotoUploadTicket = {
      jobId: job.id, taskId: 'service', photoType: 'after', status: 'processed', photoId: 'result',
      fileName: 'result.jpg', contentType: 'image/jpeg', uploadMode: 's3-presigned', uploadUrl: '', objectKey: 'result',
    };
    expect(render({ job: visit, uploadTickets: [photo, { ...photo, photoId: 'result-2' }] })).toContain('1/2 complete');
    for (const ineligible of [
      { ...photo, status: 'pending' }, { ...photo, status: 'rejected' },
      { ...photo, photoType: 'before' as const }, { ...photo, jobId: 'another-visit' },
    ]) {
      expect(render({ job: visit, uploadTickets: [ineligible] })).toContain('0/2 complete');
    }
  });

  it('keeps job oversight read only when execution is unavailable', () => {
    const markup = render({ executionEnabled: false, fieldEvidenceEnabled: false });

    expect(markup).toContain('This job is view only.');
    expect(markup).not.toContain('Start Job');
    expect(markup).not.toContain('Choose photo');
  });

  it('renders explicit loading and no-selection states', () => {
    expect(render({ isLoading: true })).toContain('Loading job details…');
    expect(render({ job: null })).toContain('Choose a job to see its tasks');
  });
});
