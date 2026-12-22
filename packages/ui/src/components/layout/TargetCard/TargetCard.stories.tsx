import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { TargetCard } from './TargetCard';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof TargetCard> = {
  title: 'Layout/TargetCard',
  component: TargetCard,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:TargetCard'],
  args: { onClick: fn(), heading: 'Printers' },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A mark above the heading: decoration, so it carries no words. */
const Mark = (): React.JSX.Element => <Box width={24} height={24} radius="lg" bg="primary" mb={0.5} />;

export const Default: Story = {
  render: (args) => (
    <Box width={240}>
      <TargetCard {...args} icon={<Mark />}>
        <Text variant="body" size="sm" color="secondary">Kitchen and counter</Text>
        <Text variant="body" size="sm">All connected</Text>
      </TargetCard>
    </Box>
  ),
};

const CARDS = [
  { heading: 'Printers', line: 'Kitchen and counter', state: 'All connected', count: '2 devices' },
  { heading: 'Card machines', line: 'At the till', state: 'One offline for 12 minutes', count: '3 devices' },
  { heading: 'Screens at the counter and in the dining room', line: 'What the customer sees', state: 'None yet', count: '0 devices' },
];

/** A list of cards as list items, equal heights, the count at each one's foot. */
export const Grid: Story = {
  render: (args) => (
    <Box component="ul" m={0} p={0} gap={1.5} columns={2} sx={{ listStyle: 'none' }}>
      {CARDS.map((card) => (
        <TargetCard key={card.heading} {...args} as="li" heading={card.heading} icon={<Mark />}>
          <Text variant="body" size="sm" color="secondary">{card.line}</Text>
          <Text variant="body" size="sm">{card.state}</Text>
          <Box mt="auto" pt={0.5}>
            <Text variant="body" size="sm" color="secondary">{card.count}</Text>
          </Box>
        </TargetCard>
      ))}
    </Box>
  ),
};
