import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Box } from './Box';
import { Button } from '../../form/Button/Button';
import { Text } from '../../typography/Text/Text';

/** What a `Box` does as its container grows, and under a bar that sticks (FUT-8509). */
const meta: Meta<typeof Box> = {
  title: 'Layout/Box/Steps and sticky bars',
  component: Box,
  parameters: { layout: 'padded' },
};

export default meta;
type Story = StoryObj<typeof Box>;

const STEPS = [
  { container: 'pane', from: 'px(560)', columns: 3 },
  { container: 'pane', from: 'px(960)', width: 'px(1440)', columns: 4 },
  { container: 'pane', from: 'px(1440)', columns: 6 },
] as const;

/** `from`: one column, three from 560, four from 960 and six from 1440, by the pane's width and never the window's. */
export const ColumnsGoingUp: Story = {
  render: () => (
    <Box container="pane" dataTestId="pane">
      <Box columns={1} gap={1} below={[...STEPS]} dataTestId="steps">
        {Array.from({ length: 12 }, (_, index) => (
          <Box key={index} bg="paper" bordered radius="md" p={1.5}><Text>{`Mesa ${index + 1}`}</Text></Box>
        ))}
      </Box>
    </Box>
  ),
};

/** `hidden` and `show` on one line: a pair of twins, of which exactly one is drawn. */
export const OneOfTwoTwins: Story = {
  render: () => (
    <Box gap={2}>
      {([240, '100%'] as const).map((width) => (
        <Box key={width} container="sheet" width={width} bordered radius="md" p={1.5} dataTestId={`sheet-${width === '100%' ? 'wide' : 'narrow'}`}>
          <Box direction="row" align="center" gap={1}>
            <Box below={{ container: 'sheet', width: 'px(260)', hidden: true }} dataTestId="twin-close"><Button variant="outline">Fechar</Button></Box>
            <Box below={{ container: 'sheet', width: 'px(260)', show: true }} dataTestId="twin-back"><Button variant="outline">Voltar</Button></Box>
            <Text>Mesa 12</Text>
          </Box>
        </Box>
      ))}
    </Box>
  ),
};

/** `minTapSize`: the same two controls, held to 40px while their slot is under 600px (web only). */
export const TouchFloorOnHandedControls: Story = {
  render: () => (
    <Box gap={2}>
      {([320, 640] as const).map((width) => (
        <Box key={width} container="slot" width={width} bordered radius="md" p={1.5}>
          <Box direction="row" align="center" gap={1} below={{ container: 'slot', width: 'px(600)', minTapSize: 'px(40)' }} dataTestId={`slot-${width}`}>
            <Button size="xs" variant="outline">Aceitar</Button>
            <Button size="xs" variant="ghost">Recusar</Button>
          </Box>
        </Box>
      ))}
    </Box>
  ),
};

/**
 * A second band that sticks right under the first (`top` as a CSS length), in a list whose buttons
 * keep clear of both when Tab, or Shift+Tab, brings one into view (`controlsScrollMargin`).
 */
export const UnderStickyBars: Story = {
  render: () => (
    <Box scroll height={300} width="100%" maxWidth={360} bordered dataTestId="list"
      controlsScrollMargin={{ top: 'calc(var(--bar-height, 48px) + 40px + 8px)', bottom: 1 }}>
      <Box position="sticky" top={0} zIndex={2} height={48} shrink={0} bg="paper" bordered="bottom" px={2} justify="center" dataTestId="bar">
        <Text weight="bold">Pedidos</Text>
      </Box>
      <Box position="sticky" top="var(--bar-height, 48px)" zIndex={1} height={40} shrink={0} bg="paper" bordered="bottom" px={2} justify="center" dataTestId="band">
        <Text color="secondary">Hoje</Text>
      </Box>
      {Array.from({ length: 14 }, (_, index) => (
        <Box key={index} direction="row" align="center" justify="between" shrink={0} px={2} py={1}>
          <Text>{`Pedido ${index + 1}`}</Text>
          <Button variant="outline" dataTestId={`open-${index + 1}`}>Abrir</Button>
        </Box>
      ))}
    </Box>
  ),
};

/** `pr` as an expression, per step of the ground: from 328 the whole strip a floating tab covers, under it only what reaches past the page's gutter. */
export const RoomAtTheEdge: Story = {
  render: () => (
    <Box position="relative" px={2} py={2} bg="sunken">
      <Box container="ground">
        <Box
          gap={1}
          below={[
            { container: 'ground', from: 'px(328)', width: 'px(568)', pr: 'var(--edge-room, 28px)' },
            { container: 'ground', width: 'px(328)', pr: 'max(0px, calc(var(--edge-room, 28px) - 16px))' },
          ]}
          dataTestId="room"
        >
          {['Pedido 1', 'Pedido 2', 'Pedido 3'].map((name) => (
            <Box key={name} direction="row" justify="between" gap={1} bg="paper" bordered radius="md" p={1.5}><Text>{name}</Text><Text>há 5 min</Text></Box>
          ))}
        </Box>
      </Box>
      <Box position="absolute" top={16} right={0} width="px(28)" height={72} bg="primary" dataTestId="tab" />
    </Box>
  ),
};
