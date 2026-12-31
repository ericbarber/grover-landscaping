# Owner-first rollout and small-business agentic operations

Status: approved product direction; implementation and pilot gates remain open.
This program sequences existing product capabilities; it does not replace
the [delivery board](DELIVERY_BOARD.md), [owner acquisition production plan](../docs/yard-owner-acquisition-production-plan.md), or
[owner acquisition pilot hardening plan](../docs/yard-owner-acquisition-pilot-hardening-plan.md).

## Product outcome

Give the Yard Owner an independently useful, private record of their yard first.
Then let owners bring their existing yard-care provider into Grover (Yardfolio)
by choice. Expand crew and company workflows around real, authorized service
relationships. Introduce an agentic operations vertical for small residential
yard-care businesses only after the operational workflows and controls are proven.

The program does not require an owner to employ a provider, does not make private
yards public leads, and does not authorize contacting owners or providers without
their explicit action.

## Baseline and gaps

At the integration baseline `d7d40491dc49`, the owner acquisition
implementation already delivers verified-owner private workspace/property,
yard brief and media, known-provider invitation and disclosure, assessment,
proposal, separately confirmed activation and first-visit decision. Do not
rebuild these capabilities. The external 3E5 gate (delivery adapter decision,
human/device/security/operations assurance) and planned 4D continuity work
remain open. Existing crew, day-plan, job evidence and manager workflows remain
available and should be reused rather than duplicated.

## Rollout and exit evidence

| Phase | Outcome | Exit criteria (all required before expanding cohort) |
| --- | --- | --- |
| O0 — owner pilot readiness | Establish baseline and close release prerequisites | Current normal-entry owner registration and resume paths verified; B9 two-person sessions and existing protected-hosting, 3E5 and physical-device gates recorded with evidence; no open critical privacy or security defect |
| O1 — private yard register | Owners can create, edit and return to their own yard without a provider | Verified owner can save and resume on a narrow mobile screen; address authority/duplicate and reconnect states are explicit; owner can review and remove eligible private information; negative cross-owner access tests pass; pilot measures recorded |
| O2 — owner value | Yard brief, goals, photos, care preferences and service history make return visits useful | Owner can complete or resume a brief and manage intake media; independent use does not expose data to providers; historical service evidence is clearly separate from owner-entered information; supported permissions and deletion/retention boundaries verified |
| O3 — existing provider connection | Owner can invite a known provider and explicitly approve limited disclosure | Existing 3E5 external decision and review evidence complete; pending, delivered, expired, revoked and retry states accurately represented; recipient verification and scope-limited access tested; proposal acceptance, activation and first visit stay separate; 4D continuity rules reviewed |
| O4 — crew experience | Assigned crews can deliver work, and owners can see evidence | Authorized crew can see day plan, assigned stops, checklist and photos; offline/reconnect retries are safe; owner receives only authorized proof; exceptions and extra-service requests go to human review; supported device end-to-end evidence complete |
| O5 — company operations | Small businesses can manage real customer relationships and daily operations | Organization onboarding, roles, service catalog, add/remove stops, extra services, bids, billing/status and notification options validated against existing workflows; no automatic commercial commitments or cross-company data exposure |
| O6 — agent assistance | Small-business supervisor gets reliable, reviewable suggested actions | Tenant-scoped tools; replayable eval fixtures; bounded retrieval; audit, approval, human edit/reject, cost/time limits and emergency disable verified; read-only/draft first; no real delivery or write unless separately approved |
| O7 — controlled automation | Gradual permission-specific automation for proven repetitive work | Each enabled action has explicit business authorization, idempotency, retry/reconciliation, alerting, rate/budget limits, rollback or compensating action, and measured pilot benefit; operations/security sign-off before widening |

Phases are release gates, not promises of dates. Existing provider/crew features
can be maintained and tested while O0–O2 are underway; expansion and activation
are gated. Do not bypass B9 participant evidence, B10 product decision, the
3E5 go/no-go, protected hosting, or mobile notification/physical-camera gates.
No new hosting, vendors, payments, or outbound messaging are enabled by this plan.

## First development slice — O0/O1

| Priority | Work item | Acceptance evidence |
| --- | --- | --- |
| P0 OF-01 | Inventory normal-entry owner registration, private workspace, yard brief and provider connection against existing routes/contracts | Identify delivered vs missing and add regression cases only for demonstrated gaps; preserve existing seed/reset and checkpoint tests |
| P0 OF-02 | Run owner-first journey in a controlled environment | Owner enters from public site, verifies identity, creates private yard, saves a brief, leaves, returns and resumes; provider optional; no provider has access before explicit disclosure |
| P0 OF-03 | Recruit and run the first two B9 Yard Owner sessions using the selected MG-Y1/open-decision condition and existing study protocol | Each session has preflight, exact fixture/reset, consent/evidence and reviewer disposition; synthesize issues and severity without fabricated participant outcomes |
| P1 OF-04 | Improve first-run and returning-owner guidance based on audit and observations | Clear next action and persisted progress; no false completed state from pending writes; accessible mobile/keyboard experience; browser and failure/retry regression evidence |
| P1 OF-05 | Establish minimized pilot measures and a release review | Capture only approved aggregate counts and timings (see below); distinguish observed results from targets; review readiness before inviting new providers |
| P1 OF-06 | Draft 4D continuity decisions and O3 rollout | Owner change/revoke/provider exit, pending work and retention handled explicitly; stakeholder approval before implementation where policy changes are required |
| P2 AI-01 | Design the agent operations vertical and test harness in parallel | No production credentials, autonomous writes, new deployment or independent copy of yard data; proposed tool contracts and human approval flow reviewed |

OF-01 and repository-owned regression work may begin now. OF-02/03, production
pilot activation and external evidence remain dependent on their respective
environment and participants. A completed documentation task is not functional
delivery or release approval.

## Owner metrics and initial pilot thresholds

Proposed review targets, not observed results: start with the existing two-owner
study; after go/no-go, seek 10–20 invited owners. Review registration completion
(target 80% of started eligible registrations), median time to first saved yard
(target 5 minutes), brief completion (target 60% of registered yards), return
within 14 days (target 40%), support issues, invitation consent and disclosure
denials. Report denominators and sample sizes; treat small cohorts as directional.
Zero known unauthorized disclosures is mandatory. Do not store addresses, exact
coordinates, images, free text, tokens or direct identifiers in analytics. Use
the existing minimized monitoring contract and obtain approval for any new events.

## Agent operations vertical

Target customer: owner/operator of a small residential yard-care business;
crew lead and dispatcher are secondary users. The first useful agent work is
preparing a daily exception summary and draft service communications or bid
follow-up, not autonomous dispatch or purchasing.

Architecture direction (proposal, not delivered): retain the existing React,
Rust/Axum and PostgreSQL authority boundaries. A separate worker can orchestrate
structured agent tasks through a versioned, authenticated tool API. Evaluate a
durable queue and Python worker as one implementation option; no new runtime is
selected. The authoritative API—not model output—checks tenant, role, resource,
current relationship state and permitted action for every tool call.

| Capability | First permitted behavior | Subsequent gated behavior |
| --- | --- | --- |
| Daily operations | Read authorized stops and summarize exceptions | Draft route adjustments for dispatcher approval |
| Service/bid follow-up | Draft scope/questions from approved records | Send only after approval and consent checks |
| Owner communications | Draft progress/status from verified service facts | Approved delivery through existing notification policy |
| Company reporting | Summarize authorized completed work and outstanding items | Scheduled internal summaries under explicit configuration |

Record workflow/run ID, tenant, actor, policy version, tool name, source record
references, decision, approval, outcome and cost/latency without raw sensitive
payloads. Keep input data untrusted: isolate prompt injection, limit tools,
validate typed outputs, deny out-of-scope access and fail closed on ambiguous
authority. Use synthetic fixtures for cross-tenant denial, revoked authority,
stale state, retry, tool error, unsafe instructions, incorrect facts, and budget
exhaustion. Human approval is required for work assignments, service scope,
pricing, bids, billing, commitments, external communications and data disclosure
until a separate narrowly scoped policy and evidence authorize automation.

Separate feature flags by cohort, tenant and capability. Disable agent execution
without disabling core owner or crew workflows. Never report a simulated
workflow as a real completed action.

## Review rhythm

Review the delivery board each development slice; record exact commits, checks,
open risks and owner/crew feedback before moving scope. Track pilot evidence
separately from CI. Retain the December 3 approved baseline and existing review
history; use narrow feature branches and verified non-destructive integration.
