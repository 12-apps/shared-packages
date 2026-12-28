/**
 * The native `Modal`'s own portal host (FUT-8858): a field's list inside it is
 * drawn over the whole window, and Back and Escape close that list before the
 * modal. jsdom lays nothing out, so the boxes are given by what each view holds.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Modal, ModalContent } from './Modal.native';
import type { ModalProps } from './Modal.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Autocomplete } from '../../form/Autocomplete/Autocomplete.native';
import type { AutocompleteOption } from '../../form/Autocomplete/Autocomplete.types.native';
import { Portal } from '../../utility/Portal/Portal.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { PortalContext } from '../../utility/Portal/portal-store.native';
import { pressWithMouse } from '../../../__tests__/press.native';

type Box = [x: number, y: number, width: number, height: number];
const WINDOW: Box = [0, 0, 390, 700];
const PANEL: Box = [20, 294, 351, 112];
const FIELD: Box = [44, 342, 303, 40];
const ROW_HEIGHT = 40;

const PAPER = '[data-testid="suggestions-dropdown"]';
const holds = (element: Element, selector: string): boolean => element.querySelectorAll(selector).length > 0;

/**
 * A view's box as a phone at 390x700 lays out a short panel: the field in it,
 * and the list's layer as large as the host it is drawn in.
 */
function boxOf(element: Element): Box {
  if (holds(element, PAPER) && !holds(element, '[role="combobox"]')) {
    // The list's layer fills its host: the panel when the host is in the panel, else the window.
    return element.closest('[data-testid="m"]') ? PANEL : WINDOW;
  }
  if (element.getAttribute('role') === 'combobox' || holds(element, '[role="combobox"]')) return FIELD;
  const rows = element.querySelectorAll('[role="option"]').length;
  return rows > 0 ? [FIELD[0], 0, FIELD[2], rows * ROW_HEIGHT] : [0, 0, 0, 0];
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(this: Element) {
    const [x, y, width, height] = boxOf(this);
    return { x, y, left: x, top: y, width, height, right: x + width, bottom: y + height, toJSON: () => '' };
  });
});
afterEach(() => vi.restoreAllMocks());

const MESAS: AutocompleteOption[] = ['Balcão', 'Bar', 'Varanda'].map((label) => ({ id: label, label }));
const copy = { loading: 'Buscando...', noResults: 'Nada encontrado', placeholder: 'Setor' };

function Field(): React.JSX.Element {
  const [value, setValue] = React.useState('');
  return <Autocomplete copy={copy} suggestions={MESAS} inputAriaLabel="Setor" value={value} onChange={setValue} />;
}

/** react-native-web hands Escape to `onRequestClose`, where Android sends Back. */
const back = (): void => {
  fireEvent.keyUp(document, { key: 'Escape' });
};

const typeB = (): void => {
  const field = screen.getByRole('combobox', { name: 'Setor' });
  act(() => HTMLElement.prototype.focus.call(field));
  fireEvent.change(field, { target: { value: 'b' } });
};

const listHeight = (): number => parseFloat(screen.getByTestId('suggestions-dropdown').style.maxHeight);

describe('a field list inside the native Modal (FUT-8858)', () => {
  it('opens in the modal\'s own host, over the whole window, with room for every option', async () => {
    render(
      <UiProvider>
        <PortalHost>
          <Modal open dataTestId="m">
            <ModalContent><Field /></ModalContent>
          </Modal>
        </PortalHost>
      </UiProvider>,
    );
    typeB();
    const paper = await screen.findByTestId('suggestions-dropdown');
    // In the modal's window, not under it in the app's host, and not cut by the panel.
    expect(screen.getByRole('dialog')).toContainElement(paper);
    expect(screen.getByTestId('m')).not.toContainElement(paper);
    expect(within(paper).getAllByRole('option').map((each) => each.textContent)).toEqual(['Balcão', 'Bar']);
    await waitFor(() => expect(listHeight()).toBeGreaterThanOrEqual(2 * ROW_HEIGHT));
  });

  it('is capped by a host a caller still mounts in the panel, which the notes say to take out', async () => {
    render(
      <UiProvider>
        <Modal open dataTestId="m">
          <PortalHost>
            <ModalContent><Field /></ModalContent>
          </PortalHost>
        </Modal>
      </UiProvider>,
    );
    typeB();
    await screen.findByTestId('suggestions-dropdown');
    await waitFor(() => expect(listHeight()).toBeLessThan(2 * ROW_HEIGHT));
  });
});

/** Something floating that Back closes, as an open list does. */
function Floating({ onDismiss }: { onDismiss: () => void }): React.JSX.Element {
  const host = React.useContext(PortalContext);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (!open) return undefined;
    return host?.addDismisser(() => {
      setOpen(false);
      onDismiss();
    });
  }, [host, open, onDismiss]);
  return (
    <>
      <Pressable testID="open" onPress={() => setOpen(true)}><Text>abrir</Text></Pressable>
      {open ? <Portal><Text>flutuante</Text></Portal> : null}
    </>
  );
}

describe('Back and Escape in the native Modal close what is open over it first', () => {
  it('keeps a persistent modal open, and still closes the list on Back', () => {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    render(<Modal open persistent onClose={onClose}><Floating onDismiss={onDismiss} /></Modal>);
    fireEvent.click(screen.getByTestId('open'));
    back();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByText('flutuante')).toHaveLength(0);
    back();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('hands a Back to a caller\'s own onRequestClose only once nothing is open over the modal', () => {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    const onRequestClose = vi.fn();
    // Not in the props' type, but React Native's own prop can still be handed through.
    const passed = { onRequestClose } as Partial<ModalProps>;
    render(<Modal open onClose={onClose} {...passed}><Floating onDismiss={onDismiss} /></Modal>);
    fireEvent.click(screen.getByTestId('open'));
    back();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onRequestClose).not.toHaveBeenCalled();
    back();
    expect(onRequestClose).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on the backdrop with a list open, as the list\'s own touch outside does', () => {
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} dataTestId="m"><Floating onDismiss={vi.fn()} /></Modal>);
    fireEvent.click(screen.getByTestId('open'));
    pressWithMouse(screen.getByTestId('m-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
