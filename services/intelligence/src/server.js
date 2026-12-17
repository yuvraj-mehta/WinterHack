import { serve } from "../../../packages/shared/worker.js";
import { handler } from "./handler.js";
import { interpretLocal } from "./local.js";
serve(
  (input) =>
    input.op === "interpret" && input.local
      ? interpretLocal(input.text)
      : handler(input),
  4001,
);
