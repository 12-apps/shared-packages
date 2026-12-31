import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Box } from '../../components/layout/Box/Box';
import { createUiTheme } from '../../tokens/theme';
import { ThemeScope } from '../ThemeScope';
import type { ThemeScopeOuter } from '../ThemeScope.types';
import { Reads } from './ThemeScopeReads';

/**
 * WEB ONLY (this folder is outside the native Storybook's globs): a host MUI
 * theme that states its own `uiSurfaces` and `uiSoftSignal`, loud on purpose,
 * with a night `ThemeScope` inside it. The page's cards paint the host's
 * surfaces and soft success; the scope paints its own, and none of the
 * host's keys reach it.
 */
const base = createTheme();
const host = createTheme(base, {
  uiSurfaces: { raised: base.palette.warning.light, sunken: base.palette.info.light },
  uiSoftSignal: { success: base.palette.secondary.light },
});
const night = createUiTheme({ mode: 'dark' });

const Demo = () => (
  <ThemeProvider theme={host}>
    <Box bg="default" p={2} gap={2} dataTestId="theme-scope-host-page">
      <Reads label="Host page (its own surfaces and soft success)" testId="host-page" />
      <ThemeScope theme={night}>
        <Box bg="default" bordered radius="md" p={2} dataTestId="theme-scope-host-night">
          <Reads label="Night scope (none of the host's keys)" testId="host-night" />
        </Box>
      </ThemeScope>
    </Box>
  </ThemeProvider>
);

/** The page's theme with its ink changed, and nothing else. */
const inked = (outer: ThemeScopeOuter): ThemeScopeOuter => ({
  ...outer,
  palette: { ...outer.palette, text: { ...outer.palette.text, primary: outer.palette.primary.main } },
});

const Derived = () => (
  <ThemeProvider theme={host}>
    <Box bg="default" p={2} gap={2} dataTestId="theme-scope-derived-page">
      <Reads label="Host page" testId="derived-page" />
      <ThemeScope theme={inked}>
        <Reads label="The host's surfaces, words in the brand's ink" testId="derived-inside" />
      </ThemeScope>
    </Box>
  </ThemeProvider>
);

const meta: Meta<typeof Demo> = {
  title: 'Provider/ThemeScope/Host theme',
  component: Demo,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs', 'component:ThemeScope'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The host's own keys stay outside the scope. */
export const HostKeysStayOutside: Story = {};

/** A `theme` function changes one role of the theme around: the host's own surfaces go on. */
export const DerivedFromAround: Story = { render: () => <Derived /> };
