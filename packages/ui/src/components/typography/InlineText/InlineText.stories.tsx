import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSX } from 'react';

import { InlineText } from './index';
import { Text } from '../Text';

const meta: Meta<typeof InlineText> = {
  title: 'Typography/InlineText',
  component: InlineText,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: { children: 'Sign up', weight: 'semibold' },
  render: (args): JSX.Element => (
    <Text color="primary" size="lg">
      No account? <InlineText {...args} />
    </Text>
  ),
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Heavier, in the colour and the size of the text around it. */
export const AHeavierWord: Story = {};

export const ItsOwnColourAndSize: Story = { args: { color: 'danger', size: 'sm' } };
