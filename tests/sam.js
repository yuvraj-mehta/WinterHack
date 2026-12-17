// SAM bundles, local SDK transport, DynamoDB Local. No live model or AWS endpoints.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createHash, randomBytes } from "node:crypto";
const calls = [];
const key = randomBytes(32).toString("hex");
const local = createServer(async (req, res) => {
  const parts = [];
  for await (const chunk of req) parts.push(chunk);
  const payload = JSON.parse(Buffer.concat(parts));
  const name = req.url.split("/")[3];
  calls.push(name);
  const body =
    name === "Scheduler" ? schedule(payload) : await handler(payload);
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
});
local.listen(0, "127.0.0.1");
await once(local, "listening");
const endpoint = "http://127.0.0.1:" + local.address().port;
for (const k of Object.keys(process.env))
  if (
    k.startsWith("AWS_") ||
    ["BEDROCK_MODEL", "AI_ENABLED", "WATT_CODEX"].includes(k)
  )
    delete process.env[k];
Object.assign(process.env, {
  AWS_EC2_METADATA_DISABLED: "true",
  AWS_REGION: "us-east-1",
  AWS_ACCESS_KEY_ID: "local",
  AWS_SECRET_ACCESS_KEY: "local",
  AWS_ENDPOINT_URL_LAMBDA: endpoint,
  AWS_ENDPOINT_URL: endpoint,
  INTELLIGENCE: "Intelligence",
  SCHEDULER: "Scheduler",
  TABLE: "WattWhen",
  DYNAMO_ENDPOINT: "http://127.0.0.1:8000",
  PORT: "0",
  HOST_KEY_HASH: createHash("sha256").update(key).digest("hex"),
});
const { handler } = await import("../.aws-sam/build/Intelligence/index.mjs");
const { schedule } = await import("../.aws-sam/build/Scheduler/index.mjs");
const { server } = await import("../.aws-sam/build/Api/index.mjs");
try {
  if (!server.listening) await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api/v1/";
  let token = "";
  async function call(path, data) {
    const r = await fetch(base + path, {
      method: data ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + token,
      },
      body: JSON.stringify(data),
    });
    assert.equal(r.status, 200, path);
    return r.json();
  }
  const s = await call("demos", { access: key });
  token = s.token;
  assert.equal(s.storage, "DynamoDB Local");
  assert.equal(s.localModel, false);
  assert.equal(s.bedrock, false);
  const id = Object.keys(s.pending)[0];
  const approval = {
    id,
    action: "accept",
    rev: 1,
    key: "first",
    start: s.pending[id].start,
  };
  await call("plans/1/decisions", approval);
  await call("plans/1/decisions", approval);
  const saved = await call("state");
  assert.equal(saved.rev, 2);
  assert.equal(saved.risk.shifted, 1);
  assert(calls.includes("Intelligence") && calls.includes("Scheduler"));
  console.log(
    "SAM bundles passed local Lambda Invoke transport, DynamoDB Local approval, replay and fresh read",
  );
} finally {
  server.close();
  local.close();
}
