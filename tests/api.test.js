import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../packages/fixtures/index.js";
const call = (path, body, token = "", method = body ? "POST" : "GET") =>
  fetch((process.env.TEST_API || "http://127.0.0.1:4000") + "/api/v1/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
test("session boundaries, stale decisions, invalid input and reset", async () => {
  const { token, rev } = await (await call("demos", {})).json();
  const other = await (await call("demos", {})).json();
  assert.equal((await call("state", undefined, token + "x")).status, 401);
  assert.equal(
    (
      await call(
        "households/H2/appliances",
        { rev, key: "x", job: {} },
        token,
        "PUT",
      )
    ).status,
    400,
  );
  const b = {
    rev,
    key: "1",
    config: { ...defaults, size: 6, limit: 10, participation: 100 },
  };
  const { plan } = await (await call("plans", b, token)).json();
  assert.equal((await (await call("plans", b, token)).json()).rev, 2);
  const outcomes = await Promise.all(
    [1, 2].map((i) =>
      call(
        "plans/2/decisions",
        {
          rev: 2,
          key: "k" + i,
          id: "H" + i + "-0",
          action: "accept",
          start: plan.starts["H" + i + "-0"],
        },
        token,
      ),
    ),
  );
  assert.deepEqual(outcomes.map((r) => r.status).sort(), [200, 409]);
  assert.equal(
    (await (await call("state", undefined, other.token)).json()).rev,
    1,
  );
  const saved = await (await call("state", undefined, token)).json();
  assert.equal(saved.jobs.filter((j) => j.decision).length, 1);
  assert.equal(
    (await (await call("demos/reset", { rev: 3, key: "reset" }, token)).json())
      .config.size,
    48,
  );
});
test("guest scope, consent, retries, alternatives and revocation", async () => {
  const { token, rev } = await (await call("demos", {})).json();
  const { code } = await (
    await call("invites", { home: "H2", rev }, token)
  ).json();
  const view = async () => (await call("state", undefined, code)).json();
  const state = await view();
  assert(state.jobs.every((j) => j.home === "H2"));
  assert.deepEqual(
    Object.keys(state.plan.starts).sort(),
    state.jobs.map((j) => j.id).sort(),
  );
  for (const [path, b] of [
    ["plans", {}],
    ["demos/reset", {}],
    ["invites", {}],
    ["consent", { home: "H1", optIn: false, rev, key: "wrong" }],
    ["plans/1/decisions", { rev, key: "denied", id: "H1-0", action: "keep" }],
  ])
    assert.equal((await call(path, b, code)).status, 403);
  const id = "H2-0",
    path = "plans/1/decisions";
  assert.equal(
    (
      await call(
        path,
        { id, rev, key: "bad", action: "accept", start: 99 },
        code,
      )
    ).status,
    409,
  );
  const options = await (await call("alternatives", { id, rev }, code)).json();
  const choice = options[1],
    b = { id, rev, key: "saved", action: "choose", start: choice.start };
  await call(path, b, code);
  const saved = await (await call(path, b, code)).json();
  assert.equal(saved.rev, 2);
  assert.equal(saved.plan.metrics.confirmed.peak, choice.saved);
  assert.equal(
    (await call(path, { ...b, start: options[0].start }, code)).status,
    409,
  );
  await call("consent", { key: "out", home: "H2", optIn: false, rev: 2 }, code);
  const { geyser } = await import("../packages/fixtures/index.js");
  const added = await (
    await call(
      "households/H2/appliances",
      { job: geyser, key: "add", rev: 3 },
      code,
      "PUT",
    )
  ).json();
  assert.equal(added.jobs.length, 4);
  assert(added.jobs.every((j) => !j.participates && j.lock === null));
  assert.equal(
    (await call("demos/reset", { key: "reset", rev: 4 }, token)).status,
    200,
  );
  assert.equal((await call("state", undefined, code)).status, 401);
});
test("disabled paid inference is refused", async () => {
  const { token } = await (await call("demos", {})).json();
  const r = await fetch(
    (process.env.TEST_API || "http://127.0.0.1:4000") + "/api/v1/interpret",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        "X-Demo-Key": "bad",
      },
      body: JSON.stringify({ text: "test" }),
    },
  );
  assert.equal(r.status, 403);
});
test("approval preserves every pending time across a fresh read", async () => {
  const { token, rev, plan, jobs } = await (await call("demos", {})).json();
  const { slot } = await import("../packages/contracts/index.js");
  const job = jobs.find((j) => slot(j.preferredStart) !== plan.starts[j.id]);
  const { code } = await (
    await call("invites", { home: job.home, rev }, token)
  ).json();
  const result = await call(
    "plans/1/decisions",
    {
      id: job.id,
      rev,
      key: "stable",
      start: plan.starts[job.id],
      action: "accept",
    },
    code,
  );
  assert.equal(result.status, 200);
  const after = await (await call("state", undefined, token)).json();
  assert.deepEqual(after.plan.starts, plan.starts);
  assert.equal(
    after.jobs.find((j) => j.id === job.id).lock,
    plan.starts[job.id],
  );
});
