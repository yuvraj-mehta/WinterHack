# Evaluation · 17 December 2026

## Historical check

Agrawal, Mani, Ganesan and Jain, [High frequency smart meter data from two districts in India](https://doi.org/10.7910/DVN/GOCHJH), Harvard Dataverse V2, CC0 1.0. Only Mathura 2021 is used. Recover the original CSV in the ignored directory and verify the publisher MD5 before running.

```sh
mkdir -p .local
curl -fsSL 'https://dataverse.harvard.edu/api/access/datafile/5425312?format=original' -o .local/mathura.csv
md5 .local/mathura.csv
node tests/history.js
```

Expected MD5 is f5cb0263f4f61a416c0b0403d17ecfa7. Timestamps are treated as local. Each sum of five three-minute kWh samples is multiplied by four to estimate average watts. Missing meter windows are excluded. Zeros are retained. Eligibility required 14 complete days during the first 21 days from January 2. This selects 16 meters with at least 12 contributing per interval. The changing denominator and possible interruptions limit interpretation.

Use January 2 through February 18, 2021. Predict the final 14 days one day at a time from earlier observations only. Five nearest profiles use weekend status and previous day average. Temperature is held constant because the meter file supplies no weather. The target is mean demand per available meter.

| Measure | Result |
|---|---:|
| Mean absolute error | 34 W |
| Weighted absolute percentage error | 24.07% |
| Same interval one day earlier WAPE | 28.06% |
| Same interval one week earlier WAPE | 29.76% |
| Mean absolute daily peak timing error | 26.8 min |

Node 24, macOS arm64. Observed on this sample only. No claim of a validated Delhi forecast. A separate deterministic simulator generates 60 winter days including temperature effects and evaluates 14 held-out days. The reference fixture bypasses that model entirely.

## Scheduling

At seed 17 the 48-home simulated scenario yields 85.153 kW preferred, 95.912 kW independently shifted and 63.231 kW proposed under a 63.316 kW target. The prior peak-first build at c2ae3e6 proposed 44.662 kW and displaced 40 runs by 2,040 minutes in total. The updated plan shifts 14 by 270 minutes, down from 315 minutes in 8a87d76. The higher peak is a deliberate trade for fewer disruptions. Saved decisions affect the fourth curve. All use 407.171 kWh over the full simulated day. These values are calculated from synthetic loads. Service tests include 500 homes at 0%, 80% and 100% target participation. Reported test timings include generation and scheduling only, with no network or cloud latency.

Run `node tests/sweep.js` to reproduce the Impact comparison. At 6°C and 20% target participation only 1 of 20 seeds met the target, compared with 20 of 20 at 80%. Both groups kept all deadlines. The seven-day fixture assumes the same six homes agree each morning. The worst household accumulated 240 minutes with earlier shifts carried forward versus 420 without rotation. The product session covers one day. Multi-day results are experimental. `node tests/history.js` reproduces the chart data. Only aggregated traces are bundled.

## Paired comparison and regression checks

The nearest first-fit baseline reserves fixed jobs, then processes flexible jobs in household order. It takes the closest available legal quarter hour, earlier on ties. Both methods met the same 172 of 240 planning targets. Among those 172, first fit averaged 140.15 minutes of total displacement per scenario and Watt When averaged 130.29, a 7.0% reduction. Mean peak moved from 62.754 to 62.771 kW. At seed 17 both methods tie. Test scenarios guided development and are not an independent sample. The objective prioritizes feasibility, then convenience.

The prior-starts fixture contains the 20 default 48-home proposals from 8a87d76, seeds 0–19. The scheduler regression suite verifies the retained allocation after every individual shifted approval, 266 legacy and 265 current. API tests additionally check scoped approval and fresh reads. Flexibility or actual time changes can still replan the society.

Run `node tests/concurrency.js` with the second local API described in the demo guide. On Dec 17 under Node 24 on macOS, 10 and 48 scoped sessions completed 42 and 194 calls respectively. End-to-end p95 was 37 and 68 ms with zero retries. This short test uses local token buckets, two rounds of concurrent revision checks across sessions, a single approval and staggered refresh reads. It excludes managed service overhead, browser preflights, sustained writers and network latency. The browser draft test separately injects HTTP 429 and verifies retry.
