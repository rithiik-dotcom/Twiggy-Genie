import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    setupFiles: ["./tests/setup.ts"],
    // Password hashing is slow on purpose, so allow for busy machines.
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
