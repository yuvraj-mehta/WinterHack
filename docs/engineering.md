# Parallel development

Use feature/web for apps/web, feature/api-aws for services/api and infrastructure, feature/intelligence for services/intelligence, and feature/scheduler for services/scheduler. Review changes to packages/contracts, shared fixtures and the root lockfile together. Run pnpm dev for the full stack. For isolated processes use pnpm dev:web, pnpm dev:api, pnpm dev:intelligence and pnpm dev:scheduler. Create .local before running the API alone.

## Interfaces

The public base path is /api/v1. POST /demos creates a 24-hour synthetic sandbox and returns a token. Subsequent calls require a Bearer token. Each sandbox owner can switch among all synthetic residents. There is no real household enrollment. The browser retains the token locally. Reload after expiry to obtain a fresh session.

| Route | Operation |
| --- | --- |
| GET /state | Full synthetic operator state |
| GET /society and /metrics | Aggregate projections and metrics |
| GET /households/H2 | Selected household jobs |
| PUT /households/H2/appliances | Send job conforming to packages/contracts, plus optional existing id |
| POST /forecast and /weather | Synthetic profile or optional next-day 07:00 Delhi forecast |
| POST /interpret | Up to 500 characters in text. Returns a validated draft and up to two additional drafts or manual mode |
| POST /simulations | Preview a settings object without saving |
| POST /round/close | Host closes outstanding shifts early with rev and key. New offers require fresh approval. |
| POST /plans | Replace sandbox scenario using config |
| POST /invites | Host supplies home and rev. Returns a private link token and a revocation identifier. |
| POST /invites/revoke | Host sends home, rev, key and optional linkId. Omit linkId to revoke all existing links for this home. |
| GET /revision | Visible tabs check after 3.1 s, then every 4 s and eventually 15 s with up to 25% jitter. Errors trigger exponential backoff. Hidden tabs pause. |
| POST /consent | Home and optIn. Opting out clears that home's decisions. |
| POST /alternatives | Job id and rev. Tests up to three nearby slots against all other commitments. |
| POST /plans/{rev}/decisions | Job id and action accept, choose, keep or unlock. Accept requires exact suggested start. Choose requires a legal quarter-hour slot. |
| POST /demos/reset | Restore the default scenario for this token only |

Invites last until revocation, scenario replacement, reset or parent expiry. Revoke this link is available when a link is created. After leaving the screen, revoke all for that home to invalidate older links without affecting other residents or previous decisions. The per-link denylist holds up to 500 identifiers per scenario. Guests use manual entry and simple rules. Neither model is available through resident invitations. The token travels in a URL fragment, then tab session storage. Anyone holding it can act for that home. Use separate profiles. The operator can act for any simulated resident. Household views return their own jobs with society curves. Aggregate differences can still reveal behaviour. Use synthetic routines only.

The first stored shift starts a response clock (`RESPONSE_MINUTES`, default 15, bounded to 1–120). The next authenticated request, including revision polling, processes due shifts. No timer runs while idle. Unanswered shifts stay at preferred times. Only changed proposals start a new clock. Previewing a scenario does not start a round.

Concurrent exact approvals may share a feasible proposal across intervening exact approvals. The server retries storage contention up to 12 times with jitter, rereading the current session each time. A changed proposal, expired round, lock or edit invalidates stale approvals. Batch appliance creation accepts up to two more jobs in `additional`, validates the entire set and saves once. Each home can have at most eight jobs.

Plan mutations require rev and key (a fresh UUID). Replay the same key on connection loss. A conflict returns 409 and requires reviewing current state. The editor preserves unrelated drafts. Changes to the same appliance block saving until the user selects a version. Reset and revocation discard drafts. A session stores scenario metadata, overrides, consent, locks and the last 50 request signatures and keys. Exact approvals of feasible proposals retain a verified map of starts. Constraint changes clear the map. DynamoDB conditional PutItem or SQLite compare-and-swap serializes revisions. Regenerate projections deterministically instead of storing 500 records per update. Sessions over 300 KB are rejected. For long-term use, replace this bounded storage with partitioned revision records and authenticate individual residents.

## Model and scheduler

Private services accept JSON POST / locally, and the same payload via Lambda Invoke in AWS. Only the API reads session state. Numeric load is in watts and time is a zero-based quarter-hour IST slot. The simulator uses a synthetic weekday and a target equal to capacity less the positive part of the 90th percentile of signed forecast residuals on synthetic holdout intervals, floored at zero. Participation is a seed-based target. It is not a measured percentage. Ownership presets and background loads are assumptions.

Reserve fixed, opt-out and accepted loads. Order by slack, priority, prior inconvenience from the same household’s current commitments and deterministic seed order. Compare peak-first, preference-first and nearest first-fit allocations in household, reverse and constraint order. Restore preferred runs and shorten remaining shifts when feasible. Exchange equal-window, equal-shape slots to protect high priority and previously burdened households. Prefer fewer overload intervals, lower excess peak, fewer failures, lower total shift, smaller worst shift and fewer shifted runs in that order. Try up to three reorderings for unresolved jobs. Keep missed loads at preferred times and check every window plus energy conservation. There is no guarantee of optimum or long-term fairness.

## Model boundaries

The development server uses Codex only when signed in and configured locally. The Lambda bundle excludes the CLI adapter. Both providers receive an array of up to three requests with a common output schema. A tool result never triggers a booking. The service validates the result count and every item before returning any draft. Failures log category, elapsed milliseconds and provider only. Use Retry draft after a transient error. The CLI may still be offline or rate limited. The Bedrock adapter uses a single Converse request per batch. [Nova tool choice](https://docs.aws.amazon.com/nova/latest/userguide/complete-request-schema.html) selects the draft tool. Confirm support for the configured model in staging.

## AWS packaging

After building, run `node tests/staging.js` with local workers running. It tests the bundled API against synthetic admission and browser origin settings and checks template guardrails. It cannot establish account readiness. Before staging verify the account-specific controls below. For rollback disable inference first, remove public access, then remove the sandbox stack and hosted frontend after exporting any required synthetic evidence. Confirm removal of resources and spend monitoring separately.

Run node infrastructure/build.js to generate three Lambda bundles. With SAM CLI installed, run sam validate --lint --template-file infrastructure/template.yaml. The intended region is us-east-1. Validate the adapter layer version and Nova Lite entitlement in the target account. Build the static client with VITE_API set to the HTTP API origin and host apps/web/dist on Amplify. The template requires Origin equal to the exact HTTPS frontend origin. Never put keys in the web build.

Before provisioning, review the SAM change set, endpoint protection, service quotas, budget alerts, logs and IAM with the account owner. Cloud session creation requires HostKeyHash, a SHA-256 hex digest of a high-entropy operator code distinct from the inference key. The UI requests this code on creation. Leave it unset for an open loopback sandbox. Restrict staging access at the edge too. Denied requests still consume resources. The GET revision route targets 24/s with burst 60, other routes target 12/s with burst 24. HTTP API throttles are best effort. Review preflight and Lambda concurrency in staging. Paid inference defaults off. PrivateKeyHash must be the SHA-256 hex digest of a private random operator key and BudgetEmail must be set to enable it. The operator supplies the key per request over HTTPS. Disable with AI_ENABLED=0 and remove the model permission. Never log bodies or headers. The API reserves at most 20 calls per UTC day with a shared conditional counter. The optional account-wide monthly $5 budget alerts at 80% actual spend. Check available concurrency for three four-slot reservations and protect the public API before staging. Local template lint does not verify account support. API throttling is not a spending cap. Keep it local until explicitly authorized. A dedicated sandbox stack and manual Amplify deployment can be removed after recording. Export wanted demo data before teardown. No cloud changes have been made.

For local evaluation with AWS SDK, run the README DynamoDB steps. Alternative tested here is DynamoDB Local 1.25.1 under project-local Amazon Corretto 21, in memory with -sharedDb and -disableTelemetry. Use only synthetic records. Hosted DynamoDB TTL is configured. The local table is disposable.
