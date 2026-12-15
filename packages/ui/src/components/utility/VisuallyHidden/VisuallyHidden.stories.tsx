import type { Meta, StoryObj } from '@storybook/react-vite';

import { VisuallyHidden } from './VisuallyHidden';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

const meta: Meta<typeof VisuallyHidden> = {
  title: 'Utility/VisuallyHidden',
  component: VisuallyHidden,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A bare count on screen; a screen reader hears it with its unit. */
export const CountWithItsUnit: Story = {
  render: () => (
    <Box direction="row" gap={1} align="center">
      <Text weight="semibold">Card machines</Text>
      <Text aria-hidden>3</Text>
      <VisuallyHidden>3 devices</VisuallyHidden>
    </Box>
  ),
};
