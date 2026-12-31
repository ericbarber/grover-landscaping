# Delivery Board

This is the authoritative execution queue for the application. It answers
three questions: what is active, what can start next, and what evidence closes
each phase. [`../PLAN.md`](../PLAN.md) remains the detailed delivery-status
record; [`ROADMAP.md`](ROADMAP.md) remains the long-range product strategy.

## December 3 customer delivery

The customer selected commit `119dfb1a87429eea4d6d6941efe283831da5d8a2` as the application and design baseline. The first additional feature is [job-complete notifications](../docs/job-complete-notifications.md) for yard owners and assigned crews. The [design brief](../docs/job-complete-design.md) records the selected experience. Review notification scope, retries and actual phone receipt separately. Existing participant and hosting work continues in its original lanes.

The December 29 integration combines task-linked before and after photos,
missed captures, owner requests and delivered results with crew Home and a
single Jobs tab. Database tests cover upload replay and the separation of
staff-only notes from customer evidence. Next, collect physical-camera
evidence across owner request, crew pickup and delivery.

Future factory requests include provider invoicing and payment/past-due alerts, and company onboarding. Prior replay patches are reference implementations. Each request starts from the approved delivery line and keeps its own acceptance evidence.

## Mobile notification release gate

[GRV-MOB-001](../features/notification-center.md) is open. The notification center and shared header are in local device review; use the [handoff regression register](../docs/mobile-notification-handoff.md) for GRV-MOB-001 and GRV-MOB-002. Close after the 13 physical-device checks have evidence. Grouping and additional delivery channels are future work.

## Delivery objective

Reach a protected, observable pilot without slowing routine development. Keep
one repository-owned phase moving while the separate hosted-release lane waits
for account access or live-service evidence.

## Owner-first rollout lane

The [owner-first rollout](OWNER_FIRST_ROLLOUT.md) defines O0–O7 adoption gates, prioritized OF-01–06 work and the design-only AI-01 vertical. Begin OF-01 (registration and resume audit) alongside existing B9 readiness; recruit the first two owners under the existing study protocol. Preserve the protected hosting, 3E5, B10 and device gates. Owner registration already exists; the next work is verification and evidence-driven improvements rather than duplicate implementation. No new cohort or provider delivery is authorized by this lane.

## Current position

| Lane | State | Current outcome | Next gate |
| --- | --- | --- | --- |
| Repository | B0, B1, B3, the repository-owned B7/B8 contracts, and the B9 provider-to-outcome/session chain are implemented and live-verified through full cycles, exact checkpoint receipts, isolated frontend entry, seeded owner-to-proposal navigation, and consolidated cleanup | First value, delegation, public-hero, search/share, field commands, and repeatable Canyon/Sage proposal-to-proof fixtures pass repository and local live gates; MG-Y1/open-decision is selected for Round 1 | Recruit the first two Yard Owners, instantiate each condition immediately before use, and keep exact reset green |
| Design review | B9 study materials and live provider-to-outcome fixtures are ready; participant evidence is incomplete | Ten persona profiles, responsive public-to-workspace preview, matched comprehension tasks, and repeatable two-owner live records cover supported task moments | Conduct participant sessions and synthesize findings before B2 expansion |
| Protected hosting | External prerequisite | Render readiness returns `404`; no protected deployment is available | Owning-account access, deployed Render Blueprint, Cognito state, and test identity/token |
| Product expansion | B10 decision packet prepared | Core workflows plus exact activity-to-Recovery exception handoff are delivered; the bounded concern proposal remains unapproved | Approve or revise concern ownership, response, retention, privacy, categories, urgent handling, and notification scope before implementation |
| Internal convergence | I1 is delivered | Authorization-aware feature coordinators, exact workspace/job destinations, and scope-safe route summaries leave the top-level React shell focused on composition and global outcome copy | Preserve the boundary during regression maintenance while B9, R2, and P2 remain the next evidence gates |
| Professional UI review | GL-01, GL-03, GL-04, and GL-05 are repository-delivered | Owners can explicitly review and send a privacy-limited known-provider invitation; the public tour and yard setup have complete keyboard/region behavior; the owner landing path explains signup and shows synthetic sample proof | Complete GL-02 through R2/R3, then run GL-06 on controlled iOS and Android pilot devices |

## Execution queue

### B0 — Best-in-class program handoff

State: implementation validated, committed, and integrated on `main`.

The approved ten-initiative program, dependencies, acceptance evidence,
measures, rollout, and rollback boundaries are defined in
[`BEST_IN_CLASS_DELIVERY_PLAN.md`](BEST_IN_CLASS_DELIVERY_PLAN.md).

Immediate order:

1. Preserve the published B0/B1/B3/B7/B8/B9 repository delivery.
2. Preserve the completed field command boundary and the passing 86-journey
   local cross-browser acceptance gate.
3. Preserve the complete B9 seed/reset, checkpoint, and isolated frontend gates;
   do not strand one-time invitation tokens in a partial session fixture.
4. Preserve the normal-entry Yard Owner handoff to care setup and its
   bounded one-property resume behavior and checkpoint-gated proposal-v3
   browser contract.
5. Run B9 matched participant sessions before expanding B2 service-thread
   production composition.
6. Continue B4 protected hosting independently when external inputs arrive.

Exit evidence:

- Published slices exclude the pre-existing unrelated working-tree files.
- Field job, checklist, conflict, photo, and add-on command coordination is
  package-validated and separately reviewable.
- The board names B9 live evidence as the next gate and B4 remains an external
  lane.

### B1 — Company first-value onboarding

State: implementation complete, package-validated, committed, and published;
browser execution remains runtime-environment-gated.

Delivered implementation:

- Allowlisted UTM attribution survives the landing page, provider path, and
  authenticated company-setup handoff without carrying arbitrary query data.
- One server-derived six-stage model covers organization profile, active crew,
  customer/property, published route, completed service, and delivered proof.
- The current prerequisite, exact action, and next unlocked outcome are visible;
  optional team invitation does not block an owner-operator's first value.
- Fresh, partial, complete, missing-authority, multi-membership conflict,
  bootstrap conflict, and persistence-unavailable states remain distinct.
- Transition-based telemetry accepts only allowlisted stage identifiers and the
  Support dashboard reports views, starts, completions, failures, and resumes.

Validation:

- 144 frontend test files / 595 tests, TypeScript, and production build pass.
- Rust formatting, strict Clippy, and 428 backend tests pass, including the
  PostgreSQL migration and all six persisted milestone projections.
- Mobile/desktop Playwright coverage is implemented in `provider-entry.spec.ts`;
  the latest matrix attempt reached Chromium but the reused frontend service
  became unhealthy during navigation and its watchdog terminated the runner.

### B3 — Customer-controlled Property Manager access

State: implementation complete, package-validated, committed, and published;
browser execution remains runtime-environment-gated.

Delivered implementation:

- A Yard Owner can issue or revoke a verified-email invitation only for the
  exact property and active provider relationship they control.
- Acceptance atomically creates an exact-property Property Manager membership
  and portal grant; retry, duplicate, expired, changed, wrong-recipient, and
  unavailable states fail closed.
- The recipient inbox reveals no property details before acceptance, while the
  owner can distinguish pending, active, revoked, and expired access.
- Revocation immediately revokes the grant, suspends the exact membership, and
  records an immutable invited/accepted/revoked audit sequence.

Validation:

- The complete 433-test backend command passes, including the live Compose-backed
  PostgreSQL concurrency, recipient binding, exact scope, portal visibility,
  revocation, and audit branches.
- The complete frontend suite passes 151 files / 628 tests, TypeScript, and the
  production build; strict Clippy also passes.
- Owner and recipient Playwright journeys are implemented; stable execution is
  pending a fresh browser web-server process.

### B7 — Measured quality and performance budgets

State: repository contract and deterministic artifact baseline complete;
protected runtime evidence remains externally gated.

Delivered implementation:

- `quality-budgets.json` versions measured JavaScript, CSS, total-build,
  public-image, and stable chunk limits plus shared browser thresholds.
- A dependency-free validator reports exact measurements and fails oversized or
  missing artifacts; contract tests cover success, byte regressions, missing
  chunk boundaries, and unsafe metric dimensions.
- Frontend CI and the change-aware local validator enforce budgets after the
  production build.
- Operational API, readiness, persistence, worker, and offline indicators have
  bounded dimensions, named owners, and runbook links. Real-user collection is
  explicitly unapproved.

Validation:

- The current production build passes all raw, gzip, image, total, and stable
  chunk budgets.
- TypeScript and repository contract tests pass. Cross-browser lab checks read
  the same readiness, response, layout-shift, phone, zoom, and overflow limits.
- Repository package, database, and infrastructure scopes pass in this shell;
  release-preflight tests use a deterministic Terraform double and protected
  evidence tests exercise the exported validator without child-process access.
- Protected dashboards, alert delivery, and runtime baselines cannot be claimed
  until B4 infrastructure exists; the local cross-browser matrix is complete.

### B9 — Matched participant evidence

State: repository preparation, three local live provider-to-outcome seed/reset
cycles, checkpoint selection, and isolated frontend normal entry delivered;
ordered matched-checkpoint receipts now fail closed. Round 1 selects Yard Owner
task `MG-Y1`, with open decision first and delivered proof separately. Session
instantiation and participant sessions remain. A consolidated command now
coordinates prepare, runtime re-verification, and exact reset for the selected
manifest and passed a live 2026-10-10 rehearsal.

Delivered preparation:

- A `template_only` working-tree manifest defines the two fixed Canyon View and
  Sage Lane namespaces without tokens, connection data, or protected content.
- A dependency-free validator requires the isolated `yardfolio_study`
  target, `local_review` API mode, real runtime commit/migration provenance,
  fixed reviewers, per-record API-generated IDs with allowlisted table
  prefixes, valid lifecycle snapshots, and a complete zero-remaining-record
  reset receipt.
- Contract tests and local/CI repository checks reject shared-database targets,
  placeholder runtime provenance, unknown private-data fields, out-of-namespace
  IDs, incomplete seeded state, and incomplete reset proof.
- A privacy-minimized target-boundary preflight restricts the API to the
  port-8081 loopback/Tailscale study origin, requires local-review PostgreSQL
  readiness with the exact study database identity, and rejects a mismatched
  operator-selected database, missing migrations, or occupied fixture
  namespaces. Database identity is included in readiness only in local-review
  mode.
- A disabled-by-default fixture runtime is startup-rejected unless it is
  non-production local review on the exact study database. It accepts only the
  Canyon/Sage request namespaces, records the existing invitation-delivered
  transition, and returns the one-time bearer value outside JSON without
  persisting it in the manifest.
- Separate fixed Canyon and Sage Property Owner principals preserve user-level
  isolation. A tested create-once preparer reruns the linked target check,
  verifies those exact profiles, and writes the ignored mode-0600 manifest with
  explicit running-commit, migration, and study-date provenance.
- A tested, exclusively locked manifest journal atomically records generated
  record IDs, verified snapshot markers, forward-only manager delegation, and
  a zero-remaining reset receipt while retaining private file permissions. It
  is recoverability groundwork and does not perform seeding or deletion.
- A tested owner-foundation plan derives the two owners' exact public API
  workspace, property, ready-brief, and invitation requests. Its discovery rule
  journals and recovers each fixed workspace before property work, recovers one
  exact unjournaled property after an uncertain create response, and avoids
  replaying an exact persisted ready brief. It refuses owner-scope leaks,
  same-label field collisions, broken linkage, duplicates, or stale journal
  IDs. The plan has no write entry point and retains no bearer token.
- A tested direct reset inventory covers every allowlisted manifest ID table,
  emits only exact primary-key ownership, orders direct records child before
  parent, and supports the earliest workspace-only partial run.
- Declarative derived selectors root the current matched sequence's
  acquisition, provider, delegation, visit/recommendation, and field-operation
  children in exact manifest workspace, invitation, capability, assessment,
  proposal, activation, release, job, stop, and plan IDs. The executor snapshots
  those roots, deletes derived and direct records inside one transaction, rolls
  back on failure, verifies every journaled ID is absent, and only then records
  the zero-remaining receipt.
- The tested API executor drives both isolated owner records through exact
  foundation recovery, one-time in-memory invitation handoff, existing provider
  organization claim/capability, disclosure, completed remote assessment,
  proposal v1-v3, stale/cross-owner denial, acceptance, activation, manager
  delegation, confirmed first visit, service release, published route, assigned
  access exception, field completion, placeholder evidence, manager correction
  and re-review, immutable delivery, and minimized owner/manager proof.
- Three live 2026-10-09 full-lifecycle cycles against the isolated 127-migration
  database each produced one current v3 and one delivered outcome per owner,
  two delegated Property Manager visits/proofs, the current Crew Lead route,
  and two assigned manager exceptions. Pending proof and cross-owner denial
  were verified before delivery; customer-safe proof omitted internal IDs and
  share links afterward. Each cycle returned a zero-remaining reset receipt and
  zero reserved-namespace matches; the latest also verified zero derived audit
  events. Earlier stopped attempts proved exact
  cleanup after unjournaled invitation and denial-expectation boundaries.

Remaining gate:

- Recruit two first-wave Yard Owners, prepare independent copies for the
  selected open-decision and delivered-outcome moments, then conduct the
  counterbalanced sessions. Keep the
  unsupported Crew Lead-originated access handoff, Plan 8/9 semantics, and
  real-image proof quality non-comparable. No participant observation is claimed.

### B2, B4–B6, and B8–B10 — Remaining best-in-class delivery program

State: planned or externally gated; B9 live fixture execution is the next
evidence gate.

B6 now has an internal trust-center content contract mapping draft wording to
repository sources, protected evidence, functional approvals, correction
triggers, and prohibited claims. Publication remains gated on B4 runtime facts,
named owners, retention/provider decisions, backup/restore and incident-contact
exercises, and review approval.

B8 now has a dependency-free local/CI crawler-policy gate. It preserves all five
public marketing paths while requiring exclusions for authenticated, tokenized,
diagnostic, invitation, and design/review routes. The production server
allowlists real SPA entries; returns 404 for unknown paths, invalid nested
marketing paths, missing assets, and unshipped review content; emits
route-specific initial copy and metadata; and derives absolute canonical/share,
sitemap, and robots URLs from a production-required exact HTTPS
`PUBLIC_APP_URL`. Final-origin deployment, preview/crawler, browser, and B5/B6
approved-content evidence remain gated and are not claimed.

The phase order is B1 company first value, B3 Property Manager access, B7
quality budgets, B9 participant evidence, and evidence-gated B2 service-thread
expansion. B4 protected pilot runs in parallel when credentials exist. B6 trust,
B5 captures, and B8 search/sharing follow stable protected behavior. B10 remains
a product-decision gate. Refer to the detailed plan rather than inferring scope
from this summary.

### F1 — Planning and handoff reset

State: delivered.

Deliver:

- Make this board the single source for execution order.
- Reduce `CURRENT_HANDOFF.md` to current state, commands, and blockers.
- Mark roadmap narrative as strategy or historical context instead of an active
  queue.
- Adopt the hybrid validation model in the working agreements.

Exit evidence:

- Planning links resolve, current validation counts agree, and no delivered
  item is described as the next implementation slice.

### F2 — Fast feedback orchestration

State: delivered.

Deliver:

- Cancel superseded CI runs for the same branch automatically.
- Provide one documented change-aware local command that selects frontend,
  backend, database, infrastructure, or documentation checks.
- Preserve the complete main/release gate: repository checks, security audit,
  frontend tests/build, Rust formatting/strict Clippy/tests, migrations,
  Terraform validation, all browser journeys, and the production image.
- Record comparable timing markers and optimize only the slowest measured
  bottleneck.

Exit evidence:

- A focused edit receives a useful local result without running unrelated
  suites, superseded hosted work is canceled, and `main` still passes the full
  gate.

Delivery evidence:

- `scripts/validate-changes.sh` classifies working-tree, branch-diff, explicit
  path, and explicit scope inputs while preserving full affected-package gates.
- Local validation selects the API binary explicitly now that the crate also
  ships a migration binary, and repository contract coverage protects every
  documented/watchdog launcher. Infrastructure validation uses host Terraform
  or the cached pinned 1.13.5 image without requiring a second tool install.
- `scripts/validate-changes.test.sh` verifies representative scope mappings.
- Branch-scoped GitHub Actions concurrency cancels superseded runs without
  changing the surviving run's job matrix.
- Existing CI timing markers remain the comparison source for measured
  bottleneck work.

### U1 — Professional UI review follow-through

State: GL-01, GL-03, GL-04, and GL-05 are repository-delivered. GL-02 maps to
the existing R2/R3 external lane; GL-06 follows protected hosting and controlled
physical-device availability.

Delivered implementation:

- A ready private yard with no current invitation offers one self-service action
  for a company the owner already knows. The owner reviews the recipient, expiry
  window, included limited snapshot, and withheld fields before an explicit send.
- Invitation retry reuses the same request key after an uncertain response,
  double submission is disabled, terminal invitations offer a bounded restart,
  and progress failure never masquerades as an empty connection list.
- Exact address, photos, private contact details, and access notes remain absent
  from the initial provider request. Later disclosure, assessment, proposal, and
  scheduling UI stays compact until its prerequisite stage is reached.
- Product-tour tabs have stable tab/panel relationships, one tab stop, arrow and
  Home/End navigation, automatic activation, and visible keyboard focus.
- Yard setup exposes a valid visible heading for each of its four steps, moves
  focus to the selected step, keeps refresh focus in place, and announces
  loading and failure outcomes.
- The owner landing path explains what is created first, when provider access can
  begin, and how returning owners sign in. A labeled synthetic sample visit shows
  completed work and a bounded recommendation without posing as customer proof.
- Owner setup analytics reuse the allowlisted first-party event contract with
  coarse stage names only; addresses, recipients, contact fields, and photo URLs
  are excluded.

Validation:

- 171 frontend files / 710 tests, TypeScript, production build, artifact budgets,
  and brand validation pass.
- The focused Chromium-mobile accessibility and owner-acquisition run passes 17
  journeys with one intentional desktop-only skip, including empty, unavailable,
  lost-response retry, focus, and keyboard fixtures.

Remaining evidence:

- GL-02 requires R2 provisioning and the R3 authenticated protected smoke.
- GL-06 requires the protected build, controlled cross-role fixtures, and real
  iOS Safari and Android Chrome devices. Local browser emulation is not recorded
  as physical-device evidence.

### R1 — Release preflight contract

State: delivered.

Deliver:

- Add a single non-secret preflight that validates required files, production
  environment names, Terraform formatting/validation, Render blueprint shape,
  production auth guards, and smoke-script inputs.
- Produce explicit `ready`, `external prerequisite`, or `failed` results.
- Keep credentials out of command output and repository files.

Exit evidence:

- The preflight passes all repository-owned checks and names only the missing
  external values needed by the hosted operator.

Delivery evidence:

- `scripts/release-preflight.sh --repository-only` validates required artifacts,
  Render shape, production fail-closed guards, hosted-smoke inputs, Terraform
  formatting, and both Terraform environments without contacting cloud APIs.
- The full preflight reports `READY`, `EXTERNAL PREREQUISITE`, or `FAILED` with
  distinct exit statuses and redacts operator values.
- Contract tests cover repository readiness, external classification, invalid
  supplied input, and secret/PII non-disclosure.
- The September 30 repository-only preflight is `READY`: required artifacts,
  Render shape, production guards, smoke inputs, formatting, and both Terraform
  environments pass. Protected hosting remains an R2 external prerequisite.

### R2 — Protected environment provisioning

State: waiting on external access.

External prerequisites:

- Render account access to create or reconcile the Blueprint and private
  PostgreSQL database.
- AWS account credentials and the production Terraform backend/state decision.
- Completion of the
  [`AWS account setup`](../docs/aws-account-setup.md) acceptance checklist,
  including temporary operator access, cost/audit controls, and the state
  bucket's non-secret handoff values.
- Final HTTPS application URL and approved first-owner email.
- A controlled second pilot identity and tenant with a persisted job for the
  isolation smoke fixture.

Deliver:

- Apply production Cognito infrastructure.
- Configure Render with Cognito outputs and PostgreSQL.
- Create the first organization-owner identity and retain rollback information.
- Create the controlled second-tenant fixture without granting the primary
  smoke identity membership.

Exit evidence:

- `/health/ready` reports PostgreSQL readiness and `/auth/config` reports
  Cognito mode on the protected HTTPS deployment.

### R3 — Authenticated hosted smoke

State: follows R2.

Repository preparation delivered:

- The runner accepts only an exact HTTPS origin and explicit safe persisted
  pilot IDs, and every request has bounded connection and total timeouts.
- Failure messages identify the violated contract without printing response
  bodies, tokens, signed URLs, object keys, or customer data.
- Photo completion must pass an exact read-after-write persistence check.
- A known persisted job in another tenant must return exactly `403` to the
  primary identity; a missing job or reused primary-tenant ID is not accepted.
- A deterministic fake-transport suite covers success, transport configuration,
  unsafe inputs, tenant fail-open behavior, redaction, and missing persistence
  and runs in repository CI.
- A machine-validated, intentionally incomplete evidence template requires
  deploy, migration, protected-check, exact isolation, and distinct rollback
  references while rejecting credential material; completed evidence remains a
  restricted hosted-run artifact.

Deliver:

- Validate login, first-owner bootstrap, active membership, tenant isolation,
  core authenticated reads, persistence, logout, and unauthenticated rejection.
- Exercise the existing production smoke script with current hosted IDs and an
  expiring access token.
- Record deploy, migration, and rollback evidence without storing credentials.

Exit evidence:

- The hosted smoke script passes, cross-tenant checks fail closed, and a rollback
  target is identified.

### R4 — Pilot operations hardening

State: evidence-driven after R3.

Deliver:

- Configure logs, metrics, alerts, named response ownership, backups, and a
  restore rehearsal.
- Enable S3 photo evidence and notification delivery only with their existing
  security and provider-validation gates.
- Resolve failures observed in the protected environment before adding broad
  product scope.

Exit evidence:

- Operational owners can detect, triage, recover, and roll back a pilot failure
  using recorded evidence.

### P1 — Operational exception activity integration

State: delivered.

Deliver:

- Include exception creation and lifecycle audits in manager activity.
- Map readable actor, state, assignment, and resolution context.
- Link activity records back to the exact Recovery item.
- Cover tenant scoping, unknown-event fallback, and mobile handoff.

Exit evidence:

- A manager can understand who changed an exception and return to the affected
  Recovery workflow from persisted history.

Delivery evidence:

- The tenant-scoped activity query includes all five persisted exception audit
  kinds and returns their readable lifecycle metadata.
- The manager feed exposes a dedicated Recovery source, actor/state/assignment/
  resolution context, unknown-event fallback, and exact-item navigation.
- PostgreSQL isolation tests, 417 backend tests, strict Clippy, 485 frontend
  tests, production build, and the focused mobile handoff pass.

### I1 — Application shell state convergence

State: delivered. I1A management/customer coordination, I1B core view
navigation, I1C field job/workflow handoff, and I1D route-summary ownership and
shell audit are complete. B9, R2, and P2 remain separate participant,
infrastructure, or product-evidence gates.

Deliver:

1. I1A: move authorization-aware manager/customer collections, recovery,
   navigation, refresh dependencies, and tenant-scoped property state out of
   the top-level React shell.
2. I1B: centralize workspace destination authorization, persona fallback, and
   mobile scroll restoration.
3. I1C: coordinate selected-job workflow requests and exact job-opening
   semantics in the field feature boundary.
4. I1D: move route-summary ownership to its consumer boundary and complete a
   final shell-state audit without hiding user-facing command outcomes.

Exit evidence:

- Cross-feature handoffs are typed and independently tested.
- Persona, capability, tenant, and selected-record changes clear or reject
  context that no longer belongs to the active workspace.
- `App.tsx` retains composition and user-facing command outcome mapping rather
  than feature collection or navigation policy.
- Every slice passes focused coverage, the complete frontend suite, TypeScript,
  and the production build before its local commit.

Delivery evidence:

- Route summaries fail closed synchronously when identity, persona, or field
  capability scope changes.
- The final `App.tsx` state audit retains only global user-facing command/status
  copy; feature collections, navigation, requests, refreshes, and summaries are
  owned by their typed boundaries.
- Desktop Chromium assurance selects a Crew Lead job from Assigned jobs, opens
  the exact Job destination, changes its workflow to Photos, and verifies that
  reopening the already-selected job restores Overview.
- Manager browser assurance verifies that Home's prioritized queue and
  completion review open the selected Job at Report, while job-originated
  Recovery reopens it at Overview rather than inheriting stale report state.
- Phone-width Route assurance opens the current stop's exact Job at Overview,
  returns to the same Route, and continues stop progress without losing route
  context.
- Manager Dispatch workload assurance opens the selected scheduled Job at
  Overview after traversing Schedule tools. Home, Route, Jobs, Dispatch,
  completion-review, and Recovery entry points now have browser protection.
- The complete frontend gate passes 170 files / 706 tests, TypeScript, and the
  production build.

### P2 — Yard Owner concern and preference boundary

State: decision packet prepared; product/operations/privacy/legal approval is
required before implementation.

Decide support ownership, response expectations, retention, privacy, escalation,
and the boundary between service concerns, safety events, billing disputes, and
general communication. The bounded recommendation, exclusions, approval fields,
implementation contract, and acceptance evidence are recorded in
[`B10_CONCERN_BOUNDARY_DECISION.md`](B10_CONCERN_BOUNDARY_DECISION.md).
Appreciation and external review links remain backlog until this boundary and
verified provider destinations exist.

### UX1 — All-persona manager continuity

State: delivered.

Deliver:

- Add concise status and urgency to each authorized Manage category.
- Withhold later-unit customer, report, delivery, activity, and recovery reads.
- Mount only the exact selected authorized destination panel.
- Keep older access responses in legacy composition during rolling deployment.

Exit evidence:

- Suspended, unknown, and earlier managed units cannot activate or preload later
  tools; manager schedule, Recovery, and completion-report handoffs remain intact.

### UX2 — Authenticated shell compression

State: delivered.

Deliver:

- Remove repeated hosted identity/persona chrome without losing sign-out.
- Keep local-review identity controls visibly isolated as diagnostic chrome.
- Measure fixed mobile navigation height and reserve exact content clearance.
- Reuse one browser assertion at narrow widths and 200% zoom.

Exit evidence:

- Chromium and WebKit keep the final Home action above fixed navigation at 320,
  390, and 430px and at simulated 200% zoom.

### UX3 — Prototype reconciliation

State: delivered.

Deliver:

- Classify each prototype, high-fidelity set, and wireframe family by its current
  review purpose.
- Distinguish dated production mirrors from adopted behavior and historical
  visual input.
- Preserve explicit product gates and illustrative-data boundaries.

Exit evidence:

- The gallery, design README, adoption tracker, and dated mirror point to one
  artifact-family inventory with no claim that prototype polish proves shipping.

### UX4 — Frontend truth and recovery

State: delivered.

Delivered:

- Classify crew routes against the active local service day as Past, Today’s,
  Upcoming, or date unavailable and show a complete human-readable date.
- Make non-current routes read only in both the interface and mutation handlers.
- Replace transport/source descriptions with the bounded Syncing, Saved on
  device, Synced, Needs attention, and Read only confidence vocabulary.

- Reconcile Yard Owner loading, valid-empty, ended-access, inconsistent, and
  unavailable reads with explicit retry/access review and Home recovery while
  preserving the existing fail-closed authorization contract.

Exit evidence:

- Date classification has timezone-safe domain coverage, a phone route journey
  proves current mutation and historical read-only behavior, and protected Yard
  Owner outcomes never reveal stale or illustrative property facts.

### UX5 — Authenticated typography roles

State: delivered.

Deliver:

- Reserve editorial type for audience promise, place, service identity,
  customer dates, and delivered-care moments.
- Use explicit interface type for task destinations, loading/failure states,
  operational headings, queues, decisions, and monetary values.
- Record the rule in the shared foundation and apply it across the representative
  Yard Owner, Property Manager, field, manager, and proposal surfaces.

Exit evidence:

- Focused component assertions distinguish editorial promises from operational
  task headings; the full frontend suite and production build remain green.

### UX6 — Minimalist persona experience direction

State: delivered as design direction; production adoption not started.

Deliver:

- Separate task-first experience design from functional-unit rollout control.
- Give all ten personas one first answer, one primary action, no more than four
  destinations, a short supporting queue, progressive detail, and explicit
  omitted scope.
- Provide distinct customer, field, operations, administrative, and no-role
  compositions with attention, on-track, and no-current-work scenarios.

Exit evidence:

- All persona, scenario, and destination combinations pass browser validation
  at 1440px, 390px, and 320px with stable URLs, one page heading, keyboard focus
  return, 44px phone targets, no horizontal overflow, and final-content
  clearance above fixed navigation.

Next design gate:

- Conduct human workflow and content review, beginning with Yard Owner and
  Property Manager, before any family-by-family React adoption.

### UX7 — Minimalist customer journey depth

State: delivered as design direction; production adoption not started.

Deliver:

- Replace generic Yard Owner Visits/Proof and Property Manager Properties/
  Proof/Approvals content with destination-specific task hierarchy.
- Connect preparation, visit chronology, delivered evidence, portfolio
  exceptions, and version-bound decisions through explicit next destinations.
- Require illustrative preparation or decision choices before confirmation and
  repeat that no production data changes.

Exit evidence:

- Browser validation covers exact customer destination content, disabled
  confirmation, keyboard focus, connected hashes, recovery scenarios, mobile
  clearance, and customer/provider scope boundaries at all reference viewports.

Following slice: completed by UX8.

### UX8 — Minimalist field journey depth

State: delivered as design direction; production adoption not started.

Deliver:

- Replace generic Crew Lead Jobs/Recovery and Crew Member Route/Saved content
  with exact field-task hierarchy for every scenario.
- Connect Crew Lead route readiness to ordered Jobs and office-reviewed route
  requests without silently mutating the published plan.
- Connect Crew Member assigned work to read-only route context and personal
  device recovery without publish, reassignment, or crew authority.

Exit evidence:

- Browser validation covers readiness-gated start, exact field destination
  content, route-request choices, device-held evidence language, connected
  hashes, phone action clearance, and Crew Lead/Crew Member authority separation.

Following slice: completed by UX9.

### UX9 — Minimalist provider operations depth

State: delivered as design direction; production adoption not started.

Deliver:

- Connect Company Owner business readiness to Team, Operations, and Customers.
- Connect Company Manager service risk to an exact Schedule version, customer
  impact, and Recovery.
- Connect Dispatcher publishability to crew fit and a new-plan response without
  adding field execution authority or an implemented backend role.

Exit evidence:

- Browser validation covers exact operations destination content, required
  choices, connected hashes, focus return, responsive clearance, plan-version
  language, and owner/manager/dispatcher authority separation.

Following slice: completed by UX10.

### UX10 — Minimalist administration and access depth

State: delivered as design direction; production adoption not started.

Deliver:

- Connect Billing Administrator completion readiness to exact Account gaps and
  traceable Handoffs without invoice, payment, tax, or ledger controls.
- Require Support incident ownership and exact tenant/purpose checks before
  minimized Activity and a purpose-bound, expiring Access request.
- Keep the no-role Team Member in one protected-data-free Home destination with
  explicit invitation and account-recovery choices.

Exit evidence:

- Browser validation covers required choices, connected hashes, exact
  administrative content, Billing product gates, Support scope checks, no-role
  protected-data boundaries, and responsive action clearance.

Next design gate:

- Continue through the narrower minimal-product workflow track in UX11.

### UX11 — Workflow research preparation

State: retained as research input; MVP product-stage framing superseded by UX12.

Deliver:

- Maintain a separate workflow source of truth rather than treating all ten
  persona prototypes as minimum-product requirements.
- Defer Dispatcher and Crew Member while Company Manager owns planning and Crew
  Lead owns field delivery.
- Map the primary customer-to-service-to-proof lifecycle, critical handoffs,
  failure states, and alternate/exception paths.
- Replace hypotheses with observed evidence before revising screen paths.

Exit evidence:

- Every MVP step has an actor, entry condition, required information, outcome,
  safe failure path, and evidence label.
- No minimum-product step silently depends on Dispatcher or Crew Member.
- Revised prototypes and React adoption begin only after workflow review.

Following design phase: UX12.

### UX12 — Simplified post-MVP product experience

State: SX0 experience reset plus SX1 core, SX2 owner/portfolio, SX3 contextual
exceptions, and the SX4 comparison package delivered; participant evidence
next. The current Yard Owner progress rail has been extracted into a shared
typed component as reversible groundwork; service-thread production adoption
has not started.

Deliver:

- Preserve mature capability while replacing feature-silo navigation with one
  role-filtered service-thread model.
- Let queues find work and keep decisions, plan versions, field activity,
  reviewed proof, and recovery inside the affected thread.
- Build the first clean-slate prototype for Yard Owner, Company Manager, and
  Crew Lead without using Dispatcher or Crew Member in the initial slice.
- Retain the workflow-research kit for evidence-led comparison rather than MVP
  scope selection.

Exit evidence:

- One illustrative service can move from customer decision through manager
  release, Crew Lead execution/recovery, reviewed proof, and customer outcome
  without separate approval, schedule, report, proof, and recovery products.
- Responsive validation protects role filtering, stable URLs, focus, overflow,
  required decisions, and action clearance.

Next design phase:

- Conduct the prepared SX4 current-product versus service-thread sessions,
  synthesize anonymous evidence, and revise the information architecture before
  production adoption planning.

## Later, not active

- Curated provider opportunities and availability controls.
- Provider credential verification and appeals.
- Payments, accounting integration, and full revenue operations.
- Homeowner self-service yard assistant.
- Multi-vendor property-management platform.
- Yard Owner appreciation and external review destinations.

These remain in `PLAN.md`, `ROADMAP.md`, and `features/`; they do not compete
with R1 or the protected-release gates for current capacity.

## Hybrid validation model

| Gate | When | Required evidence |
| --- | --- | --- |
| Inner loop | During implementation | Formatting/type analysis plus focused tests for changed behavior |
| Slice gate | Before a feature commit | Full affected-package suite, production build, and any relevant PostgreSQL or migration checks |
| Integration gate | For auth, persistence, queues, privacy, or cross-workflow changes | Live PostgreSQL fixtures and explicit unavailable/conflict/authorization cases |
| Main gate | On publication to `main` | Complete hosted CI, all browser projects, Terraform validation, and production image |
| Release gate | Before/after protected deployment | Preflight, readiness, authenticated smoke, rollback evidence, and required human/service approvals |

A failed hosted check may be rerun once unchanged to classify runner variance.
If the same condition repeats, fix or explicitly quarantine the cause; do not
weaken a product invariant merely to obtain a green run.

## Work-in-progress rules

- Keep at most one implementation slice active per lane.
- A slice should normally fit one reviewable commit and include its tests and
  delivery-status update.
- Do not reopen delivered phases without observed failure evidence.
- Do not begin product-gated work by guessing the missing decision.
- External prerequisites do not stop safe repository work in the other lane.
- Update this board whenever the active phase, next phase, or blocking condition
  changes.
