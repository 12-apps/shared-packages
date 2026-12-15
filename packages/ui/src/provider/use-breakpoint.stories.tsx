import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { useBreakpointDown, useBreakpointUp } from './use-breakpoint';
import { Box } from '../components/layout/Box/Box';
import { Text } from '../components/typography/Text/Text';
import { BREAKPOINT_KEYS, type UiBreakpoint } from '../tokens/breakpoints';

/**
 * `useBreakpointDown` / `useBreakpointUp`, read live: resize the canvas (or
 * pick a viewport) and watch each answer turn at the theme's breakpoint. The
 * web asks `matchMedia`, native `useWindowDimensions`.
 */
const Row = ({ name }: { name: UiBreakpoint }) => {
  const down = useBreakpointDown(name);
  const up = useBreakpointUp(name);
  return (
    <Box direction="row" gap={2} bordered="bottom" py={0.5}>
      <Text weight="semibold" tabularNums>{name}</Text>
      <Text dataTestId={`down-${name}`}>{`down: ${down ? 'sim' : 'não'}`}</Text>
      <Text dataTestId={`up-${name}`}>{`up: ${up ? 'sim' : 'não'}`}</Text>
    </Box>
  );
};

const Readout = () => (
  <Box gap={1} dataTestId="breakpoints">
    {BREAKPOINT_KEYS.map((name) => (
      <Row key={name} name={name} />
    ))}
  </Box>
);

const meta: Meta<typeof Readout> = {
  title: 'Provider/useBreakpoint',
  component: Readout,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:useBreakpoint'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Live: Story = {};

/** At 320, the phone's narrowest rung: below sm, so `down: sim` from sm up. */
export const Phone: Story = {
  globals: { viewport: { value: 'xxs', isRotated: false } },
};
