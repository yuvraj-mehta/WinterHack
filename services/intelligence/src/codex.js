import { execFile } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { output, instruction } from "./drafts.js";
export async function extract(parts) {
  const cwd = await mkdtemp(join(tmpdir(), "watt-when-"));
  try {
    await writeFile(join(cwd, "output.json"), JSON.stringify(output));
    const { HOME, PATH, CODEX_HOME, TMPDIR } = process.env;
    const raw = await new Promise((resolve, reject) => {
      const child = execFile(
        process.env.WATT_CODEX_BIN || "codex",
        [
          "exec",
          "--ephemeral",
          "--skip-git-repo-check",
          "--ignore-user-config",
          "--sandbox",
          "read-only",
          "--disable",
          "shell_tool",
          "--disable",
          "plugins",
          "-c",
          'web_search="disabled"',
          "-c",
          'model_reasoning_effort="low"',
          "--output-schema",
          "output.json",
          "-",
        ],
        {
          cwd,
          env: { HOME, PATH, CODEX_HOME, TMPDIR, LANG: "en_US.UTF-8" },
          timeout: 85000,
          maxBuffer: 262144,
        },
        (error, stdout, stderr) =>
          error ? reject(Object.assign(error, { stderr })) : resolve(stdout),
      );
      child.stdin.on("error", reject);
      child.stdin.end(instruction + "\nInput: " + JSON.stringify(parts));
    });
    return JSON.parse(raw);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
