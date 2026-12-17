import { serve } from "../../../packages/shared/worker.js";
import { handler } from "./handler.js";
serve(handler, 4001);
