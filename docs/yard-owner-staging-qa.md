# Yard Owner staging and QA

## Environment boundaries

| Environment | Role | Data/authentication | State |
| --- | --- | --- | --- |
| Pull request CI | Ephemeral browser review and same-image stack smoke | Synthetic mocked browser scenarios; isolated loopback PostgreSQL smoke with local-review identities | Configured in CI; evidence pending |
| Local staging | Repeatable interactive real API/DB review of built image | Dedicated `yardfolio_staging` database, local-review auth, disabled notification dispatch and photo workers | Repository configuration; run on a Docker-capable host |
| Hosted staging | Protected, persistent remote review | Separate Cognito dev/staging pool, separate PostgreSQL, separate storage, synthetic data only | Account, hosting choice, cost and provisioning pending |
| Production | Approved releases | Cognito and real customer data, existing production blueprint | Unchanged |

The local staging service exposes only `127.0.0.1:8445`; the database publishes
no port. Do not proxy, tunnel, or bind the local-review stack publicly: its
fixed reviewer identities are development-only and are not a security barrier.
Use a separate protected/authenticated deployment for remote review. Do not
copy production data, credentials, photos, configurations, or delivery tokens.
No existing production or local development volumes are reused.

## Start on the development machine

Use the checked-out feature branch or the exact PR commit. Docker Compose v2,
OpenSSL, curl and jq are required. Generate a fresh hex-only password once per
new staging volume; preserve it in a private local environment for subsequent
starts. Do not record it in source, screenshots or logs.

```bash
export STAGING_DB_PASSWORD="$(openssl rand -hex 24)"
docker compose -p grover-staging -f docker-compose.staging.yml up -d --build
bash scripts/verify-staging.sh
```

Open http://127.0.0.1:8445/for-yard-owners from that same machine. Select the
synthetic Property Owner persona in local review as appropriate. If using a
previously initialized staging volume, reuse the original private password.
No real photo processing or outbound message delivery is enabled.

Stop without deleting review records:

```bash
docker compose -p grover-staging -f docker-compose.staging.yml down
```

The intentional, destructive reset for disposable staging data only is
`docker compose -p grover-staging -f docker-compose.staging.yml down --volumes`. Never run that
command against the normal development or production Compose project.

GitHub CI uses the already-built candidate image tagged `yardfolio:ci` and
starts a separate staging database inside the runner. The smoke check requires
the exact staging database identity, confirms local-review auth, public owner
routes and invalid reviewer rejection, then cleans up the disposable stack.
The hosted environment is **not** created by this workflow.

## Yard Owner review scope

| ID | Journey | Acceptance criteria |
| --- | --- | --- |
| YO-01 | Public owner entry | Primary owner CTA is discoverable; mobile layout fits without horizontal scroll |
| YO-02 | Private profile | Identity/authority requirements are clear; validation and save feedback do not overstate persistence |
| YO-03 | Yard registration | Address reconfirmation works; a saved property is visible without inviting a provider |
| YO-04 | Save and resume brief | Areas, goals and cadence persist; an owner can return to the saved property and finish for now |
| YO-05 | Optional photo outage | Confirmed brief remains ready; no false empty state; retry photos without another brief write; stale results do not cross yards |
| YO-06 | Optional provider connection | Opening connection step does not send invitation or change disclosure; invite/revoke require explicit action |
| YO-07 | Privacy and scope | Separate owners cannot access each other's yard; no provider receives private details without explicit authorization |
| YO-08 | Responsive and accessible | Keyboard focus follows transitions; touch targets and text legibility remain usable on phone and desktop |
| YO-09 | Reconnect and recovery | Unavailable data is not reported as successful or empty; retry/reload does not create duplicates |

CI browser screenshots are synthetic review artifacts, not proof that a real
identity or live service worked. Review them in the PR run; actual responsive
and visual findings must be recorded separately. Verify real API/DB flows in
the loopback staging stack, and retain the existing B9/3E5 physical-device,
participant and protected-hosting gates before widening any cohort.

Record each review with commit, environment, persona, device/browser, scenario,
expected vs observed result, screenshot reference (synthetic only), severity and
disposition. Do not record actual addresses or personal information in artifacts.

## Hosted staging follow-up

The existing [development review environment](dev-review-environment.md)
provides the AWS direction, while the current production pilot Blueprint uses
Render. Determine owning-account access, budget, and provider before provisioning;
do not edit the production Blueprint or reuse its database. Require HTTPS,
Cognito-backed access (not development reviewer headers), isolated secrets,
database/asset storage, least privilege, restricted access, disabled outbound
notifications and a delete/rollback plan. Prove the exact build and synthetic
tenant isolation before sharing credentials or a URL with reviewers.
