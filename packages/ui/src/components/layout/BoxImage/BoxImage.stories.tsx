import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { BoxImage } from './BoxImage';
import { Box } from '../Box';

const meta: Meta<typeof BoxImage> = {
  title: 'Layout/BoxImage',
  component: BoxImage,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120" width="160" height="120"><rect width="160" height="120" fill="#f59e0b"/><circle cx="80" cy="60" r="40" fill="#b45309"/></svg>',
)}`;

/** Sized, rounded and ringed by `Box`'s props. A device draws a picture only at a given size. */
export const DrawnByTheBoxProps: Story = {
  render: () => (
    <Box direction="row" gap={2} align="center" wrap>
      <BoxImage src={PICTURE} alt="A pizza" width={160} height={120} />
      <BoxImage src={PICTURE} alt="A pizza, rounded" width={120} height={90} radius="lg" bordered />
      <BoxImage src={PICTURE} alt="" width={48} height={48} radius="full" opacity={0.5} />
    </Box>
  ),
};
