import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { handler } from "../services/intelligence/src/handler.js";
import { schedule } from "../services/scheduler/src/engine.js";
test("isolated API handles outage, expiry and shared quota without external calls", async (t) => {
  for (const key of [
    "AWS_LAMBDA_FUNCTION_NAME",
    "INTELLIGENCE",
    "SCHEDULER",
    "TABLE",
    "BEDROCK_MODEL",
  ])
    delete process.env[key];
  const hash = (s) => createHash("sha256").update(s).digest("hex");
  Object.assign(process.env, {
    LOCAL_DB: ":memory:",
    PORT: "0",
    AI_ENABLED: "1",
    AI_KEY_HASH: hash("fixture"),
  });
  const real = globalThis.fetch;
  let down = false,
    calls = 0;
  t.mock.method(globalThis, "fetch", async (url, { body }) => {
    const event = JSON.parse(body);
    if (event.paid) {
      calls++;
      return Response.json({ manual: true });
    }
    if (url.endsWith("4002")) {
      if (down) throw Error("Worker unavailable");
      return Response.json(schedule(event));
    }
    return Response.json(await handler(event));
  });
  const { server } = await import("../services/api/src/server.js");
  t.after(() => server.close());
  if (!server.listening) await once(server, "listening");
  const root = "http://127.0.0.1:" + server.address().port + "/api/v1/";
  let token = "";
  const api = (path, b, key) =>
    real(root + path, {
      method: b ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
        ...(key ? { "X-Demo-Key": key } : {}),
      },
      body: JSON.stringify(b),
    });
  process.env.HOST_KEY_HASH = hash("test-host");
  assert.equal((await api("demos", {})).status, 403);
  assert.equal((await api("demos", { access: "wrong" })).status, 403);
  token = (await (await api("demos", { access: "test-host" })).json()).token;
  assert(token);
  down = true;
  const payload = { rev: 1, home: "H2", optIn: false, key: "once" };
  assert.equal((await api("consent", payload)).status, 503);
  assert.equal((await (await api("revision")).json()).rev, 1);
  down = false;
  assert.equal((await api("consent", payload)).status, 200);
  const { save, read } = await import("../services/api/src/store.js");
  const day = Math.floor(Date.now() / 86400000);
  await save({ id: "quota-" + day, rev: 19, ttl: (day + 2) * 86400 });
  const interpret = (key) => api("interpret", { text: "test" }, key);
  assert.equal((await interpret("incorrect")).status, 403);
  assert.equal((await interpret("fixture")).status, 200);
  assert.equal((await interpret("fixture")).status, 429);
  assert.equal(calls, 1);
  const d = await read(hash(token));
  await save({ ...d, rev: 3, ttl: 1 }, 2);
  assert.equal((await api("state")).status, 401);
  const fresh = await (await api("demos", { access: "test-host" })).json();
  token = fresh.token;
  const first = Object.keys(fresh.pending)[0];
  const clock = Date.now;
  let advance = 16 * 60000;
  t.mock.method(Date, "now", () => clock() + advance);
  const revision = await (await api("revision")).json();
  assert.equal(revision.rev, 2);
  const updated = await (await api("state")).json();
  assert.equal(updated.jobs.find((j) => j.id === first).decision, "expired");
  assert.equal(
    updated.plan.metrics.confirmed.peak,
    fresh.plan.metrics.original.peak,
  );
  assert.equal(updated.rev, 2);
  assert.equal(
    (
      await api("plans/1/decisions", {
        rev: 1,
        key: "late",
        action: "accept",
        id: first,
        start: fresh.plan.starts[first],
      })
    ).status,
    409,
  );
  advance = fresh.day.freeze - clock() + 1000;
  const closed = await (await api("state")).json();
  assert.equal(closed.closed, true);
  assert.deepEqual(closed.pending, {});
  assert.equal(
    (await api("consent", { ...payload, rev: closed.rev, key: "postcutoff" }))
      .status,
    409,
  );
});
