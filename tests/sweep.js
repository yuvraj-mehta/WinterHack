import { forecast } from "../services/intelligence/src/model.js";
import { profiles, defaults } from "../packages/fixtures/index.js";
import { schedule } from "../services/scheduler/src/engine.js";
import { slot } from "../packages/contracts/index.js";
const rows = [],
  pair = [];
for (const temperature of [6, 18])
  for (const participation of [0, 20, 40, 60, 80, 100]) {
    const trials = Array.from({ length: 20 }, (_, seed) => {
      const config = { ...defaults, temperature, participation, seed };
      const jobs = profiles(config);
      const p = schedule({ jobs, config, ...forecast(config) });
      if (p.feasible && p.baseline.fit) pair.push([p.baseline.shift, p.shift]);
      return {
        before: p.metrics.original.peak,
        peak: p.metrics.proposed.peak,
        minutes: p.shift,
        moved: p.moved,
        fit: Number(p.feasible),
        deadlines: jobs.filter(
          (j) => p.starts[j.id] + j.durationMinutes / 15 <= slot(j.deadline),
        ).length,
      };
    });
    const avg = (k) =>
      Number((trials.reduce((sum, t) => sum + t[k], 0) / 20).toFixed(2));
    rows.push({
      temperature,
      participation,
      before: avg("before"),
      peak: avg("peak"),
      minutes: avg("minutes"),
      moved: avg("moved"),
      fit: Math.round(avg("fit") * 20),
      deadlines: avg("deadlines"),
    });
  }
function week(rotate) {
  const config = { ...defaults, size: 6, limit: 10, participation: 100 };
  const jobs = profiles(config),
    debt = jobs.map(() => 0);
  for (let day = 0; day < 7; day++) {
    const p = schedule({ jobs, config, ...forecast(config) });
    jobs.forEach((j, i) => {
      debt[i] += Math.abs(p.starts[j.id] - 28) * 15;
      if (rotate) j.debt = debt[i] / 15;
    });
  }
  return debt;
}
console.log(
  JSON.stringify({
    paired: {
      count: pair.length,
      ...Object.fromEntries(
        ["first", "ours"].map((k, i) => [
          k,
          Number((pair.reduce((a, b) => a + b[i], 0) / pair.length).toFixed(2)),
        ]),
      ),
    },
    rows,
    staticWeek: week(false),
    rotating: week(true),
  }),
);
