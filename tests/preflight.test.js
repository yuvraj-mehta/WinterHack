import { assess, checkInputs } from "../infrastructure/preflight.js";
import test from "node:test";
import assert from "node:assert/strict";
test("preflight blocks unknown quotas, incomplete provider access and shared keys", () => {
  const limits = { AccountLimit: { UnreservedConcurrentExecutions: 112 } };
  const model = {
    authorizationStatus: "AUTHORIZED",
    regionAvailability: "AVAILABLE",
    entitlementAvailability: "AVAILABLE",
    agreementAvailability: { status: "AVAILABLE" },
  };
  assert.deepEqual(assess(limits, model), { concurrency: true, model: true });
  assert.equal(
    assess({ AccountLimit: { UnreservedConcurrentExecutions: 111 } })
      .concurrency,
    false,
  );
  assert.equal(
    assess(limits, { ...model, authorizationStatus: "NOT_AUTHORIZED" }).model,
    false,
  );
  const key = "a".repeat(64);
  const input = checkInputs({
    WEB_ORIGIN: "http://localhost",
    HOST_KEY_HASH: key,
    AI_KEY_HASH: key,
  });
  assert(
    !input.budget && !input.origin && !input.separateInferenceKey && input.host,
  );
});
