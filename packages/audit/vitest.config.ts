import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Cap the worker pool (see apps/web/vitest.config.ts): bound memory on
    // high-core machines; vitest otherwise forks ~CPU-count heavy workers.
    pool: 'forks',
    poolOptions: { forks: { maxForks: 2, minForks: 1 } },
    globals: true,
    // Default to node; React component tests opt into jsdom via a
    // "// @vitest-environment jsdom" comment at the top of the file.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    // Only vitest.native.config.ts resolves the React Native half.
    exclude: ['**/node_modules/**', 'src/**/*.native.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'dist/', '*.config.ts'],
    },
  },
});
