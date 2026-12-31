import { defineConfig } from 'vitest/config';

/**
 * The React Native lane, in a browser-shaped DOM, as `@12-apps/ui` runs its
 * own: `react-native` is `react-native-web`, the `react-native` export
 * condition picks ui's native components, and a `.native.ts` twin wins over the
 * file beside it, so the viewer renders what an app's bundler would take.
 */
export default defineConfig({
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
