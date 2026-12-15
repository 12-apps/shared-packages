/**
 * A `TopLayer` opened FROM a `StackedModal` panel — a viewfinder over a sheet —
 * owns the focus and Escape while it is open: the panel's focus trap does not
 * pull the focus back, and Escape never closes the panel under it (FUT-6992).
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StackedModal, StackedModalProvider } from '../../../feedback/StackedModal';
import { TopLayer } from '../TopLayer';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function PanelWithLayer({
  onPanelClose,
  closeOnEscape,
}: {
  onPanelClose: () => void;
  closeOnEscape?: boolean;
}): React.JSX.Element {
  const [scanning, setScanning] = React.useState(false);
  const close = React.useRef<HTMLButtonElement | null>(null);
  return (
    <StackedModalProvider>
      <StackedModal open onClose={onPanelClose} navigationTitle="Leitor" closeLabel="Fechar" backLabel="Voltar">
        <button type="button" onClick={() => setScanning(true)}>Ler código</button>
        <TopLayer
          open={scanning}
          onClose={() => setScanning(false)}
          label="Câmera"
          initialFocusRef={close}
          closeOnEscape={closeOnEscape}
          dataTestId="layer"
        >
          <button ref={close} type="button" onClick={() => setScanning(false)}>Fechar câmera</button>
        </TopLayer>
      </StackedModal>
    </StackedModalProvider>
  );
}

function openLayer(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Ler código' }));
}

describe('TopLayer over a StackedModal panel (web)', () => {
  it('takes the focus to its way out, and keeps it from the panel under it', () => {
    vi.useFakeTimers();
    // MUI's focus trap only pulls the focus back while the document has it; jsdom's never does.
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    render(<PanelWithLayer onPanelClose={() => undefined} />);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    openLayer();
    // The panel's own trap focuses its first control after 100 ms, and MUI's trap re-checks on an interval.
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    // eslint-disable-next-line test-flakiness/no-focus-check -- fake timers have run every focus timer and interval above; nothing is pending.
    expect(screen.getByRole('button', { name: 'Fechar câmera' })).toHaveFocus();
    // Tab past the layer's last control leaves the focus on the page (as a
    // browser does when the portal is the last thing in the body): the trap
    // that takes it back is the layer's, never the panel's under it.
    act(() => {
      // eslint-disable-next-line test-flakiness/await-async-events -- HTMLElement.blur() is the DOM's own synchronous call, not a user-event.
      (document.activeElement as HTMLElement).blur();
      vi.advanceTimersByTime(200);
    });
    // eslint-disable-next-line test-flakiness/no-focus-check -- the traps' 50 ms interval was advanced inside act above.
    expect(screen.getByTestId('layer').contains(document.activeElement)).toBe(true);
  });

  it('closes on Escape alone: the panel under it stays open', () => {
    const onPanelClose = vi.fn();
    render(<PanelWithLayer onPanelClose={onPanelClose} />);
    openLayer();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Fechar câmera' }), { key: 'Escape' });
    expect(onPanelClose).not.toHaveBeenCalled();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- the layer closes on the keydown's own state update, flushed by fireEvent.
    expect(screen.queryByTestId('layer')).toBeNull();
  });

  it('with closeOnEscape off, Escape closes neither the layer nor the panel', () => {
    const onPanelClose = vi.fn();
    render(<PanelWithLayer onPanelClose={onPanelClose} closeOnEscape={false} />);
    openLayer();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Fechar câmera' }), { key: 'Escape' });
    expect(onPanelClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('layer')).toBeInTheDocument();
  });
});
