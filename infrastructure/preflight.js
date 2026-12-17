// No creates, uploads or model invocations. Network checks are opt-in.
import { execFileSync } from "node:child_process";
import { existsSync, accessSync, constants } from "node:fs";
import { fileURLToPath } from "node:url";
export function assess(limits, model) {
  const free = limits?.AccountLimit?.UnreservedConcurrentExecutions;
  return {
    concurrency: Number.isInteger(free) && free >= 112,
    model:
      model?.authorizationStatus === "AUTHORIZED" &&
      model?.regionAvailability === "AVAILABLE" &&
      model?.entitlementAvailability === "AVAILABLE" &&
      model?.agreementAvailability?.status === "AVAILABLE",
  };
}
export function checkInputs(env) {
  const validHash = (s) => /^[a-f0-9]{64}$/.test(s || "");
  return {
    origin:
      /^https:\/\/[a-zA-Z0-9.-]+$/.test(env.WEB_ORIGIN || "") &&
      !env.WEB_ORIGIN?.endsWith(".invalid"),
    host: validHash(env.HOST_KEY_HASH),
    budget:
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(env.BUDGET_EMAIL || "") &&
      !env.BUDGET_EMAIL.endsWith(".invalid"),
    separateInferenceKey:
      !env.AI_KEY_HASH ||
      (validHash(env.AI_KEY_HASH) && env.HOST_KEY_HASH !== env.AI_KEY_HASH),
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = { ...process.env };
  delete env.OPERATOR_CODE;
  const run = (bin, args) =>
    execFileSync(bin, args, {
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 25000,
      encoding: "utf8",
      env: {
        ...env,
        AWS_EC2_METADATA_DISABLED: "true",
        AWS_PAGER: "",
        SAM_CLI_TELEMETRY: "0",
      },
    }).trim();
  const gate = (name, ok) => {
    console.log(ok ? "PASS" : "PENDING", name);
    if (!ok) process.exitCode = 1;
  };
  const can = (bin, args) => {
    try {
      return !!run(bin, args);
    } catch {
      return false;
    }
  };
  for (const tool of ["sam", "aws", "gh"]) gate(tool, can(tool, ["--version"]));
  gate("clean tracked source", !run("git", ["status", "--porcelain"]));
  gate("Git origin configured", can("git", ["remote", "get-url", "origin"]));
  for (const name of ["Api", "Intelligence", "Scheduler"])
    gate(
      name + " SAM output",
      existsSync(".aws-sam/build/" + name + "/index.mjs"),
    );
  try {
    accessSync(".aws-sam/build/Api/run.sh", constants.X_OK);
    gate("Adapter launcher", true);
  } catch {
    gate("Adapter launcher", false);
  }
  for (const [key, ok] of Object.entries(checkInputs(env))) gate(key, ok);
  if (!process.argv.includes("--account")) {
    gate("AWS account checks skipped in offline mode", false);
  } else if (
    !env.AWS_PROFILE ||
    !/^\d{12}$/.test(env.EXPECTED_AWS_ACCOUNT || "")
  ) {
    gate("Named AWS profile and expected account required", false);
  } else {
    const aws = (...args) =>
      JSON.parse(
        run("aws", [
          ...args,
          "--profile",
          env.AWS_PROFILE,
          "--region",
          "us-east-1",
          "--output",
          "json",
        ]),
      );
    try {
      const same =
        aws("sts", "get-caller-identity").Account === env.EXPECTED_AWS_ACCOUNT;
      gate("Expected AWS account", same);
      if (same) {
        const limits = aws("lambda", "get-account-settings");
        gate(
          "12 available reservations plus unreserved floor",
          assess(limits).concurrency,
        );
        gate(
          "Web Adapter layer",
          !!aws(
            "lambda",
            "get-layer-version",
            "--layer-name",
            "arn:aws:lambda:us-east-1:753240598075:layer:LambdaAdapterLayerX86",
            "--version-number",
            "30",
          ).LayerVersionArn,
        );
        if (env.AI_KEY_HASH)
          gate(
            "Nova Lite availability",
            assess(
              limits,
              aws(
                "bedrock",
                "get-foundation-model-availability",
                "--model-id",
                "amazon.nova-lite-v1:0",
              ),
            ).model,
          );
        else console.log("SKIP Bedrock disabled");
      }
    } catch {
      gate(
        "Read-only AWS check incomplete. Verify login, permissions and regional availability.",
        false,
      );
    }
  }
  console.log(
    "Manual review required for credits, IAM, budget email ownership, change set and rollback. No deployment.",
  );
}
