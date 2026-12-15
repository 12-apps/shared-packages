import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Box } from './Box';
import { Text } from '../../typography/Text/Text';

const meta: Meta<typeof Box> = {
  title: 'Layout/Box',
  component: Box,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The layout primitive both renderers share: spacing-scale props resolved to the same numbers on the web (into `sx`) and on React Native (into `style`).',
      },
    },
  },
  tags: ['autodocs', 'component:Box'],
  argTypes: {
    p: { control: { type: 'number', min: 0, max: 8, step: 0.5 }, description: 'Padding, in spacing units' },
    gap: { control: { type: 'number', min: 0, max: 8, step: 0.5 }, description: 'Gap between children, in spacing units' },
    direction: { control: { type: 'select' }, options: ['row', 'column', 'row-reverse', 'column-reverse'] },
    align: { control: { type: 'select' }, options: ['start', 'center', 'end', 'stretch', 'baseline'] },
    justify: { control: { type: 'select' }, options: ['start', 'center', 'end', 'between', 'around', 'evenly'] },
    bg: {
      control: { type: 'select' },
      options: ['default', 'paper', 'transparent', 'primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'],
    },
    radius: { control: { type: 'select' }, options: ['sm', 'md', 'lg', 'xl', 'full'] },
    bordered: { control: 'boolean' },
    grow: { control: { type: 'number', min: 0, max: 4 }, description: 'flexGrow; with shrink/basis, replaces flex' },
    shrink: { control: { type: 'number', min: 0, max: 4 }, description: 'flexShrink (1 when only grow or basis is set)' },
    minHeight: { control: { type: 'number', min: 0 }, description: 'px, a percentage, or auto' },
    scroll: { control: 'boolean', description: 'Scroll vertically when the content overflows' },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { p: 2, bg: 'paper', bordered: true, radius: 'md', dataTestId: 'box' },
  render: (args) => (
    <Box {...args}>
      <Text>Uma caixa com padding de duas unidades.</Text>
    </Box>
  ),
};

export const Row: Story = {
  args: { direction: 'row', gap: 2, align: 'center', p: 1, bg: 'paper', bordered: true, dataTestId: 'row' },
  render: (args) => (
    <Box {...args}>
      <Box p={1} bg="primary" radius="sm" dataTestId="cell-1">
        <Text color="primary">1</Text>
      </Box>
      <Box p={2} bg="secondary" radius="sm" dataTestId="cell-2">
        <Text color="primary">2</Text>
      </Box>
      <Box p={3} bg="info" radius="sm" dataTestId="cell-3">
        <Text color="primary">3</Text>
      </Box>
    </Box>
  ),
};

export const Surfaces: Story = {
  render: () => (
    <Box direction="row" gap={1} wrap>
      {(['default', 'paper', 'primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const).map(
        (bg) => (
          <Box key={bg} bg={bg} p={2} radius="lg" width={96} height={64} dataTestId={`surface-${bg}`} />
        ),
      )}
    </Box>
  ),
};

/** `bordered="top"`: the divider line between one row of a list and the next. */
export const TopBorder: Story = {
  render: () => (
    <Box bordered radius="lg" width={320} dataTestId="rows">
      {['First row', 'Second row', 'Third row'].map((row, index) => (
        <Box key={row} bordered={index === 0 ? undefined : 'top'} px={2} py={1.5} dataTestId={`row-${index}`}>
          <Text>{row}</Text>
        </Box>
      ))}
    </Box>
  ),
};

export const Radii: Story = {
  render: () => (
    <Box direction="row" gap={2} align="end">
      {(['sm', 'md', 'lg', 'xl', 'full'] as const).map((radius) => (
        <Box key={radius} bg="primary" radius={radius} width={56} height={56} dataTestId={`radius-${radius}`} />
      ))}
    </Box>
  ),
};

/**
 * A column that does not fit: the message takes the room and never shrinks
 * below its content; the band gives way first, down to its floor.
 */
export const FlexItems: Story = {
  render: () => (
    <Box direction="column" height={320} width={240} bordered dataTestId="column">
      <Box grow={1} shrink={0} basis="auto" p={2} bg="paper" dataTestId="message">
        <Box height={120} bg="primary" radius="md" />
      </Box>
      <Box grow={0} shrink={1} basis={250} minHeight={152} p={1} bg="default" dataTestId="band">
        <Text>Comanda</Text>
      </Box>
    </Box>
  ),
};

/** A bounded box that scrolls only because its content overflows it. */
export const Scroll: Story = {
  render: () => (
    <Box scroll height={160} width={240} p={1} gap={1} bordered dataTestId="scroll">
      {Array.from({ length: 8 }, (_, index) => (
        <Box key={index} p={1} bg="paper" radius="sm" bordered>
          <Text>{`Linha ${index + 1}`}</Text>
        </Box>
      ))}
    </Box>
  ),
};

/**
 * A bar placed over a clipped pane (FUT-6991): `position`, `inset`, a layer,
 * `overflow`, `maxWidth` and `aspectRatio`, with no `sx`.
 */
export const Placement: Story = {
  render: () => (
    <Box position="relative" overflow="hidden" maxWidth={320} aspectRatio={4 / 3} radius="lg" bg="neutral" dataTestId="pane">
      <Box position="absolute" top={0} left={0} right={0} zIndex={2} p={1} bg="paper" dataTestId="bar">
        <Text>Barra sobre a câmera</Text>
      </Box>
      <Box position="absolute" inset={0} align="center" justify="center" direction="column">
        <Box width={120} height={120} radius="lg" bordered borderColor="primary" />
      </Box>
    </Box>
  ),
};

/** One edge only, in a palette role: the line between a card's body and its footer. */
export const SingleEdge: Story = {
  render: () => (
    <Box width={280} gap={2}>
      {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
        <Box key={side} bordered={side} borderColor={side === 'left' ? 'primary' : 'divider'} p={1} dataTestId={`edge-${side}`}>
          <Text>{side}</Text>
        </Box>
      ))}
    </Box>
  ),
};
