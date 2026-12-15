import type { Meta, StoryObj } from '@storybook/react-vite';

import { WidthQuery } from './WidthQuery';
import { Box } from '../Box';
import { Text } from '../../typography/Text';

const meta: Meta<typeof WidthQuery> = {
  title: 'Layout/WidthQuery',
  component: WidthQuery,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** A row that puts its state under its name below 300px of its own width. */
function Row({ width }: { width: number }) {
  return (
    <Box width={width} bordered p={1}>
      <WidthQuery>
        {(measured) => {
          const stacked = measured === null || measured < 300;
          return (
            <Box direction={stacked ? 'column' : 'row'} gap={1} justify="between">
              <Text weight="semibold">Kitchen printer</Text>
              <Text color="secondary">{stacked ? 'stacked' : 'side by side'}</Text>
            </Box>
          );
        }}
      </WidthQuery>
    </Box>
  );
}

export const Wide: Story = { render: () => <Row width={420} /> };

export const Narrow: Story = { render: () => <Row width={240} /> };
