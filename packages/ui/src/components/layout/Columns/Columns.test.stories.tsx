import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, waitFor, within } from 'storybook/test';

import { Columns } from './Columns';
import { Box } from '../Box/Box';

const meta: Meta<typeof Columns> = {
  title: 'Layout/Columns/Tests',
  component: Columns,
  parameters: { layout: 'padded', chromatic: { disableSnapshot: false } },
  tags: ['autodocs', 'test', 'component:Columns'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const pair = (width: number, id: string) => (
  <Box width={width}>
    <Columns columns={[3, 2]} from={760} gap={2} dataTestId={id}>
      <Box height={40} bg="primary" dataTestId={`${id}-a`} />
      <Box height={40} bg="secondary" dataTestId={`${id}-b`} />
    </Columns>
  </Box>
);

/**
 * The browser proof the unit tests cannot give: the same Columns at a box
 * width below its threshold (390) and above it (1000), read off the painted
 * boxes, on the web Storybook and on the native one alike.
 */
export const BelowAndAboveThreshold: Story = {
  name: '↔️ Below And Above Threshold',
  render: () => (
    <Box gap={3}>
      {pair(390, 'narrow')}
      {pair(1000, 'wide')}
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const rect = (id: string) => canvas.getByTestId(id).getBoundingClientRect();
    // Below: one column, b under a, each the full width.
    await expect(rect('narrow-b').top).toBeGreaterThanOrEqual(rect('narrow-a').bottom);
    await expect(rect('narrow-a').width).toBe(390);
    // Above: side by side, 3:2 of the width left after the 16px gap.
    await waitFor(() => expect(rect('wide-b').top).toBe(rect('wide-a').top));
    // Within a px: native leaves one px of the line for a rounded measure (Columns.metrics `columnWidths`).
    await expect(Math.abs(rect('wide-a').width - ((1000 - 16) * 3) / 5)).toBeLessThanOrEqual(1);
    await expect(Math.abs(rect('wide-b').width - ((1000 - 16) * 2) / 5)).toBeLessThanOrEqual(1);
    await expect(rect('wide-b').left - rect('wide-a').right).toBeCloseTo(16, 0);
  },
};
