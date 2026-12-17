import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
// Local approximation of separate HTTP API token buckets. Never contacts a cloud endpoint.
const endpoint = "http://127.0.0.1:4010/api/v1/";
for (const count of [10, 48]) {
  const stats = { count, requests: 0, retries: 0 };
  const elapsed = [];
  function bucket(rate, capacity) {
    let credits = capacity,
      at = performance.now();
    return () => {
      const now = performance.now();
      credits = Math.min(capacity, credits + ((now - at) * rate) / 1000);
      at = now;
      if (credits < 1) return false;
      credits--;
      return true;
    };
  }
  const poll = bucket(24, 60),
    general = bucket(12, 24);
  async function send(path, token, body) {
    const start = performance.now();
    for (let i = 0; i < 3; i++) {
      const admitted = (path === "revision" ? poll : general)();
      const r = admitted
        ? await fetch(endpoint + path, {
            method: body ? "POST" : "GET",
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(10000),
          })
        : { status: 429 };
      if (r.status === 429) {
        stats.retries++;
        await sleep(750 * 2 ** i + Math.random() * 700);
        continue;
      }
      assert.equal(r.status, 200, path);
      const data = await r.json();
      elapsed.push(performance.now() - start);
      stats.requests++;
      return data;
    }
    throw Error("Retries exhausted " + path);
  }
  const host = await send("demos", "", {});
  assert.equal(host.storage, "DynamoDB Local");
  const residents = [];
  // Provision at 8/s before the polling and refresh burst.
  for (let i = 1; i <= count; i++) {
    const { code } = await send("invites", host.token, {
      home: "H" + i,
      rev: 1,
    });
    residents.push(code);
    await sleep(125);
  }
  await sleep(2100);
  const sync = async (rev) =>
    Promise.all(
      residents.map(async (code) =>
        assert.equal((await send("revision", code)).rev, rev),
      ),
    );
  await sync(1);
  const job = host.jobs.find((j) => j.home === "H2" && j.id === "H2-0");
  const saved = await send("plans/1/decisions", residents[1], {
    id: job.id,
    start: host.plan.starts[job.id],
    action: "accept",
    rev: 1,
    key: crypto.randomUUID(),
  });
  assert.equal(saved.rev, 2);
  await sleep(3500);
  await sync(2);
  // Spread refresh reads like jittered polling.
  await Promise.all(
    residents.map(async (code, i) => {
      await sleep(i * 75);
      const state = await send("state", code);
      assert.equal(state.rev, 2);
      assert(state.jobs.every((j) => j.home === "H" + (i + 1)));
    }),
  );
  elapsed.sort((a, b) => a - b);
  console.log({
    ...stats,
    p95ms: Math.round(elapsed[Math.ceil(elapsed.length * 0.95) - 1]),
    maxMs: Math.round(elapsed.at(-1)),
  });
}
