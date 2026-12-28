import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { ThemeScope } from './ThemeScope';
import { UI_COLOR_KEYS, type UiColorKey } from './ui-color';
import { useUiColor } from './use-ui-color';
import { Box } from '../components/layout/Box/Box';
import { Text } from '../components/typography/Text/Text';

/**
 * `useUiColor`, read live: one colour of the theme around, as a value. The
 * swatch is an SVG, a place that takes a colour string and no token.
 */
const Swatch = ({ name }: { name: UiColorKey }) => {
  const color = useUiColor(name);
  return (
    <Box direction="row" align="center" gap={2} py={0.5}>
      <svg width={24} height={24} role="img" aria-label={name}>
        <rect width={24} height={24} fill={color} />
      </svg>
      <Text weight="semibold">{name}</Text>
      <Text dataTestId={`color-${name}`}>{color}</Text>
    </Box>
  );
};

const Readout = ({ names }: { names: readonly UiColorKey[] }) => (
  <Box gap={0.5} p={2} bg="default" dataTestId="colors">
    {names.map((name) => (
      <Swatch key={name} name={name} />
    ))}
  </Box>
);

const meta: Meta<typeof Readout> = {
  title: 'Provider/useUiColor',
  component: Readout,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:useUiColor'],
  args: { names: ['background.default', 'primary.main'] },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Live: Story = {};

export const EveryKey: Story = { args: { names: UI_COLOR_KEYS } };

/** Inside a `ThemeScope` the hook reads the scope's theme, not the page's. */
export const InsideAScope: Story = {
  render: (args) => (
    <ThemeScope theme={{ mode: 'dark', palette: { primary: '#00897b' } }}>
      <Readout {...args} />
    </ThemeScope>
  ),
};
