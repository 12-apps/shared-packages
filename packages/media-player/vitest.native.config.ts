import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * The native lane, in a browser-shaped DOM, as `@12-apps/ui` runs its own: the
 * `react-native` condition resolves `@12-apps/ui` to its native components,
 * `react-native` is `react-native-web`, and the web view, which has no build for
 * it, is a stand-in that keeps what it was given.
 */
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    conditions: ['react-native', 'import', 'module', 'default'],
    alias: [
      { find: /^react-native$/, replacement: 'react-native-web' },
      { find: /^react-native-webview$/, replacement: fileURLToPath(new URL('./src/__tests__/fake-web-view.ts', import.meta.url)) },
    ],
  },
  define: { __DEV__: 'true' },
  test: {
    server: { deps: { inline: [/node_modules\/react-native-web\//, /packages\/ui\/dist\/native\//, /@12-apps\/ui/] } },
    pool: 'forks',
    poolOptions: { forks: { maxForks: 2, minForks: 1 } },
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.native.test.{ts,tsx}'],
  },
});
