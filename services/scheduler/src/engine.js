import { slot } from "../../../packages/contracts/index.js";
function range(j, s) {
  return Array.from({ length: j.durationMinutes / 15 }, (_, i) => s + i);
}
function add(load, j, s) {
  for (const i of range(j, s)) load[i] += j.powerWatts;
}
const peak = (a) => Math.max(...a);
const energy = (a) => a.reduce((s, n) => s + n, 0) / 4000;
export function verify(base, jobs, starts, load, limit) {
  const rebuilt = [...base];
  for (const j of jobs) {
    const s = starts[j.id];
    if (
      !Number.isInteger(s) ||
      s < slot(j.earliestStart) ||
      s + j.durationMinutes / 15 > slot(j.deadline) ||
      (j.lock != null && s !== j.lock) ||
      ((!j.participates || j.flexibility === "essential") &&
        s !== slot(j.preferredStart))
    )
      throw Error("Invalid allocation");
    add(rebuilt, j, s);
  }
  if (rebuilt.some((v, i) => load[i] !== v)) throw Error("Load mismatch");
  return rebuilt.every((v) => v <= limit);
}
export function schedule({ base, jobs, config }) {
  const limit = config.limit * 1000;
  const original = [...base],
    naive = [...base],
    confirmed = [...base],
    fixed = [...base],
    locks = {},
    pending = [];
  for (const j of jobs) {
    const p = slot(j.preferredStart),
      s = j.lock ?? p;
    add(original, j, p);
    add(confirmed, j, s);
    if (j.lock != null || j.flexibility === "essential" || !j.participates) {
      locks[j.id] = s;
      add(fixed, j, s);
      add(naive, j, s);
    } else {
      pending.push(j);
      const starts = Array.from(
        {
          length:
            slot(j.deadline) -
            slot(j.earliestStart) -
            j.durationMinutes / 15 +
            1,
        },
        (_, i) => slot(j.earliestStart) + i,
      );
      const cost = (s) => Math.max(...range(j, s).map((i) => base[i]));
      add(naive, j, starts.sort((a, b) => cost(a) - cost(b))[0]);
    }
  }
  const slack = (j) =>
    slot(j.deadline) - slot(j.earliestStart) - j.durationMinutes / 15;
  const order = (j) => (Number(j.home.slice(1)) + config.seed) % config.size;
  pending.sort(
    (a, b) =>
      slack(a) - slack(b) ||
      b.priority.localeCompare(a.priority) ||
      (b.debt || 0) - (a.debt || 0) ||
      order(a) - order(b),
  );
  function run(list) {
    const load = [...fixed],
      starts = { ...locks },
      unresolved = [];
    let shift = 0;
    for (const j of list) {
      const p = slot(j.preferredStart);
      let best,
        score = Infinity;
      for (
        let s = slot(j.earliestStart);
        s + j.durationMinutes / 15 <= slot(j.deadline);
        s++
      ) {
        const max = Math.max(...range(j, s).map((i) => load[i] + j.powerWatts));
        const value = max * 100 + Math.abs(s - p);
        if (max <= limit && value < score) {
          best = s;
          score = value;
        }
      }
      if (best == null) {
        best = p;
        unresolved.push(j.id);
      }
      starts[j.id] = best;
      add(load, j, best);
      shift += Math.abs(best - p) * 15;
    }
    return { load, starts, unresolved, shift };
  }
  let best = run(pending);
  for (let n = 0; n < 3 && best.unresolved.length; n++) {
    const missing = new Set(best.unresolved);
    pending.sort(
      (a, b) => Number(missing.has(b.id)) - Number(missing.has(a.id)),
    );
    const next = run(pending);
    if (
      next.unresolved.length < best.unresolved.length ||
      (next.unresolved.length === best.unresolved.length &&
        peak(next.load) < peak(best.load))
    )
      best = next;
  }
  const feasible = verify(base, jobs, best.starts, best.load, limit);
  const curves = { original, naive, proposed: best.load, confirmed };
  const metrics = Object.fromEntries(
    Object.entries(curves).map(([k, a]) => [
      k,
      {
        peak: peak(a) / 1000,
        kWh: energy(a),
        overMinutes: a.filter((w) => w > limit).length * 15,
      },
    ]),
  );
  if (Object.values(metrics).some((m) => m.kWh !== metrics.original.kWh))
    throw Error("Energy mismatch");
  return { ...best, curves, metrics, feasible, fixedOver: peak(fixed) > limit };
}
