import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Box } from './Box';
import { breathingHalo, growingHalo } from '../../../box-extras';
import { Text } from '../../typography/Text';

const meta = {
  title: 'Layout/Box/Halo',
  component: Box,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Box>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The box waits for a person: the ring breathes until the prop goes away. */
export const WaitsForSomeone: Story = {
  render: () => (
    <Box gap={3}>
      <Box p={2} radius="md" bordered borderColor="danger" borderWidth={2} halo={breathingHalo('danger')}>
        <Text>Entrega sem responsável</Text>
      </Box>
      <Box p={2} radius="md" bordered borderColor="warning" halo={breathingHalo('warning')}>
        <Text>Pagamento em análise</Text>
      </Box>
      <Box p={2} radius="md" bg="paper" shadow="md" halo={breathingHalo('info')}>
        <Text>Nova mensagem</Text>
      </Box>
      <Box p={2} radius="md" bordered>
        <Text>Nada pendente</Text>
      </Box>
    </Box>
  ),
};

/** Discs that grow out of a round control: one slow and faint, then two, then two in a hurry. Each fills an empty box behind what it marks. */
export const Grows: Story = {
  render: () => (
    <Box direction="row" gap={8} p={6}>
      {(['soft', 'strong', 'urgent'] as const).map((pace) => (
        <Box key={pace} position="relative" width={64} height={64}>
          <Box position="absolute" inset={0} radius="50%" halo={growingHalo('warning', { pace })} dataTestId={`halo-${pace}`} />
          <Box position="absolute" inset={0} radius="50%" bg="warning" align="center" justify="center">
            <Text size="xs" color="warning" ink="onFill">{pace}</Text>
          </Box>
        </Box>
      ))}
    </Box>
  ),
};
