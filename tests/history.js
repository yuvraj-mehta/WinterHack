import { readFileSync } from "node:fs";
import { evaluate, predict } from "../services/intelligence/src/model.js";
const records = new Map();
for (const line of readFileSync(".local/mathura.csv", "utf8")
  .trim()
  .split("\n")
  .slice(1)) {
  const [t, k, , , , id] = line.split(",");
  const date = t.slice(0, 10),
    i = Number(t.slice(11, 13)) * 20 + Number(t.slice(14, 16)) / 3;
  if (!records.has(id)) records.set(id, new Map());
  const rec = records.get(id);
  if (!rec.has(date)) rec.set(date, new Map());
  rec.get(date).set(i, Number(k));
}
// Select meters using only the initial 21 days. Drop incomplete meters per interval.
const dates = Array.from({ length: 48 }, (_, i) =>
  new Date(Date.UTC(2021, 0, i + 2)).toISOString().slice(0, 10),
);
const selected = [...records.values()].filter(
  (r) => dates.slice(0, 21).filter((d) => r.get(d)?.size === 480).length >= 14,
);
let previous = 0,
  min = Infinity;
const days = dates.map((date) => {
  const values = Array.from({ length: 96 }, (_, i) => {
    const watts = selected
      .map((r) =>
        [0, 1, 2, 3, 4].reduce(
          (s, j) => s + r.get(date)?.get(i * 5 + j) * 4000,
          0,
        ),
      )
      .filter(Number.isFinite);
    min = Math.min(min, watts.length);
    if (!watts.length) throw Error(date);
    return Math.round(watts.reduce((s, v) => s + v) / watts.length);
  });
  const day = {
    values,
    previous,
    temp: 0,
    weekend: [0, 6].includes(new Date(date).getUTCDay()),
  };
  previous = values.reduce((s, v) => s + v) / 96;
  return day;
});
console.log(
  JSON.stringify({
    replay: dates
      .map((date, i) =>
        i < 34
          ? null
          : {
              date,
              actual: days[i].values,
              predicted: predict(days.slice(0, i), days[i]),
              daily: days[i - 1].values,
              weekly: days[i - 7].values,
            },
      )
      .slice(34),
    selected: selected.length,
    min,
    ...evaluate(days, 14),
  }),
);
