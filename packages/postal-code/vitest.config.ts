import { defineConfig } from 'vitest/config';

/**
 * The package's unit lane. No aliases, no setup file: every suite builds its
 * ports by hand (a scripted fetch, an in-memory cache, a fixed clock), so
 * nothing in the graph reaches a network.
 */
export default defineConfig({
  test: {
    pool: 'forks',
    poolOptions: { forks: { maxForks: 2, minForks: 1 } },
    globals: true,
    environment: 'node',
    env: { TZ: 'UTC' },
    include: ['src/**/*.test.ts'],
  },
});
