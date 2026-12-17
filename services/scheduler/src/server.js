import { serve } from "../../../packages/shared/worker.js";
import { schedule } from "./engine.js";
serve(schedule, 4002);
