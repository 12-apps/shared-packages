import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Box } from './Box';
import { Text } from '../../typography/Text/Text';
import { Stack } from '../Stack/Stack';

/** What a `Box` does under the pointer, and with its children as a group (FUT-9423). */
const meta: Meta<typeof Box> = {
  title: 'Layout/Box/Pointer and children',
  component: Box,
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof Box>;

const DAYS = ['Segunda', 'Terça', 'Quarta'];
const Nothing = (): null => null;

/** `hover`: a neutral ground, a palette ground whose `onFill` words read before and during it, and a border alone. */
export const Hover: Story = {
  render: () => (
    <Stack direction="row" gap={2} wrap>
      <Box bg="paper" bordered radius="md" p={2} hover={{ bg: 'hover' }} dataTestId="hover-ground"><Text>Fundo</Text></Box>
      <Box bg="paper" bordered radius="md" p={2} hover={{ bg: 'primary', borderColor: 'primary' }} dataTestId="hover-palette"><Text color="primary" ink="onFill">Cor da marca</Text></Box>
      <Box bg="paper" bordered radius="md" p={2} transition="colors" hover={{ borderColor: 'primary' }} dataTestId="hover-border"><Text>Borda</Text></Box>
    </Stack>
  ),
};

/** `divided`: rows, a row that turns into rows in a narrow container, and children that draw nothing. */
export const Divided: Story = {
  render: () => (
    <Box gap={3} container="pane">
      <Stack divided dataTestId="divided-rows">
        {DAYS.map((day) => <Box key={day} py={1.5}><Text>{day}</Text></Box>)}
      </Stack>
      <Stack direction="row" divided below={{ container: 'pane', width: 600, direction: 'column' }} dataTestId="divided-turns">
        {DAYS.map((day) => <Box key={day} p={1.5}><Text>{day}</Text></Box>)}
      </Stack>
      <Stack divided dataTestId="divided-nothing">
        <Nothing />
        <Box py={1.5}><Text>Primeira linha</Text></Box>
        <Nothing />
        <Box py={1.5}><Text>Última linha</Text></Box>
      </Stack>
    </Box>
  ),
};

/** `share`: the same three children, with one width for all and from the width of each. */
export const Share: Story = {
  render: () => (
    <Box gap={2} maxWidth={600}>
      {(['equal', 'natural'] as const).map((share) => (
        <Stack key={share} direction="row" gap={1} share={share} dataTestId={`share-${share}`}>
          {['Um', 'Dois itens', 'Um texto bem mais comprido'].map((label) => (
            <Box key={label} bg="paper" bordered radius="md" p={1.5}><Text>{label}</Text></Box>
          ))}
        </Stack>
      ))}
    </Box>
  ),
};

/** `hideWhenEmpty`: between two boxes, one with nothing inside takes neither room nor gap. */
export const HideWhenEmpty: Story = {
  render: () => (
    <Stack gap={2} dataTestId="empty-parent">
      <Box bg="paper" bordered radius="md" p={2}><Text>Antes</Text></Box>
      <Box hideWhenEmpty bg="paper" bordered radius="md" p={2} dataTestId="empty"><Nothing /></Box>
      <Box bg="paper" bordered radius="md" p={2}><Text>Depois</Text></Box>
    </Stack>
  ),
};
