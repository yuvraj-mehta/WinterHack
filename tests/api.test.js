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
  assert.equal((await call("plans", b, token)).status, 200);
  assert.equal((await (await call("plans", b, token)).json()).rev, 2);
  const outcomes = await Promise.all(
    [1, 2].map((i) =>
      call(
        "plans/2/decisions",
        { rev: 2, key: "k" + i, id: "H" + i + "-0", action: "accept" },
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
