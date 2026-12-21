import { build } from "esbuild";
import { mkdirSync } from "node:fs";

const handlers = ["owner", "public", "health", "notifier"];
mkdirSync("dist", { recursive: true });
await Promise.all(
  handlers.map((h) =>
    build({
      entryPoints: [`src/handlers/${h}.ts`],
      outfile: `dist/${h}/index.mjs`,
      bundle: true, platform: "node", target: "node22", format: "esm", minify: true, sourcemap: true,
      // The AWS SDK v3 ships in the Lambda Node.js runtime.
      external: ["@aws-sdk/*"],
      banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
    }),
  ),
);
console.log("Built:", handlers.join(", "));
