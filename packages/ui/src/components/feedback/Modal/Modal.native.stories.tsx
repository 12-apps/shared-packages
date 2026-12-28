import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Modal, ModalContent } from './Modal.native';
import { PT_BR_AUTOCOMPLETE_COPY } from '../../../pt-BR.form';
import { Autocomplete } from '../../form/Autocomplete/Autocomplete.native';
import type { AutocompleteOption } from '../../form/Autocomplete/Autocomplete.types.native';
import { Text } from '../../typography/Text/Text.native';

const meta: Meta<typeof Modal> = { title: 'Feedback/Modal (native)', component: Modal };

export default meta;
type Story = StoryObj<typeof Modal>;

const MESAS: AutocompleteOption[] = ['Balcão', 'Bar', 'Varanda'].map((label) => ({ id: label, label }));

/** A short panel with a field: its list is drawn by the Modal's own portal host, over the whole window. */
function FieldInAModal(): React.JSX.Element {
  const [value, setValue] = React.useState('');
  return (
    <Modal open dataTestId="modal">
      <ModalContent>
        <Text>Onde fica a mesa?</Text>
        <Autocomplete
          copy={PT_BR_AUTOCOMPLETE_COPY}
          suggestions={MESAS}
          inputAriaLabel="Setor"
          value={value}
          onChange={setValue}
        />
      </ModalContent>
    </Modal>
  );
}

/** The list opens over the whole window, out of the short panel, and every option can be reached. */
export const FieldListInside: Story = {
  render: () => <FieldInAModal />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.type(await page.findByRole('combobox', { name: 'Setor' }), 'b');
    const options = await page.findAllByRole('option');
    await expect(options.map((each) => each.textContent)).toEqual(['Balcão', 'Bar']);
    // Drawn by the Modal's own host, out of the panel: not in place inside it, nor in a host cut to it.
    await expect(page.getByTestId('modal')).not.toContainElement(page.getByRole('listbox'));
    // The list is placed, and shown, once its field and its host are measured.
    await waitFor(async () => {
      for (const option of options) await expect(option).toBeVisible();
    });
    // Reachable: what a finger at the middle of each option lands on is that option.
    const document = canvasElement.ownerDocument;
    for (const option of options) {
      const box = option.getBoundingClientRect();
      const landsOn = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      await expect(option.contains(landsOn)).toBe(true);
    }
  },
};
