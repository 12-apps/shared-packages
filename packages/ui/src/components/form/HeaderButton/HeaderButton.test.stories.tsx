import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, within } from 'storybook/test';

import { Box } from '../../layout/Box/Box';
import { Text } from '../../typography/Text/Text';
import { HeaderControlRungs } from './__stories__/header-control-rungs';
import { HeaderButton } from './HeaderButton';
import { HEADER_CONTROL } from './HeaderButton.metrics';

const meta: Meta<typeof HeaderButton> = {
  title: 'Form/HeaderButton/Tests',
  component: HeaderButton,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'test', 'component:HeaderButton'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The rect of a test id, rounded to whole px. */
const sizeOf = (canvas: ReturnType<typeof within>, id: string): { width: number; height: number } => {
  const rect = canvas.getByTestId(id).getBoundingClientRect();
  return { width: Math.round(rect.width), height: Math.round(rect.height) };
};

export const DrawsTheHeaderControlToken: Story = {
  name: '📏 Draws The Header-Control Token',
  render: () => (
    <Box direction="column" gap={2}>
      <HeaderControlRungs />
      <HeaderButton text="Lojas" icon={<Text>▾</Text>} variant="text" color="inherit" dataTestId="header-button" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(sizeOf(canvas, 'control-wide')).toEqual({ width: HEADER_CONTROL.size, height: HEADER_CONTROL.size });
    await expect(sizeOf(canvas, 'glyph-wide')).toEqual({ width: HEADER_CONTROL.glyph, height: HEADER_CONTROL.glyph });
    await expect(sizeOf(canvas, 'control-xxs')).toEqual({ width: HEADER_CONTROL.xxs.size, height: HEADER_CONTROL.xxs.size });
    await expect(sizeOf(canvas, 'glyph-xxs')).toEqual({ width: HEADER_CONTROL.xxs.glyph, height: HEADER_CONTROL.xxs.glyph });
    // With its label shown (md and up; the runner's viewport is 1280 wide) the button is the token's 44.
    // Below md it shows only its icon and measures 40 (a known divergence, FUT-8746).
    await expect(sizeOf(canvas, 'header-button').height).toBe(HEADER_CONTROL.size);
  },
};
