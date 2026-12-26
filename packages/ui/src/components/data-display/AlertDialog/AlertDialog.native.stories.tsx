import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { AlertDialog } from './AlertDialog.native';
import { Button } from '../../form/Button/Button.native';
import { Input } from '../../form/Input/Input.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';

/** What only the native dialog does: a device, and react-native-web, never scroll to a field by themselves. */
const meta: Meta<typeof AlertDialog> = {
  title: 'Overlays/AlertDialog/Native',
  component: AlertDialog,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:AlertDialog'],
};

export default meta;
type Story = StoryObj;

const WORDS =
  'Os itens lançados saem da mesa e voltam para a fila da cozinha. Quem fechou a conta recebe um aviso, e o caixa mostra a diferença até o fim do dia.';

/** A question that asks for a PIN, so the confirm is off until there is one. */
function PinQuestion(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [pin, setPin] = React.useState('');
  return (
    <Box p={2}>
      <Button dataTestId="open-dialog" onClick={() => setOpen(true)}>
        Reabrir a conta
      </Button>
      <AlertDialog
        open={open}
        title="Reabrir a conta da mesa 12?"
        description={WORDS}
        cancelText="Cancelar"
        confirmText="Reabrir"
        confirmDisabled={pin === ''}
        onClose={() => setOpen(false)}
        onConfirm={() => setOpen(false)}
      >
        <Stack gap={1}>
          <Text>Digite o PIN do gerente.</Text>
          <Input label="PIN" value={pin} onChange={(event) => setPin(event.target.value)} focusOnMount dataTestId="pin" />
        </Stack>
      </AlertDialog>
    </Box>
  );
}

/** A phone on its side: the field that took the focus by itself is below what the words show as they open. */
export const OwnFieldInView: Story = {
  parameters: {
    realWindow: { width: 667, height: 240 },
    viewport: { options: { side: { name: '667x240', styles: { width: '667px', height: '240px' } } } },
  },
  globals: { viewport: { value: 'side', isRotated: false } },
  render: () => <PinQuestion />,
  play: async ({ canvasElement, parameters }) => {
    // A window of another size would prove nothing.
    await expect({ width: window.innerWidth, height: window.innerHeight }).toEqual(parameters.realWindow);
    await userEvent.click(within(canvasElement).getByTestId('open-dialog'));
    const dialog = await within(document.body).findByRole('alertdialog');
    const field = await within(dialog).findByRole('textbox', { name: 'PIN' });
    await waitFor(() => expect(field).toHaveFocus());
    await waitFor(() => {
      const paper = dialog.getBoundingClientRect();
      const words = within(dialog).getByTestId('alert-dialog-content').getBoundingClientRect();
      const box = field.getBoundingClientRect();
      expect(box.top).toBeGreaterThanOrEqual(Math.max(paper.top, words.top));
      expect(box.bottom).toBeLessThanOrEqual(Math.min(paper.bottom, words.bottom));
    });
  },
};
