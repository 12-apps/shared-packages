import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { FormHoldProvider, useFormBusy, useFormHold } from './index.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';
import { Button } from '../Button/Button.native';

/** A form held by a photo still being sent, and released when it arrives. */
const meta: Meta<typeof FormHoldProvider> = {
  title: 'Form/FormHold/Native',
  component: FormHoldProvider,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:FormHold'],
};

export default meta;
type Story = StoryObj;

function Photo(): React.JSX.Element {
  const [sending, setSending] = React.useState(false);
  useFormHold('photo', sending);
  return (
    <Button variant="outline" onClick={() => setSending(!sending)}>
      {sending ? 'Concluir envio' : 'Enviar foto'}
    </Button>
  );
}

function Status(): React.JSX.Element {
  return <Text>{useFormBusy() ? 'Aguarde: a foto está sendo enviada' : 'Pronto para salvar'}</Text>;
}

export const HeldThenReleased: Story = {
  render: () => (
    <Box bg="background" minHeight={844} p={4}>
      <FormHoldProvider>
        <Stack gap={3}>
          <Status />
          <Photo />
          <Button type="submit">Salvar</Button>
        </Stack>
      </FormHoldProvider>
    </Box>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const save = (): HTMLElement => canvas.getByRole('button', { name: 'Salvar' });
    await expect(save()).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(canvas.getByRole('button', { name: 'Enviar foto' }));
    await waitFor(() => expect(save()).toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(canvas.getByRole('button', { name: 'Concluir envio' }));
    await waitFor(() => expect(save()).not.toHaveAttribute('aria-disabled', 'true'));
  },
};
