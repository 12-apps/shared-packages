import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { BoxForm } from './BoxForm';
import { Button } from '../../form/Button';
import { Input } from '../../form/Input';
import { Text } from '../../typography/Text';
import { Box } from '../Box';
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

const onSend = fn();

/** `onSend` runs for a `Button`'s press and for Enter in an `Input`, on both renderers, and not while the button is off. */
export const SendsWithButtonAndEnter: Story = {
  render: function Send() {
    const [code, setCode] = React.useState('');
    return (
      <BoxForm gap={1} onSend={onSend}>
        <Input label="Code" value={code} onChange={(event) => setCode(event.target.value)} />
        <Button type="submit" disabled={code === ''}>Send</Button>
      </BoxForm>
    );
  },
  play: async ({ canvasElement }) => {
    onSend.mockClear();
    const canvas = within(canvasElement);
    const field = canvas.getByRole('textbox');
    await userEvent.type(field, '{Enter}');
    await expect(onSend).not.toHaveBeenCalled();
    await userEvent.type(field, '1{Enter}');
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    await userEvent.click(canvas.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(2));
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

function PaymentDemo() {
  const [sent, setSent] = React.useState(0);
  return (
    <BoxForm
      gap={1}
      onSubmit={(event) => {
        event.preventDefault();
        setSent((times) => times + 1);
      }}
    >
      <Box role="radiogroup" aria-label="Payment" direction="row" gap={1}>
        <BoxButton role="radio" aria-checked px={2} py={1} radius="md" bordered bg="paper">
          Pix
        </BoxButton>
      </Box>
      <Text color="secondary">{`Sent ${sent}`}</Text>
    </BoxForm>
  );
}

/** A choice drawn as a radio submits once by Enter; its bare text is readable in both themes. */
export const SubmitsWithEnterOnARadio: Story = {
  render: () => <PaymentDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.tab();
    await waitFor(() => expect(canvas.getByRole('radio', { name: 'Pix' })).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(canvas.getByText('Sent 1')).toBeVisible());
  },
};
