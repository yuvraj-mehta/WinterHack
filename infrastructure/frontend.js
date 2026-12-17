import { build } from "vite";
const api = process.env.VITE_API;
if (
  !/^https:\/\/[a-z0-9-]+\.execute-api\.us-east-1\.amazonaws\.com$/.test(
    api || "",
  )
)
  throw Error(
    "Provide the us-east-1 HTTP API origin via VITE_API with no trailing slash.",
  );
await build({
  root: "apps/web",
  build: { outDir: "../../.local/amplify", emptyOutDir: true },
});
