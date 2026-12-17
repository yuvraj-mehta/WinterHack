# Demo and recovery

The local recording shows a resident profile, a live operator view and a deliberately stale operator tab acting on synthetic homes. A scripted browser journey captures the running interface with captions and macOS Samantha narration. It uses the AWS SDK and DynamoDB Local. No cloud account or model invocation is required.

| Scene | What to show |
| --- | --- |
| Winter rush | Six 2 kW geysers must finish by 07:30. Preferred, independent and proposed peaks are 18, 16 and 10 kW. |
| A resident decides | H1, H2 and H4 agree to changes. Invite H5 in Society and open that private link in a separate profile. Never film the token. Compare the alternatives. |
| Persistence | H5 accepts 06:30. Intentionally drop the successful response and retry. The host with polling paused tries to overwrite it. Show the 409, refreshed revision six and 10 kW saved projection. |
| Refusal | Reapply the six-home scenario. H1, H2 and H3 keep seven. Saved peak remains 18 kW. Even the proposal hits 12 kW. |
| Evidence | Under Impact, replay the separate Mathura backtest. Show the six-window society at 07:00 before and after coordination. |
| Six homes | Replay the four approvals. The saved projection reaches 10 kW. |
| Missed response | Reset to 48 homes. Seed 13 approvals, leave H22 pending and show the operator closing early to simulate a missed cutoff. The saved peak stays unchanged. |
| Replacement | Open H17 in a separate context. Accept and observe 63.2 kW on the operator screen. All outcomes are simulated. |

## Reproduce

Start the default app with pnpm dev. Start DynamoDB Local and initialize the table as described in the README. In another terminal run the following from the project root.

```sh
PORT=4010 TABLE=WattWhen AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_REGION=us-east-1 DYNAMO_ENDPOINT=http://127.0.0.1:8000 WEB_ORIGIN=http://127.0.0.1:5173 node services/api/src/server.js
```

With both servers up, run `node tests/concurrency.js` for the 10 and 48 session samples. Run `node tests/rehearse.js` for three repetitions per database. Run `node tests/record.js` on macOS with installed Chrome and the Samantha voice. Set DEMO_VIDEO to the same alternative output path for recording and playback to preserve a previous take. The default local output is `.local/Watt-When.webm`. The capture script checks full playback and reports decoded audio bytes. Then run `node tests/playback.js` to sample presented frames for blank images and produce `.local/frames-final.png`. Playback checks do not substitute for human review of narration.

## Recovery

Use Reset demo for a fresh 48-home sandbox. Replacing a scenario invalidates resident links. For failed weather lookup keep 6°C. Use the local geyser example or manual fields if interpretation fails. On database loss recreate the disposable table and start a fresh session. SQLite supports the same decisions as a fallback. Label the provider honestly. Keep the verified DynamoDB recording available.

Before submitting, time the final edit, verify audio and check public links in a signed-out browser against the [tour rules](https://www.wemakedevs.org/aws/winter/rules).

## Local sign-off · 18 December 2026 IST

Winter Hacks · Watt When response rounds · product owner presents, frontend owner operates and API owner handles recovery. Role assignments are proposed. The official limit checked on 18 December is under three minutes. The 1920 × 1080 recording runs 146.2 seconds with about 34 seconds of headroom. The exact spoken lines and operator actions are in [the rehearsal](../tests/rehearse.js). The AWS SDK uses a local database. A lost response and paused synchronization are deliberately induced on the stale client. A separate operator monitor is live next to the resident screen. The SDK excerpt is extracted from the store source. The 409 in this example occurs at the API revision check. The visible outcome is a saved projection in a simulator.

Three paired local runs completed on Chrome. DynamoDB Local took 18.80, 19.81 and 20.27 seconds. SQLite took 17.39, 18.98 and 18.59 seconds. These are automated interaction times excluding narration. Each run included reset, a weather outage, local text interpretation, stale state, lost response and cross-session updates. If a run fails, start a fresh context and use the previously verified recording for playback. Human presenter rehearsals and signed-out YouTube playback remain outstanding.
