import test from "node:test";
import assert from "node:assert/strict";
import { interpretLocal } from "../services/intelligence/src/local.js";

test("Codex stays off in Lambda and fails closed when unavailable", async () => {
  const text = "Geyser for 30 min by 7 am";
  process.env.WATT_CODEX_BIN = "/missing-watt-when-cli/codex";
  process.env.WATT_CODEX = "0";
  delete process.env.AWS_LAMBDA_FUNCTION_NAME;
  assert.deepEqual(await interpretLocal(text), { manual: true });
  process.env.WATT_CODEX = "1";
  process.env.AWS_LAMBDA_FUNCTION_NAME = "fixture";
  assert.deepEqual(await interpretLocal(text), { manual: true });
  delete process.env.AWS_LAMBDA_FUNCTION_NAME;
  const first = interpretLocal(text);
  assert.equal((await interpretLocal(text)).reason, "busy");
  assert.deepEqual(await first, { manual: true, reason: "unavailable" });
  assert.equal((await interpretLocal(text)).reason, "unavailable");
});
