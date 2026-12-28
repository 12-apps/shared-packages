import type { Meta, StoryObj } from '@storybook/react-vite';

import { CornerSeal } from './CornerSeal';
import type { CornerSealProps } from './CornerSeal.types';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

/** A 48px drawing to pin: a round stamp in the theme's warning colour. */
const Stamp = () => <Box width={48} height={48} radius={24} bg="warning" />;

/** A card the seal hangs over; `width` narrows it under the seal's container line. */
const Card = ({ width = 220, doneRing, ...seal }: Partial<CornerSealProps> & { width?: number; doneRing?: boolean }) => (
  <Box p={4}>
    <Box position="relative" container="mesa-card" width={width} p={2} radius={14} bordered bg="paper" doneRing={doneRing} dataTestId="card">
      <CornerSeal top={-22} left={-14} origin={{ x: 30, y: 90 }} narrow={{ width: 148, container: 'mesa-card', left: -8 }} kind="called" dataTestId="seal" {...seal}>
        <Stamp />
      </CornerSeal>
      <Box minHeight={72} justify="end">
        <Text>Mesa 12</Text>
      </Box>
    </Box>
  </Box>
);

const meta: Meta<typeof CornerSeal> = {
  title: 'Data Display/CornerSeal',
  component: CornerSeal,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: { top: -22, left: -14, phase: 'shown', entrance: false, popIn: true, decorative: true },
  render: (args) => <Card {...args} />,
};

export default meta;
type Story = StoryObj<typeof meta>;

/** At rest: pinned over the card's corner, tilted, with its shadow. */
export const Default: Story = {};

/** The floor's seal: these offsets, origin and container line are the ones measured against the ticket. */
export const Floor: Story = {
  render: () => <Card />,
};

/** The drawing arrived live: the seal pops in when it mounts. */
export const Entrance: Story = {
  render: () => <Card entrance />,
};

/** The caller is taking the seal away: it fades and shrinks over `leaveMs`. */
export const Leaving: Story = {
  render: () => <Card phase="leaving" leaveMs={250} />,
};

/** What the seal marked was done: it hops up and off to the right, and the card rings once. */
export const Exiting: Story = {
  render: () => <Card phase="exiting" doneRing />,
};

/** Offsets spelled `px(N)`: they hold at any text size, for a drawing of a fixed size. */
export const FixedOffsets: Story = {
  render: () => <Card top="px(-22)" left="px(-14)" narrow={{ width: 148, container: 'mesa-card', left: 'px(-8)' }} />,
};

/** A card under 148px wide: the seal moves in to `narrow.left`. */
export const NarrowCard: Story = {
  render: () => <Card width={132} />,
};
