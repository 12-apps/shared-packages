import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { BoxForm } from './BoxForm';
import { Text } from '../../typography/Text';
import { BoxButton } from '../BoxButton';
import { BoxInput } from '../BoxInput';

const meta: Meta<typeof BoxForm> = {
  title: 'Layout/BoxForm/Tests',
  component: BoxForm,
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const onSubmit = fn();

const fields = () => (
  <BoxForm
    gap={1}
    onSubmit={(event) => {
      event.preventDefault();
      onSubmit();
    }}
  >
    <BoxInput aria-label="Code" />
    <BoxButton type="button">
      <Text>Cancel</Text>
    </BoxButton>
    <BoxButton type="submit">
      <Text>Save</Text>
    </BoxButton>
  </BoxForm>
);

/** The submitting button runs `onSubmit`, the plain one does not. */
export const SubmitsWithItsButton: Story = {
  render: fields,
  play: async ({ canvasElement }) => {
    onSubmit.mockClear();
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
    await expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  },
};

/** Enter in a field submits, as the browser does. A device's form has no Enter. */
export const SubmitsWithEnter: Story = {
  tags: ['native-skip'],
  render: fields,
  play: async ({ canvasElement }) => {
    onSubmit.mockClear();
    await userEvent.type(within(canvasElement).getByRole('textbox', { name: 'Code' }), '1{Enter}');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  },
};
