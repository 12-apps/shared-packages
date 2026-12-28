import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Portal, PortalHost } from './index.native';
import { PortalContext } from './portal-store.native';
import { fieldOf } from '../../../platform/focused-field.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import { Modal } from '../../feedback/Modal/Modal.native';
import { StackedModal, StackedModalProvider } from '../../feedback/StackedModal/StackedModal.native';
import { UsableModal } from '../../feedback/UsableModal/UsableModal.native';
import { Drawer } from '../../layout/Drawer/Drawer.native';
import { TopLayer } from '../TopLayer/TopLayer.native';

type Shell = (props: { onClose: () => void; children: React.ReactNode }) => React.JSX.Element;

const MODALS: [string, Shell][] = [
  ['Dialog', ({ onClose, children }) => <Dialog open title="Filtro" onClose={onClose}>{children}</Dialog>],
  ['UsableModal sheet', ({ onClose, children }) => <UsableModal open layout="sheet" backLabel="Voltar" title="Filtro" onClose={onClose}>{children}</UsableModal>],
  ['UsableModal stacked', ({ onClose, children }) => <UsableModal open layout="modal" backLabel="Voltar" title="Filtro" onClose={onClose}>{children}</UsableModal>],
  ['StackedModal', ({ onClose, children }) => (
    <StackedModalProvider>
      <StackedModal open backLabel="Voltar" navigationTitle="Filtro" onClose={onClose}>{children}</StackedModal>
    </StackedModalProvider>
  )],
  ['Modal', ({ onClose, children }) => <Modal open onClose={onClose}>{children}</Modal>],
  ['Drawer', ({ onClose, children }) => <Drawer open onClose={onClose}>{children}</Drawer>],
  ['TopLayer', ({ onClose, children }) => <TopLayer open label="Filtro" onClose={onClose}>{children}</TopLayer>],
];

/** Something floating that Back closes, as an open list does. */
function Floating({ name = '', onDismiss }: { name?: string; onDismiss: () => void }) {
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
      <Pressable testID={`${name}open`} onPress={() => setOpen(true)}><Text>abrir</Text></Pressable>
      {open ? <Portal><Text>flutuante</Text></Portal> : null}
    </>
  );
}

/** react-native-web hands Escape to `onRequestClose`, where Android sends Back. */
const back = () => fireEvent.keyUp(document, { key: 'Escape' });

const focus = (node: HTMLElement): void => {
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- the focus event is what is under test; it is dispatched before `focus()` returns.
    node.focus();
  });
};

describe.each(MODALS)('the host inside %s (native)', (_name, Shell) => {
  it('draws a portal in its own window, above the app host', () => {
    render(
      <PortalHost>
        <Shell onClose={vi.fn()}><Portal><Text>flutuante</Text></Portal></Shell>
      </PortalHost>,
    );
    expect(within(screen.getByRole('dialog')).getByTestId('portal-host-layer')).toHaveTextContent('flutuante');
    expect(screen.getAllByTestId('portal-host-layer')).toHaveLength(1);
  });

  it('draws no layer and closes once on Back when nothing is portalled', () => {
    const onClose = vi.fn();
    render(<Shell onClose={onClose}><Text>corpo</Text></Shell>);
    expect(screen.queryAllByTestId('portal-host-layer')).toHaveLength(0);
    back();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes what is open over it first, and itself on the next Back', () => {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    render(<Shell onClose={onClose}><Floating onDismiss={onDismiss} /></Shell>);
    fireEvent.click(screen.getByTestId('open'));
    expect(screen.getByText('flutuante')).toBeInTheDocument();
    back();
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryAllByText('flutuante')).toHaveLength(0);
    back();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the focus of a portalled field from whatever renders the modal', () => {
    const seen: unknown[] = [];
    const page = (Around: Shell) => (
      <View onFocus={(event) => seen.push(fieldOf(event))}>
        <Around onClose={vi.fn()}><Portal><TextInput testID="field" /></Portal></Around>
      </View>
    );
    // The app's own host claims nothing: there the field is where the focus says it is.
    const { unmount } = render(page(PortalHost));
    focus(screen.getByTestId('field'));
    expect(seen).toEqual([screen.getByTestId('field')]);
    unmount();
    seen.length = 0;
    render(page(Shell));
    focus(screen.getByTestId('field'));
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter(Boolean)).toEqual([]);
  });
});

it('keeps a persistent dialog open on Back, and still closes what is open over it', () => {
  const onClose = vi.fn();
  const onDismiss = vi.fn();
  render(<Dialog open persistent title="Filtro" onClose={onClose}><Floating onDismiss={onDismiss} /></Dialog>);
  fireEvent.click(screen.getByTestId('open'));
  back();
  back();
  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();
});

it('closes the last one opened first on Back, then the one before it, then the modal', () => {
  const closed: string[] = [];
  render(
    <Dialog open title="Filtro" onClose={() => closed.push('modal')}>
      <Floating name="a-" onDismiss={() => closed.push('a')} />
      <Floating name="b-" onDismiss={() => closed.push('b')} />
    </Dialog>,
  );
  // Opened against the order they are drawn in: what counts is which opened last.
  fireEvent.click(screen.getByTestId('b-open'));
  fireEvent.click(screen.getByTestId('a-open'));
  back();
  expect(closed).toEqual(['a']);
  back();
  expect(closed).toEqual(['a', 'b']);
  back();
  expect(closed).toEqual(['a', 'b', 'modal']);
});

it('tells what is under the host of every touch, after the view it started in', () => {
  const order: string[] = [];
  function Listener() {
    const above = React.useContext(PortalContext);
    React.useEffect(() => above?.onTouch(() => order.push('host')), [above]);
    return <View testID="inside" onTouchStart={() => order.push('view')} />;
  }
  render(<PortalHost><Listener /></PortalHost>);
  const inside = screen.getByTestId('inside');
  const finger = { identifier: 0, target: inside, pageX: 1, pageY: 1, clientX: 1, clientY: 1, force: 0 };
  fireEvent.touchStart(inside, { touches: [finger], changedTouches: [finger], targetTouches: [finger] });
  expect(order).toEqual(['view', 'host']);
});
