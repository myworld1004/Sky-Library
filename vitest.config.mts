import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": import.meta.dirname,
      "server-only": `${import.meta.dirname}/test/server-only-stub.ts`,
    },
  },
  test: { include: ["lib/**/*.test.ts"], environment: "node", fileParallelism: false, testTimeout: 20000 },
});
