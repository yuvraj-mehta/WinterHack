# Watt When

## Project title
Watt When · Winter Hacks 2026

## Tagline
Hot water before college, without everyone starting at seven.

## Problem
A building can have enough energy for every household over the morning while many simultaneous geysers exceed its planning limit. The [Bureau of Energy Efficiency compendium](https://beeindia.gov.in/sites/default/files/publications/files/Compendium_on_DSM_measures_by_DISCOMs_BEE.pdf#page=46) describes winter water heating demand response in Delhi.

## Solution
Residents set a time window and duration. Watt When proposes a staggered run, lets them keep their preferred time and recomputes the remaining plan. The app is a simulation with synthetic homes. It has no control over appliances or electrical infrastructure.

## Innovation
Compare everyone following their own lowest-background slot with a coordinated plan on identical requests. An accepted schedule becomes a constraint. Declined shifts remain visible in the demand curve. The saved curve assumes every undecided household follows its preferred time.

## Architecture
One JavaScript workspace, three independently runnable Node services and a React interface. The API stores a versioned seed plus edits and decisions in one bounded session record. The forecast and scheduler are stateless. See the [engineering guide](docs/engineering.md).

## Architecture diagram
Only the API writes session data. Both workers receive bounded inputs for one computation.

```text
React → Express API ──→ Intelligence → synthetic forecast / Open-Meteo / optional Bedrock
             │       └→ Scheduling → independent reconstruction and energy checks
             └────────→ SQLite locally or DynamoDB conditional writes

AWS target: Amplify → HTTP API → Lambda Web Adapter → private Lambda workers
```

## AWS preparation

Follow the [staging checklist](docs/staging.md) for local packaging, the offline readiness check, account verification, observability and rollback. No command in the checklist deploys the project.

## Sponsor technology
The AWS SDK for JavaScript performs version-checked reads and writes with DynamoDB Local in the AWS demo. Amazon Corretto ran the local database during testing. SAM describes the cloud deployment. The optional Bedrock adapter requests up to three editable drafts from Nova Lite. Its contract is tested locally with simulated tool responses. Live Bedrock and cloud deployment remain unverified. Development uses SQLite and can run the signed-in Codex CLI. Manual entry and simple English and Hinglish geyser rules work without model access.

## Key features
- Compare preferred, coordinated, independent and saved demand over a morning or full day.
- Test 6, 48 or 500 homes. Adjust participation, temperature and capacity. The synthetic forecast reserves a margin below capacity.
- Invite one simulated home into a separate browser session. Compare available times, cap a shift, opt out or reconsider.
- Replay the building window by window, inspect 14 winter meter days and compare 240 participation trials.
- Inspect energy totals, overload duration, unresolved requests and historical forecast error.

## Setup
Use Node 24 and pnpm 12.3.4. From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [the local app](http://127.0.0.1:5173). Ports 4000–4002 must be free. No account required. Leave the server running in one terminal and use a second terminal for checks.

```sh
pnpm lint
pnpm test
pnpm test:e2e
node tests/admission.js
node tests/drafts.js
node tests/pilot.js
node tests/recovery.js
node tests/round.js
pnpm build
node infrastructure/build.js
node tests/staging.js
```

Browser tests use installed Chrome. For a disposable local AWS session with Docker running, start the database, wait for readiness, then run

```sh
docker compose up -d
node infrastructure/local.js
TABLE=WattWhen DYNAMO_ENDPOINT=http://127.0.0.1:8000 AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_REGION=us-east-1 pnpm dev
```

For paired browser runs, local rate-limit testing and video playback checks, see the [demo guide](docs/demo-script.md). Use a fresh browser context when changing stores. Only use dummy keys with this loopback endpoint.

## Local Smart Planner with Codex

Install the Codex CLI and sign in with `codex login`. Check your session with `pnpm model:setup`, then run `pnpm dev`. Set `WATT_CODEX_BIN` to the executable path if Codex is outside PATH. Restart the app after changing login or configuration.

Select **Smart planner → Try Hinglish → Draft with AI**. The local service sends routine text to OpenAI through the signed-in CLI. This requires internet access and uses the account's allowance. Use synthetic inputs and keep the development server private. No AWS credentials are needed. To avoid sending prompts, select **Use simple rules** or start with `WATT_CODEX=0 pnpm dev`. The app defaults to rules if CLI login is unavailable. The Lambda worker uses its separate Bedrock path.

Try “Run my geyser for 30 minutes by 7:30 am and washing machine for 60 minutes by 10 am.” Up to three clearly separated requests are extracted together. Geysers default to 2,000 W. Fill in the washer wattage and review all times before saving. A failed draft requires a retry or explicit manual review.

Run `pnpm test:codex` against the running app to exercise five synthetic prompts in Chrome with live Codex inference. Run `node tests/codex-edge.js` separately for eight more live checks. Both use your signed-in allowance. Provider failures keep previous fields available for explicit review. Only operators have access to either model. Confirm wattages if the parser and model disagree.

## Day-ahead commitments

Each synthetic sandbox plans the next IST calendar day. From 23:00 IST it uses the following day to leave time for replies. The inbox shows the date and the cutoff, normally 23:30 IST the preceding evening and always before session expiry. After cutoff, unanswered shifts stay at preferred times. Start a new scenario for another date. Alerts require permission and an open tab. Background throttling can delay them. No push service or device control is involved.

Keep a slot fixed, remain available to be asked, or volunteer as a backup. The scheduler favors volunteers between comparable proposals. Every shift still needs consent. Reconfirm or withdraw a commitment to trigger a new projection. The operator sees the highest projected peak if up to one or two agreed shifts revert to their normal times. Choose an extra 0–10 kW buffer in Simulator for a more conservative planning target. A buffer cannot guarantee compliance.

## Response rounds

In a fresh 48-home scenario, open Overview and scroll to Resident responses. Each proposed change gets a 15-minute response window. To rehearse a missed cutoff, select **Close round & replan**. Silent residents retain preferred times, existing approvals stay fixed and new proposals require consent. Watch the gap above target based on saved decisions. Run `node tests/round.js` for mobile and desktop checks.

## Participation and recovery

Run `node tests/participation.js` to replay 20 seeds with 50 trials per seed at each per-offer acceptance probability. The simulation locks accepted times and keeps missed requests at preferred times. Other flexible homes may receive replacements. With 90% independent acceptance, saved schedules reached the reserve-adjusted target in 291 of 1,000 trials after one round and 978 after three. With 50% acceptance, just 187 reached it after three. These are synthetic assumptions. [The observer protocol](docs/resident-pilot.md) describes a separate human study that has not yet taken place.

## Demo
1. Start on Overview. Use the building slider, then scroll down to compare Coordinated with Same advice and Saved choices.
2. Try Smart planner with `Geyser 30 min 6:30 se 7:15 tak`. Check the editable draft, then cancel.
3. In Simulator choose 6 homes, run the simulation and apply it. This starts a fresh scenario in your session.
4. Look at Society. The peak should fall from 18 to 10 kW in the proposed schedule.
5. Accept the suggested times for H1, H2 and H4. Select H5 and create a link in Society. Open it in a separate browser profile. Accept 06:30. The saved peak drops from 12 to 10 kW. Refresh to verify persistence.
6. Reapply the six-home scenario. Switch to Appliances. Select Homes 1, 2 and 3 in turn and keep 07:00 in each. The 12 kW warning must remain.
7. Use Reset demo to return to 48 homes. See [recording and recovery notes](docs/demo-script.md).

## Screenshots
[Mobile operator layout](docs/mobile.png) · [Resident screen](docs/resident.png) · [Pilot protocol](docs/resident-pilot.md)

![Overview with the forecast and household decisions](docs/overview.png)

## Technical challenges
A single recommendation can create a second peak. The scheduler checks all contiguous candidate slots and retries bounded reorderings for missed jobs. Exact approval of a feasible slot preserves the entire proposal. Across 172 jointly feasible synthetic scenarios the scheduler averaged 130.29 total shift minutes versus 140.15 for nearest first fit. Both met the same 172 of 240 targets. It makes no optimality guarantee. A stale version cannot overwrite another choice. The [evaluation](docs/evaluation.md) separates forecast errors from scheduling simulations.

## Impact
In the reference simulation, the preferred peak is 18 kW, independent suggestions produce 16 kW, and coordination yields 10 kW. All use 13.5 kWh between 06:00 and 07:30. This demonstrates redistribution only. We have no evidence of avoided outages, bill savings or actual adoption.

## Roadmap
Evaluate opt-in household pilots with consent, measured capacity and calibrated uncertainty. Test repeat-day fairness with real volunteers and evaluate utility integration before proposing real deployments.

## Team
The four work areas are React product design, API and AWS, forecasting and interpretation, and scheduling and verification. Confirm individual contribution credits and registration details before submitting.

## Credits
Planning involved ChatGPT. OpenAI Codex assisted implementation, testing and documentation. Original vector skyline, Lucide icons (ISC), React, Vite, Express, Tailwind CSS, Ajv, Playwright and AWS SDK for JavaScript are used under their respective upstream licenses. [Open-Meteo](https://open-meteo.com/) provides optional weather data under CC BY 4.0. CEEW authors and data terms appear in the evaluation.
