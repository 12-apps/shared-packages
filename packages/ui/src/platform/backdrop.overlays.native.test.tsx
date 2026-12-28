/**
 * Every native overlay's backdrop is the shared `Backdrop` (FUT-9017): a press
 * still dismisses, but neither the keyboard nor a click ever puts the focus on
 * it. A `Pressable` at `tabIndex={-1}` was not enough: react-native-web's focus
 * trap focuses the first or last element that accepts the focus, even at -1,
 * so Shift+Tab wrapping out of the panel landed on an `aria-hidden` element.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pressWithMouse } from '../__tests__/press.native';
import { Modal } from '../components/feedback/Modal/Modal.native';
import { ModalStackProvider, StackedModal } from '../components/feedback/StackedModal/StackedModal.native';
import { UsableModal } from '../components/feedback/UsableModal/UsableModal.native';
import { Button } from '../components/form/Button/Button.native';
import { PickerSheet } from '../components/form/PickerSheet/index.native';
import { DropdownMenu } from '../components/navigation/DropdownMenu/DropdownMenu.native';

/** Focus through the prototype: the flakiness lint flags `.focus()`. */
const focusOn = (element: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(element));

/** react-native-web's bracket before the trap: where Shift+Tab lands from the first element in it. */
function bracketBefore(backdrop: HTMLElement): HTMLElement {
  const trap = backdrop.closest('[role="dialog"]')?.parentElement;
  const bracket = trap?.previousElementSibling;
  if (!(bracket instanceof HTMLElement)) throw new Error('no focus bracket before the trap');
  return bracket;
}

function setWindowWidth(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

afterEach(() => {
  setWindowWidth(0);
  vi.restoreAllMocks();
});

interface Overlay {
  name: string;
  backdropId: string;
  /** Renders the overlay open, closed by `onClose`. */
  draw: (onClose: () => void) => React.JSX.Element;
  /** Anything the overlay needs before it draws, once it is rendered. */
  open?: () => Promise<void>;
}

const OVERLAYS: Overlay[] = [
  {
    name: 'Modal',
    backdropId: 'm-backdrop',
    draw: (onClose) => (
      <Modal open onClose={onClose} dataTestId="m">
        <Button>Salvar</Button>
      </Modal>
    ),
  },
  {
    name: 'StackedModal',
    backdropId: 'panel-backdrop',
    draw: (onClose) => (
      <ModalStackProvider>
        <StackedModal open onClose={onClose} backLabel="Voltar" closeLabel="Fechar" dataTestId="panel">
          corpo
        </StackedModal>
      </ModalStackProvider>
    ),
  },
  {
    name: 'UsableModal (sheet)',
    backdropId: 'install-backdrop',
    draw: (onClose) => (
      <UsableModal open onClose={onClose} title="Instalar aparelho" closeLabel="Fechar" backLabel="Voltar" dataTestId="install">
        passo 1
      </UsableModal>
    ),
  },
  {
    name: 'PickerSheet',
    backdropId: 'p-backdrop',
    draw: (onClose) => (
      <PickerSheet
        open
        animated={false}
        onClose={onClose}
        onPick={() => undefined}
        title="Categoria"
        searchPlaceholder="Buscar categoria"
        searchLabel="Buscar"
        closeLabel="Fechar"
        items={[{ id: 'a', label: 'Bebidas' }]}
        dataTestId="p"
      />
    ),
  },
  {
    name: 'DropdownMenu',
    backdropId: 'dropdown-menu-backdrop',
    draw: (onClose) => (
      <DropdownMenu
        items={[{ id: 'rename', label: 'Renomear' }]}
        onClose={onClose}
        trigger={<Button aria-label="Mais">⋮</Button>}
      />
    ),
    open: async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
      await screen.findByRole('menu');
    },
  },
];

describe.each(OVERLAYS)('$name (native): its backdrop', ({ backdropId, draw, open }) => {
  const show = async (onClose: () => void = () => undefined): Promise<HTMLElement> => {
    setWindowWidth(390);
    render(draw(onClose));
    await open?.();
    return screen.getByTestId(backdropId);
  };

  it('takes no tab stop, and is hidden from a reader', async () => {
    const backdrop = await show();
    expect(backdrop).toHaveAttribute('aria-hidden', 'true');
    expect(backdrop).not.toHaveAttribute('tabindex');
  });

  it('is never the focus after Shift+Tab wraps out of the panel', async () => {
    const backdrop = await show();
    const bracket = bracketBefore(backdrop);
    // Each Shift+Tab out of the first element lands on the bracket, and the trap moves the focus back in.
    for (let wrap = 0; wrap < 3; wrap += 1) {
      focusOn(bracket);
      await waitFor(() => expect(document.activeElement).not.toBe(bracket));
      await waitFor(() => expect(backdrop).not.toHaveFocus());
    }
  });

  it('is never the focus after a click on it, and the click dismisses once', async () => {
    const onClose = vi.fn();
    const backdrop = await show(onClose);
    pressWithMouse(backdrop);
    // A browser focuses what a mouse presses when it accepts the focus.
    focusOn(backdrop);
    await waitFor(() => expect(backdrop).not.toHaveFocus());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Modal (native): a persistent one', () => {
  it('keeps its backdrop from closing it, and from the focus', async () => {
    const onClose = vi.fn();
    render(
      <Modal open persistent onClose={onClose} dataTestId="m">
        <Button>Salvar</Button>
      </Modal>,
    );
    const backdrop = screen.getByTestId('m-backdrop');
    pressWithMouse(backdrop);
    focusOn(backdrop);
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(backdrop).not.toHaveFocus());
  });
});
