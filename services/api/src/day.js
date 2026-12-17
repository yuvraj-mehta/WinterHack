import { slot } from "../../../packages/contracts/index.js";
const day = 86400000,
  offset = 19800000;
// Plan the next IST day with at least 30 minutes for replies before the freeze.
export function nextDay(now = Date.now()) {
  const start = (Math.floor((now + offset + 3600000) / day) + 1) * day - offset;
  return {
    date: new Date(start + offset).toISOString().slice(0, 10),
    freeze: start - 1800000,
  };
}
export function risk(jobs, plan, config) {
  const one = Array(96).fill(0),
    two = [...one];
  let shifted = 0,
    confirmed = 0;
  const available = new Set(),
    volunteers = new Set();
  for (const j of jobs) {
    const p = slot(j.preferredStart),
      n = j.durationMinutes / 15;
    if (
      j.lock == null &&
      j.participates &&
      j.flexibility !== "essential" &&
      plan.starts[j.id] === p &&
      j.maxShiftMinutes !== 0 &&
      (p > slot(j.earliestStart) || p + n < slot(j.deadline))
    ) {
      available.add(j.home);
      if (j.backup) volunteers.add(j.home);
    }
    if (j.lock == null || j.lock === p) continue;
    shifted++;
    if (j.reconfirmed) confirmed++;
    // A return to the preferred slot only increases non-overlapping intervals.
    for (let i = p; i < p + n; i++) {
      if (i >= j.lock && i < j.lock + n) continue;
      const w = j.powerWatts;
      if (w > one[i]) {
        two[i] = one[i];
        one[i] = w;
      } else two[i] = Math.max(two[i], w);
    }
  }
  const worst = (k) =>
    Math.max(
      ...plan.curves.confirmed.map(
        (v, i) => v + one[i] + (k === 2 ? two[i] : 0),
      ),
    ) / 1000;
  return {
    shifted,
    confirmed,
    available: available.size,
    volunteers: volunteers.size,
    one: worst(1),
    two: worst(2),
    buffer: config.buffer || 0,
  };
}
