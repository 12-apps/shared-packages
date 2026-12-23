import { createUiTheme, UiProvider } from '@12-apps/ui/provider';
import type { Preview } from '@storybook/react-native-web-vite';
import React from 'react';

const light = createUiTheme({ mode: 'light' });
const dark = createUiTheme({ mode: 'dark' });

/** The native `UiProvider` with the library's own seeds: no MUI theme, no CssBaseline, no emotion. */
const preview: Preview = {
  decorators: [
    (Story, context) => (
      <UiProvider theme={context.globals.theme === 'dark' ? dark : light}>
        <Story />
      </UiProvider>
    ),
  ],
  globalTypes: {
    theme: {
      name: 'Theme',
      description: 'Global theme for components',
      defaultValue: 'light',
      toolbar: { icon: 'circlehollow', items: ['light', 'dark'] },
    },
  },
};

export default preview;
