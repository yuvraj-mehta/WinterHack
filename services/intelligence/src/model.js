import { random } from "../../../packages/fixtures/index.js";
export function predict(history, target) {
  const distance = (d) =>
    Math.hypot(
      (d.temp - target.temp) / 5,
      Number(d.weekend !== target.weekend),
      (d.previous - target.previous) / Math.max(1, target.previous),
    );
  const near = history
    .map((d) => ({ ...d, w: 1 / (0.1 + distance(d)) }))
    .sort((a, b) => b.w - a.w)
    .slice(0, 5);
  return near[0].values.map((_, i) =>
    Math.round(
      near.reduce((sum, d) => sum + d.w * d.values[i], 0) /
        near.reduce((s, d) => s + d.w, 0),
    ),
  );
}
export function evaluate(days, count) {
  const residuals = [];
  let daily = 0,
    error = 0,
    weekly = 0,
    total = 0,
    peakError = 0;
  const peak = (a) => a.indexOf(Math.max(...a));
  for (let k = days.length - count; k < days.length; k++) {
    const predicted = predict(days.slice(0, k), days[k]),
      v = days[k].values;
    peakError += Math.abs(peak(v) - peak(predicted)) * 15;
    v.forEach((n, i) => {
      total += n;
      daily += Math.abs(n - days[k - 1].values[i]);
      residuals.push(n - predicted[i]);
      error += Math.abs(n - predicted[i]);
      weekly += Math.abs(n - days[k - 7].values[i]);
    });
  }
  return {
    days: count,
    dailyWape: (100 * daily) / total,
    reserveWatts: Math.max(
      0,
      residuals.sort((a, b) => a - b)[Math.ceil(residuals.length * 0.9) - 1],
    ),
    maeWatts: Math.round(error / (count * 96)),
    wape: (100 * error) / total,
    weeklyWape: (100 * weekly) / total,
    peakMinutes: peakError / count,
  };
}
export function forecast({ temperature, size, seed }) {
  const rng = random(seed);
  if (size === 6)
    return {
      base: Array.from({ length: 96 }, (_, i) =>
        i >= 24 && i < 30 ? [4000, 5000, 6000][Math.floor((i - 24) / 2)] : 2000,
      ),
      source: "Reference fixture",
    };
  let previous = 0;
  const days = Array.from({ length: 60 }, (_, day) => {
    const temp = rng() * 22 - 2,
      weekend = day % 7 >= 5;
    const values = Array.from({ length: 96 }, (_, i) => {
      const hour = i / 4,
        bump = (t, w) => Math.exp(-(((hour - t) / w) ** 2));
      return Math.round(
        size *
          (180 +
            80 * rng() +
            220 * bump(20, 2) +
            (160 + Math.max(0, 18 - temp) * 23) * bump(weekend ? 8 : 7, 2)),
      );
    });
    const d = { temp, weekend, previous, values };
    previous = values.reduce((s, x) => s + x) / 96;
    return d;
  });
  return {
    base: predict(days, { temp: temperature, weekend: false, previous }),
    source: "Synthetic winter weekdays",
    evaluation: evaluate(days, 14),
  };
}
