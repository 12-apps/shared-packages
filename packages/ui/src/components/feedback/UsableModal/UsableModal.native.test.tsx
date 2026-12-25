import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModalStackProvider, StackedModal } from '../StackedModal/StackedModal.native';
import { SURFACE_EXIT_MS, UsableModal } from './UsableModal.native';
import { pressWithMouse } from '../../../__tests__/press.native';

/**
 * THE NATIVE `UsableModal`: THE SHEET AT 390, THE STACKED PANEL AT 1280.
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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Install({ open = true, onClose = () => undefined }: { open?: boolean; onClose?: () => void }): React.JSX.Element {
  return (
    <UsableModal
      open={open}
      onClose={onClose}
      title="Instalar aparelho"
      closeLabel="Fechar"
      backLabel="Voltar"
      footer={<button type="button">Continuar</button>}
      dataTestId="install"
    >
      passo 1
    </UsableModal>
  );
}

describe('UsableModal (native) at 390: the bottom sheet', () => {
  it('opens the edge-to-edge sheet with a grip, the title, the body and the pinned footer', () => {
    setWindowWidth(390);
    render(<Install />);
    expect(screen.getAllByTestId('install-grip')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Instalar aparelho' })).toBeTruthy();
    expect(screen.getByText('passo 1')).toBeTruthy();
    expect(screen.getByTestId('install-footer').textContent).toBe('Continuar');
    // No stacked panel's back arrow or header bar on the sheet.
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('install-header')).toBeNull();
  });

  it('closes from the ✕ and from the backdrop', () => {
    setWindowWidth(390);
    const onClose = vi.fn();
    render(<Install onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    pressWithMouse(screen.getByTestId('install-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('draws no footer bar when the footer is empty', () => {
    setWindowWidth(390);
    render(
      <UsableModal open onClose={() => undefined} title="T" backLabel="Voltar" footer={false} dataTestId="install">
        x
      </UsableModal>,
    );
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('install-footer')).toBeNull();
  });
});

describe('UsableModal (native) at 1280: the stacked panel', () => {
  it('opens the panel with its bar, its ✕, the body and the pinned footer', () => {
    setWindowWidth(1280);
    const onClose = vi.fn();
    render(<Install onClose={onClose} />);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('install-grip')).toBeNull();
    expect(screen.getByTestId('install-title').textContent).toBe('Instalar aparelho');
    expect(screen.getByTestId('install-content').textContent).toBe('passo 1');
    expect(screen.getByTestId('install-footer').textContent).toBe('Continuar');
    fireEvent.click(screen.getByTestId('install-close-button'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("joins a host's stack: over the host's panel it goes Back", () => {
    setWindowWidth(1280);
    const onClose = vi.fn();
    render(
      <ModalStackProvider>
        <StackedModal open onClose={() => undefined} navigationTitle="Aparelhos" backLabel="Voltar" dataTestId="hub">
          hub
        </StackedModal>
        <Install onClose={onClose} />
      </ModalStackProvider>,
    );
    fireEvent.click(screen.getByTestId('install-back-button'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('UsableModal (native): the surface is held while open', () => {
  it('keeps the sheet when the window widens mid-task, and asks again on the next opening', () => {
    vi.useFakeTimers();
    setWindowWidth(390);
    const { rerender } = render(<Install />);
    setWindowWidth(1280);
    expect(screen.getAllByTestId('install-grip')).toHaveLength(1);

    rerender(<Install open={false} />);
    act(() => {
      vi.advanceTimersByTime(SURFACE_EXIT_MS + 10);
    });
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- the exit timer was advanced inside act above, so the removal is already done.
    expect(screen.queryByTestId('install')).toBeNull();

    rerender(<Install open />);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('install-grip')).toBeNull();
    expect(screen.getByTestId('install-title')).toBeTruthy();
  });

  it('honours a fixed layout whatever the width', () => {
    setWindowWidth(1280);
    render(
      <UsableModal open layout="sheet" onClose={() => undefined} title="T" backLabel="Voltar" dataTestId="install">
        x
      </UsableModal>,
    );
    expect(screen.getAllByTestId('install-grip')).toHaveLength(1);
  });
});

describe('UsableModal (native): the dialog is named by its title', () => {
  it.each([390, 1280])('at %ipx, sheet or panel, the dialog carries the title as its name', (width) => {
    setWindowWidth(width);
    render(<Install />);
    expect(screen.getByRole('dialog', { name: 'Instalar aparelho' })).toBeTruthy();
  });
});
