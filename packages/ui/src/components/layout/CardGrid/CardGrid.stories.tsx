import type { Meta, StoryObj } from '@storybook/react-vite';

import { CardGrid } from './CardGrid';
import { Card, CardContent } from '../Card';

const meta: Meta<typeof CardGrid> = {
  title: 'Layout/CardGrid',
  component: CardGrid,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:CardGrid'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const cards = (count: number) =>
  Array.from({ length: count }, (_, index) => (
    <Card key={index} variant="outlined">
      <CardContent>{`Card ${index + 1}`}</CardContent>
    </Card>
  ));

export const Fixed: Story = {
  args: { cardWidth: 130, gridTestId: 'grid', children: cards(5) },
};

export const Fluid: Story = {
  args: { ...Fixed.args, variant: 'fluid' },
};

export const FluidLoneCard: Story = {
  args: { cardWidth: 130, variant: 'fluid', gridTestId: 'grid', children: cards(1) },
};

export const Scroll: Story = {
  args: { cardWidth: 165, variant: 'scroll', gridTestId: 'grid', children: cards(6) },
};

/** Three whole cards and the peek; the rail under it holds one, of the same width. */
export const ScrollThreeVisible: Story = {
  args: { cardWidth: 165, variant: 'scroll', maxCardWidth: 400, visibleCards: 3, gapPx: 8, hideScrollbar: true, children: null },
  render: (args) => (
    <>
      <CardGrid {...args} gridTestId="grid">{cards(7)}</CardGrid>
      <CardGrid {...args} gridTestId="grid-one">{cards(1)}</CardGrid>
    </>
  ),
};

export const ScrollTwoCards: Story = {
  args: { cardWidth: 165, variant: 'scroll', gridTestId: 'grid', children: cards(2) },
};
