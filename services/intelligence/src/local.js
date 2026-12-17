import { extract } from "./codex.js";
import { interpret } from "./drafts.js";
export { normalizeRoutine } from "./drafts.js";
let running = false;
export async function interpretLocal(text) {
  if (
    process.env.WATT_CODEX !== "1" ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 500
  )
    return { manual: true };
  if (running) return { manual: true, reason: "busy" };
  running = true;
  try {
    return await interpret(text, "Codex CLI", extract);
  } finally {
    running = false;
  }
}
