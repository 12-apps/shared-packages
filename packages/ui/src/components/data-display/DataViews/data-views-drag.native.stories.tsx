import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, within } from 'storybook/test';

import { DragHandle, DropIndicator } from './data-views-drag.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/** The native drag halves a DataViews card draws: the grip, and the drop marker on either edge. */
const meta: Meta<typeof DragHandle> = {
  title: 'Data Display/DataViews/Drag/Native',
  component: DragHandle,
  parameters: { layout: 'padded' },
  tags: ['test', 'component:DataViews'],
};

export default meta;
type Story = StoryObj;

/** A row of a reorderable list: the grip, a label, and the marker where an item would land. */
function Row({ label, edge }: { label: string; edge?: 'before' | 'after' }): React.JSX.Element {
  return (
    <Box position="relative" direction="row" align="center" gap={1} p={1.5} bg="paper" bordered radius="md">
      <DragHandle handleProps={{ 'aria-label': `Arrastar ${label}` }} gated testId={`grip-${label}`} />
      <Text>{label}</Text>
      {edge ? <DropIndicator edge={edge} /> : null}
    </Box>
  );
}

/** Three rows, the marker over the gap above the second and below the third. */
export const Reorderable: Story = {
  render: () => (
    <Box gap={1.5} maxWidth={480}>
      <Row label="Pedido 1042" />
      <Row label="Pedido 1043" edge="before" />
      <Row label="Pedido 1044" edge="after" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByTestId('drop-indicator')).toHaveLength(2);
    await expect(canvas.getByTestId('grip-Pedido 1042').children).toHaveLength(6);
  },
};

/** A grip that is only an affordance: no handle props, so it is hidden from assistive tech. */
export const AffordanceOnly: Story = {
  render: () => (
    <Box direction="row" align="center" gap={1} p={1.5} bg="paper" bordered radius="md" maxWidth={480}>
      <DragHandle handleProps={undefined} gated={false} testId="grip" />
      <Text>Arraste o cartão inteiro</Text>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('grip')).toHaveAttribute('aria-hidden', 'true');
  },
};
