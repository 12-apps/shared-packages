import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { BoxButton } from './BoxButton';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof BoxButton> = {
  title: 'Layout/BoxButton',
  component: BoxButton,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  // The browser draws its own controls for a light page unless the page says otherwise, as a dark host does.
  decorators: [(Story, { globals }) => <div style={{ colorScheme: globals.theme === 'dark' ? 'dark' : 'light' }}><Story /></div>],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** With no props it is the browser's own button (on native, a bare pressable). */
export const NoLookOfItsOwn: Story = {
  render: () => (
    <BoxButton type="button">
      <Text>Save</Text>
    </BoxButton>
  ),
};

function DaysDemo() {
  const [on, setOn] = React.useState('Tue');
  return (
    <Box direction="row" gap={1} wrap>
      {['Mon', 'Tue', 'Wed', 'Thu'].map((day) => (
        <BoxButton
          key={day}
          type="button"
          aria-pressed={on === day}
          disabled={day === 'Thu'}
          onClick={() => setOn(day)}
          px={2}
          py={1}
          radius="md"
          bordered
          borderColor={on === day ? 'primary' : 'divider'}
          bg={on === day ? 'selected' : 'paper'}
          opacity={day === 'Thu' ? 0.5 : undefined}
          focusRing={{ width: 2 }}
        >
          <Text weight={on === day ? 'bold' : 'normal'}>{day}</Text>
        </BoxButton>
      ))}
    </Box>
  );
}

/** The look is the caller's, by `Box`'s props: a chosen, a plain and a disabled toggle. */
export const DrawnByTheBoxProps: Story = { render: () => <DaysDemo /> };
