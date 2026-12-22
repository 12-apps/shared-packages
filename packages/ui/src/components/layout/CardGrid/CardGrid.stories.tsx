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

export const ScrollTwoCards: Story = {
  args: { cardWidth: 165, variant: 'scroll', gridTestId: 'grid', children: cards(2) },
};
