import { clock } from "../contracts/index.js";
export const defaults = {
  size: 48,
  temperature: 6,
  limit: 65,
  participation: 80,
  seed: 17,
};
export function random(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export const geyser = {
  appliance: "Geyser",
  powerWatts: 2000,
  durationMinutes: 30,
  earliestStart: "06:00",
  preferredStart: "07:00",
  deadline: "07:30",
  flexibility: "flexible",
  priority: "normal",
};
export function profiles({ size, seed, participation }) {
  const rng = random(seed);
  return Array.from({ length: size }, (_, i) => {
    const mine = i === 1,
      six = size === 6;
    const pref = 28 + Math.floor(rng() * 4) - 1;
    const common = {
      ...geyser,
      earliestStart: "05:30",
      preferredStart: clock(pref),
      deadline: clock(pref + 3 + Math.floor(rng() * 3)),
    };
    let jobs = six
      ? [{ ...geyser }]
      : mine
        ? [
            { ...geyser, earliestStart: "05:30" },
            {
              ...geyser,
              appliance: "Washing machine",
              powerWatts: 500,
              durationMinutes: 60,
              preferredStart: "08:00",
              deadline: "11:30",
              flexibility: "deferrable",
            },
            {
              ...geyser,
              appliance: "Room heater",
              powerWatts: 1200,
              durationMinutes: 60,
              preferredStart: "06:00",
              deadline: "07:00",
              flexibility: "essential",
            },
          ]
        : [
            i % 5
              ? common
              : { ...common, appliance: "Water pump", powerWatts: 750 },
          ];
    const draws = jobs.map(() => rng());
    return jobs.map((j, k) => ({
      ...j,
      id: "H" + (i + 1) + "-" + k,
      home: "H" + (i + 1),
      participates: six
        ? i * 100 < size * participation
        : draws[0] * 100 < participation,
    }));
  }).flat();
}
