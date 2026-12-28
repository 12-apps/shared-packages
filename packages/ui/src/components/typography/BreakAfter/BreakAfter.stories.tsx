import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';

import { BreakAfter } from './index';
import { Box } from '../../layout/Box';
import { Text } from '../Text';

const meta: Meta<typeof BreakAfter> = {
  title: 'Typography/BreakAfter',
  component: BreakAfter,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: { text: 'webhook.charge.refunded.partial', after: '.' },
  render: (args): JSX.Element => (
    <Box width={160}>
      <Text wrapAnywhere>
        <BreakAfter {...args} />
      </Text>
    </Box>
  ),
};

export default meta;
type Story = StoryObj<typeof meta>;

/** On the web each line ends after a dot. */
export const AfterADot: Story = {};

export const AfterASlash: Story = { args: { text: 'reports/2026/december/sales-by-store.csv', after: '/' } };
