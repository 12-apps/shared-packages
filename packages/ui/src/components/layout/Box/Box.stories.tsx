import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Box } from './Box';
import { QRCode } from '../../data-display/QRCode/QRCode';
import { Button } from '../../form/Button/Button';
import { Heading } from '../../typography/Heading/Heading';
import { Text } from '../../typography/Text/Text';
import { BoxLink } from '../BoxLink/BoxLink';
import { RowButton } from '../RowButton/RowButton';
import { Stack } from '../Stack/Stack';
import { AppFrame } from '../AppFrame/AppFrame';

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
      options: ['default', 'paper', 'transparent', 'white', 'always-light', 'soft-success', 'soft-warning', 'soft-danger', 'soft-info', 'primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'],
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

/** Corners a px number cannot say: a multiple of the theme radius, a percentage, and one that follows the type scale. */
export const Corners: Story = {
  render: () => (
    <Box direction="row" gap={2} align="end">
      {(['0.75x', '1.5x', '3x', '50%', 'rem(12)'] as const).map((radius) => (
        <Box key={radius} bg="primary" radius={radius} width={48} height={40} dataTestId={`corner-${radius}`} />
      ))}
    </Box>
  ),
};

/** A gap in design px that follow the type scale, beside the same 16 as spacing units: they differ once the root font size is not 16px. */
export const RemGap: Story = {
  render: () => (
    <Box gap={3}>
      {(['rem(16)', 2] as const).map((gap) => (
        <Box key={gap} direction="row" gap={gap} dataTestId={`gap-${gap}`}>
          <Box bg="primary" width={48} height={40} />
          <Box bg="primary" width={48} height={40} />
        </Box>
      ))}
    </Box>
  ),
};

/** `component`: the box as another element, with that element's own attributes. */
export const Elements: Story = {
  render: () => (
    <Box component="section" gap={1}>
      <Box component="h2" m={0}>
        <Text weight="bold">Resumo do pedido</Text>
      </Box>
      <Stack component="ul" m={0} p={0} gap={1}>
        <Box component="li" direction="row" bg="paper" bordered radius="1.5x" p={1}>
          <Text>Item</Text>
        </Box>
      </Stack>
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

/**
 * `minWidth="min-content"`: a wrapping label that may shrink stops at its
 * longest word. In the first narrow row the word runs under its sibling; in
 * the second the word is whole and the sibling gives way (FUT-7256). Web only:
 * native draws the box as with no `minWidth`.
 */
export const MinContentFloor: Story = {
  render: () => (
    <Stack gap={2}>
      {([0, 'min-content'] as const).map((floor) => (
        <Box key={floor} direction="row" gap={1} width={240} p={1} bordered overflowX="hidden" dataTestId={`row-${floor}`}>
          <Box shrink={1} minWidth={floor} maxWidth="100%" dataTestId={`label-${floor}`}>
            <Text>Varanda extraordinariamente grande</Text>
          </Box>
          <Box shrink={1} width={200} height={72} bg="primary" radius="md" dataTestId={`sibling-${floor}`} />
        </Box>
      ))}
    </Stack>
  ),
};

const NAMES = ['Suco de laranja com gengibre', 'Bolo de chocolate extraordinariamente recheado', 'Supercalifragilisticoexpialidosamente'];

/**
 * `basis="min-content"` with `wrapAnywhere="break-word"`: the name folds beside
 * its amount, the amount goes below only when the longest word does not fit
 * beside it, and a word is cut only when it is wider than the whole line. On
 * native the name starts at 0, so the amount stays beside it.
 */
export const NameBesideAmount: Story = {
  render: () => (
    <Stack gap={2}>
      {[160, 232, 358].map((width) => (
        <Box key={width} width={width} maxWidth="100%" p={1} gap={1} bordered dataTestId={`sheet-${width}`}>
          {NAMES.map((name) => (
            <Box key={name} direction="row" wrap columnGap={1}>
              <Box grow={1} shrink={1} basis="min-content" minWidth={0} dataTestId="name">
                <Text wrapAnywhere="break-word">{name}</Text>
              </Box>
              <Box ml="auto" dataTestId="amount"><Text noWrap weight="semibold">R$ 128,90</Text></Box>
            </Box>
          ))}
        </Box>
      ))}
    </Stack>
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

/**
 * As many columns as fit (FUT-7261), in the story's width and in 300px, where
 * `atLeast: 2` keeps two; then a px minimum with no `atLeast`, one column at 300px.
 */
export const GridFill: Story = {
  render: () => (
    <Box gap={3}>
      {(['100%', 300] as const).map((width) => (
        <Box key={width} columns={{ min: '11em', atLeast: 2 }} gap={1} width={width} maxWidth="100%" dataTestId={`fill-${width}`}>
          {['Mesa 1', 'Mesa 2, com um nome bem mais comprido', 'Mesa 3', 'Mesa 4', 'Mesa 5'].map((label) => (
            <Box key={label} p={1} bg="paper" bordered radius="md">
              <Text size="sm">{label}</Text>
            </Box>
          ))}
        </Box>
      ))}
      <Box columns={{ min: 160 }} gap={1} width={300} maxWidth="100%" dataTestId="fill-px">
        {['Balcão', 'Varanda'].map((label) => (
          <Box key={label} p={1} bg="paper" bordered radius="md">
            <Text size="sm">{label}</Text>
          </Box>
        ))}
      </Box>
    </Box>
  ),
};

/** `atMost: 3`: three to a row in the story's width, however wide, and fewer in 180px, where the labels no longer fit. */
export const GridFillAtMost: Story = {
  render: () => (
    <Box gap={3}>
      {(['100%', 180] as const).map((width) => (
        <Box key={width} columns={{ min: '4.25em + 11px', atMost: 3 }} gap={1} width={width} maxWidth="100%" dataTestId={`fill-most-${width}`}>
          {['Editar', 'Mover', 'Juntar', 'Imprimir', 'Fechar'].map((label) => (
            <Box key={label} p={0.5} bg="paper" bordered radius="md">
              <Text size="sm">{label}</Text>
            </Box>
          ))}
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

/** `bg="inverse"`: a band in the body ink, with `Text ink="inverse"` on it in the page's own surface colour. */
export const InverseBand: Story = {
  render: () => (
    <Box direction="row" align="center" gap={2} px={2} py={1.5} bg="inverse" radius="md" dataTestId="inverse-band">
      <Text size={20} weight="black" ink="inverse">Agora</Text>
      <Text ink="inverse" color="secondary">3 itens na fila</Text>
    </Box>
  ),
};

/** `borderWidth` 5, 6 and 8, and a side stripe in a palette colour's `light` or `dark` step (`borderStep`). */
export const WideAndSideBorders: Story = {
  render: () => (
    <Box gap={2}>
      <Box direction="row" gap={2}>
        {([5, 6, 8] as const).map((width) => (
          <Box key={width} bordered borderWidth={width} borderColor="text" radius="sm" p={1} dataTestId={`wide-${width}`}>
            <Text>{width}px</Text>
          </Box>
        ))}
      </Box>
      <Box direction="row" gap={2}>
        {(['main', 'light', 'dark'] as const).map((step) => (
          <Box key={step} gap={1}>
            <Box bordered="left" borderWidth={8} borderColor="danger" borderStep={step} bg="paper" p={1.5} dataTestId={`danger-${step}`}>
              <Text>danger · {step}</Text>
            </Box>
            <Box bordered="left" borderWidth={6} borderColor="info" borderStep={step} bg="paper" p={1.5} dataTestId={`info-${step}`}>
              <Text>info · {step}</Text>
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  ),
};

/** `borderColor="transparent"`: an unselected row keeps its 5px border, so selecting it moves nothing. */
export const TransparentBorder: Story = {
  render: () => (
    <Box gap={1} width={320}>
      {[0, 1, 2].map((index) => (
        <Box key={index} bordered borderWidth={5} borderColor={index === 1 ? 'primary' : 'transparent'} bg="paper" radius="md" p={1.5}
          dataTestId={`queue-row-${index}`}>
          <Text weight="bold">Item {index + 1}</Text>
        </Box>
      ))}
    </Box>
  ),
};

/** `alignSelf` across a row, and `mt="auto"` / `ml="auto"` pushing a box to the far end of its parent. */
export const AlignSelfAndAutoMargins: Story = {
  render: () => (
    <Box direction="row" gap={2} height={200}>
      <Box direction="row" gap={1} align="stretch" width={320} bordered borderStyle="dashed" p={1}>
        {(['start', 'center', 'end', 'stretch'] as const).map((align) => (
          <Box key={align} alignSelf={align} bg="paper" bordered p={1} dataTestId={`self-${align}`}>
            <Text>{align}</Text>
          </Box>
        ))}
      </Box>
      <Box direction="column" width={200} bordered borderStyle="dashed" p={1}>
        <Text>Topo</Text>
        <Box mt="auto" bg="paper" bordered p={1} dataTestId="mt-auto">
          <Text>mt auto</Text>
        </Box>
      </Box>
      <Box direction="row" align="start" width={240} bordered borderStyle="dashed" p={1}>
        <Text>Início</Text>
        <Box ml="auto" bg="paper" bordered p={1} dataTestId="ml-auto">
          <Text>ml auto</Text>
        </Box>
      </Box>
    </Box>
  ),
};

/** `below.rows`: two panes side by side, stacked under 600px of their container with the first pane taller. */
function Panes({ width }: { width: number }) {
  return (
    <Box container="screen" width={width} height={360} bordered radius="md" overflow="hidden" dataTestId={`panes-${width}`}>
      <Box columns={[{ min: 0, max: '1.6fr' }, { min: 0, max: '1fr' }]} rows={[{ min: 0, max: '1fr' }]} gap={1} p={1} height={360}
        below={{ width: 600, container: 'screen', columns: 1, rows: [{ min: 0, max: '1.55fr' }, { min: 0, max: '1fr' }] }}>
        <Box bg="paper" bordered radius="sm" p={1.5}><Text weight="bold">Fila</Text></Box>
        <Box bg="paper" bordered radius="sm" p={1.5}><Text weight="bold">Agora</Text></Box>
      </Box>
    </Box>
  );
}

export const BelowRows: Story = {
  render: () => (
    <Box gap={3}>
      <Panes width={720} />
      <Panes width={420} />
    </Box>
  ),
};

/** `grayscale`: a screen whose live data has stopped, drawn in greys at full strength (web; native draws it unchanged). */
export const Grayscale: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      {[false, true].map((grayscale) => (
        <Box key={String(grayscale)} grayscale={grayscale} bg="paper" bordered radius="md" p={2} gap={1} width={240} dataTestId={`grayscale-${grayscale}`}>
          <Box bordered="left" borderWidth={6} borderColor="danger" pl={1}><Text weight="bold">Atrasado</Text></Box>
          <Box bordered="left" borderWidth={6} borderColor="success" pl={1}><Text weight="bold">Pronto</Text></Box>
          <Box bg="inverse" radius="full" px={1.5} alignSelf="start"><Text ink="inverse" weight="bold">{grayscale ? 'Offline' : 'Ao vivo'}</Text></Box>
        </Box>
      ))}
    </Box>
  ),
};

function FadedDemo() {
  const [locked, setLocked] = React.useState(true);
  return (
    <Box gap={2} width={260} align="start">
      <Box grayscale={locked ? 'faded' : undefined} inert={locked} transition="filter" bg="primary" radius="md" p={2} dataTestId="faded">
        <Text color="primary" ink="onFill" weight="bold">Sobremesas</Text>
      </Box>
      <Button onClick={() => setLocked(!locked)}>{locked ? 'Liberar' : 'Bloquear'}</Button>
    </Box>
  );
}

/** `grayscale="faded"` with `transition="filter"`: a part out of reach until an earlier one is done. */
export const GrayscaleFaded: Story = { render: () => <FadedDemo /> };

function HiddenDemo(): React.JSX.Element {
  const [away, setAway] = React.useState(true);
  return (
    <Box gap={2} p={2} align="start">
      <Box hidden={away} bg="paper" bordered radius="md" p={2} dataTestId="hidden">
        <Text>Convite por link</Text>
      </Box>
      <Button onClick={() => setAway(!away)}>{away ? 'Mostrar' : 'Esconder'}</Button>
    </Box>
  );
}

/** `hidden`: not drawn and out of reach, and still mounted, so what it holds keeps its state. */
export const Hidden: Story = { render: () => <HiddenDemo /> };

/** `shadow`: every step, and a box with none. */
export const Shadows: Story = {
  render: () => (
    <Box direction="row" wrap gap={3} p={2}>
      {([undefined, 'xs', 'sm', 'md-tight', 'md-faint', 'md-soft', 'md', 'md-strong', 'md-left', 'md-right', 'lg'] as const).map((shadow) => (
        <Box key={shadow ?? 'none'} shadow={shadow} bg="paper" radius="md" p={2} width={120} dataTestId={`shadow-${shadow ?? 'none'}`}>
          <Text>{shadow ?? 'none'}</Text>
        </Box>
      ))}
      <Box shadow="lg" shadowColor="text" bg="paper" radius="md" p={2} width={120} dataTestId="shadow-in-ink">
        <Text>lg, in the body ink</Text>
      </Box>
    </Box>
  ),
};

/** `bgFade`: the words at the foot of a picture, on a ground that fades in; beside it the same ground solid, as native draws both. */
export const FadingGround: Story = {
  render: () => (
    <Box direction="row" wrap gap={2}>
      {([[true, false], [false, false], [true, true]] as const).map(([bgFade, bordered]) => (
        <Box key={`${bgFade}-${bordered}`} position="relative" bg="primary" radius="md" overflow="hidden" width={220} height={220}>
          <Box position="absolute" bottom={0} left={0} right={0} bg="paper" bgFade={bgFade} bordered={bordered} gap={0.5} px={2} pt={5} pb={2} dataTestId={`fade-${bgFade}${bordered ? '-bordered' : ''}`}>
            <Text weight="bold">Bolo de cenoura</Text>
            <Text>Com cobertura de chocolate</Text>
          </Box>
        </Box>
      ))}
    </Box>
  ),
};

/** `cursor="zoom-in"`: a picture a click enlarges. */
export const ZoomInCursor: Story = {
  render: () => (
    <Box cursor="zoom-in" bg="sunken" bordered radius="md" p={3} width={200} dataTestId="zoom-in"><Text>Passe o ponteiro</Text></Box>
  ),
};

/** `cursor="help"`: words a bubble explains. */
export const HelpCursor: Story = {
  render: () => (
    <Box cursor="help" bg="sunken" bordered radius="md" p={3} width={200} dataTestId="help"><Text>Passe o ponteiro</Text></Box>
  ),
};

/** `cursor="not-allowed"`: a choice that is drawn, says why it is taken, and cannot be chosen. */
export const NotAllowedCursor: Story = {
  render: () => (
    <Box gap={1} width={240} maxWidth="100%">
      <RowButton onClick={() => undefined} bordered radius="md" p={2}><Text>Turma da manhã</Text></RowButton>
      <RowButton onClick={() => undefined} disabled cursor="not-allowed" opacity={0.6} bordered radius="md" p={2} gap={1} dataTestId="not-allowed">
        <Text>Turma da tarde</Text>
        <Text variant="caption">Sem vagas</Text>
      </RowButton>
    </Box>
  ),
};

/** `bg="selected"` and `bg="hover"`: the theme's own `action.selected` and `action.hover` grounds; `role="status"` on an offline band. */
export const ActionGrounds: Story = {
  render: () => (
    <Box gap={1} width={320}>
      <Box bg="selected" radius="md" p={1.5} dataTestId="ground-selected"><Text>Selecionado</Text></Box>
      <Box bg="hover" radius="md" p={1.5} dataTestId="ground-hover"><Text>Sob o ponteiro</Text></Box>
      <Box role="status" bg="inverse" radius="md" p={1.5} dataTestId="status-band">
        <Text ink="inverseDefault" weight="semibold">Sem conexão: mostrando os últimos dados</Text>
      </Box>
    </Box>
  ),
};

/** `bg="divider"`: the theme's divider colour as a ground, so the gaps of a grid or a wrapping row read as lines. */
export const DividerGround: Story = {
  render: () => (
    <Box columns={3} gap={0.125} bg="divider" width={320} dataTestId="ground-divider">
      {['Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis'].map((label) => (
        <Box key={label} bg="paper" p={1.5}>
          <Text>{label}</Text>
        </Box>
      ))}
    </Box>
  ),
};

/** A padding spelled `rem(N)` follows the type scale, as `radius` does; a number stays spacing units. */
export const RemPadding: Story = {
  render: () => (
    <Box gap={1} width={320}>
      <Box bg="paper" bordered p="rem(12)" dataTestId="padding-rem">
        <Text>12 px de desenho em rem</Text>
      </Box>
      <Box bg="paper" bordered pt="rem(68)" px={2} pb="rem(8)" dataTestId="padding-rem-top">
        <Text>68 px no topo</Text>
      </Box>
    </Box>
  ),
};

/** `takesNoRoom`: a sticky bar that lies over the content, which starts where the bar does and scrolls under it. */
export const PinnedTakesNoRoom: Story = {
  render: () => (
    <Box scroll height={180} width={320} bordered dataTestId="pinned-scroller">
      <Box position="sticky" top={0} zIndex={1} height={44} takesNoRoom justify="center" px={1.5} bg="paper" bordered="bottom" dataTestId="pinned-bar">
        <Text weight="bold">Sobre o conteúdo</Text>
      </Box>
      {Array.from({ length: 8 }, (_, index) => (
        <Box key={index} p={1.5} bg={index % 2 === 0 ? 'hover' : 'selected'}>
          <Text>{`Linha ${index + 1}`}</Text>
        </Box>
      ))}
    </Box>
  ),
};

/**
 * `bleed="end"`: a band that runs to `AppFrame.Main`'s very edge, under the 40px
 * the host keeps for a tab floating there, with its content padded back clear of it.
 */
export const EndBleed: Story = {
  render: () => (
    <Box width={360} height={200} direction="column" bordered dataTestId="end-bleed-frame">
      <AppFrame.Main endRoom={40} dataTestId="end-bleed-main">
        <Text>Conteúdo da página</Text>
        <Box bleed="end" mt={1} py={1.5} bg="sunken" dataTestId="end-bleed-band">
          <Text>Faixa até a borda</Text>
        </Box>
      </AppFrame.Main>
    </Box>
  ),
};

function KeptEndLog() {
  const [lines, setLines] = React.useState(8);
  return (
    <Box gap={1} width={300}>
      <Box scroll="end" height={160} p={1} gap={1} bordered dataTestId="log">
        {Array.from({ length: lines }, (_, index) => (
          <Box key={index} p={1} bg="paper" radius="sm" bordered>
            <Text>{`Linha ${index + 1}`}</Text>
          </Box>
        ))}
      </Box>
      <Box direction="row" gap={1}>
        <Button onClick={() => setLines((count) => count + 1)} dataTestId="log-add">
          Nova linha
        </Button>
        <Button variant="outline" onClick={() => setLines((count) => Math.max(1, count - 4))} dataTestId="log-clear">
          Apagar quatro
        </Button>
      </Box>
    </Box>
  );
}

/** `scroll="end"`: the scroller stays at its end while the content grows and after it shrinks (FUT-7072). */
export const KeptEnd: Story = {
  render: () => <KeptEndLog />,
};

/**
 * `bg="inverse"` is the theme's ink as written, which may be translucent: a band on the page.
 * `bg="inverse-opaque"` is that ink flattened on the paper, for a layer floating over content (FUT-7072).
 */
export const OpaqueInverseGround: Story = {
  render: () => (
    <Box position="relative" width={320} gap={1} p={1} bg="paper">
      <Box bg="inverse" radius="md" p={1.5} dataTestId="ground-inverse">
        <Text ink="inverse">inverse: a band on the page</Text>
      </Box>
      <Text>Texto da página por baixo da camada flutuante.</Text>
      <Text>Segunda linha do conteúdo coberto.</Text>
      <Box position="absolute" left={8} right={8} bottom={8} zIndex={2} bg="inverse-opaque" radius="md" p={1.5} dataTestId="ground-inverse-opaque">
        <Text ink="inverse">inverse-opaque: nada aparece por trás</Text>
      </Box>
    </Box>
  ),
};

/**
 * `androidElevation` adds Android's `elevation` to a layered box that asks for it (FUT-7072).
 * Only an Android device draws it; the web and iOS show the `zIndex` order alone.
 */
export const AndroidElevation: Story = {
  render: () => (
    <Box position="relative" width={320} height={120} bg="default" bordered dataTestId="elevation-pane">
      <Box position="absolute" left={8} right={8} bottom={8} zIndex={40} androidElevation={40} bg="inverse-opaque" radius="md" p={1.5} dataTestId="elevation-toast">
        <Text ink="inverse">Entrega confirmada</Text>
      </Box>
    </Box>
  ),
};

/**
 * `pressLayer` marks an empty box that widens a control's press room (FUT-9595): a device keeps it a
 * view of its own, so a press beside the words lands on the link. The web draws it as any empty box.
 */
export const PressLayer: Story = {
  render: () => (
    <Box p={3} dataTestId="press-layer-pane">
      <BoxLink href="#plans" position="relative" underline="none" dataTestId="press-layer-link">
        <Text as="span" color="primary" underline>Ver todos os planos</Text>
        <Box pressLayer position="absolute" top="px(-8)" bottom="px(-8)" left={0} right={0} dataTestId="press-layer" />
      </BoxLink>
    </Box>
  ),
};

/**
 * A rounded scroller whose rows paint their own ground, plain and `scroll="end"` (FUT-8111):
 * the rows stop at the corner and leave the border round, on the web and on native alike.
 */
export const RoundedScroller: Story = {
  render: () => (
    <Box direction="row" gap={2} p={1} bg="default">
      {([true, 'end'] as const).map((scroll) => (
        <Box key={String(scroll)} scroll={scroll} height={160} width={150} radius={24} bordered bg="paper" dataTestId={scroll === 'end' ? 'rounded-end' : 'rounded'}>
          {Array.from({ length: 8 }, (_, index) => (
            <Box key={index} p={1} bg="inverse-opaque" bordered="bottom">
              <Text ink="inverse">{`Linha ${index + 1}`}</Text>
            </Box>
          ))}
        </Box>
      ))}
    </Box>
  ),
};

/**
 * A rounded scroller padded by `style` (FUT-8111): the padding goes with the content and the scroller
 * clips at its border, so the first letter is whole on both renderers.
 */
export const PaddedRoundedScroller: Story = {
  render: () => (
    <Box direction="row" wrap gap={1} p={1} bg="default">
      {[{ paddingInline: 16 }, { paddingInline: 8 }, { padding: 4 }, { padding: 8 }].map((style, index) => (
        <Box key={index} scroll direction="column" height={80} width={150} radius={24} bordered bg="paper" style={style} dataTestId={`padded-${index}`}>
          <Text>Hello</Text>
          <Text>{JSON.stringify(style)}</Text>
        </Box>
      ))}
    </Box>
  ),
};

/**
 * A scroller with `p`, its sides set again by `style` (FUT-8210): the `style` wins on the sides it
 * covers. `paddingHorizontal` is a native name, not a CSS one, so on the web the first box keeps `p`.
 */
export const StylePaddingOverProps: Story = {
  render: () => (
    <Box direction="row" wrap gap={1} p={1} bg="default">
      {[{ paddingHorizontal: 24 }, { paddingBlock: 24 }, { padding: 24, paddingLeft: 4 }, { paddingInlineStart: 32 }].map((style, index) => (
        <Box key={index} scroll direction="column" p={1} height={96} width={240} radius={24} bordered bg="paper" style={style} dataTestId={`over-${index}`}>
          <Text>Hello</Text>
          <Text>{Object.keys(style).join(' + ')}</Text>
        </Box>
      ))}
    </Box>
  ),
};

/**
 * A list pane beside a long page (FUT-8178): `position="sticky"` keeps it in view and
 * `maxHeight={{ viewportMinus }}` keeps its last row above the bottom edge. On native it is drawn in place.
 */
export const StickyListPane: Story = {
  render: () => (
    <Box direction="row" align="start" gap={2} p={2} bg="default" height={1600}>
      <Box position="sticky" top={16} scroll maxHeight={{ viewportMinus: 32 }} width={200} bordered radius="md" bg="paper">
        {Array.from({ length: 30 }, (_, index) => (
          <Box key={index} p={1} bordered="bottom"><Text>{`Row ${index + 1}`}</Text></Box>
        ))}
      </Box>
      <Text>The page scrolls; the list stays.</Text>
    </Box>
  ),
};

/**
 * `bg="white"` stays white by night, for the tile behind a code a phone scans. A card tinted with its
 * reading's colour takes that colour's border at an alpha (`borderAlpha`); `text-secondary` is the
 * secondary ink, for a state with no clock (FUT-9133).
 */
export const WhiteGroundAndAlphaBorders: Story = {
  render: () => (
    <Box gap={2} p={2} bg="paper" width={320} dataTestId="grounds">
      <Box bg="white" p={2} radius="lg" alignSelf="start" dataTestId="white-tile">
        <QRCode value="https://example.com/mesa/12" size={160} title="QR code da mesa 12" />
      </Box>
      {(['info', 'warning'] as const).map((color) => (
        <Box key={color} tint={{ color, alpha: 0.08 }} bordered borderColor={color} borderAlpha={0.25} radius="md" p={1.5} dataTestId={`card-${color}`}>
          <Text color="secondary" ink="onTint">{`${color}: fundo a 8%, borda a 25%`}</Text>
        </Box>
      ))}
      <Box tint={{ color: 'text-secondary', alpha: 0.08 }} bordered borderColor="text-secondary" borderAlpha={0.25} radius="md" p={1.5} dataTestId="card-text-secondary">
        <Text color="secondary" ink="onTint">text-secondary: fundo a 8%, borda a 25%</Text>
      </Box>
      <Box bordered borderColor="info" borderStep="light" borderAlpha={0.3} radius="md" p={1.5} dataTestId="card-info-light">
        <Text>info light a 30%</Text>
      </Box>
      <Box bordered borderColor="text-secondary" radius="md" p={1.5} dataTestId="card-secondary-border">
        <Text>Borda na tinta secundária, sem alpha</Text>
      </Box>
    </Box>
  ),
};

const SOFT_GROUNDS = [
  { signal: 'success', label: 'Mesa livre', ink: true },
  // `onTint` measures 3.47:1 on this ground by day: the body ink alone, or the host's own scoped ink.
  { signal: 'warning', label: 'Conta pedida', ink: false },
  { signal: 'danger', label: 'Pagamento recusado', ink: true },
  { signal: 'info', label: 'Reservada às 20h', ink: true },
] as const;

/**
 * `bg="soft-<signal>"`: the host's soft ground for a signal (`softSignal`, the paper blended 8%
 * toward the signal unless the host states one) (FUT-9157). Text on it is `Text color="<signal>"
 * ink="onTint"` or `color="neutral"`.
 *
 * Measured in the default theme, light / dark (4.5:1 is the floor for text):
 * - neutral: success 14.80 / 16.67, warning 14.80 / 16.41, danger 14.50 / 17.50, info 14.83 / 16.67
 * - `onTint`: success 7.12 / 8.29, danger 4.96 / 5.87, info 6.68 / 8.32; warning 3.47 / 9.48, so not shown
 * - not shown, the signal's `main` ink: success 4.62 / 7.05, warning 2.85 / 8.44, danger 4.40 / 4.75, info 3.49 / 7.24
 * - not shown, `color="secondary"`: success 5.57 / 8.73, warning 5.59 / 8.66, danger 5.56 / 9.00, info 5.58 / 8.73
 * - not shown, `ink="onWash"`: success 5.26 / 9.35, warning 5.56 / 9.08, danger 5.04 / 9.60, info 5.13 / 9.32
 * - the `success` and `primary` colours an outline `Button` takes, on `soft-success`: success `main`
 *   4.62 / 7.05 (label, and over the 3:1 an edge needs), primary `main` 4.03 / 5.59 (under 4.5:1 for
 *   a label by day, over 3:1 for the edge): a host that puts such a button here states its ink.
 */
export const SoftGrounds: Story = {
  render: () => (
    <Box gap={1.5} p={2} bg="paper" width={320} dataTestId="soft-grounds">
      {SOFT_GROUNDS.map(({ signal, label, ink }) => (
        <Box key={signal} bg={`soft-${signal}`} radius="md" p={1.5} gap={0.5} dataTestId={`soft-${signal}`}>
          {ink ? <Text color={signal} ink="onTint" weight="semibold">{label}</Text> : null}
          <Text color="neutral">{ink ? `soft-${signal}: tinta onTint e neutra` : `${label} (soft-${signal}: só a tinta neutra)`}</Text>
        </Box>
      ))}
    </Box>
  ),
};

/**
 * `borderColor="on-sunken"` is the edge of a raised card on the sunken ground (the host's
 * `uiSurfaces.borderOnSunken`, the divider when it states none, and on native); `text-disabled` is
 * the disabled ink, for a card that is switched off (FUT-9157).
 *
 * Measured in the default theme, light / dark: the `on-sunken` edge against `sunken` 1.32 / 1.38,
 * a decorative edge for which 3:1 is not claimed; the `text-disabled` edge against the page
 * 2.68 / 5.36, an inactive component's edge, which WCAG 1.4.11 exempts from 3:1.
 */
export const EdgeRoles: Story = {
  render: () => (
    <Box bg="sunken" p={2} gap={1.5} width={320} dataTestId="edge-roles">
      <Box bg="raised" bordered borderColor="on-sunken" radius="md" p={1.5} dataTestId="edge-on-sunken">
        <Text>Cartão elevado, borda on-sunken</Text>
      </Box>
      <Box bordered borderStyle="dashed" borderColor="text-disabled" radius="md" p={1.5} dataTestId="edge-text-disabled">
        <Text>Mesa desligada, borda text-disabled</Text>
      </Box>
      <Box bordered borderColor="text-disabled" borderAlpha={0.5} radius="md" p={1.5} dataTestId="edge-text-disabled-half">
        <Text>text-disabled a 50%</Text>
      </Box>
    </Box>
  ),
};

function TransitionDemo() {
  const [on, setOn] = React.useState(false);
  return (
    <Box gap={1.5} width={320}>
      <Box transition="colors" bg={on ? 'soft-success' : 'paper'} bordered borderColor={on ? 'success' : 'divider'} radius="md" p={1.5} dataTestId="transition-colors">
        <Text>{on ? 'colors: livre' : 'colors: em repouso'}</Text>
      </Box>
      <Box transition="spacing" bg="paper" bordered radius="md" py={1.5} pr={1.5} pl={on ? 4 : 1.5} dataTestId="transition-spacing">
        <Text>{on ? 'spacing: recuado' : 'spacing: em repouso'}</Text>
      </Box>
      <Box direction="row">
        <Button variant="outline" onClick={() => setOn((value) => !value)} dataTestId="transition-toggle">
          Alternar
        </Button>
      </Box>
    </Box>
  );
}

/**
 * `transition`: one named 200ms change. `colors` eases the border and the ground, `spacing` the
 * padding; none for a person who asked for less motion, and native draws the end state at once (FUT-9157).
 */
export const Transition: Story = { render: () => <TransitionDemo /> };

/** `flow`: in the line of text, on a line of its own, and no box at all. */
export const Flow: Story = {
  render: () => (
    <Box gap={2} width={320}>
      <Box dataTestId="sentence">
        <Text as="span">The total is </Text>
        <Box component="span" flow="inline" direction="row" gap={0.5} align="center" px={1} bg="paper" bordered radius="sm" dataTestId="flow-inline">
          <Text as="span" weight="bold">42</Text>
          <Text as="span">items</Text>
        </Box>
        <Text as="span"> today.</Text>
        <Box component="span" flow="block" pt={1} dataTestId="flow-block">
          <Text as="span">A span on a line of its own.</Text>
        </Box>
      </Box>
      <Box direction="row" gap={1} dataTestId="flow-parent">
        <Box bg="primary" radius="sm" width={40} height={40} />
        <Box flow="none">
          <Box bg="secondary" radius="sm" width={40} height={40} />
          <Box bg="info" radius="sm" width={40} height={40} />
        </Box>
      </Box>
    </Box>
  ),
};

/** `plain`: a list with the browser's look, and the same one without it. */
export const PlainLists: Story = {
  render: () => (
    <Box direction="row" gap={4} align="start" wrap>
      {[false, true].map((plain) => (
        <Box key={String(plain)} width={200} dataTestId={plain ? 'lists-plain' : 'lists-default'}>
          {(['ul', 'ol'] as const).map((list) => (
            <Box key={list} component={list} plain={plain}>
              <Box component="li"><Text>First</Text></Box>
              <Box component="li"><Text>Second</Text></Box>
            </Box>
          ))}
          <Box component="dl" plain={plain}>
            <Box component="dt"><Text weight="bold">Term</Text></Box>
            <Box component="dd" m={0}><Text>Meaning</Text></Box>
          </Box>
          <Box component="fieldset" plain={plain} minWidth={0}>
            <Text>Fields</Text>
          </Box>
        </Box>
      ))}
    </Box>
  ),
};

/** `px(N)` sizes: the first mark keeps its 24 px at any text size, the second is a design length and grows with the text. */
export const PxSizes: Story = {
  render: () => (
    <Box gap={1.5} maxWidth={320}>
      <Box direction="row" align="center" gap={1}>
        <Box width="px(24)" height="px(24)" shrink={0} radius="full" bg="success" dataTestId="px-size" />
        <Text>Etapa enviada</Text>
      </Box>
      <Box direction="row" align="center" gap={1}>
        <Box width={24} height={24} shrink={0} radius="full" bg="success" dataTestId="design-size" />
        <Text>Etapa conferida</Text>
      </Box>
    </Box>
  ),
};

/** `text`: the look of the words inside, said once. A `Text` that states its own keeps it, and the nearer box wins. */
export const WordsInside: Story = {
  render: () => (
    <Box direction="row" gap={2} wrap align="start">
      <Box text={{ align: 'center', color: 'secondary' }} bordered radius="md" p={2} gap={1} width={240} dataTestId="words-secondary">
        <Heading level="h4">Pedido enviado</Heading>
        <Text>Acompanhe a entrega por aqui.</Text>
        <Text color="success">Pago</Text>
        <Box text={{ align: 'end' }}><Text>Chega hoje</Text></Box>
        <Button>Ver o pedido</Button>
      </Box>
      <Box bg="soft-success" text={{ color: 'success', ink: 'onTint' }} radius="md" p={2} gap={1} width={240} dataTestId="words-soft">
        <Text weight="bold">Mesa livre</Text>
        <Text size="sm">Pronta para o próximo cliente.</Text>
      </Box>
      <Box bg="primary" text={{ color: 'primary', ink: 'onFill', noWrap: true }} radius="md" p={2} gap={1} dataTestId="words-fill">
        <Text>Uma linha só, sem quebrar</Text>
      </Box>
    </Box>
  ),
};

/** `text.wrapAnywhere`: an address too wide for the box breaks, and a `Text` that says no stays whole. */
export const WordsBreakAnywhere: Story = {
  render: () => (
    <Box text={{ wrapAnywhere: true }} bordered radius="md" p={2} gap={1} width={240} dataTestId="words-break">
      <Text>loja-com-um-endereco-bem-comprido.example.com</Text>
      <Text wrapAnywhere={false}>endereco-inteiro.example</Text>
    </Box>
  ),
};

const REVEALED = Array.from({ length: 12 }, (_, i) => i);

/** Where `revealKey` brings the row: by only what it needs, clear of the bar at the foot, or with its top at the top edge. */
function RevealedRow({ align }: { align: 'nearest' | 'start' }): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  return (
    <Box gap={1} width={240}>
      <Button size="sm" onClick={() => setCount(count + 1)} dataTestId={`reveal-${align}`}>{align}</Button>
      <Box scroll height={240} bordered dataTestId={`reveal-${align}-scroller`}>
        {REVEALED.map((i) =>
          i === 7 ? (
            <Box key={i} revealKey={count > 0 ? { key: count, align } : undefined} scrollMarginTop={1} scrollMarginBottom={7} bg="selected" p={2} dataTestId={`reveal-${align}-row`}>
              <Text>Linha revelada</Text>
            </Box>
          ) : (
            <Box key={i} p={2}><Text>{`Linha ${i + 1}`}</Text></Box>
          ),
        )}
      </Box>
    </Box>
  );
}

export const RevealAlign: Story = {
  render: () => (
    <Box direction="row" gap={2} wrap>
      <RevealedRow align="nearest" />
      <RevealedRow align="start" />
    </Box>
  ),
};
