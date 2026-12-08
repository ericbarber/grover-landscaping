import { describe, expect, it } from 'vitest';
import {
  isOwnerAcquisitionPath,
  OWNER_ACQUISITION_PATH,
  OWNER_CARE_SETUP_RESUME_PATH,
  ownerCareSetupResumeDestination,
  ownerCareSetupResumeRequested,
  ownerEntryProperty,
} from './ownerAcquisitionRoute';

describe('Yard Owner acquisition route', () => {
  it('recognizes only the private owner entry route', () => {
    expect(OWNER_ACQUISITION_PATH).toBe('/app/yard-owner');
    expect(isOwnerAcquisitionPath('/app/yard-owner')).toBe(true);
    expect(isOwnerAcquisitionPath('/app/yard-owner/')).toBe(true);
    expect(isOwnerAcquisitionPath('/app')).toBe(false);
    expect(isOwnerAcquisitionPath('/app/yard-owner/property')).toBe(false);
  });

  it('keeps requests with the selected yard even when two properties have the same name', () => {
    const yards = [
      { propertyId: 'first', displayName: 'Canyon garden', connectedPropertyIds: ['portal-a'] },
      { propertyId: 'second', displayName: 'Canyon garden', connectedPropertyIds: ['portal-b'] },
    ];
    expect(ownerEntryProperty('?view=tasks&customerProperty=portal-b', yards)).toBe(yards[1]);
    expect(ownerEntryProperty('?view=tasks&property=first', yards)).toBe(yards[0]);
    expect(ownerEntryProperty('?view=tasks', yards)).toBeUndefined();
    expect(ownerEntryProperty('?view=tasks&customerProperty=unknown', [yards[0]])).toBeUndefined();
    expect(ownerEntryProperty('?view=tasks&property=unknown', [yards[0]])).toBeUndefined();
  });

  it('recognizes only the explicit care-setup resume request', () => {
    expect(OWNER_CARE_SETUP_RESUME_PATH).toBe('/app/yard-owner?resume=care');
    expect(ownerCareSetupResumeRequested('?resume=care')).toBe(true);
    expect(ownerCareSetupResumeRequested('?resume=property')).toBe(false);
    expect(ownerCareSetupResumeRequested('')).toBe(false);
  });

  it('resumes one property at its next setup step without guessing among properties', () => {
    expect(ownerCareSetupResumeDestination('?resume=care', 1, 'ready')).toBe('connect_care');
    expect(ownerCareSetupResumeDestination('?resume=care', 1, 'draft')).toBe('yard_brief');
    expect(ownerCareSetupResumeDestination('?resume=care', 1, undefined)).toBe('yard_brief');
    expect(ownerCareSetupResumeDestination('?resume=care', 2, 'ready')).toBeNull();
    expect(ownerCareSetupResumeDestination('', 1, 'ready')).toBeNull();
  });
});
