// Local-only preparation. Never rotate or overwrite existing credentials.
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync(".local", { recursive: true });
const code = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(code).digest("hex");
try {
  writeFileSync(
    ".local/staging.env",
    [
      "# Private local sandbox inputs. Only the hash goes into HostKeyHash.",
      "OPERATOR_CODE=" + code,
      "HOST_KEY_HASH=" + hash,
      "# WEB_ORIGIN=https://your-frontend",
      "# BUDGET_EMAIL=",
      "# AWS_PROFILE=",
      "# EXPECTED_AWS_ACCOUNT=",
      "# Leave AI_KEY_HASH absent for the first staging run.",
    ].join("\n") + "\n",
    { flag: "wx", mode: 0o600 },
  );
  console.log(
    "Created .local/staging.env with a private operator code. No AWS requests.",
  );
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log("Preserved existing .local/staging.env.");
}
