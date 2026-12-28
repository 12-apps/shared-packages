import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { BoxInput } from './BoxInput';

const meta: Meta<typeof BoxInput> = {
  title: 'Layout/BoxInput/Tests',
  component: BoxInput,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

function Digits() {
  const [value, setValue] = React.useState('');
  return <BoxInput aria-label="Code" inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value.replaceAll(/\D/gu, ''))} />;
}

/** A controlled field reads `event.target.value` on both renderers. */
export const ControlledByItsChange: Story = {
  render: () => <Digits />,
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByRole('textbox', { name: 'Code' });
    await userEvent.type(field, '0a1b3');
    await waitFor(() => expect(field).toHaveValue('013'));
  },
};
