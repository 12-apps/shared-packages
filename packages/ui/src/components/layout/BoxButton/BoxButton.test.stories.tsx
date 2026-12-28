import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { BoxButton } from './BoxButton';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof BoxButton> = {
  title: 'Layout/BoxButton/Tests',
  component: BoxButton,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const onSave = fn();

/** Tab reaches it and skips a disabled one; Enter and Space press it; its content or its label names it. */
export const KeyboardAndName: Story = {
  render: () => (
    <Box gap={1}>
      <BoxButton type="button" onClick={onSave}>
        <Text>Save</Text>
      </BoxButton>
      <BoxButton type="button" disabled>
        <Text>Off</Text>
      </BoxButton>
      <BoxButton type="button" aria-label="Close">
        <Text>x</Text>
      </BoxButton>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    onSave.mockClear();
    const canvas = within(canvasElement);
    const save = canvas.getByRole('button', { name: 'Save' });
    await userEvent.tab();
    await waitFor(() => expect(save).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    await userEvent.keyboard(' ');
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    await userEvent.tab();
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Close' })).toHaveFocus());
  },
};

function Toggle() {
  const [on, setOn] = React.useState(false);
  return (
    <BoxButton type="button" aria-pressed={on} onClick={() => setOn(!on)} dataTestId="toggle">
      <Text>Bold</Text>
    </BoxButton>
  );
}

/** `aria-pressed` follows the state. */
export const TogglesItsState: Story = {
  render: () => <Toggle />,
  play: async ({ canvasElement }) => {
    const toggle = within(canvasElement).getByTestId('toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'true'));
  },
};
