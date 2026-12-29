import { defineConfig } from 'vitest/config';

/**
 * The package's unit lane. The React suites opt into jsdom with
 * `// @vitest-environment jsdom` and drive a media element whose `play`,
 * `pause` and `load` are stubbed (jsdom implements none of them) over a fake
 * clock, so nothing here waits on a real timer.
 */
export default defineConfig({
  test: {
    pool: 'forks',
    poolOptions: { forks: { maxForks: 2, minForks: 1 } },
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    // The React Native half of the slot is asked under vitest.native.config.ts.
    exclude: ['**/node_modules/**', 'src/**/*.native.test.{ts,tsx}'],
  },
});
