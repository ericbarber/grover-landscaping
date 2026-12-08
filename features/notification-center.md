# GRV-MOB-001 · Mobile notification center

**P1 · Open · Launch requirement.** Jamie should learn that a visit finished, understand which property it concerns, and open that visit. Completed visits remains service history. The notification inbox tracks messages across the signed-in application.

## Starting point

The [completion migration](../backend/migrations/202612040001_job_completion_notifications.sql) records a committed visit completion, snapshots eligible recipients and intersects them with current access on read. It also stores phone subscriptions and deliveries. [CompletedVisitAlerts](../frontend/src/components/CompletedVisitAlerts.tsx) polls while Home is mounted and combines service history with phone setup. The [service worker](../frontend/public/sw.js) displays a generic visible notification and opens `/app` on tap. This flow has no persistent recipient read state or record-specific click destination. The [existing customer preferences](../backend/migrations/202607190005_customer_notification_preferences.sql) include email, SMS and quiet-hour fields. Check how those settings apply to individual users before extending them.

## Release sequence

1. **Inbox foundation, starting with visit completion.** Store one message per committed event and recipient. Enforce uniqueness in the database so retried jobs and concurrent writes preserve the same message and read state. Reuse existing event, recipient and subscription storage where their scope matches. Verify organization membership and current record access on list, count, mark-read, push dispatch and destination open. Keep the owner and assigned crew eligibility already supported. Return the authoritative unread count. Provide mark-one and mark-all operations scoped to the signed-in recipient. Define mark-all against a snapshot so new arrivals stay unread.
2. **Mobile presentation and delivery.** Put a labeled bell in the authenticated header on every workspace screen. Show All and Unread views, meaningful title, short description, property context and a readable timestamp with a precise local date/time available. Opening the inbox or dismissing a foreground banner preserves unread state. Reading a message or explicitly marking it read updates all counts. Announce important arrivals politely, keep focus in place, and provide a dismissible banner. Refresh on arrival, resume, reconnection and account changes. Fetch missed messages without replaying old banners. Keep the crew route action prominent. Move permission setup into notification settings, explain its value before the user taps Enable, and offer category preferences.
3. **Mobile delivery launch gate.** Deliver visible Web Push with generic lock-screen copy and an opaque destination. On tap, resolve the current identity and authorized record, including after sign-in. Handle expired or revoked access. Update or clear supported Home Screen badges from authoritative state. Reconcile on foreground and resume. Preserve a functional inbox with denied permission or unsupported APIs. Avoid silent badge-only pushes. Respect Focus, quiet hours and user settings. Preserve transient retries and expired endpoint cleanup. Disconnect the account’s device subscription on sign-out and verify shared-device switching.
4. **Later enhancements.** Group related events, offer digests and optional email/SMS, integrate messaging and expand delivery analytics. Before launch, define retention, quiet-hours time zone and priority exceptions, and monitor attempts, failures, latency and queue health. Product and operations own those decisions.

Design the bell, unread state, banner and center against the approved Grover baseline at mobile and desktop widths. Include empty, unavailable, retry, offline, permission-denied and removed-record states. Use a visible unread indicator with a text equivalent, comfortable touch targets, keyboard focus and VoiceOver announcements. [WebKit platform guidance](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) · [WCAG status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)

## Event catalog

| Committed event | Intended recipients | Priority |
| --- | --- | --- |
| Visit completed | Property owner and eligible assigned crew under existing rules | High |
| New service assignment | Assigned crew | High |
| Visit rescheduled or cancelled | Affected owner and crew | High |
| Crew running late | Property owner | High |
| Property access issue | Authorized affected parties | High |
| Crew invitation received | Invited crew | High |
| Crew invitation accepted | Property owner | Normal |
| Upcoming service reminder | Owner and assigned crew | Normal |
| Task instructions changed | Assigned crew | Normal |
| New direct message | Intended recipient | High |
| Payment received | Relevant payer and payee | Normal |
| Invoice available | Property owner | Normal |
| Quote approved | Responsible crew | High |

Enable each producer after its source workflow and recipient rules are verified. Messaging, payments, invoices and quotes depend on their corresponding features.

## Physical iPhone acceptance · 0 of 13 demonstrated for this finding

Use an installed Home Screen app on trusted HTTPS, a disposable assigned visit, two active clients and an unrelated account. Capture build revision, iOS version, permission and Focus state. Record service acceptance and handset display independently.

- [ ] Crew completes the authorized visit and the server commits it.
- [ ] Owner receives the system banner with permission enabled.
- [ ] Home Screen badge shows the correct unread count.
- [ ] Global bell shows the same unread count.
- [ ] Inbox retains the corresponding message after banner dismissal.
- [ ] Tapping the notification opens the exact completed visit.
- [ ] Reading the message updates unread counts.
- [ ] Mark all as read clears the badge.
- [ ] Replaying the event produces one message and one count increment.
- [ ] Inbox works with push permission denied.
- [ ] Read state synchronizes across active clients and reconciles on resume.
- [ ] Sign-out prevents subsequent unauthorized delivery.
- [ ] VoiceOver identifies the controls, unread state and updates without stealing focus.

Phone access was confirmed December 8. The handoff is asset revision v2, review baseline v0.3, with 24 baseline cases, 14 notification cases and six header cases. Both original handset screenshots and all supplied design checksums were verified during intake. The [implementation register](../docs/mobile-notification-handoff.md) records engineering coverage and the remaining physical checks.
