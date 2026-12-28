import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, within } from 'storybook/test';

import { BoxImage } from './BoxImage';
import { Box } from '../Box';

const meta: Meta<typeof BoxImage> = {
  title: 'Layout/BoxImage/Tests',
  component: BoxImage,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const DOT = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** Named by its `alt`, sized by its props, and not named at all when decorative. */
export const NamedAndSized: Story = {
  render: () => (
    <Box gap={1}>
      <BoxImage src={DOT} alt="A pizza" width={80} height={60} dataTestId="pizza" />
      <BoxImage src={DOT} alt="" width={20} height={20} />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pizza = canvas.getByTestId('pizza');
    await expect(canvas.getAllByRole('img', { name: 'A pizza' })[0]).toBe(pizza);
    // react-native-web draws an `<img>` of its own inside; the decorative one is no image to a reader.
    await expect(canvas.getAllByRole('img').filter((image) => !pizza.contains(image))).toHaveLength(0);
    const { width, height } = pizza.getBoundingClientRect();
    await expect([Math.round(width), Math.round(height)]).toEqual([80, 60]);
  },
};
