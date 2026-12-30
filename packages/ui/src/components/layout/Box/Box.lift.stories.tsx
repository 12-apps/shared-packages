import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Box } from './Box';
import { Text } from '../../typography/Text/Text';
import { Stack } from '../Stack/Stack';

/** A box that rises under the pointer, and a corner that differs from the others (FUT-7313). */
const meta: Meta<typeof Box> = {
  title: 'Layout/Box/Lift and corners',
  component: Box,
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof Box>;

/** `hover.lift`: the box over the theme's shadow, 3px up, and nothing around it moves. */
export const Lift: Story = {
  render: () => (
    <Stack direction="row" gap={2} wrap>
      <Box bg="paper" bordered radius="lg" p={2.5} transition="lift" hover={{ borderColor: 'primary', lift: true }} dataTestId="lift-border"><Text>Com borda da marca</Text></Box>
      <Box bg="paper" bordered radius="lg" p={2.5} transition="lift" hover={{ lift: true }} dataTestId="lift"><Text>Só sobe</Text></Box>
      <Box bg="paper" bordered radius="lg" p={2.5} dataTestId="still"><Text>Parada</Text></Box>
    </Stack>
  ),
};

/** `corners`: the speech bubble's tail, from either side, and a panel open at the bottom. */
export const Corners: Story = {
  render: () => (
    <Stack gap={2} align="start">
      <Box bg="hover" bordered radius={16} corners={{ bottomLeft: 4 }} px={1.5} py={1} dataTestId="corner-left"><Text>Quanto vendi hoje?</Text></Box>
      <Box bg="hover" bordered radius={16} corners={{ bottomRight: 4 }} px={1.5} py={1} dataTestId="corner-right"><Text>Doze pedidos até agora</Text></Box>
      <Box bg="paper" bordered radius="xl" corners={{ bottomLeft: 0, bottomRight: 0 }} p={2} dataTestId="corner-two"><Text>Painel aberto embaixo</Text></Box>
    </Stack>
  ),
};
