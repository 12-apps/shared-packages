import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { HeaderButton } from '../../../form/HeaderButton';
import { StackedModal, StackedModalProvider } from '../index';

afterEach(cleanup);

/** A panel that brings its own header, with the way out as its first control. */
const panel = (marked: boolean) => (
  <StackedModalProvider>
    <StackedModal backLabel="Voltar" open onClose={() => undefined} hideHeader aria-label="Mesa" modalId="mesa">
      <HeaderButton text="Fechar" icon="x" data-panel-dismiss={marked} />
      <button type="button">Next</button>
    </StackedModal>
  </StackedModalProvider>
);

describe("StackedModal first focus, a HeaderButton as a panel's first control (FUT-8550)", () => {
  it('keeps the focus on the dialog when the button is marked as its way out', async () => {
    render(panel(true));

    await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
  });

  it('focuses an unmarked one', async () => {
    render(panel(false));

    const button = () => within(screen.getByRole('dialog')).getByRole('button', { name: 'Fechar' });
    await waitFor(() => expect(button()).toHaveFocus());
  });
});
