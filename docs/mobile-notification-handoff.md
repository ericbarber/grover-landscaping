# Grover mobile review handoff v2

Review baseline v0.3 · GRV-MOB-001 and GRV-MOB-002 · December 8, 2026. The local feature branch is `feature/mobile-notification-handoff`. Physical-device sign-off is outstanding.

## What changed

**GRV-MOB-002.** Olivia’s original image shows obscured text near the system status bar. Source inspection found two sticky headers competing at top zero, translucent surfaces with backdrop blur, a translucent Apple status-bar setting and truncation on required labels. An iPhone screenshot alone cannot establish which layer caused the blur. The shared mobile header now uses an opaque forest surface with the existing Grover brand, bell and account controls. The local reviewer selector scrolls with the page on mobile. Workspace titles and descriptions wrap below the controls. Hosted account navigation and mobile bottom navigation retain their existing actions. The app uses the default Apple status bar, existing horizontal and bottom safe-area padding, and a single top inset at the shell entry.

**GRV-MOB-001.** Open the global bell for the persistent inbox. All and Unread each show the latest 100 authorized messages, with a full unread count. Opening an item retrieves its visit summary through an authorization-checked endpoint and marks that message read. Mark-all uses the list snapshot. A dismissible foreground banner leaves unread state intact. Active clients reconcile every 15 seconds, and on focus, reconnect and service-worker activity. Completed visits stays on Home as service history. Notification settings contain private phone enrollment, device preview/test, category preferences and optional quiet hours in the selected device’s time zone.

The inbox reuses committed completion events and snapshots the recipients of new crew assignments and reschedules in the same database transaction as the change. Reads, counts, click destinations and push delivery intersect those recipients with current access. Database uniqueness prevents repeated writes from inflating counts. Existing historical completions remain visible. New assignment and schedule events begin at migration. Unavailable records produce a generic response. Only supported visit fields are returned on the authorized detail screen.

The API sends encrypted, standards-based Web Push to devices enrolled with encryption keys. The payload carries an opaque event ID, unread total and snapshot time. The system notification uses generic text. Taps reopen the signed-in app at the specific visit. The service worker shows a visible notification and reconciles supported app badges; older snapshots cannot overwrite a newer read count. The inbox updates independently of push permission. Opt-out, quiet hours, membership revocation, retries, expired endpoints and device disconnect use server-side state. Old payloadless subscriptions retain the generic inbox destination until the user enables phone alerts again. On sign-out or reviewer switch the application clears the badge, closes displayed notifications and attempts both provider and API unsubscription. Provider acceptance is recorded independently of read state.

## Source and deployment

Three additive migrations cover the inbox and preferences, reschedules and delivery outcomes. The main implementation is in [the API handlers](../backend/src/inbox.rs), [push worker](../backend/src/phone_push.rs), [notification UI](../frontend/src/components/NotificationCenter.tsx), [shared shell](../frontend/src/components/MobileWorkspaceShell.tsx) and [service worker](../frontend/public/sw.js). Use the project migration runner or normal API startup before serving the matching frontend build. Preserve the installation origin, manifest scope, start URL, existing VAPID keys and existing memberships. Use the [phone configuration reference](job-complete-notifications.md) for API settings.

The design comparison used the submitted notification center, empty state, foreground banner, preferences and corrected shell mockups. The system banner and icon badge examples correspond to OS surfaces. Existing Grover colors and leaf mark are retained. The Apple touch and manifest PNGs are rasterizations of the existing SVG. The foreground of the 512 px maskable icon fits inside a 149.4 px radius against the 204.8 px safe circle. Approval of the provisional handoff brand assets is unnecessary for this implementation.

In the local review environment, the Windows Wi-Fi URL serves a build and PostgreSQL database isolated from the older WSL preview. The test database used for automated browser mutations is separate again and has outbound push disabled. No production deployment is part of this handoff.

## Verification register

Automated evidence comes from the [database regressions](../backend/tests/job_completion_notices.rs), [browser journeys](../frontend/e2e/notification-center.spec.ts), [worker tests](../frontend/tests/notificationWorker.test.ts), and a two-request replay against the isolated API. Browser emulation does not close an iPhone release gate.

| Cases | Verified locally | Physical or other outstanding evidence |
| --- | --- | --- |
| HDR-01, HDR-02 | Shared opaque surfaces, selector and status-bar configuration implemented | NOT RUN on physical Safari and installed app, including scroll, overscroll and resume |
| HDR-03 | PASS in Chromium and mobile WebKit across all seeded reviewer profiles | Retest on handset |
| HDR-04 | PASS in Chromium and mobile WebKit at 320 px and landscape with 200% text in the inbox | Check actual safe areas and text settings in both orientations |
| HDR-05, HDR-06 | Hosted account menu and access-gate regression tests pass; keyboard dismissal verified | NOT RUN for physical VoiceOver, light/dark status bar, installed update and hosted sign-in |
| NTF-01, NTF-08 | PASS. Two crew completion requests in the isolated API added one entry each for Jamie and Leah and zero for an unrelated identity. Transaction rollback and repeat assignment/reschedule writes covered | Repeat with the handset subscribed |
| NTF-02 | PASS in Chromium and mobile WebKit. Injected arrival, dismissal and duplicate refresh preserve count | Observe real foreground timing on handset |
| NTF-03, NTF-04 | Encrypted payload round trip and badge worker tests pass. An injected Web Push event produced the expected generic system notification and event identifier in Chromium | NOT RUN for actual APNs delivery, Lock Screen display, Focus and Home Screen badge |
| NTF-05, NTF-06 | PASS for authorized web destination, unauthorized destination, read/unread and mark-all. Eight concurrent read requests changed the count once | Tap a real system notification with app closed/backgrounded; exercise hosted login continuation |
| NTF-07 | Inbox functions without push enrollment. Phone settings expose denial recovery | Deny permission in a disposable installation and confirm the inbox still works |
| NTF-09 | PASS for independent client update after resume | Verify with two physical installations; background badge may lag until visible push or resume |
| NTF-10 | Unrelated identity denied. Database test removes suspended membership from inbox. Sign-out and switch disconnect logic implemented | Exercise an already subscribed handset, sign out, and trigger a later event |
| NTF-11 | PASS in Chromium and mobile WebKit for simulated network loss and retry; code handles expired and transient endpoints | Verify device/provider expiry and queue telemetry in a controlled integration |
| NTF-12 | PASS for persistence, invalid zone rejection and overnight quiet-hours configuration. Payload omits property/financial details | Check actual quiet-hour delays, notification previews and Focus settings on handset |
| NTF-13 | Native dialog, labeled bell, polite announcements, keyboard dismissal and responsive text implemented | NOT RUN with VoiceOver and physical device text sizing |
| NTF-14 | PASS for All/Unread, empty, unavailable, retry and persistent read state | Inspect service history and banner on handset |

The frontend suite passed 712 tests. The API suite passed 156 binary tests and two database-backed regressions. All five inbox journeys passed in mobile Chromium, desktop Chromium and mobile WebKit. The production frontend build, brand validation and asset budgets passed. Windows loaded the HTTPS review URL with the trusted review certificate.

The companion UI review folder contains the original submission, browser captures and a handset walkthrough at `UI-Review-Agent/notification-center/review.md`.

### December 29 integration check

The packaged application completed two synthetic deliveries on an isolated
PostgreSQL 16 database with outbound dispatch disabled. All five inbox
journeys passed in mobile Chromium, desktop Chromium and mobile WebKit.
Use `GROVER_DISPOSABLE_INBOX=1` only on a disposable review site with a
completed visit. `GROVER_INBOX_OWNER` selects the seeded reviewer and defaults
to `property-owner`. The Canyon View and Sage Lane fixtures use
`property-owner-canyon` and `property-owner-sage`. The tests change read
state and preferences. They do not establish physical push receipt.

## Remaining product decisions

The initial producers cover completion, assignment and rescheduling. Before extending invitation, task, message, reminder or billing events, establish the authoritative event and recipient contract for each. Deferred work includes grouping, email/SMS, digests and analytics beyond operational delivery state. Decide historical retention and deletion before production. The 100-item display window limits the page. Physical sign-off remains required for launch acceptance. The December 29 code integration leaves the approved design tag unchanged and all handset checks open where indicated above.
