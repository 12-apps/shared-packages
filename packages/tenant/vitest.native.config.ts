import { defineConfig } from 'vitest/config';

/**
 * The native lane of `./network/react` (the switcher) and `./lifecycle/react` (the archive
 * and close screens), `./domains/react` and `./network/overview`, in a browser-shaped DOM, as in `@12-apps/notifications`:
 * `react-native` aliases to `react-native-web`, and the `react-native` export
 * condition makes `@12-apps/ui` and this package resolve to their NATIVE
 * entries, so each renders through what a React Native app would get.
 */
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    conditions: ['react-native', 'import', 'module', 'default'],
    alias: [
      { find: /^react-native$/, replacement: 'react-native-web' },
      { find: /^react-native-svg$/, replacement: 'react-native-svg/lib/module/index.js' },
      { find: /^react-native-safe-area-context$/, replacement: 'react-native-safe-area-context/lib/module/index.js' },
    ],
    extensions: ['.native.tsx', '.native.ts', '.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.mjs', '.js', '.jsx', '.json'],
  },
  define: { __DEV__: 'true' },
  test: {
    server: {
      deps: {
        inline: [
          /node_modules\/react-native-web\//,
          /node_modules\/react-native-svg\//,
          /node_modules\/react-native-safe-area-context\//,
          /packages\/ui\/dist\/native\//,
          /@12-apps\/ui/,
        ],
      },
    },
    pool: 'forks',
    poolOptions: { forks: { maxForks: 2, minForks: 1 } },
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.native.test.{ts,tsx}'],
  },
});
