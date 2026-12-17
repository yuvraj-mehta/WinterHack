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

## Sponsor technology
The AWS SDK for JavaScript performs version-checked reads and writes with DynamoDB Local in the AWS demo. Amazon Corretto ran the local database during testing. SAM describes the cloud deployment. Nova Lite can extract an editable appliance draft when enabled. The default app uses local English and Hinglish geyser rules, manual entry and SQLite. Cloud deployment and live inference have not been verified.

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
pnpm build
node infrastructure/build.js
```

Browser tests use installed Chrome. For a disposable local AWS session with Docker running, start the database, wait for readiness, then run

```sh
docker compose up -d
node infrastructure/local.js
TABLE=WattWhen DYNAMO_ENDPOINT=http://127.0.0.1:8000 AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_REGION=us-east-1 pnpm dev
```

For paired browser runs, local rate-limit testing and video playback checks, see the [demo guide](docs/demo-script.md). Use a fresh browser context when changing stores. Only use dummy keys with this loopback endpoint.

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
