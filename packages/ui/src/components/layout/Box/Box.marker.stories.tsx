import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Box } from './Box';
import { Text } from '../../typography/Text/Text';

/** What a small mark over a page is drawn with: its white, its ground, its open edge and what hangs from it. */
const meta = {
  title: 'Layout/Box/Marker',
  component: Box,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Box>;

export default meta;
type Story = StoryObj<typeof meta>;

/** `ink="onWhite"` and `borderStep="onWhite"`: a ball that is white in both schemes, its words and edge in a role or in the day's body ink. */
export const OnAWhiteThatStays: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      {(['success', 'warning'] as const).map((role) => (
        <Box key={role} bg="white" width="px(40)" height="px(40)" radius={20} bordered borderWidth={1.5} borderColor={role} borderStep="onWhite" align="center" justify="center">
          <Text color={role} ink="onWhite" weight="bold">+3</Text>
        </Box>
      ))}
      <Box bg="white" px={2} py={1} radius="md" bordered borderColor="text" borderStep="onWhite" borderAlpha={0.12}>
        <Text ink="onWhite">Nada pendente</Text>
      </Box>
    </Box>
  ),
};

/** `bgStep="deep"`: a state one step past the role's own fill, with its mark on white in the same colour (`deepOnWhite`). */
export const ADeeperStep: Story = {
  render: () => (
    <Box direction="row" gap={2} align="center">
      {(['main', 'deep'] as const).map((step) => (
        <Box key={step} bg="warning" bgStep={step} width="px(64)" height="px(64)" radius="50%" align="center" justify="center">
          <Text color="warning" ink="onFillAsTyped" weight="bold">7 min</Text>
        </Box>
      ))}
      <Box bg="white" width="px(40)" height="px(40)" radius={20} bordered borderWidth={1.5} borderColor="warning" borderStep="deepOnWhite" align="center" justify="center">
        <Text color="warning" ink="deepOnWhite" weight="bold">+3</Text>
      </Box>
    </Box>
  ),
};

/** `ground` under a see-through fill, and `bordered` on three edges: a tab that grows from the right edge of the screen. */
export const TabOnAnEdge: Story = {
  render: () => (
    <Box bg="soft-info" width={240} align="end">
      <Box ground="default" bg="selected" bordered={['top', 'bottom', 'left']} borderColor="text-secondary" width="px(40)" height="px(80)" radius={40} corners={{ topRight: 0, bottomRight: 0 }} align="center" justify="center">
        <Text color="secondary">4</Text>
      </Box>
    </Box>
  ),
};

/** `hang`: a small box outside its parent's edge, centred across it. */
export const Hangs: Story = {
  render: () => (
    <Box direction="row" gap={6} py={6}>
      {(['below', 'above'] as const).map((side) => (
        <Box key={side} position="relative" width="px(64)" height="px(64)" radius="md" bg="primary">
          <Box hang={{ side, gap: 6 }} width="px(40)" height="px(40)" radius={20} bg="paper" bordered />
        </Box>
      ))}
    </Box>
  ),
};
