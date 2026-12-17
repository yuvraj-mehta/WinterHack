// Run bundled code locally with credentials and AWS function destinations disabled.
import assert from "node:assert/strict";
import { readFileSync, accessSync, constants } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { once } from "node:events";
const root = new URL("../infrastructure/", import.meta.url);
const template = readFileSync(new URL("template.yaml", root), "utf8");
for (const required of [
  "HOST_KEY_HASH: !Ref HostKeyHash",
  "WEB_ORIGIN: !Ref Origin",
  "ThrottlingRateLimit",
  "PrivateInference: !And",
  "AI_ENABLED: !If [PrivateInference",
  "AWS::Budgets::Budget",
  "AWS::CloudWatch::Dashboard",
  "AWS::SNS::Topic",
  "dynamodb:PutItem",
  "lambda:InvokeFunction",
  "TimeToLiveSpecification",
])
  assert(template.includes(required), required);
assert.equal(template.match(/ReservedConcurrentExecutions: 4/g)?.length, 3);
assert.equal(template.match(/AWS::CloudWatch::Alarm/g)?.length, 7);
assert.equal(template.match(/RetentionInDays: 7/g)?.length, 3);
accessSync(new URL("dist/api/run.sh", root), constants.X_OK);
const bundle = readFileSync(
  new URL("dist/intelligence/index.mjs", root),
  "utf8",
);
assert(!bundle.includes("WATT_CODEX_BIN"));
const origin = "https://app.example.invalid",
  secret = randomBytes(24).toString("hex");
for (const key of [
  "INTELLIGENCE",
  "SCHEDULER",
  "AWS_LAMBDA_FUNCTION_NAME",
  "TABLE",
  "BEDROCK_MODEL",
  "AI_ENABLED",
  "WATT_CODEX",
])
  delete process.env[key];
Object.assign(process.env, {
  HOST_KEY_HASH: createHash("sha256").update(secret).digest("hex"),
  WEB_ORIGIN: origin,
  PORT: "0",
  LOCAL_DB: ":memory:",
});
const { server } = await import("../infrastructure/dist/api/index.mjs");
try {
  if (!server.listening) await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/v1/";
  const post = (route, data, token = "") =>
    fetch(url + route, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
  const other = "https://other.example.invalid";
  const pre = await fetch(url + "demos", {
    method: "OPTIONS",
    headers: { Origin: other },
  });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), origin);
  assert.equal((await post("demos", {})).status, 403);
  const r = await post("demos", { access: secret });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const data = await r.json();
  assert.equal(data.localModel, false);
  assert.equal(data.bedrock, false);
  assert.equal(
    (await post("interpret", { text: "probe", local: true }, data.token))
      .status,
    403,
  );
  console.log(
    "Local bundle, restricted origin, admission and inference isolation passed. AWS account and runtime checks outstanding.",
  );
} finally {
  server.close();
}
