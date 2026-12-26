import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModalStackProvider, StackedModal, StackedModalActions, useModalStack } from './StackedModal.native';
import { STACKED_MODAL_PHONE_BELOW_PX, shareFraction, stackedPanelWidthPx } from './StackedModal.metrics';
import { pressWithMouse } from '../../../__tests__/press.native';

/**
 * THE NATIVE `StackedModal`: OPEN, STACK, BACK, CLOSE, AND THE PHONE'S FOOTER.
 *
 * react-native-web reads the window from `documentElement.clientWidth`, which
 * jsdom leaves at 0, so each case sets it and fires the `resize` it listens for.
 */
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

function Depth(): React.JSX.Element {
  return <span data-testid="depth">{useModalStack().currentDepth}</span>;
}

/** A root panel that opens a child, each closed by its own state. */
function TwoDeep({ onRootClose, onChildClose }: { onRootClose?: () => void; onChildClose?: () => void }): React.JSX.Element {
  const [child, setChild] = React.useState(false);
  return (
    <ModalStackProvider>
      <StackedModal open onClose={onRootClose ?? (() => undefined)} navigationTitle="Aparelhos" backLabel="Voltar" closeLabel="Fechar" dataTestId="root">
        <button type="button" onClick={() => setChild(true)}>abrir</button>
      </StackedModal>
      <StackedModal
        open={child}
        onClose={() => {
          onChildClose?.();
          setChild(false);
        }}
        navigationTitle="Balança"
        backLabel="Voltar"
        closeLabel="Fechar"
        dataTestId="child"
      >
        filho
      </StackedModal>
      <Depth />
    </ModalStackProvider>
  );
}

/** Root, child and grandchild, each opened from the panel under it. */
function ThreeDeep(): React.JSX.Element {
  const [child, setChild] = React.useState(false);
  const [grand, setGrand] = React.useState(false);
  return (
    <ModalStackProvider>
      <StackedModal open onClose={() => undefined} navigationTitle="Aparelhos" backLabel="Voltar" closeLabel="Fechar" dataTestId="root">
        <button type="button" onClick={() => setChild(true)}>abrir filho</button>
      </StackedModal>
      <StackedModal open={child} onClose={() => setChild(false)} navigationTitle="Balança" backLabel="Voltar" closeLabel="Fechar" dataTestId="child">
        <button type="button" onClick={() => setGrand(true)}>abrir neto</button>
      </StackedModal>
      <StackedModal open={grand} onClose={() => setGrand(false)} navigationTitle="Calibrar" backLabel="Voltar" closeLabel="Fechar" dataTestId="grand">
        neto
      </StackedModal>
      <Depth />
    </ModalStackProvider>
  );
}

/** `a` is drawn under `b`: a native `Modal` mounted earlier sits under one mounted later. */
function drawnUnder(a: HTMLElement, b: HTMLElement): boolean {
  return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

/**
 * The dialog a screen reader is in: react-native-web gives the dialog role to
 * the ACTIVE `Modal` only, the one opened last, so this is the panel drawn on top.
 */
function topDialog(): HTMLElement | undefined {
  const [dialog, ...others] = screen.getAllByRole('dialog');
  expect(others).toHaveLength(0);
  return dialog;
}

describe('StackedModal (native): opening and closing', () => {
  it('opens a named dialog with its title, body and close button', () => {
    setWindowWidth(1280);
    render(
      <ModalStackProvider>
        <StackedModal open onClose={() => undefined} navigationTitle="Aparelhos" backLabel="Voltar" closeLabel="Fechar" dataTestId="panel">
          corpo
        </StackedModal>
      </ModalStackProvider>,
    );
    // React Native's `Modal` is the dialog (react-native-web draws it as `role="dialog"`).
    expect(screen.getByRole('dialog').contains(screen.getByTestId('panel'))).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Aparelhos' })).toBeTruthy();
    expect(screen.getByRole('dialog').getAttribute('aria-describedby')).toBe(screen.getByTestId('panel-content').id);
    expect(screen.getByRole('heading', { name: 'Aparelhos' })).toBe(screen.getByTestId('panel-title'));
    expect(screen.getByTestId('panel-content').textContent).toBe('corpo');
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeTruthy();
  });

  it('draws nothing while closed', () => {
    render(
      <ModalStackProvider>
        <StackedModal open={false} onClose={() => undefined} backLabel="Voltar" dataTestId="panel">corpo</StackedModal>
      </ModalStackProvider>,
    );
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('panel')).toBeNull();
  });

  it('closes from its ✕ and from the backdrop', () => {
    const onClose = vi.fn();
    render(
      <ModalStackProvider>
        <StackedModal open onClose={onClose} backLabel="Voltar" closeLabel="Fechar" dataTestId="panel">corpo</StackedModal>
      </ModalStackProvider>,
    );
    fireEvent.click(screen.getByTestId('panel-close-button'));
    pressWithMouse(screen.getByTestId('panel-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('keeps the backdrop inert when closeOnClickOutside is off', () => {
    const onClose = vi.fn();
    render(
      <ModalStackProvider>
        <StackedModal open onClose={onClose} closeOnClickOutside={false} backLabel="Voltar" dataTestId="panel">corpo</StackedModal>
      </ModalStackProvider>,
    );
    pressWithMouse(screen.getByTestId('panel-backdrop'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('drops the ✕ with hideClose', () => {
    render(
      <ModalStackProvider>
        <StackedModal open hideClose onClose={() => undefined} backLabel="Voltar" dataTestId="panel">corpo</StackedModal>
      </ModalStackProvider>,
    );
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('panel-close-button')).toBeNull();
  });
});

describe('StackedModal (native): the stack', () => {
  it('pushes a child: it gets a back arrow, the root keeps its ✕, the depth is two', () => {
    setWindowWidth(1280);
    render(<TwoDeep />);
    expect(screen.getByTestId('depth').textContent).toBe('1');
    fireEvent.click(screen.getByText('abrir'));
    expect(screen.getByTestId('depth').textContent).toBe('2');
    expect(screen.getByTestId('child-back-button').getAttribute('aria-label')).toBe('Voltar');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('child-close-button')).toBeNull();
  });

  it('goes Back: the child closes and leaves the stack, the root stays', () => {
    vi.useFakeTimers();
    const onRootClose = vi.fn();
    const onChildClose = vi.fn();
    render(<TwoDeep onRootClose={onRootClose} onChildClose={onChildClose} />);
    fireEvent.click(screen.getByText('abrir'));
    fireEvent.click(screen.getByTestId('child-back-button'));
    act(() => {
      vi.advanceTimersByTime(400);
    });
    vi.useRealTimers();
    expect(onChildClose).toHaveBeenCalledTimes(1);
    expect(onRootClose).not.toHaveBeenCalled();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- removed synchronously by the event/act above, so no wait is needed.
    expect(screen.queryByTestId('child')).toBeNull();
    expect(screen.getByTestId('root')).toBeTruthy();
    expect(screen.getByTestId('depth').textContent).toBe('1');
  });

  it('answers the backdrop on the top panel only', () => {
    const onRootClose = vi.fn();
    const onChildClose = vi.fn();
    render(<TwoDeep onRootClose={onRootClose} onChildClose={onChildClose} />);
    fireEvent.click(screen.getByText('abrir'));
    pressWithMouse(screen.getByTestId('root-backdrop'));
    expect(onRootClose).not.toHaveBeenCalled();
    pressWithMouse(screen.getByTestId('child-backdrop'));
    expect(onChildClose).toHaveBeenCalledTimes(1);
  });
});

describe('StackedModal (native): the panel by window width', () => {
  it('is 60% of a 1280 window, and the whole window below 600', () => {
    setWindowWidth(1280);
    const { unmount } = render(
      <ModalStackProvider>
        <StackedModal open onClose={() => undefined} backLabel="Voltar" dataTestId="panel">corpo</StackedModal>
      </ModalStackProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('panel')).width).toBe('768px');
    unmount();

    setWindowWidth(390);
    render(
      <ModalStackProvider>
        <StackedModal open onClose={() => undefined} backLabel="Voltar" dataTestId="panel">corpo</StackedModal>
      </ModalStackProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('panel')).width).toBe('390px');
  });

  it('puts the actions in the header on a computer and in a pinned footer on a phone', () => {
    setWindowWidth(1280);
    const panel = (
      <ModalStackProvider>
        <StackedModal open onClose={() => undefined} backLabel="Voltar" dataTestId="panel">
          corpo
          <StackedModalActions>
            <button type="button">Salvar</button>
          </StackedModalActions>
        </StackedModal>
      </ModalStackProvider>
    );
    const { unmount } = render(panel);
    expect(screen.getByTestId('panel-header-actions').textContent).toBe('Salvar');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('panel-footer')).toBeNull();
    unmount();

    setWindowWidth(390);
    render(panel);
    expect(screen.getByTestId('panel-footer').textContent).toBe('Salvar');
    expect(screen.getByTestId('panel-header-actions').textContent).toBe('');
  });
});

describe('stackedPanelWidthPx', () => {
  it('follows the web steps for each size', () => {
    expect(stackedPanelWidthPx(STACKED_MODAL_PHONE_BELOW_PX - 1, { role: 'primary' })).toBe(599);
    expect(stackedPanelWidthPx(1000, { role: 'primary' })).toBe(800);
    expect(stackedPanelWidthPx(1920, { role: 'primary' })).toBe(1152);
    expect(stackedPanelWidthPx(2400, { role: 'primary' })).toBe(960);
    expect(stackedPanelWidthPx(1280, { role: 'primary', size: 'wide' })).toBe(1152);
    expect(stackedPanelWidthPx(1920, { role: 'primary', size: 'wide' })).toBe(1440);
  });

  it('caps at maxWidth, fills the window behind the top panel, and honours an exact width', () => {
    expect(stackedPanelWidthPx(1920, { role: 'primary', maxWidth: 'sm' })).toBe(600);
    expect(stackedPanelWidthPx(1280, { role: 'secondary' })).toBe(1280);
    const exact = { share: '72vw', maxPx: 880, fullBelowPx: 900 };
    expect(stackedPanelWidthPx(1280, { role: 'primary', panelWidth: exact })).toBe(880);
    expect(stackedPanelWidthPx(1000, { role: 'primary', panelWidth: exact })).toBe(720);
    expect(stackedPanelWidthPx(850, { role: 'primary', panelWidth: exact })).toBe(850);
    expect(shareFraction('calc(100% - 2rem)')).toBe(1);
  });
});

describe('StackedModal (native): three deep', () => {
  function back(testIdOfPanel: string): void {
    fireEvent.click(screen.getByTestId(`${testIdOfPanel}-back-button`));
    act(() => {
      vi.advanceTimersByTime(400);
    });
  }

  it('keeps the root under the child after Back from the third panel, and Back again leaves the root', () => {
    vi.useFakeTimers();
    setWindowWidth(1280);
    render(<ThreeDeep />);
    fireEvent.click(screen.getByText('abrir filho'));
    fireEvent.click(screen.getByText('abrir neto'));
    expect(screen.getByTestId('depth').textContent).toBe('3');
    // The root is in the background: still mounted, so its Modal keeps its place under the child.
    expect(drawnUnder(screen.getByTestId('root'), screen.getByTestId('child'))).toBe(true);
    expect(topDialog()).toBe(screen.getByRole('dialog', { name: 'Calibrar' }));

    back('grand');
    expect(screen.getByTestId('depth').textContent).toBe('2');
    // The child is on top again: the root came back UNDER it, not over it.
    expect(drawnUnder(screen.getByTestId('root'), screen.getByTestId('child'))).toBe(true);
    expect(topDialog()).toBe(screen.getByRole('dialog', { name: 'Balança' }));
    expect(screen.getByTestId('child-back-button')).toBeTruthy();

    back('child');
    vi.useRealTimers();
    expect(screen.getByTestId('depth').textContent).toBe('1');
    expect(topDialog()).toBe(screen.getByRole('dialog', { name: 'Aparelhos' }));
    expect(screen.getByTestId('root-close-button')).toBeTruthy();
  });
});
