import { forecast } from "../services/intelligence/src/model.js";
import { schedule } from "../services/scheduler/src/engine.js";
import { profiles, defaults, random } from "../packages/fixtures/index.js";
import { slot } from "../packages/contracts/index.js";
for (const probability of [0.5, 0.75, 0.9, 1]) {
  const targets = [0, 0, 0],
    caps = [0, 0, 0];
  for (let seed = 0; seed < 20; seed++) {
    const config = { ...defaults, seed },
      base = profiles(config),
      f = forecast(config);
    const first = schedule({ config, jobs: base, ...f });
    for (let t = 0; t < 50; t++) {
      let jobs = base,
        plan = first;
      const rng = random(10000 + seed * 50 + t);
      for (let k = 0; k < 3; k++) {
        jobs = jobs.map((j) =>
          j.lock != null || plan.starts[j.id] === slot(j.preferredStart)
            ? j
            : {
                ...j,
                lock:
                  rng() < probability
                    ? plan.starts[j.id]
                    : slot(j.preferredStart),
              },
        );
        plan = schedule({ config, jobs, ...f });
        const peak = plan.metrics.confirmed.peak;
        if (peak <= plan.target) targets[k]++;
        if (peak <= config.limit) caps[k]++;
      }
    }
  }
  console.log({ probability, trials: 1000, targets, caps });
}
