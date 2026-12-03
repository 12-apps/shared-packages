import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Cap the worker pool: bound memory on high-core machines; vitest
    // otherwise forks ~CPU-count heavy workers.
    pool: 'forks',
    poolOptions: { forks: { maxForks: 2, minForks: 1 } },
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts', 'tests/**/*.test.ts'],
    // The schema suite boots a PGlite (WASM Postgres); under a busy runner
    // that exceeds the 10s hook default (see packages/shift).
    hookTimeout: 60_000,
  },
});
