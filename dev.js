import { mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
mkdirSync(".local", { recursive: true });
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
