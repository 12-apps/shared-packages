import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { BoxInput } from './BoxInput';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof BoxInput> = {
  title: 'Layout/BoxInput',
  component: BoxInput,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  // The browser draws its own controls for a light page unless the page says otherwise, as a dark host does.
  decorators: [(Story, { globals }) => <div style={{ colorScheme: globals.theme === 'dark' ? 'dark' : 'light' }}><Story /></div>],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Text of each kind, drawn by the caller with `Box`'s props. */
export const TextFields: Story = {
  render: () => (
    <Box gap={1} width={280}>
      <BoxInput aria-label="Plain" placeholder="Nothing set" />
      <BoxInput aria-label="Email" type="email" placeholder="Email" p={1} bordered radius="md" bg="paper" />
      <BoxInput aria-label="Amount" inputMode="decimal" defaultValue="12.50" p={1} bordered="bottom" bg="paper" />
      <BoxInput aria-label="Locked" disabled defaultValue="Locked" p={1} bordered radius="md" opacity={0.6} />
    </Box>
  ),
};

/** On the web, the browser's control of any `type`. The native type refuses these. */
export const EveryBrowserControl: Story = {
  tags: ['native-skip'],
  render: () => (
    <Box gap={1.5}>
      <BoxInput aria-label="Colour" type="color" defaultValue="#4f46e5" />
      <BoxInput aria-label="Volume" type="range" min={0} max={10} />
      <BoxInput aria-label="Photo" type="file" accept="image/*" />
      <Box direction="row" gap={1} align="center">
        <BoxInput aria-label="Small" type="radio" name="size" defaultChecked />
        <Text>Small</Text>
        <BoxInput aria-label="Large" type="radio" name="size" />
        <Text>Large</Text>
      </Box>
    </Box>
  ),
};
