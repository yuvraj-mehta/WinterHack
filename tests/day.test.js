import test from "node:test";
import assert from "node:assert/strict";
import { risk, nextDay } from "../services/api/src/day.js";
import { geyser, defaults, profiles } from "../packages/fixtures/index.js";
import { schedule } from "../services/scheduler/src/engine.js";
import { forecast } from "../services/intelligence/src/model.js";
test("IST day boundary leaves 30 minutes minimum lead time", () => {
  const late = nextDay(Date.parse("2026-12-18T23:45:00+05:30"));
  assert.equal(late.date, "2026-12-20");
  assert.equal(late.freeze, Date.parse("2026-12-19T23:30:00+05:30"));
  assert.equal(
    nextDay(Date.parse("2026-12-18T08:00:00+05:30")).date,
    "2026-12-19",
  );
});
test("overlapping returns count only net additional load and the two largest misses", () => {
  const jobs = [500, 1000, 2000].map((powerWatts) => ({
    ...geyser,
    powerWatts,
    lock: 27,
  }));
  const confirmed = Array(96).fill(0);
  confirmed[27] = confirmed[28] = 3500;
  confirmed[29] = 2000;
  const result = risk(jobs, { curves: { confirmed } }, defaults);
  assert.equal(result.one, 4);
  assert.equal(result.two, 5);
  const jobs2 = profiles(defaults),
    f = forecast(defaults);
  const plan = (config) => schedule({ config, jobs: jobs2, ...f });
  assert.equal(
    plan({ ...defaults, buffer: 2 }).target,
    plan(defaults).target - 2,
  );
});
