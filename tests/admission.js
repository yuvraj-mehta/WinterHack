import { chromium } from "playwright-core";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import assert from "node:assert/strict";
const secret = randomBytes(32).toString("hex");
for (const key of [
  "TABLE",
  "INTELLIGENCE",
  "SCHEDULER",
  "AWS_LAMBDA_FUNCTION_NAME",
  "BEDROCK_MODEL",
  "AI_ENABLED",
])
  delete process.env[key];
Object.assign(process.env, {
  PORT: "0",
  LOCAL_DB: ":memory:",
  WEB_ORIGIN: "http://127.0.0.1:5173",
  HOST_KEY_HASH: createHash("sha256").update(secret).digest("hex"),
});
const { server } = await import("../services/api/src/server.js");
if (!server.listening) await once(server, "listening");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(10000);
  const target = "http://127.0.0.1:" + server.address().port;
  await p.route("**/api/v1/**", (r) =>
    r.continue({
      url: r.request().url().replace(process.env.WEB_ORIGIN, target),
    }),
  );
  await p.goto(process.env.WEB_ORIGIN);
  await p.getByLabel("Operator code").fill("incorrect");
  const denied = p.waitForResponse(
    (r) => r.url().endsWith("/demos") && r.status() === 403,
  );
  await p.getByText("Start society").click();
  await denied;
  await p.getByLabel("Operator code").fill(secret);
  await p.getByText("Start society").click();
  await p.getByText("Society control room").waitFor();
  assert(!JSON.stringify(await p.context().storageState()).includes(secret));
  await p.reload();
  await p.getByText("Society control room").waitFor();
  console.log("Operator admission, denial, secret exclusion and reload passed");
} finally {
  await browser.close();
  server.close();
}
