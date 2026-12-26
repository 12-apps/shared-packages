import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { CornerSeal } from './CornerSeal';
import type { CornerSealProps } from './CornerSeal.types';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

const meta: Meta<typeof CornerSeal> = {
  title: 'Data Display/CornerSeal/Tests',
  component: CornerSeal,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const Card = ({ width = 220, ...seal }: Partial<CornerSealProps> & { width?: number }) => (
  <Box p={4}>
    <Box position="relative" container="mesa-card" width={width} p={2} bordered bg="paper" dataTestId="card">
      <CornerSeal top={-22} left={-14} origin={{ x: 30, y: 90 }} narrow={{ width: 148, container: 'mesa-card', left: -8 }} dataTestId="seal" {...seal}>
        <Box width={48} height={48} radius={24} bg="warning" dataTestId="drawing" />
      </CornerSeal>
      <Box minHeight={72} justify="end">
        <Text>Mesa 12</Text>
      </Box>
    </Box>
  </Box>
);

/** The seal is in the tree, hidden from assistive technology, and takes no room: the card is as tall with it as without. */
export const PinnedOverTheCorner: Story = {
  render: () => (
    <Box direction="row" gap={4}>
      <Card />
      <Box p={4}>
        <Box width={220} p={2} bordered bg="paper" dataTestId="bare">
          <Box minHeight={72} justify="end">
            <Text>Mesa 12</Text>
          </Box>
        </Box>
      </Box>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const seal = canvas.getByTestId('seal');
    await expect(seal).toHaveAttribute('aria-hidden', 'true');
    await expect(seal).toContainElement(canvas.getByTestId('drawing'));
    const height = (id: string) => Math.round(canvas.getByTestId(id).getBoundingClientRect().height);
    await expect(height('card')).toBe(height('bare'));
  },
};

/** Each phase is written on the seal, with its kind and whether it arrived live. */
export const PhasesAreAnnounced: Story = {
  render: () => (
    <Box direction="row" gap={2}>
      <Card kind="called" dataTestId="shown" />
      <Card kind="called" entrance popIn={false} dataTestId="arrived" />
      <Card phase="leaving" dataTestId="leaving" />
      <Card phase="exiting" dataTestId="exiting" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('shown')).toHaveAttribute('data-seal', 'called');
    await expect(canvas.getByTestId('shown')).toHaveAttribute('data-seal-phase', 'shown');
    await expect(canvas.getByTestId('shown')).toHaveAttribute('data-seal-motion', 'none');
    await expect(canvas.getByTestId('arrived')).toHaveAttribute('data-seal-motion', 'auto');
    await expect(canvas.getByTestId('leaving')).toHaveAttribute('data-seal-phase', 'leaving');
    await expect(canvas.getByTestId('leaving')).not.toHaveAttribute('data-seal');
    await expect(canvas.getByTestId('exiting')).toHaveAttribute('data-seal-phase', 'exiting');
  },
};

/** Under the container's line the seal sits at `narrow.left`; over it, at `left`. The DOM's computed offsets, so the web render only. */
export const NarrowContainerMovesIt: Story = {
  tags: ['native-skip'],
  render: () => (
    <Box direction="row" gap={2}>
      <Card dataTestId="wide" />
      <Card width={132} dataTestId="narrow" />
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const offsets = (id: string) => {
      const { top, left } = getComputedStyle(canvas.getByTestId(id));
      return { top, left };
    };
    await expect(offsets('wide')).toEqual({ top: '-22px', left: '-14px' });
    await expect(offsets('narrow')).toEqual({ top: '-22px', left: '-8px' });
  },
};

/** A drawing whose title is part of the card's name stays in the accessibility tree. */
export const NamedDrawingIsExposed: Story = {
  render: () => <Card decorative={false} />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('seal')).not.toHaveAttribute('aria-hidden');
  },
};
