import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { useMeasure } from './useMeasure';
import { Button } from '../../form/Button';
import { Box } from '../Box';
import { Text } from '../../typography/Text';

/** A box whose width a button changes, writing the size `useMeasure` reads. */
function Probe() {
  const [width, setWidth] = React.useState(320);
  const { measureProps, width: measured, height } = useMeasure();
  return (
    <Box gap={1}>
      <Box {...measureProps} width={width} height={80} dataTestId="box" />
      <Text dataTestId="size">{measured === null || height === null ? 'none' : `${Math.round(measured)}x${Math.round(height)}`}</Text>
      <Button onClick={() => setWidth(200)}>narrow</Button>
    </Box>
  );
}

const meta: Meta<typeof Probe> = {
  title: 'Layout/useMeasure/Tests',
  component: Probe,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The size is the box's own, and follows it when it is resized. */
export const FollowsAResize: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByTestId('size')).toHaveTextContent('320x80'));
    await userEvent.click(canvas.getByRole('button', { name: 'narrow' }));
    await waitFor(() => expect(canvas.getByTestId('size')).toHaveTextContent('200x80'));
  },
};
