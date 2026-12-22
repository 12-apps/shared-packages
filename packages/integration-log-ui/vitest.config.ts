import { configDefaults, defineConfig } from 'vitest/config';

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
    exclude: [...configDefaults.exclude, 'src/**/*.native.test.{ts,tsx}'],
    // The async budget payments/frontend gives its MUI renders (see the file).
    setupFiles: ['./src/__tests__/setup.ts'],
    // Above the setup file's 15s `asyncUtilTimeout`, so a query that never
    // resolves reports as Testing Library's error, with the DOM.
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'dist/', '*.config.ts'],
    },
  },
});
