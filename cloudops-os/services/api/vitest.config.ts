import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// STORE=pg runs the whole suite against Postgres (PGlite) instead of the in-memory fake.
export default defineConfig({
  test: {
    fileParallelism: process.env.STORE !== "pg",
    testTimeout: 30_000,
    alias: process.env.STORE === "pg"
      ? [{ find: /^.*\/src\/lib\/memory-doc\.js$/, replacement: fileURLToPath(new URL("./test/support/pg-memory-doc.ts", import.meta.url)) }]
      : [],
  },
});
