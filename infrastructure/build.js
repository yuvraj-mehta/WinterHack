import { build } from "esbuild";
import { writeFileSync } from "node:fs";
for (const [name, file] of Object.entries({
  api: "server",
  scheduler: "engine",
  intelligence: "handler",
})) {
  await build({
    entryPoints: ["services/" + name + "/src/" + file + ".js"],
    platform: "node",
    target: "node24",
    bundle: true,
    format: "esm",
    banner: {
      js: "import {createRequire} from 'node:module'; const require = createRequire(import.meta.url);",
    },
    outfile: "infrastructure/dist/" + name + "/index.mjs",
  });
}
writeFileSync(
  "infrastructure/dist/api/run.sh",
  "#!/bin/sh\nexec node index.mjs\n",
  { mode: 0o755 },
);
