import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Columns } from './Columns';
import { Box } from '../Box/Box';
import { Text } from '../../typography/Text/Text';

const meta: Meta<typeof Columns> = {
  title: 'Layout/Columns',
  component: Columns,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          "Columns by the box's OWN width, on both renderers: one column below `from`, the given fractions from it up. A container query on the web, `onLayout` on native.",
      },
    },
  },
  tags: ['autodocs', 'component:Columns'],
  argTypes: {
    from: { control: { type: 'number', min: 200, max: 1400, step: 20 }, description: 'Box width, in px, from which the columns sit side by side' },
    gap: { control: { type: 'number', min: 0, max: 6, step: 0.5 }, description: 'Between columns and rows, in spacing units' },
    align: { control: { type: 'select' }, options: ['start', 'center', 'end', 'stretch'] },
  },
  args: { columns: [3, 2], from: 760, gap: 2, align: 'start' },
};

export default meta;
type Story = StoryObj<typeof meta>;

const Card = ({ title, lines }: { title: string; lines: number }) => (
  <Box bordered radius="lg" bg="paper" px={2} py={1.75} gap={1}>
    <Text weight="semibold">{title}</Text>
    {Array.from({ length: lines }, (_, i) => (
      <Text key={i} color="secondary" size="sm">{`Linha ${i + 1}`}</Text>
    ))}
  </Box>
);

/** Resize the canvas across 760px: two cards stack below it and sit 3:2 from it up. */
export const Default: Story = {
  render: (args) => (
    <Columns {...args}>
      <Card title="Instalar o aparelho" lines={4} />
      <Card title="Aparelhos aguardando" lines={2} />
    </Columns>
  ),
};

/** The same two cards in a narrow pane on a wide screen: the pane's width decides, not the window's. */
export const NarrowPane: Story = {
  render: (args) => (
    <Box width={420}>
      <Columns {...args}>
        <Card title="Instalar o aparelho" lines={4} />
        <Card title="Aparelhos aguardando" lines={2} />
      </Columns>
    </Box>
  ),
};
