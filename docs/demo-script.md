# Demo and recovery

Target a captioned one-minute walkthrough plus optional narration, staying below the [official three-minute limit](https://www.wemakedevs.org/aws/winter/rules). The operator owns Chrome and the recording. The API developer owns local database recovery. Use synthetic residents only.

| Approximate elapsed time | Narration and action |
| --- | --- |
| 0–10 s | “On a winter morning, 48 homes share a power limit. Telling everyone to shift earlier can create another peak.” Compare preferred and independent choices. |
| 10–20 s | “Watt When spreads the flexible loads around essential heat. One resident accepts an earlier run.” Show proposal, accept and switch to saved choices. |
| 20–26 s | “The AWS SDK saves each revision in DynamoDB Local. Our meter backtest is separate from this simulation.” Open Impact. |
| 26–37 s | “Six households need hot water by 7:30. In pairs they can finish using exactly the same energy.” Preview six homes, apply and inspect Society. |
| 37–54 s | “Residents keep control. Watch what happens when three insist on seven.” Keep 07:00 for Homes 1, 2 and 3. |
| 54–62 s | “The peak is still above the limit. We show the shortfall and keep their choices.” Return to Society. |

The captioned WebM is a recorded sequence of real application screenshots. It has no audio. tests/record.js uses installed Chrome, the Vite frontend on port 5173 and a second DynamoDB-backed API on 4010. It creates a new sandbox each run.

If Bedrock fails after five seconds, manually enter a 2 kW geyser, 30 minutes, earliest 06:00, preferred 07:00, deadline 07:30. For weather failure use the fixed 6°C scenario. If DynamoDB stops, restart the disposable database and create the local table again. If only SQLite is available, label the fallback accurately and use the AWS recording for database evidence. For a contaminated demo, Reset demo returns the session to the 48-home case. Verify the storage provider, browser layout, file playback and signed-out links before publication.
