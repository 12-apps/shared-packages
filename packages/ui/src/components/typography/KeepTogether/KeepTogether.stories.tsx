import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';

import { KeepTogether } from './index';
import { Box } from '../../layout/Box';
import { Text } from '../Text';

const meta: Meta<typeof KeepTogether> = {
  title: 'Typography/KeepTogether',
  component: KeepTogether,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: { children: 'Souza · DRIVER' },
  render: (args): JSX.Element => (
    <Box width={190}>
      <Text>
        Delivered by Ana Beatriz <KeepTogether {...args} />
      </Text>
    </Box>
  ),
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The name's last word goes down with the role. */
export const Held: Story = {};

/** Let go: the words wrap where they do not fit. */
export const LetGo: Story = { args: { held: false, children: 'Albuquerque-Montenegro · DRIVER' } };

/** The same words in a box narrower than `from`, where they wrap, and in one wide enough, where they hold. */
export const FromAContainerWidth: Story = {
  args: { from: 170 },
  render: (args): JSX.Element => (
    <Box direction="column" gap={24}>
      {[160, 190].map((width) => (
        <Box key={width} container="card" width={width}>
          <Text>
            Delivered by Ana Beatriz <KeepTogether {...args} />
          </Text>
        </Box>
      ))}
    </Box>
  ),
};
