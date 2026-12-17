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
| POST /interpret | Up to 500 characters in text. Returns an editable draft or manual mode |
| POST /simulations | Preview a settings object without saving |
| POST /plans | Replace sandbox scenario using config |
| POST /invites | Host supplies home and rev. Returns a private link token. |
| GET /revision | Lightweight polling every three seconds while visible |
| POST /consent | Home and optIn. Opting out clears that home's decisions. |
| POST /alternatives | Job id and rev. Tests up to three nearby slots against all other commitments. |
| POST /plans/{rev}/decisions | Job id and action accept, choose, keep or unlock. Accept requires exact suggested start. Choose requires a legal quarter-hour slot. |
| POST /demos/reset | Restore the default scenario for this token only |

Invites last until scenario replacement, reset or parent expiry. The token travels in a URL fragment, then tab session storage. Anyone holding it can act for that home. Use separate profiles. The operator can act for any simulated resident. Household views return their own jobs with society curves. Aggregate differences can still reveal behaviour. Use synthetic routines only.

Plan mutations require rev and key (a fresh UUID). Replay the same key on connection loss. A conflict returns 409 and requires reviewing current state. A session stores only seed, compact overrides, locks and the last 50 request signatures and keys. DynamoDB conditional PutItem or SQLite compare-and-swap serializes revisions. Regenerate projections deterministically instead of storing 500 records per update. Sessions over 300 KB are rejected. For long-term use, replace this bounded storage with partitioned revision records and authenticate individual residents.

## Model and scheduler

Private services accept JSON POST / locally, and the same payload via Lambda Invoke in AWS. Only the API reads session state. Numeric load is in watts and time is a zero-based quarter-hour IST slot. The simulator uses a synthetic weekday and a target equal to capacity less the positive part of the 90th percentile of signed forecast residuals on synthetic holdout intervals, floored at zero. Participation is a seed-based target. It is not a measured percentage. Ownership presets and background loads are assumptions.

Reserve fixed, opt-out and accepted loads. Order by slack, priority, prior inconvenience from the same household’s current commitments and deterministic seed order. Compare peak-first and preference-first allocations. Restore preferred runs and shorten remaining shifts when feasible. Exchange equal-window, equal-shape slots to protect high priority and previously burdened households. Prefer fewer overload intervals, lower excess peak, fewer failures, fewer shifted runs, smaller worst shift and lower total shift in that order. Try up to three reorderings for unresolved jobs. Keep missed loads at preferred times and check every window plus energy conservation. There is no guarantee of optimum or long-term fairness.

## AWS packaging

Run node infrastructure/build.js to generate three Lambda bundles. With SAM CLI installed, run sam validate --lint --template-file infrastructure/template.yaml. The intended region is us-east-1. Validate the adapter layer version and Nova Lite entitlement in the target account. Build the static client with VITE_API set to the HTTP API origin and host apps/web/dist on Amplify. The template requires Origin equal to the exact HTTPS frontend origin. Never put keys in the web build.

Before provisioning, review the SAM change set, endpoint protection, service quotas, budget alerts, logs and IAM with the account owner. The public sandbox still permits session creation, compute and storage. Paid inference defaults off. PrivateKeyHash must be the SHA-256 hex digest of a private random operator key and BudgetEmail must be set to enable it. The operator supplies the key per request over HTTPS. Disable with AI_ENABLED=0 and remove the model permission. Never log bodies or headers. The API reserves at most 20 calls per UTC day with a shared conditional counter. The optional account-wide monthly $5 budget alerts at 80% actual spend. Check available concurrency for three four-slot reservations and protect the public API before staging. Local template lint does not verify account support. API throttling is not a spending cap. Keep it local until explicitly authorized. A dedicated sandbox stack and manual Amplify deployment can be removed after recording. Export wanted demo data before teardown. No cloud changes have been made.

For local evaluation with AWS SDK, run the README DynamoDB steps. Alternative tested here is DynamoDB Local 1.25.1 under project-local Amazon Corretto 21, in memory with -sharedDb and -disableTelemetry. Use only synthetic records. Hosted DynamoDB TTL is configured. The local table is disposable.
