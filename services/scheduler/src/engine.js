import { slot } from "../../../packages/contracts/index.js";
const allowed = (j, s) =>
  Math.abs(slot(j.preferredStart) - s) * 15 <= (j.maxShiftMinutes ?? 1440);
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
      !allowed(j, s) ||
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
export function schedule({ base, jobs, config, evaluation, compare, pinned }) {
  const reserve = (evaluation?.reserveWatts || 0) + (config.buffer || 0) * 1000,
    limit = Math.max(0, config.limit * 1000 - reserve);
  if (compare) {
    const j = jobs.find((j) => j.id === compare);
    const p = slot(j.preferredStart);
    const current = schedule({ base, jobs, config, evaluation, pinned });
    const options = base
      .map((_, i) => i)
      .filter(
        (i) =>
          allowed(j, i) &&
          i >= slot(j.earliestStart) &&
          i + j.durationMinutes / 15 <= slot(j.deadline),
      )
      .sort((a, b) => Math.abs(a - p) - Math.abs(b - p))
      .slice(0, 3);
    return options.map((start) => {
      const plan = schedule({
        base,
        config,
        evaluation,
        pinned:
          current.feasible && start === current.starts[compare]
            ? current.starts
            : null,
        jobs: jobs.map((a) =>
          a.home !== j.home
            ? a
            : {
                ...a,
                debt: (a.debt || 0) + Math.abs(start - p),
                ...(a === j ? { lock: start } : {}),
              },
        ),
      });
      return {
        start,
        peak: plan.metrics.proposed.peak,
        saved: plan.metrics.confirmed.peak,
        over: plan.metrics.proposed.overMinutes,
        others: new Set(
          jobs
            .filter(
              (a) =>
                a.home !== j.home &&
                a.lock == null &&
                plan.starts[a.id] !== slot(a.preferredStart),
            )
            .map((a) => a.home),
        ).size,
      };
    });
  }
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
      add(
        naive,
        j,
        starts
          .filter((s) => allowed(j, s))
          .sort((a, b) => cost(a) - cost(b))[0],
      );
    }
  }
  const slack = (j) =>
    slot(j.deadline) - slot(j.earliestStart) - j.durationMinutes / 15;
  const order = (j) => (Number(j.home.slice(1)) + config.seed) % config.size;
  const householdOrder = [...pending];
  pending.sort(
    (a, b) =>
      Number(!!b.backup) - Number(!!a.backup) ||
      slack(a) - slack(b) ||
      a.priority.localeCompare(b.priority) ||
      (b.debt || 0) - (a.debt || 0) ||
      order(a) - order(b),
  );
  function run(list, near = false) {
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
        if (!allowed(j, s)) continue;
        const max = Math.max(...range(j, s).map((i) => load[i] + j.powerWatts));
        const value =
          near === "first"
            ? Math.abs(s - p)
            : near
              ? Math.abs(s - p) * 1e8 + max
              : max * 100 + Math.abs(s - p);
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
  // Restore preferred times first, then shorten any remaining shifts.
  function refine(result) {
    const { load, starts } = result;
    const distance = (j) => Math.abs(starts[j.id] - slot(j.preferredStart));
    const moved = pending
      .filter(distance)
      .sort(
        (a, b) =>
          a.priority.localeCompare(b.priority) ||
          (b.debt || 0) - (a.debt || 0) ||
          distance(b) - distance(a),
      );
    for (const restore of [true, false])
      for (const j of moved) {
        const old = starts[j.id],
          p = slot(j.preferredStart);
        if (old === p) continue;
        for (const i of range(j, old)) load[i] -= j.powerWatts;
        for (let i = 0; i < (restore ? 1 : distance(j)); i++) {
          const s = p + Math.sign(old - p) * i;
          if (range(j, s).every((k) => load[k] + j.powerWatts <= limit)) {
            starts[j.id] = s;
            break;
          }
        }
        add(load, j, starts[j.id]);
      }
    // Equal load shapes and windows can exchange slots without changing any curve.
    const groups = new Map();
    for (const j of pending) {
      if (result.unresolved.includes(j.id)) continue;
      const key = JSON.stringify([
        j.powerWatts,
        j.durationMinutes,
        j.earliestStart,
        j.deadline,
        j.preferredStart,
        j.maxShiftMinutes,
      ]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(j);
    }
    for (const group of groups.values()) {
      const rank = (a, b) =>
        a.priority.localeCompare(b.priority) || (b.debt || 0) - (a.debt || 0);
      if (!group.some((j) => rank(j, group[0]))) continue;
      const slots = group
        .slice()
        .sort((a, b) => distance(a) - distance(b))
        .map((j) => starts[j.id]);
      group.sort(rank).forEach((j, i) => {
        starts[j.id] = slots[i];
      });
    }
    const minutes = jobs.map((j) => distance(j) * 15);
    return {
      ...result,
      moved: minutes.filter(Boolean).length,
      worst: Math.max(0, ...minutes),
      shift: minutes.reduce((a, b) => a + b, 0),
    };
  }
  const flatPeak = peak(best.load) / 1000;
  const stable = {
    load: [...confirmed],
    starts: Object.fromEntries(
      jobs.map((j) => [j.id, j.lock ?? slot(j.preferredStart)]),
    ),
    unresolved: [],
  };
  const violations = (a) => a.filter((w) => w > limit).length;
  const first = run(householdOrder, "first");
  const baseline = {
    peak: peak(first.load) / 1000,
    shift: jobs.reduce(
      (v, j) => v + 15 * Math.abs(first.starts[j.id] - slot(j.preferredStart)),
      0,
    ),
    moved: jobs.filter((j) => first.starts[j.id] !== slot(j.preferredStart))
      .length,
    fit: verify(base, jobs, first.starts, first.load, limit),
  };
  const choices = [
    best,
    run(pending, true),
    first,
    run([...householdOrder].reverse(), "first"),
    run(pending, "first"),
    run(householdOrder, "near"),
  ]
    .map(refine)
    .filter(
      (x) =>
        peak(x.load) <= peak(confirmed) &&
        violations(x.load) <= violations(confirmed),
    );
  if (!choices.length || peak(confirmed) <= limit) {
    stable.unresolved = pending
      .filter((j) =>
        range(j, stable.starts[j.id]).some((i) => confirmed[i] > limit),
      )
      .map((j) => j.id);
    choices.push(refine(stable));
  }
  const backupMoves=(x)=>pending.filter(j=>j.backup&&x.starts[j.id]!==slot(j.preferredStart)).length;
  best = choices.sort(
    (a, b) =>
      violations(a.load) - violations(b.load) ||
      Math.max(0, peak(a.load) - limit) - Math.max(0, peak(b.load) - limit) ||
      a.unresolved.length - b.unresolved.length ||
      a.shift - b.shift ||
      a.worst - b.worst ||
      backupMoves(b)-backupMoves(a)||
      a.moved - b.moved,
  )[0];
  // A previously feasible proposal stays intact on an exact approval.
  if (pinned) {
    const load = [...base];
    for (const j of jobs) add(load, j, pinned[j.id]);
    if (!verify(base, jobs, pinned, load, limit))
      throw Error("Invalid saved proposal");
    const minutes = jobs.map(
      (j) => 15 * Math.abs(pinned[j.id] - slot(j.preferredStart)),
    );
    best = {
      starts: pinned,
      load,
      unresolved: [],
      shift: minutes.reduce((a, b) => a + b, 0),
      worst: Math.max(...minutes),
      moved: minutes.filter(Boolean).length,
    };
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
  return {
    ...best,
    baseline,
    flatPeak,
    target: limit / 1000,
    reserve,
    curves,
    metrics,
    feasible,
    fixedOver: peak(fixed) > limit,
  };
}
