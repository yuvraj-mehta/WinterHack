import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
const file = ".local/cli-session";
mkdirSync(".local", { recursive: true });
const base = "http://127.0.0.1:4000/api/v1/";
let token = existsSync(file) ? readFileSync(file, "utf8") : "";
const headers = {
  Authorization: "Bearer " + token,
  "Content-Type": "application/json",
};
const current = token && (await fetch(base + "state", { headers }));
let result;
if (current.ok) {
  const { rev } = await current.json();
  result = await fetch(base + "demos/reset", {
    method: "POST",
    headers,
    body: JSON.stringify({ key: crypto.randomUUID(), rev }),
  });
} else result = await fetch(base + "demos", { method: "POST" });
if (!result.ok) throw Error("Demo unavailable");
const state = await result.json();
if (state.token) writeFileSync(file, state.token, { mode: 0o600 });
console.log(
  "CLI session",
  state.rev,
  state.config,
  state.plan.metrics,
  "Use Reset demo in the browser for its separate session.",
);
