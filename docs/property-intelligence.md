# Property Intelligence — initial slice

The private Yard Owner registry remains authoritative. This slice adds a
user-triggered optional US address validation check and on-demand Google Maps
satellite reference for an owner-confirmed, persisted property. The existing
property cards become a basic dashboard with the actual owner confirmation
state, not a fixed draft label. No Google payload, images, coordinates, or
suggested addresses are persisted. Owner confirmation and authority attestation
remain mandatory for registration; a match is not evidence of ownership.

## Integration configuration (disabled by default)

- `GOOGLE_ADDRESS_VALIDATION_API_KEY`: server-only key restricted to Address
  Validation API, with restrictive quota and billing alerts. Do not enable
  without developer/account approval and an abuse-control review (including
  per-user throttling behind the authenticated endpoint).
- `GOOGLE_MAPS_EMBED_API_KEY`: separate key restricted to Maps Embed API and the
  approved website origins. The browser receives this public website-restricted
  key only in the consent-triggered embed URL; it is not a server secret.
- Configure keys only in the staging runtime's secret/environment configuration.
  No credentials, paid API calls or third-party deployment are included here.

The Google endpoints return unavailable if not configured or if requests fail.
The optional address check sends only address components to Google over HTTPS.
The satellite reference uses only the saved, owner-scoped address (no unit).
Google's iframe is loaded on explicit action, with origin-only referrer policy.
The API returns no-store headers. Never put validation results in analytics,
offline caches, exports, media stores, or AI pipelines. Use independently licensed
imagery for analysis. Google branding/attribution and terms must be reviewed
against the exact live experience before enabling for customers.

## Acceptance criteria

- Signed-in verified owner can check a complete address without saving it;
  missing or ambiguous results do not become confirmed addresses.
- Editing any address field invalidates the displayed check; manual owner
  confirmation is still required and save works when external check is unavailable.
- The private card accurately represents the owner-confirmed address and offers
  review of the yard brief, aerial reference, and return to the property list.
- No mapping request or iframe loads until the owner acts; cross-owner property
  IDs return not-found, unverified users are denied, archived/unconfirmed yards
  do not return a map reference.
- A missing key/failed external call displays unavailable, without blocking yard
  registration or changing saved property data.
- Unit and browser regression tests, exact build quality budget, staging smoke
  and synthetic UI review must pass before merging. Live provider checks remain
  separate: validate keys, attribution, quotas, imagery coverage and owner privacy.
- Later: separate property dashboard progress, independently sourced parcel
  identifiers, licensed imagery, yard-zone geometry, and asset inventory.

## References

- [Google Address Validation policies](https://developers.google.com/maps/documentation/address-validation/policies)
- [Google validation verdicts](https://developers.google.com/maps/documentation/address-validation/understand-response)
- [Google Maps Embed API](https://developers.google.com/maps/documentation/embed/embedding-map)
