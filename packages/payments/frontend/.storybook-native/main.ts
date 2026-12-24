import type { StorybookConfig } from '@storybook/react-native-web-vite';
import { mergeConfig } from 'vite';

/**
 * The native Storybook: the screens with a React Native build, drawn through
 * react-native-web. Modelled on `packages/ui/.storybook-native/main.ts`: the
 * `react-native` export condition gives `@12-apps/ui` its native primitives,
 * and `.native.*` resolves ahead of the web file.
 */
const config: StorybookConfig = {
  stories: ['../src/**/*.native.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-links', '@storybook/addon-docs'],
  framework: {
    name: '@storybook/react-native-web-vite',
    options: { pluginReactOptions: { jsxRuntime: 'automatic' } },
  },
  async viteFinal(viteConfig) {
    return mergeConfig(viteConfig, {
      resolve: {
        conditions: ['react-native', 'import', 'module', 'browser', 'default'],
        // react-native-svg on its ESM entry, so the `.web.js` order below reaches its web renderer.
        alias: [
          { find: /^react-native-svg$/, replacement: 'react-native-svg/lib/module/index.js' },
          { find: /^react-native-safe-area-context$/, replacement: 'react-native-safe-area-context/lib/module/index.js' },
        ],
        extensions: ['.native.tsx', '.native.ts', '.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.mjs', '.js', '.jsx', '.json'],
      },
    });
  },
};

export default config;
