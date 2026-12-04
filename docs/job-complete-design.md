# Grover feature delivery design brief

## Customer and outcome
The yard owner and assigned crew can tell when their visit is complete. A notification belongs to the correct visit and is available to authorized recipients on Home.

## Visual direction
The customer selected the rendered product at 119dfb1a87429eea4d6d6941efe283831da5d8a2. Use its Home layout, type roles, controls, spacing and status language. Keep existing homepage and navigation designs. Review design/ARTIFACT_STATUS.md and design/review/decision-log.md at that revision.

## Pages and journeys
Start at /app. Following a saved job completion, show Job completed with the property and completion time on the owner's and assigned crew's Home. Queued offline work becomes eligible only when the server commits it. Report delivery and billing have independent lifecycles. Phone delivery is optional and the authenticated Home feed is available without a subscription.

## HTML and CSS contract
Extend the current Home using its section and heading hierarchy, theme colors, native buttons, disclosure control and responsive spacing. Scope styles and semantics to the notification region. Keep the public campaign paths and existing actions available.

## Accessibility and UX
Use a named region, keyboard-accessible controls and live status for loading, empty, retry and new alerts. Display a generic lock-screen message. Verify focus, narrow widths and clean identity switching.

## Search and performance
This is an authenticated feature. Keep private details out of public metadata and public routes. Run the repository's existing production bundle budgets after each UI slice.

## Design evidence
Use the approved commit as the reference on port 5173. Review the changed Home with a synthetic owner and crew identity. Verify actual database transitions and authorized reads alongside browser evidence. Record physical phone delivery separately.

## Customer decisions
The customer selected the exact December 3 baseline and chose job-complete notifications first. Earlier replay code is implementation reference. Task photos, billing, past-due alerts and a redesigned homepage have separate acceptance decisions.
