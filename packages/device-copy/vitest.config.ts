import { defineConfig } from 'vitest/config';

/**
 * The package's unit lane. Plain `node`: the module reaches no network, no
 * socket and no timer of its own — its tests hand it memory stores, a fake
 * IndexedDB, a fake hint source and a fake timer.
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
