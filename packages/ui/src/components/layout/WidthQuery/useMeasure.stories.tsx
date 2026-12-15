import type { Meta, StoryObj } from '@storybook/react-vite';

import { useMeasure } from './useMeasure';
import { Box } from '../Box';
import { Text } from '../../typography/Text';

/**
 * `useMeasure()`, read live: the box spreads `measureProps` and writes its own
 * size. Resize the canvas (or pick a viewport) and the numbers follow; the
 * web reads a ResizeObserver, native the view's `onLayout`.
 */
function Readout({ width }: { width?: number }) {
  const { measureProps, width: measuredWidth, height } = useMeasure();
  return (
    <Box {...measureProps} width={width} bordered p={2} gap={1} dataTestId="measured">
      <Text weight="semibold">Measured box</Text>
      <Text tabularNums dataTestId="measured-size">
        {measuredWidth === null || height === null ? 'not measured yet' : `${Math.round(measuredWidth)} × ${Math.round(height)}`}
      </Text>
    </Box>
  );
}

const meta: Meta<typeof Readout> = {
  title: 'Layout/useMeasure',
  component: Readout,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:useMeasure'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** As wide as the canvas: the width follows the window. */
export const FillsItsParent: Story = {};

/** A box given 240 px: its own width, never the window's. */
export const GivenWidth: Story = { args: { width: 240 } };
