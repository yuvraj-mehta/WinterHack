# Private AWS staging checklist

Target us-east-1. All preparation commands below build locally or perform explicitly requested read-only checks. No provisioning commands are part of the scripts. The SAM stack describes an internet-reachable API. An operator key restricts session creation but does not make the endpoint private. Use synthetic records only.

## Reproduce from a clean checkout

Use Node 24, pnpm 12, SAM CLI and AWS CLI v2. Run from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm build
pnpm aws:build
pnpm aws:init
pnpm aws:check
```

The last command intentionally exits nonzero if account checks or staging inputs are pending. Initialization writes a random operator code and its SHA-256 hash to ignored .local/staging.env with owner-only permissions and never overwrites the file. Never include it in an upload, screenshot or client bundle. Retain the operator code locally for the demo. Supply only HOST_KEY_HASH as HostKeyHash. Leave PrivateKeyHash empty and inference disabled initially.

Run the [local database setup](../README.md) and start the regular app. Run `pnpm test`, `node tests/staging.js` and `pnpm test:sam`. The latter uses all three SAM artifacts, a loopback Lambda Invoke test server and DynamoDB Local. It does not emulate Lambda Web Adapter startup, real IAM or network latency. The build bundles dependencies before SAM copies the source, so per-function package manifests are unnecessary.

## Account and release gates

- Captain verifies the destination GitHub owner and repository, current commit, dependency attribution, clean checkout and team access before any push. Never publish a local environment file or database.
- Account owner confirms the intended sandbox account, credits, billing alerts and permission for costs. Configure AWS_PROFILE and EXPECTED_AWS_ACCOUNT locally using an existing named login. Set BUDGET_EMAIL to a monitored address and WEB_ORIGIN to the exact HTTPS frontend origin without a trailing slash.
- When signed in, `pnpm aws:check --account` verifies STS identity, [Lambda reservations](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html), the adapter layer and optional [Nova availability](https://docs.aws.amazon.com/cli/latest/reference/bedrock/get-foundation-model-availability.html). A new stack needs 12 free reservations above the 100 unreserved floor. The check is conservative for updates. Bedrock metadata checks run only when AI_KEY_HASH is configured. Metadata cannot verify invocation success.
- Review the future change set and effective permissions. The API needs table GetItem/PutItem and InvokeFunction for two workers. Only the intelligence worker may invoke Nova Lite when separately enabled. Protect the edge, verify CORS and throttling, and keep guest links scoped. No production user identity is provided.
- BudgetEmail enables an account-wide monthly USD 5 budget alert at 80% actual spend, seven operational alarms, an SNS email subscription and a dashboard. Verify the email subscription in staging. These resources can cost money. Alerts cannot stop charges. Function logs retain seven days. The dashboard shows Lambda invocations, errors, throttles and p95 duration. Alarms monitor each function’s errors and throttles and API Gateway 5xx. Review provider status and latency logs separately.
- Obtain approval before creating resources. After backend provisioning, set VITE_API to the real HTTPS HTTP API origin and run `pnpm aws:web`. Only the contents of .local/amplify belong in the Amplify upload. A local build with a dummy origin is a test fixture. Never deploy a fixture.
- In authorized staging verify health, CORS, denial, separate resident sessions, replay safety, revocation, deadline closure, load and alerts. Enable inference only after budget review with a distinct key hash, verify the 20-call daily limit and rerun language cases with synthetic inputs. Never pass Codex credentials to AWS.

## Recovery

If a check fails, stop new sessions at the edge, disable inference and use the local simulator. Preserve required synthetic evidence. With owner approval remove the staging frontend and sandbox stack, then verify residual logs, artifacts, budgets, alarms, SNS subscriptions and charges. Do not delete shared resources.
