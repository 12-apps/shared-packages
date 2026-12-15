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

/** A grid of two equal columns, rows at least 84px, packed at the top: long content never widens a column. */
export const Grid: Story = {
  render: () => (
    <Box columns={2} autoRows={{ min: 84, max: 'auto' }} rowGap={1} columnGap={2} width={560} dataTestId="grid">
      {['Primeiro item', 'Segundo item com um nome bem mais comprido que os outros', 'Terceiro', 'Quarto', 'Quinto'].map((label) => (
        <Box key={label} p={1.5} bg="paper" bordered radius="md" align="center" direction="row">
          <Text>{label}</Text>
        </Box>
      ))}
    </Box>
  ),
};

/** Tracks of their own: a fixed px column beside a share, and a row template. */
export const GridTracks: Story = {
  render: () => (
    <Box columns={[120, '1fr', '2fr']} rows={[48, { min: 'min-content', max: 96 }]} gap={1} width={560} dataTestId="tracks">
      {['120px', '1fr', '2fr', 'a', 'b', 'c'].map((label) => (
        <Box key={label} p={1} tint={{ color: 'primary', alpha: 0.12 }} radius="sm">
          <Text size="sm">{label}</Text>
        </Box>
      ))}
    </Box>
  ),
};

/** One board, offered three widths: the header wraps under 900, the subtitle leaves under 800, one column under 700. */
function Board({ width, selected }: { width: number; selected?: number }) {
  return (
    <Box container="board" width={width} bg="default" bordered radius="md" overflow="hidden" dataTestId={`board-${width}`}>
      <Box direction="row" align="center" gap={1.5} p={2} below={{ width: 900, container: 'board', wrap: true }} dataTestId={`header-${width}`}>
        <Text size={28} weight="black" lineHeight={1.2} noWrap>Resumo</Text>
        <Box shrink={1} minWidth={0} below={{ width: 800, container: 'board', hidden: true }} dataTestId={`sub-${width}`}>
          <Text truncate color="secondary">Quanto falta de cada item, somado de todos os pedidos abertos</Text>
        </Box>
        <Box grow={1} />
        <Box bordered borderWidth={3} borderColor="text" radius={12} px={1.5}>
          <Text size={20} weight="black">1/2</Text>
        </Box>
      </Box>
      <Box columns={2} autoRows={{ min: 'min-content', max: 104 }} gap={1.25} px={2} pb={2} below={{ width: 700, container: 'board', columns: 1 }}>
        {[0, 1, 2, 3].map((index) => (
          <Box key={index} direction="row" align="center" gap={2} p={1.5} bg="paper" bordered radius={14} cursor="pointer"
            outline={index === selected ? { width: 2 } : undefined} dataTestId={`card-${width}-${index}`}>
            <Text size={42} weight="black" lineHeight={1.05} tabularNums>{12 - index * 3}</Text>
            <Box gap={0.5} minWidth={0}>
              <Text size={18} weight="extrabold" lineHeight={1.15}>Item {index + 1}</Text>
              <Box bordered="left" borderWidth={4} borderColor="primary" tint={{ color: 'text', alpha: 0.08 }} px={1} radius={8}>
                <Text size={12.5} weight="bold">Pedido em espera</Text>
              </Box>
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** `container` and `below`: the space each board is GIVEN decides its layout, never the window. */
export const ContainerBelow: Story = {
  render: () => (
    <Box gap={3}>
      <Board width={960} selected={1} />
      <Board width={760} />
      <Board width={600} />
    </Box>
  ),
};

/** A ring outside the box that takes no room (`outline`), and one drawn only under the keyboard focus (`focusRing`). */
export const Rings: Story = {
  render: () => (
    <Box direction="row" gap={3} p={1}>
      <Box p={2} bg="paper" bordered radius="md" outline={{ width: 2 }} dataTestId="selected">
        <Text>Selecionado</Text>
      </Box>
      <Box p={2} bg="paper" bordered radius="md" outline={{ width: 2, color: 'text', offset: 3 }} dataTestId="offset">
        <Text>Com afastamento</Text>
      </Box>
      <Box tabIndex={0} p={2} bg="paper" bordered radius="md" cursor="pointer" focusRing={{ width: 3 }} dataTestId="focus">
        <Text>Foco pelo teclado</Text>
      </Box>
    </Box>
  ),
};

/** `borderWidth` from the hairline to 4px, all round or on one edge. */
export const BorderWidths: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      {([1, 2, 3, 4] as const).map((width) => (
        <Box key={width} gap={1}>
          <Box bordered borderWidth={width} borderColor="text" radius="sm" p={1} dataTestId={`all-${width}`}>
            <Text>{width}px</Text>
          </Box>
          <Box bordered="left" borderWidth={width} borderColor="primary" p={1} dataTestId={`left-${width}`}>
            <Text>{width}px</Text>
          </Box>
        </Box>
      ))}
    </Box>
  ),
};

/** `borderStyle="dashed"`: the faint dashed frame of a card that is only a placeholder on paper. */
export const DashedBorder: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      <Box bordered borderColor="divider" borderStyle="dashed" radius={6} p={2} dataTestId="dashed-divider">
        <Text>Dashed divider</Text>
      </Box>
      <Box bordered borderWidth={2} borderColor="text" borderStyle="dashed" radius="sm" p={2} dataTestId="dashed-text">
        <Text>Dashed, 2px, text</Text>
      </Box>
      <Box bordered="bottom" borderStyle="dashed" p={2} dataTestId="dashed-bottom">
        <Text>Dashed bottom edge</Text>
      </Box>
    </Box>
  ),
};

/** `opacity`, and `scale` about its `transformOrigin`: the layout keeps each box's own size. */
export const OpacityAndScale: Story = {
  render: () => (
    <Box direction="row" gap={2} align="start">
      {[1, 0.6, 0.3].map((opacity) => (
        <Box key={opacity} opacity={opacity} bg="paper" bordered radius="sm" p={2} dataTestId={`opacity-${opacity}`}>
          <Text>opacity {opacity}</Text>
        </Box>
      ))}
      <Box bordered borderStyle="dashed" width={160} height={96}>
        <Box scale={0.5} transformOrigin="top left" bg="paper" bordered borderColor="primary" width={160} height={96} p={1} dataTestId="scale-top-left">
          <Text>0.5, top left</Text>
        </Box>
      </Box>
      <Box bordered borderStyle="dashed" width={160} height={96}>
        <Box scale={0.5} bg="paper" bordered borderColor="primary" width={160} height={96} p={1} dataTestId="scale-center">
          <Text>0.5, centre</Text>
        </Box>
      </Box>
    </Box>
  ),
};

/** Clipping one axis (`overflowX`, `overflowY`) and the pointer (`cursor`). */
export const OverflowAndCursor: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      <Box width={160} height={60} overflowX="hidden" bordered p={1} cursor="default" dataTestId="clip-x">
        <Text noWrap>Uma linha mais larga que a caixa</Text>
      </Box>
      <Box width={160} height={60} overflowY="hidden" bordered p={1} cursor="pointer" dataTestId="clip-y">
        <Text>Um texto que quebra em várias linhas e passa da altura da caixa</Text>
      </Box>
    </Box>
  ),
};
