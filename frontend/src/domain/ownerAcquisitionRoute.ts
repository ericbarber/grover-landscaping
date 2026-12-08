export const OWNER_ACQUISITION_PATH = '/app/yard-owner';
export const OWNER_CARE_SETUP_RESUME_PATH = `${OWNER_ACQUISITION_PATH}?resume=care`;

export function isOwnerAcquisitionPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === OWNER_ACQUISITION_PATH;
}

export function ownerCareSetupResumeRequested(search: string): boolean {
  return new URLSearchParams(search).get('resume') === 'care';
}

export function ownerCareSetupResumeDestination(
  search: string,
  propertyCount: number,
  briefStatus: 'draft' | 'ready' | undefined,
): 'yard_brief' | 'connect_care' | null {
  if (!ownerCareSetupResumeRequested(search) || propertyCount !== 1) return null;
  return briefStatus === 'ready' ? 'connect_care' : 'yard_brief';
}

export function ownerEntryProperty<T extends { propertyId: string; connectedPropertyIds?: string[] }>(
  search: string,
  properties: T[],
): T | undefined {
  const params = new URLSearchParams(search);
  if (params.get('view') !== 'tasks') return properties[0];
  if (params.has('customerProperty')) {
    return properties.find(yard => yard.connectedPropertyIds?.includes(params.get('customerProperty')!));
  }
  if (params.has('property')) return properties.find(yard => yard.propertyId === params.get('property'));
  return properties.length === 1 ? properties[0] : undefined;
}
