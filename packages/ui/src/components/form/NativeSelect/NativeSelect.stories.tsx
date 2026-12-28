import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';
import { useState } from 'react';

import { NativeSelect } from './index';
import { Box } from '../../layout/Box';

const STORES = [
  { value: '', label: 'All stores' },
  { value: 'centro', label: 'Centro' },
  { value: 'mall', label: 'North Mall, second floor, beside the main escalator' },
  { value: 'closed', label: 'Harbour (closed)', disabled: true },
];

const meta: Meta<typeof NativeSelect> = {
  title: 'Form/NativeSelect',
  component: NativeSelect,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: { 'aria-label': 'Store', options: STORES, value: '' },
  render: function Held(args): JSX.Element {
    const [value, setValue] = useState(args.value);
    return <NativeSelect {...args} value={value} onChange={setValue} />;
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** As wide as its longest option, in a small field. */
export const Small: Story = { args: { size: 'sm', fullWidth: false } };

/** A value too long for the field ends in an ellipsis. */
export const LongValue: Story = {
  args: { size: 'sm', value: 'mall' },
  decorators: [
    (Story): JSX.Element => (
      <Box width={160}>
        <Story />
      </Box>
    ),
  ],
};

export const Disabled: Story = { args: { disabled: true } };
