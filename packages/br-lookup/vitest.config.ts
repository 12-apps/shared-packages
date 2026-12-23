import { defineConfig } from 'vitest/config';

/** The package's unit lane. Plain `node`: the tests hand the module a fake `fetch`, as a host hands it the real one. */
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
