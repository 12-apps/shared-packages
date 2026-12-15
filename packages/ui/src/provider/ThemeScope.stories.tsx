import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { ThemeScope } from './ThemeScope';
import { useUiTheme } from './use-ui-theme';
import { Box } from '../components/layout/Box/Box';
import { Text } from '../components/typography/Text/Text';
import { createUiTheme } from '../tokens/theme';

/**
 * `ThemeScope` draws one subtree with another theme: here a night panel
 * inside the page, with a day card nested inside the panel. Each card says
 * which theme it reads (`useUiTheme().mode`); the toolbar's light/dark moves
 * the page and nothing inside a scope. On the web a host passes the MUI theme
 * it already builds; these stories pass a `UiTheme`, which both renderers take.
 */
const night = createUiTheme({ mode: 'dark' });
const day = createUiTheme({ mode: 'light' });

const Reads = ({ label, testId }: { label: string; testId: string }) => {
  const theme = useUiTheme();
  return (
    <Box bg="paper" bordered radius="md" p={2} gap={0.5} dataTestId={testId}>
      <Text weight="semibold">{label}</Text>
      <Text size="sm" dataTestId={`${testId}-mode`}>{`mode: ${theme.mode}`}</Text>
    </Box>
  );
};

const Demo = () => (
  <Box bg="default" p={2} gap={2} dataTestId="theme-scope-page">
    <Reads label="Page" testId="page-before" />
    <ThemeScope theme={night}>
      <Box bg="default" radius="md" p={2} gap={2} dataTestId="theme-scope-night">
        <Reads label="Night scope" testId="night" />
        <ThemeScope theme={day}>
          <Box bg="default" radius="md" p={2} dataTestId="theme-scope-day">
            <Reads label="Day scope, nested" testId="day" />
          </Box>
        </ThemeScope>
      </Box>
    </ThemeScope>
    <Reads label="Page, after the scope" testId="page-after" />
  </Box>
);

const meta: Meta<typeof Demo> = {
  title: 'Provider/ThemeScope',
  component: Demo,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs', 'component:ThemeScope'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A night panel in the page, a day card in the panel; the page's siblings keep the page's theme. */
export const Nested: Story = {};
