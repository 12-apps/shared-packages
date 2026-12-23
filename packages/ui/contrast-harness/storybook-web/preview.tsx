import CssBaseline from '@mui/material/CssBaseline/index.js';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import type { Preview } from '@storybook/react-vite';
// `?worker` is a Vite-only import suffix: builder-vite (this Storybook's
// builder) resolves it to a worker constructor. This file is not part of the
// package's `tsc`/tsup program (tsconfig.json's `include` is `src` only), so
// no other build reads these imports.
import React from 'react';

import { muiThemeOptionsFrom } from '../src/provider/mui-bridge';
import { createUiTheme } from '../src/tokens/theme';

// The Monaco that runs here is the `monaco-editor` this package depends on
// (resolved from node_modules by Vite, this Storybook's builder), not the
// CDN build `@monaco-editor/react`'s default loader would otherwise fetch at
// runtime. See `CodeEditor.md` for why this setup can't live in the package
// itself, and the same snippet for a host app's own Vite entry point.

// The computed theme a host gets, contrast held (FUT-8028), as the native preview mounts.
const lightTheme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' })));
const darkTheme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark' })));

const preview: Preview = {
  parameters: {
    actions: { argTypesRegex: '^on[A-Z].*' },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/,
      },
    },
    options: {
      storySort: {
        method: 'alphabetical',
        order: ['Navigation', '*'],
        locales: 'en-US',
      },
    },
    // Our breakpoints, not a device catalogue. The stock list is ~40 named
    // handsets that all fall between two of these widths, and it stops at
    // 1024 — narrower than the screens where wide-layout bugs live. These are
    // the widths the layout code actually branches on.
    viewport: {
      options: {
        xxs: { name: 'xxs (320)', type: 'mobile', styles: { width: '320px', height: '568px' } },
        xs: { name: 'xs (400)', type: 'mobile', styles: { width: '400px', height: '720px' } },
        sm: { name: 'sm (600)', type: 'mobile', styles: { width: '600px', height: '900px' } },
        md: { name: 'md (900)', type: 'tablet', styles: { width: '900px', height: '1000px' } },
        lg: { name: 'lg (1200)', type: 'desktop', styles: { width: '1200px', height: '900px' } },
        xlg: { name: 'xlg (1536)', type: 'desktop', styles: { width: '1536px', height: '960px' } },
        xxl: { name: 'xxl (2560)', type: 'desktop', styles: { width: '2560px', height: '1440px' } },
      },
    },
  },
  decorators: [
    (Story, context) => String(context.title).startsWith('review') ? <Story /> : (() => {
      const theme = context.globals.theme === 'dark' ? darkTheme : lightTheme;
      return (
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <Story />
        </ThemeProvider>
      );
    })(),
  ],
  globalTypes: {
    theme: {
      name: 'Theme',
      description: 'Global theme for components',
      defaultValue: 'light',
      toolbar: {
        icon: 'circlehollow',
        items: ['light', 'dark'],
        showName: true,
      },
    },
  },
};

export default preview;