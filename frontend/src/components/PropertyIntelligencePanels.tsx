import { useState } from 'react';
import {
  fetchOwnerAerialReference, validateOwnerAddress,
  type AddressValidationResult, type CreateOwnerPropertyInput, type OwnerProperty,
} from '../api/ownerAcquisitionClient';

const buttonClass = 'yardfolio-button-secondary min-h-11';

export function PropertyAddressReview({ address }: { address: CreateOwnerPropertyInput }) {
  const [result, setResult] = useState<AddressValidationResult | 'loading' | null>(null);
  const complete = [address.addressLine1, address.city, address.region, address.postalCode].every(value => value.trim());
  async function check() {
    setResult('loading');
    try { setResult(await validateOwnerAddress(address)); }
    catch { setResult({ status: 'unavailable' }); }
  }
  return <section className="mt-4 space-y-2" aria-label="Optional address check">
    <p className="text-sm text-slate-600">Optional: check this address with Google Maps. This sends the entered address to Google, not a service provider.</p>
    <button type="button" className={buttonClass} disabled={!complete || result === 'loading'} onClick={() => void check()}>
      {result === 'loading' ? 'Checking address…' : 'Check address'}
    </button>
    {result && result !== 'loading' ? <div role="status" className="text-sm text-slate-700">
      <p>{result.status === 'matched' ? 'Google found a matching address. Confirm it before saving.' :
        result.status === 'review' ? 'Review the address. Google could not confirm an exact match.' :
        'Address check unavailable. You can confirm the address manually.'}</p>
      {result.suggested_address && result.status !== 'unavailable' ? <p>Google suggestion: {result.suggested_address}</p> : null}
      <p className="text-xs">Google Maps</p>
    </div> : null}
  </section>;
}

export function PropertyAerialReference({ property }: { property: OwnerProperty }) {
  const [reference, setReference] = useState<string | 'loading' | 'unavailable' | null>(null);
  async function show() {
    setReference('loading');
    try { setReference(await fetchOwnerAerialReference(property.propertyId) ?? 'unavailable'); }
    catch { setReference('unavailable'); }
  }
  if (property.addressStatus !== 'owner_confirmed' || !property.persisted || property.status === 'archived') return null;
  return <section className="mt-3 space-y-2" aria-label="Aerial reference">
    {reference === null ? <button type="button" className={buttonClass} onClick={() => void show()}>
      View aerial reference (Google Maps)
    </button> : reference === 'loading' ? <p role="status">Loading aerial reference…</p> :
      reference === 'unavailable' ? <p role="status" className="text-sm text-slate-700">Aerial reference unavailable. Your saved property is unchanged.</p> :
      <iframe title="Google Maps satellite reference" src={reference} referrerPolicy="strict-origin-when-cross-origin"
        className="h-64 w-full rounded-xl border-0" allowFullScreen />}
    {reference && reference !== 'loading' ? <button type="button" className={buttonClass} onClick={() => setReference(null)}>
      Close aerial reference
    </button> : null}
    <p className="text-xs text-slate-600">Opening the view shares the property address with Google Maps. Imagery may be outdated and is not a survey.</p>
  </section>;
}
