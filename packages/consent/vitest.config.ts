import { defineConfig } from "vitest/config";

/** The package's unit lane. The screens' files ask for jsdom themselves. */
export default defineConfig({
  test: {
    pool: "forks",
    poolOptions: { forks: { maxForks: 2, minForks: 1 } },
    globals: true,
    // A rendered screen and a database start are inside 5 s alone, not on a busy runner.
    testTimeout: 20_000,
    environment: "node",
    env: { TZ: "UTC" },
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
