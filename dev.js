import { mkdirSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
mkdirSync(".local", { recursive: true });
const enableCodex =
  process.env.WATT_CODEX !== "0" &&
  !process.env.INTELLIGENCE &&
  !process.env.AWS_LAMBDA_FUNCTION_NAME;
const signedIn =
  enableCodex &&
  spawnSync(process.env.WATT_CODEX_BIN || "codex", ["login", "status"], {
    timeout: 5000,
    stdio: "ignore",
  }).status === 0;
process.env.WATT_CODEX = signedIn ? "1" : "0";
console.log(
  signedIn
    ? "Smart planner uses Codex CLI. AI drafts send routine text to OpenAI."
    : "Smart planner uses simple rules. Sign in with codex login and restart for AI drafts.",
);
const children = [
  "services/intelligence/src/server.js",
  "services/scheduler/src/server.js",
  "services/api/src/server.js",
  "node_modules/vite/bin/vite.js",
].map((file) =>
  spawn(
    process.execPath,
    [file, ...(file.includes("vite") ? ["apps/web"] : [])],
    { stdio: "inherit" },
  ),
);
function stop() {
  for (const c of children) c.kill();
}
for (const c of children) c.on("exit", stop);
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
