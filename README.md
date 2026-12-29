# Yardfolio

Yardfolio is a multi-persona operations platform for landscaping businesses and
their customers. It combines mobile crew execution, manager scheduling and
review, customer-facing completion evidence and bids, and a privacy-first Yard
Owner onboarding flow for connecting an existing provider.

The project is built as a Rust + React application with local-first and remote-first development support. The frontend can run with seeded browser data when the backend is unavailable, while PostgreSQL-backed APIs provide tenant-scoped operational and acquisition workflows.

## Delivery Status

Repository-owned Yard Owner pilot assurance is complete through Phase 3E, and
production adoption has advanced through assessment and versioned initial-
service proposal interfaces. The current build includes private property
intake, known-provider invitations, provider organization claims, administrative
review and appeals, explicit disclosure grants and revocation, owner/provider
connection progress, remote/on-site assessments with separated communication,
and immutable proposal publication, revision, reload, neutral owner history, and
exact-version owner decisions. Owner proposal questions/change requests and
provider replies are also persisted as an append-only, version-aware
conversation separate from decisions and lifecycle audit.

The public site now carries four complete persona journeys and reuses the
prototype-aligned “Today’s operation” dashboard in the landscaping-company hero
and product tour. Proposal questions, change requests, provider replies, and
newer-revision links are delivered in both acquisition workspaces. Explicit
activation is now delivered through the responsive owner/provider workspaces;
first-visit confirmation is delivered separately from crew, route, work-order,
and payment authority. The authenticated Property Owner now has a four-
destination portal shell, while Organization Owners have a prototype-aligned
Team and access command center. Property Managers now enter a dedicated,
prototype-aligned portfolio command center for readiness, exceptions, property
coverage, proof, and approvals. The hybrid customer-authorization model is
implemented: account owners inherit account properties and delegates remain
property-scoped. Its constrained authorization foundation, minimized visit API,
and fail-closed Yard Owner Home/Visits adoption are delivered with explicit
loading, empty, access, unavailable, and retry states. The next customer slice
now has its immutable mobilization/work-release and customer-status persistence
foundation; provider APIs and hybrid customer projection adoption are next.
Landscaping-company signup now opens a dedicated provider entry route that
separates owner-operators, company owners, invited workers, and known-owner
recipients before authentication without implying public marketplace access.
Authenticated Company setup now presents precise provider identity/readiness
facts from current profile and operating records without a broad verified badge.
The known-owner provider route now carries a first-time recipient through
verified-mailbox confirmation, provider-organization connection, explicit
withheld-data acknowledgement, a bounded limited-request inbox, and controlled
interest/question/decline responses before any owner-approved yard disclosure.
That route retains a six-stage lifecycle navigator through disclosure,
assessment, proposal/setup, and the separately confirmed first visit.
Production launch remains gated on live authenticated delivery and monitoring,
production dashboards and pager routing, calibrated alerts, named staffing,
human usability and assistive-technology testing, physical-device verification,
privacy/security review, and a signed go/no-go decision.

Start with these records when reviewing or continuing development:

- [PLAN.md](PLAN.md) — canonical delivery status and next work
- [Current handoff](project-planning/CURRENT_HANDOFF.md) — concise implementation and validation context
- [Roadmap](project-planning/ROADMAP.md) — ordered product phases
- [Feature catalog](project-planning/FEATURE_CATALOG.md) — delivered and planned capability inventory
- [Prototype adoption tracker](project-planning/PROTOTYPE_ADOPTION.md) — approved design-to-production map and ordered queue
- [Version history](project-planning/VERSION_HISTORY.md) — delivery chronology
- [Production plan](docs/yard-owner-acquisition-production-plan.md) — production dependencies and rollout gates
- [AWS account setup](docs/aws-account-setup.md) — secure account, temporary operator access, cost controls, audit, and Terraform-state preparation
- [Owner–provider activation contract](docs/owner-provider-activation-design.md) — accepted-proposal projection, portal access, and first-visit boundaries
- [First-visit contract](docs/owner-provider-first-visit-design.md) and [API](docs/owner-provider-first-visit-api.md) — post-activation provider windows, owner decisions, recovery, and operational separation
- [Owner–provider activation API](docs/owner-provider-activation-api.md) — owner-only activation and status operations
- [Team and organization handoff](docs/team-organization-production-handoff.md) — adopted command center, access-impact, recovery, API, and validation boundaries
- [Property-manager portfolio handoff](design/review/property-manager-portfolio-handoff.md) — connected design, privacy boundary, states, and production adoption contract
- [Provider entry routing](docs/provider-entry-routing.md) — public path selection, authenticated context, and authority boundaries
- [Pilot hardening plan](docs/yard-owner-acquisition-pilot-hardening-plan.md) — assurance scenarios and acceptance criteria

## Features

- Crew completion dashboard
- Daily crew route / day-plan panel
- Ordered route stops with drive and service estimates
- Local stop progress tracking with browser persistence
- Assigned job list and job detail view
- Start-job and complete-job actions
- Before / after / issue photo placeholder flow
- Persisted photo evidence metadata display with server-extracted file size and image dimensions when object storage is available
- Server-defined thumbnail normalization policy for S3-backed photo uploads
- Server-side thumbnail generation attempt for S3-backed uploaded photo evidence
- Durable photo-processing retry queue for thumbnail work that cannot finish during upload completion
- Configurable background photo-processing worker for queued thumbnail retries
- Manager photo-processing recovery APIs for failed thumbnail jobs
- Manager dashboard photo-processing recovery panel for retrying or resolving failed thumbnail work
- Rejected photo evidence quarantine for invalid uploaded image objects
- Completion checklist and completion report panel
- Backend completion report endpoint with account and photo evidence
- PostgreSQL-backed completion report state
- Audited manager start-review transition for submitted completion reports
- Stable shareable completion report links
- Narrowed public completion-proof responses with customer-safe service,
  checklist, photo, and completed approved-recommendation fields only
- Organization-scoped manager completion-report queue and notification recovery controls
- Customer portal preview with scoped delivered report history
- Customer portal preview with authenticated bid history
- Customer account status display
- Manager draft day-plan creation and publishing
- Manager route stop assignment, removal, and ordering
- Private Yard Owner workspace, property intake, yard brief, and intake-media workflow
- Known-provider invitations with recipient verification, opt-out, abuse reporting, suppression, and revocation
- Provider organization discovery, organization claims, administrative review, appeal, and remediation workflows
- Explicit per-capability disclosure review, grant, access, receipt, and revocation controls
- Yard Owner provider-connection progress and recovery guidance
- Property-manager portfolio workspace with Overview, Properties, Proof, and
  Approvals; property search; partial-data isolation; customer-safe provider
  accountability; and an explicit local-review visit boundary
- Owner/provider assessment lifecycle with customer-safe conversation and separate provider-private notes
- Versioned acquisition-proposal publication, immutable history, exact-version owner decisions, and accepted-but-unactivated snapshots
- Explicit accepted-proposal activation into provider customer/property setup with customer-account owner access, retained property-scoped delegation, and no implicit first visit or crew assignment
- Fail-closed customer portal property and confirmed-visit reads with a minimized customer-safe response
- Persona-specific public landing journeys with an interactive “Today’s operation” operations preview
- Organization Owner Team and access command center with live staffing/access
  summaries and direct administration and audit paths
- Fail-closed workspace-access verification, retry recovery, membership-scoped
  personas, and a Home-only state for accounts without an active role
- Responsive and accessibility-focused owner/provider browser coverage
- Public provider fit routing with owner-operator, company-owner, team-invitation,
  and known-owner paths plus an authority-safe authenticated setup handoff
- Provider identity/readiness projection separating supplied profile facts,
  including service categories and customer communication languages, recorded
  operating preferences, crew setup, missing information, uncollected
  credentials, and unevaluated marketplace eligibility
- Resumable known-owner provider connection from recipient confirmation through
  organization selection/bootstrap and bounded pre-disclosure response
- Stable known-owner lifecycle orientation separating owner disclosure,
  assessment, proposal/activation, and first-visit confirmation
- Executable pilot monitoring and launch-assurance contract
- Browser fallback mode for demos and frontend-only development
- Rust API endpoints for operations, customer delivery, Yard Owner acquisition, provider connection, and administration
- PostgreSQL migrations for job, account, crew, stop, and day-plan foundations
- Docker Compose local stack
- GitHub Actions CI with backend/frontend checks, multi-browser journeys, pilot-assurance validation, and a gated production image

## Tech Stack

| Area | Technology |
| --- | --- |
| Backend | Rust, Axum, Tokio, SQLx |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Database | PostgreSQL |
| Local runtime | Docker Compose |
| Remote validation | GitHub Actions and hosted development services |
| Initial hosting | Render Docker web service and managed PostgreSQL |
| Growth path | AWS Cognito, S3, RDS, and App Runner/ECS when required |
| CI | GitHub Actions |

## Repository Layout

```text
.github/workflows/  GitHub Actions workflows
backend/            Rust API service
frontend/           React/Tailwind multi-persona application
infra/              Infrastructure notes and AWS growth plan
docs/               Architecture, data model, and development notes
features/           Product specifications and roadmap inputs
project-planning/   Delivery roadmap, feature catalog, and version history
scripts/            Local developer utility scripts
PLAN.md             Canonical delivery-status tracker
```

## Remote Development

This project can be developed without direct access to a local Docker container. When working remotely:

- Prefer small commits that GitHub Actions can validate independently.
- Treat database and migration work as code-reviewed until CI or a hosted PostgreSQL environment confirms it.
- Use frontend fallback behavior for UI development when the backend is unavailable.
- Use hosted development services for end-to-end validation once they are available.
- Document any change that requires hosted secrets, external providers, or database migrations before enabling it in production paths.

Recommended remote validation order:

```text
1. Inspect changed files and keep changes narrowly scoped.
2. Rely on GitHub Actions for backend and frontend checks, browser journeys, pilot assurance, and the gated production image.
3. Use hosted development services for API/database verification when local Docker is unavailable.
4. Keep browser fallback behavior intact for demos and UI iteration.
```

## Local Development

Copy the example environment file:

```bash
cp .env.example .env
```

Start the local stack when Docker is available:

```bash
docker compose up --build
```

The app containers run as `HOST_UID:HOST_GID` from `.env` so generated files in the bind-mounted repo stay writable by your host user. The defaults are `1000:1000`; adjust them with `id -u` and `id -g` if your local account uses different IDs.

`DATABASE_URL` is for backend and database commands run on the host, where PostgreSQL is available at `localhost:5432`. The Compose backend uses `COMPOSE_DATABASE_URL`, where PostgreSQL is available through the service hostname `postgres`. Keep these hostnames distinct when overriding either value.

Apply database migrations after PostgreSQL is healthy:

```bash
bash scripts/apply-local-migrations.sh
```

The helper runs the backend's embedded SQLx migrator, applying only pending
versions and validating the recorded migration checksums. The backend Compose
service must be running.

Local services:

```text
Frontend: http://localhost:5173
Backend:  http://localhost:8080
Health:   http://localhost:8080/health
Ready:    http://localhost:8080/health/ready
Database: localhost:5432
```

Local development starts in role-review mode. Open
<http://localhost:5173/app> and use the `Review as` selector in the application
header to switch among Organization Owner, Manager, Crew Lead, Crew Member,
Property Manager, Property Owner, and Support Administrator. Each browser tab
keeps its own selection. These fixed reviewers and their demo-organization
memberships exist only while `AUTH_MODE=local_review`; both local review and
disabled authentication are rejected in production. See
[the authentication guide](docs/authentication.md) for the security boundary and
the Cognito-backed alternative.

### Review on a phone with Tailscale

Connect the workstation and phone to the same Tailscale network, then run:

```bash
bash scripts/mobile-review.sh
```

The command detects the workstation's Tailscale IPv4 address, starts the Rust API
with local authentication and seeded persistence fallbacks, starts Vite on all
network interfaces, and prints the URL to open on the phone. If both services are
already healthy, it prints the same review details and exits successfully. Docker,
PostgreSQL, and an application login are not required for this review mode.

For this workstation, the expected URL is:

```text
http://100.88.21.105:5173/app
```

The launcher verifies that the existing API is actually running in
`local_review` mode before reusing it. Its printed landing, application, design,
and health URLs can all be opened only by devices that can reach the selected
Tailscale or LAN address.

Keep the command running while reviewing. Press `Ctrl+C` to stop both services.
If Tailscale detection is unavailable, specify a reachable address explicitly:

```bash
MOBILE_REVIEW_HOST=192.168.1.20 bash scripts/mobile-review.sh
```

If the frontend opens before the API is ready, the authentication error screen can retry runtime configuration without a full page refresh.

The frontend can also run without the backend. In that mode it uses seed data, local photo placeholders, and browser storage for route progress.

```bash
cd frontend
npm install
npm run dev
```

## Change-Aware Validation

Run the smallest complete local gate for the files currently changed:

```bash
bash scripts/validate-changes.sh
```

Preview the selected scopes without running them, validate changes since a Git
reference, or select a scope explicitly:

```bash
bash scripts/validate-changes.sh --dry-run
bash scripts/validate-changes.sh --base origin/main
bash scripts/validate-changes.sh --scope backend --scope database
```

Supported scopes are `docs`, `repository`, `frontend`, `backend`, `database`,
`infra`, `browser`, and `full`. This is the local slice gate; publication to
`main` still runs the complete hosted matrix.

Before protected provisioning, run the non-secret release preflight:

```bash
bash scripts/release-preflight.sh --repository-only
bash scripts/release-preflight.sh
```

The complete command reports `READY`, `EXTERNAL PREREQUISITE`, or `FAILED` and
prints only environment-variable names, never credential values.

## Backend Commands

```bash
cd backend
cargo fmt --all -- --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all
```

## Frontend Commands

```bash
cd frontend
npm install
npm run typecheck
npm run typecheck:e2e
npm test
npm run build
npm run test:e2e:mobile
npm run test:e2e:chromium
npm run test:e2e:cross-browser
npm run test:e2e:workspaces
npm run test:e2e:production-pwa
```

## Pilot Assurance Commands

The machine-readable assurance contract covers 11 metrics across 10 monitoring families, 14 alerts, and seven launch scenarios. Validate both the contract and its positive/negative fixtures with:

```bash
node scripts/validate-yard-owner-pilot-assurance.mjs --rehearse
node --test scripts/validate-yard-owner-pilot-assurance.test.mjs
```

The contract is stored in [docs/yard-owner-acquisition-pilot-assurance.json](docs/yard-owner-acquisition-pilot-assurance.json), with its operational interpretation in the [pilot monitoring contract](docs/yard-owner-acquisition-pilot-monitoring-contract.md).

## API Endpoints

Current backend endpoints include:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | API health check |
| GET | `/me/access` | Read the signed-in user's claim roles and active organization memberships |
| GET | `/owner-workspace` | Read the signed-in Yard Owner's private workspace and onboarding state |
| POST | `/owner-properties` | Create a private Yard Owner property intake record |
| GET | `/owner-properties/{property_id}` | Read a private owner property and its current acquisition state |
| PUT | `/owner-properties/{property_id}/yard-brief` | Save the owner's structured yard brief |
| POST | `/owner-properties/{property_id}/intake-media` | Create an owner intake-media upload ticket |
| POST | `/owner-properties/{property_id}/provider-invitations` | Invite a known provider for an owner property |
| GET | `/owner-properties/{property_id}/provider-connection-progress` | Read owner-safe invitation, claim, disclosure, and connection progress |
| GET | `/owner-properties/{property_id}/provider-disclosure-receipts` | List the owner's disclosure receipts and current grant state |
| POST | `/owner-properties/{property_id}/provider-disclosure-grants/{grant_id}/revoke` | Revoke a provider disclosure grant |
| POST | `/provider-invitations/preview` | Preview a tokenized provider invitation without disclosing private property data |
| POST | `/provider-invitations/verify-recipient` | Verify the intended invitation recipient |
| POST | `/provider-invitations/organization-options` | List safe organization choices for a verified provider invitation |
| POST | `/provider-invitations/organization-claims` | Submit a provider organization claim for review |
| POST | `/provider-invitations/inbox` | List verified provider invitation work items |
| POST | `/provider-disclosures/access` | Access only the owner-granted provider disclosure capabilities |
| POST | `/provider-assessments` | Start an authorized remote review or propose an on-site assessment window |
| POST | `/provider-assessments/{assessment_id}/transitions` | Begin, complete, mark unable to assess, or cancel an authorized provider assessment |
| POST | `/provider-assessments/{assessment_id}/messages` | Add a verified provider's customer-safe assessment message |
| POST | `/provider-assessments/{assessment_id}/private-notes` | Add a verified provider-private assessment note |
| POST | `/provider-assessments/{assessment_id}/initial-service-proposals` | Publish or revise a versioned owner-visible initial-service proposal after an authorized completed assessment |
| GET | `/owner-properties/{property_id}/provider-assessments` | List an owner's property-scoped assessment history |
| POST | `/owner-properties/{property_id}/provider-assessments/{assessment_id}/window-decision` | Confirm a proposed on-site assessment window or request another |
| GET | `/owner-properties/{property_id}/provider-assessments/{assessment_id}/messages` | List only customer-safe messages for an owner's assessment |
| POST | `/owner-properties/{property_id}/provider-assessments/{assessment_id}/messages` | Add an owner-authored customer-safe assessment message |
| GET | `/owner-properties/{property_id}/initial-service-proposals` | List property-scoped initial-service proposal history |
| GET | `/owner-properties/{property_id}/initial-service-proposals/{proposal_id}` | Read one owner-scoped proposal and its immutable versions |
| POST | `/owner-properties/{property_id}/initial-service-proposals/{proposal_id}/decision` | Accept or decline an exact proposal version without activating service |
| GET | `/provider-organization-claim-reviews` | List administrative provider-claim review work |
| POST | `/provider-organization-claim-reviews/{claim_id}/decisions` | Record a claim review or appeal decision |
| GET | `/jobs` | List assigned jobs |
| GET | `/jobs/{id}` | Read job detail |
| GET | `/jobs/{id}/account` | Read account status for a job |
| POST | `/organizations/{organization_id}/invitations` | Create a pending organization membership invitation and queue email delivery |
| POST | `/organization-invitations/{token}/accept` | Accept an invitation into an active organization membership |
| PUT | `/organizations/{organization_id}/memberships/{membership_id}/role` | Update an organization membership role with audit history |
| GET | `/accounts/{account_id}/property-portfolios` | List organization-scoped property portfolios for a customer account |
| GET | `/accounts/{account_id}/customer-property-portfolio` | Read customer-scoped portfolio groups, grouped properties, and ungrouped yards |
| GET | `/accounts/{account_id}/bids` | List sent, answered, and converted project bids for a scoped customer account |
| GET | `/accounts/{account_id}/privacy-export` | Export scoped customer account, job, report, and photo evidence metadata for manager privacy requests |
| POST | `/accounts/{account_id}/photo-erasure` | Erase retained scoped customer photo evidence metadata, redact delivered report snapshots, and return object keys pending deletion |
| GET | `/customer-accounts/{account_id}/properties` | List persisted properties owned by a tenant-scoped customer account |
| GET | `/customer-accounts/{account_id}/onboarding-progress` | Summarize customer details, property setup, service readiness, and activation progress |
| POST | `/customer-accounts/{account_id}/properties` | Create an onboarding property for a tenant-scoped customer account |
| PUT | `/customer-accounts/{account_id}/properties/{property_id}` | Archive or reactivate a tenant-scoped customer property |
| PUT | `/customer-accounts/{account_id}/properties/{property_id}/identity` | Update a tenant-scoped property name and service address |
| GET | `/customer-accounts/{account_id}/properties/{property_id}/activation-readiness` | Check operational-profile and crew prerequisites for property activation |
| POST | `/property-portfolios` | Create a property portfolio for a customer account |
| POST | `/property-portfolios/{portfolio_id}/properties` | Add a yard/property to a portfolio without changing ownership or crew assignment |
| GET | `/properties/{property_id}/crew-assignments` | List organization-scoped crew assignment history for a property |
| POST | `/properties/{property_id}/crew-assignments` | Assign a crew to service a property without changing ownership or portfolio grouping |
| GET | `/crews` | List crews within the manager's active organization memberships |
| GET | `/properties/{property_id}/onboarding` | Read property onboarding details for service address, access, billing, and notification readiness |
| PUT | `/properties/{property_id}/onboarding` | Save validated property onboarding details without changing portfolio grouping or crew assignment |
| GET | `/crews/{crew_id}/property-assignments/active` | List active property assignments for a crew |
| GET | `/jobs/{id}/report` | Read completion report readiness, account state, and photo evidence |
| GET | `/completion-reports` | List organization-scoped completion report snapshots for manager review; accepts optional `status`, `readiness`, `readiness_blocker`, `crew_id`, `customer`, `property`, `scheduled_from`, and `scheduled_to` filters |
| POST | `/completion-reports/{report_id}/review` | Move a submitted completion report into manager review |
| POST | `/completion-reports/{report_id}/request-changes` | Record manager feedback and move an in-review report to changes requested |
| POST | `/completion-reports/{report_id}/resubmit` | Return a change-requested report to submitted after crew follow-up |
| POST | `/completion-reports/{report_id}/deliver` | Approve a ready in-review report for customer delivery and issue a share link |
| POST | `/completion-reports/{report_id}/delivery-notifications` | Queue an email or SMS notification for a delivered completion report share link |
| GET | `/notifications` | List recent organization-scoped notification outbox history with optional `entity_type`, `status`, and `limit` filters |
| POST | `/notifications/{id}/retry` | Reset an in-organization failed or dead-letter notification back to queued delivery |
| POST | `/notifications/{id}/resolve` | Mark an in-organization failed or dead-letter notification as manually resolved |
| GET | `/photo-processing-jobs` | List organization-scoped photo processing history with optional `task_type`, `status`, and `limit` filters |
| POST | `/photo-processing-jobs/{id}/retry` | Reset an in-organization failed or dead-letter photo processing job back to queued |
| POST | `/photo-processing-jobs/{id}/resolve` | Mark an in-organization failed or dead-letter photo processing job as manually resolved |
| GET | `/jobs/{id}/add-ons` | List approved add-on work scheduled for a job |
| PUT | `/jobs/{id}/add-ons/{add_on_id}/status` | Start or complete approved add-on work |
| GET | `/reports/{share_token}` | Read the narrowed customer-safe completion proof by token; internal IDs, notes, pricing, billing, and operating context are excluded |
| GET | `/report-view/{share_token}` | Open the customer-facing delivered report page |
| GET | `/properties/{property_id}/completion-reports` | List delivered completion reports for a scoped property |
| POST | `/jobs/{id}/start` | Mark a job started |
| POST | `/jobs/{id}/complete` | Mark a job complete |
| GET | `/jobs/{id}/photos` | List persisted photo evidence metadata with display, thumbnail, file size, and image dimension details |
| POST | `/jobs/{id}/photos/presign` | Create a validated local or S3 presigned image upload ticket, including thumbnail upload details when configured |
| POST | `/jobs/{id}/photos/complete` | Mark a photo upload ticket complete and accept optional validated upload metadata |
| GET | `/crews/{crew_id}/day-plan/today` | Read the current crew day plan route |
| POST | `/day-plans` | Create a manager draft day plan |
| POST | `/day-plans/{day_plan_id}/publish` | Publish a manager draft day plan |
| POST | `/day-plans/{day_plan_id}/stops` | Assign a job to a manager day plan |
| PUT | `/day-plans/{day_plan_id}/stops/order` | Replace manager day-plan stop order |
| DELETE | `/day-plans/{day_plan_id}/stops/{stop_id}` | Remove a stop from a manager day plan |
| POST | `/day-plans/{day_plan_id}/stops/{stop_id}/status` | Update crew stop progress |
| GET | `/day-plans/{day_plan_id}/amendments` | List submitted crew amendment requests |
| POST | `/day-plans/{day_plan_id}/amendments` | Submit a crew add-stop, remove-stop, or add-service request |
| PUT | `/day-plans/{day_plan_id}/amendments/{amendment_id}/review` | Approve, reject, or send an amendment to bid review |
| POST | `/day-plans/{day_plan_id}/amendments/{amendment_id}/bid` | Create or update a draft project bid for an amendment |
| GET | `/day-plans/{day_plan_id}/bids` | List project bids associated with a day plan |
| POST | `/day-plans/{day_plan_id}/bids/{bid_id}/send` | Issue a review link and queue email/SMS delivery |
| POST | `/day-plans/{day_plan_id}/bids/{bid_id}/revoke` | Revoke an unanswered customer review link |
| POST | `/day-plans/{day_plan_id}/bids/{bid_id}/convert` | Convert an approved bid into scheduled job add-ons |
| GET | `/shared-bids/{share_token}` | Read customer-facing scope, pricing, and status without internal IDs or manager notes |
| POST | `/shared-bids/{share_token}/decision` | Approve or reject a shared bid once and return the same customer-safe projection |

The day-plan route reads from PostgreSQL when a persisted route is available and falls back to seeded API data when persistence is unavailable. Job, photo, completion-report action, organization invitation, role administration, portfolio, customer property portfolio, property onboarding, property crew-assignment, crew, and day-plan endpoints resolve the owning service organization and require an active membership in that organization before returning or mutating scoped operational data.

## Data and Persistence

The project currently includes migrations for:

- Service jobs
- Job checklist items
- Job photos
- Job completion reports
- Customer accounts
- Account status and service tracking foundations
- Organization invitations, queued invite delivery, and role administration
- Crews, day plans, and day-plan stops
- Day-plan amendment requests and bid-review metadata
- Project bids and ordered bid line items
- Project-bid conversions and scheduled job add-ons
- Property portfolios and portfolio-to-property membership
- Customer-scoped portfolio/property read model with grouped and ungrouped yards
- Property-to-crew service assignment history
- Property onboarding profiles for address, access, billing, and notification readiness
- Access audit records for login access summaries, account views, report approval and delivery, bid decisions and conversions, notification recovery, photo processing recovery, role administration, invitations, portfolio grouping, and crew assignment changes
- Organization-scoped notification outbox records for queued project-bid and completion-report delivery
- Organization-scoped photo-processing job records for queued thumbnail retry work
- Private Yard Owner workspaces, properties, yard briefs, and intake-media metadata
- Known-provider invitations, recipient verification, suppressions, reports, and revocation history
- Provider organizations, claims, reviews, appeals, remediation state, and invitation responses
- Capability-scoped disclosure grants, access records, receipts, decisions, and revocations
- Separate customer-safe assessment messages and provider-private assessment notes
- Acquisition-specific immutable proposal versions, exact-version owner decisions,
  and accepted-but-unactivated snapshots
- Route-planning seed data

The API can fall back to seeded local data where persistence is not fully wired yet. This keeps the product usable for frontend development and demos before a hosted environment exists.

## Frontend Behavior

The application is responsive across owner, provider, crew, manager, administrator, and customer-facing workflows. It currently supports:

- Viewing today’s route
- Opening jobs from route stops
- Tracking each stop as pending, in progress, or finished
- Persisting stop progress in browser storage
- Viewing account status in the completion report
- Creating local photo upload tickets
- Loading persisted photo evidence metadata when the backend is available
- Preparing a customer-facing completion summary
- Creating manager draft day plans
- Assigning, removing, and ordering draft route stops with persisted/local fallback behavior
- Submitting day-plan amendment requests with persisted/local fallback behavior
- Reviewing crew amendments and routing priced extra services into bid preparation
- Building draft project bids with editable line items and customer messaging
- Sending tokenized bid review links and recording customer approval or rejection
- Expiring, revoking, and securely reissuing customer review links
- Converting approved bid line items into crew-visible scheduled add-on work
- Creating a private Yard Owner property and yard brief before provider access exists
- Inviting a known provider without publishing the owner's address or media
- Verifying provider recipients and resolving provider organization claims
- Reviewing, granting, auditing, and revoking individual disclosure capabilities
- Tracking connection progress with explicit recovery paths for owners and providers
- Reviewing and coordinating owner/provider assessments without leaking provider-private notes
- Authoring, revising, and reloading customer-safe initial-service proposals
  after a completed assessment
- Reviewing immutable proposal history, explicitly accepting or declining one
  exact current version, then separately activating provider customer/property
  setup without creating a first visit, payment, schedule, route, or crew assignment
- Proposing a separate customer-safe first-visit window, requesting a timing
  change, or explicitly confirming the exact version without creating route or
  crew work

The repository-owned prototype-adoption core is now implemented through the
Yard Crew operating profile. Customer-account owner scope with property-scoped
delegates is delivered through a constrained migration and fail-closed property
resolver; the minimized visit API and Yard Owner Home/Visits adoption are
delivered without illustrative fallback. Customer-safe service-day lifecycle
extension now has its accepted work-release persistence source. Provider APIs
and customer projection adoption are next. See the
accepted [service-day projection source contract](docs/customer-service-day-projection-design.md).
Curated-opportunity
availability/governance and governed
credential evidence still require product/operations decisions. See the
[prototype adoption tracker](project-planning/PROTOTYPE_ADOPTION.md) and
[customer portal authorization model](docs/customer-portal-authorization-model.md).

## Production Deployment

The first production target is a protected Render pilot:

- A multi-stage Docker image builds the React frontend and Rust API
- The Rust service serves both from one TLS origin
- Managed PostgreSQL is reachable only over Render's private network
- SQLx migrations run before the service starts accepting traffic
- Database-backed readiness gates deploys
- Cognito managed login authenticates individual users with OAuth authorization code and PKCE
- The Rust API verifies access-token signatures and enforces Cognito role groups
- Deploys begin only after GitHub checks pass

The infrastructure is declared in `render.yaml`. Start with
[AWS account setup](docs/aws-account-setup.md), then use
[production deployment](docs/production-deployment.md) for provisioning, smoke
testing, operating notes, current limitations, and the AWS growth path.

## Development Notes

This repository is in active phased development. Treat [PLAN.md](PLAN.md) as the canonical delivery tracker and continue in reviewable vertical slices. The frontend should continue to degrade gracefully when the backend or database is unavailable.

The repository-owned Phase 3E browser matrix covers 24 owner/provider journeys across mobile and desktop Chromium, desktop Firefox, and mobile WebKit, plus eight accessibility profiles spanning narrow and wide viewports, reduced motion, and forced colors. Strict `cargo clippy --all-targets --all-features -- -D warnings` is clean as of Pilot Readiness Phase 6A3; see `PLAN.md` for the current validation record.
