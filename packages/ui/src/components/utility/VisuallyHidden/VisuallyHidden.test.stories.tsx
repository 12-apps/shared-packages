import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { VisuallyHidden } from './VisuallyHidden';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

const meta: Meta<typeof VisuallyHidden> = {
  title: 'Utility/VisuallyHidden/Tests',
  component: VisuallyHidden,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The text is in the page for a screen reader, takes one pixel at most, and moves nothing beside it. */
export const HeardNotDrawn: Story = {
  render: () => (
    <Box direction="row" gap={1} align="center" dataTestId="row">
      <Text dataTestId="shown">Card machines</Text>
      <VisuallyHidden dataTestId="hidden">3 devices</VisuallyHidden>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const hidden = canvas.getByTestId('hidden');
    await expect(hidden).toHaveTextContent('3 devices');
    const rect = hidden.getBoundingClientRect();
    await expect(rect.width).toBeLessThanOrEqual(1);
    await expect(rect.height).toBeLessThanOrEqual(1);
    const row = canvas.getByTestId('row').getBoundingClientRect();
    const shown = canvas.getByTestId('shown').getBoundingClientRect();
    await expect(Math.abs(row.width - shown.width)).toBeLessThanOrEqual(1);
  },
};
