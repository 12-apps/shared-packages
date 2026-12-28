import Box from '@mui/material/Box/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../../form/Button';
import { UsableModal } from './UsableModal';

const meta: Meta<typeof UsableModal> = {
  title: 'Feedback/UsableModal/Tests',
  component: UsableModal,
  parameters: { layout: 'centered' },
  tags: ['test', 'component:UsableModal'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The computer's surface, closed, so the play function opens it from the keyboard. */
function ComputerSurface(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Instalar aparelhos</Button>
      <UsableModal
        open={open}
        onClose={() => setOpen(false)}
        title="Instalar"
        closeLabel="Fechar"
        backLabel="Voltar"
        layout="modal"
        footer={<Button onClick={() => setOpen(false)}>Cancelar</Button>}
      >
        <Box>
          <Button>Escolher aparelho</Button>
        </Box>
      </UsableModal>
    </>
  );
}

export const KeyboardOpenFocusesTheDialog: Story = {
  // native-skip: the focus is placed by the web's `Dialog.focus`; on native the platform's `Modal` keeps it (NATIVE-NOTES).
  tags: ['native-skip'],
  render: () => <ComputerSurface />,
  play: async ({ canvasElement }) => {
    const page = within(document.body);
    const opener = within(canvasElement).getByRole('button', { name: 'Instalar aparelhos' });

    // Tab in rather than clicking: the keyboard is what opens it here.
    await userEvent.tab();
    await waitFor(() => expect(opener).toHaveFocus());
    await userEvent.keyboard('{Enter}');

    // The surface is a lazy chunk, and focus lands once the panel has slid in.
    const dialog = await page.findByRole('dialog', {}, { timeout: 5000 });
    const close = within(dialog).getByRole('button', { name: 'Fechar' });
    // Fechar is the first control, so the dialog takes the focus and Tab reaches Fechar (FUT-8199).
    await waitFor(() => expect(dialog).toHaveFocus(), { timeout: 3000 });
    await userEvent.tab();
    await waitFor(() => expect(close).toHaveFocus());

    const cancel = within(dialog).getByRole('button', { name: 'Cancelar' });
    await userEvent.tab({ shift: true });
    await waitFor(() => expect(cancel).toHaveFocus());
    await userEvent.tab();
    await waitFor(() => expect(close).toHaveFocus());

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(opener).toHaveFocus(), { timeout: 3000 });
  },
};
