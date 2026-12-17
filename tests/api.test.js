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
  assert.deepEqual(outcomes.map((r) => r.status).sort(), [200, 200]);
  assert.equal(
    (await (await call("state", undefined, other.token)).json()).rev,
    1,
  );
  const saved = await (await call("state", undefined, token)).json();
  assert.equal(saved.jobs.filter((j) => j.decision).length, 2);
  assert.equal(
    (await (await call("demos/reset", { rev: 4, key: "reset" }, token)).json())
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
test("ten different resident approvals share one proposal, expiry requires fresh consent", async () => {
  const { token, plan, pending } = await (await call("demos", {})).json();
  const ids = Object.keys(pending);
  assert.equal(ids.length, 14);
  const actions = await Promise.all(
    ids
      .filter((id) => id !== "H22-0")
      .map(async (id) => {
        const { code } = await (
          await call("invites", { home: id.split("-")[0], rev: 1 }, token)
        ).json();
        return async () =>
          call(
            "plans/1/decisions",
            {
              id,
              start: plan.starts[id],
              key: "save-" + id,
              action: "accept",
              rev: 1,
            },
            code,
          );
      }),
  );
  const results = await Promise.all(actions.slice(0, 10).map((a) => a()));
  assert.deepEqual(
    results.map((r) => r.status),
    Array(10).fill(200),
  );
  for (const a of actions.slice(10)) assert.equal((await a()).status, 200);
  assert.equal((await actions[0]()).status, 200);
  const read = async () => (await call("state", undefined, token)).json();
  const before = await read();
  assert.equal(before.rev, 14);
  assert.deepEqual(Object.keys(before.pending), ["H22-0"]);
  const guest = await (
    await call("invites", { rev: 14, home: "H22" }, token)
  ).json();
  const end = { rev: 14, key: "end" };
  assert.equal((await call("round/close", end, guest.code)).status, 403);
  const after = await (await call("round/close", end, token)).json();
  assert.equal(after.jobs.find((j) => j.id === "H22-0").decision, "expired");
  assert.deepEqual(Object.keys(after.pending), ["H17-0"]);
  assert.equal(
    after.plan.metrics.confirmed.peak,
    before.plan.metrics.confirmed.peak,
  );
  assert.equal(
    (
      await call(
        "plans/14/decisions",
        { rev: 14, key: "late", id: "H22-0", action: "accept", start: 29 },
        guest.code,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await call(
        "plans/15/decisions",
        {
          rev: 15,
          key: "replacement",
          id: "H17-0",
          action: "accept",
          start: 29,
        },
        token,
      )
    ).status,
    200,
  );
  const final = await read();
  assert.equal(final.plan.metrics.confirmed.peak, 63.231);
  assert.equal(final.jobs.filter((j) => j.decision === "accept").length, 14);
});
test("batch adds are atomic and stale approvals after edits fail", async () => {
  const { geyser } = await import("../packages/fixtures/index.js");
  const { token, plan } = await (await call("demos", {})).json();
  const add = (additional) =>
    call(
      "households/H2/appliances",
      { rev: 1, key: "batch", job: geyser, additional },
      token,
      "PUT",
    );
  assert.equal((await add([{ ...geyser, powerWatts: null }])).status, 400);
  const added = await (await add([geyser])).json();
  assert.equal(added.jobs.filter((j) => j.home === "H2").length, 5);
  assert.equal(
    (
      await call(
        "plans/1/decisions",
        {
          rev: 1,
          key: "stale",
          action: "accept",
          id: "H22-0",
          start: plan.starts["H22-0"],
        },
        token,
      )
    ).status,
    409,
  );
});
test("host revokes one invitation or all for a home and preserves unrelated access", async () => {
  const { token } = await (await call("demos", {})).json();
  const invite = async (home, rev = 1) =>
    (await call("invites", { home, rev }, token)).json();
  const a = await invite("H2"),
    b = await invite("H2"),
    c = await invite("H3");
  const check = async (guest) =>
    (await call("state", undefined, guest.code)).status;
  const revoke = { rev: 1, key: "one", linkId: a.linkId, home: "H2" };
  assert.equal((await call("invites/revoke", revoke, a.code)).status, 403);
  assert.equal((await call("invites/revoke", revoke, token)).status, 200);
  assert.equal(await check(a), 401);
  assert.equal(await check(b), 200);
  assert.equal(
    (await call("invites/revoke", { home: "H2", key: "all", rev: 2 }, token))
      .status,
    200,
  );
  assert.equal(await check(b), 401);
  assert.equal(await check(c), 200);
  assert.equal(await check(await invite("H2", 3)), 200);
});
test("reconfirm and withdraw use the approved slot and keep other approvals", async () => {
  const { token, pending } = await (await call("demos", {})).json();
  const [a, b] = Object.keys(pending);
  const send = async (id, action, rev, start = pending[id].start) =>
    call(
      "plans/" + rev + "/decisions",
      { rev, id, start, action, key: crypto.randomUUID() },
      token,
    );
  assert.equal((await send(a, "accept", 1)).status, 200);
  assert.equal((await send(b, "accept", 2)).status, 200);
  assert.equal((await send(a, "reconfirm", 3, 0)).status, 409);
  const yes = await (await send(a, "reconfirm", 3)).json();
  assert.equal(yes.risk.confirmed, 1);
  const next = await (await send(a, "withdraw", 4)).json();
  assert.equal(next.jobs.find((j) => j.id === a).decision, "withdrawn");
  assert.equal(next.jobs.find((j) => j.id === b).lock, pending[b].start);
  assert.equal(next.risk.shifted, 1);
  assert.equal(next.risk.confirmed, 0);
});
