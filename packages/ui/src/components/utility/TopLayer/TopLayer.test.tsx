import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MODAL_STACK_Z_INDEX_STEP, stackedOverlayZIndex } from '../../../tokens/layers';
import { TopLayer, useEscapeKey } from './TopLayer';

/** THE WEB `TopLayer`: above the modal stack, in `document.body`, Escape consumed, focus on the way out. */
const theme = createTheme();

function Layer({ open = true, onClose = () => undefined }: { open?: boolean; onClose?: () => void }): React.JSX.Element {
  const close = React.useRef<HTMLButtonElement | null>(null);
  return (
    <ThemeProvider theme={theme}>
      <div style={{ transform: 'translateX(0)' }} data-testid="host">
        <TopLayer open={open} onClose={onClose} label="Câmera" initialFocusRef={close} dataTestId="layer">
          <button ref={close} type="button">Fechar câmera</button>
        </TopLayer>
      </div>
    </ThemeProvider>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TopLayer (web)', () => {
  it('mounts a named modal dialog in document.body, out of the host that opened it', () => {
    render(<Layer />);
    const layer = screen.getByRole('dialog', { name: 'Câmera' });
    expect(layer).toBe(screen.getByTestId('layer'));
    expect(layer.getAttribute('aria-modal')).toBe('true');
    expect(document.body.contains(layer)).toBe(true);
    expect(screen.getByTestId('host').contains(layer)).toBe(false);
  });

  it('sits one stack step above stackedOverlayZIndex, over every panel and its menus', () => {
    render(<Layer />);
    const z = Number(screen.getByTestId('layer').style.zIndex);
    expect(z).toBe(stackedOverlayZIndex(theme) + MODAL_STACK_Z_INDEX_STEP);
    expect(screen.getByTestId('layer').style.position).toBe('fixed');
  });

  it('focuses the way out when it opens', () => {
    render(<Layer />);
    // eslint-disable-next-line test-flakiness/no-focus-check -- the layer focuses its initial control in a mount effect, which render flushes inside act.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fechar câmera' }));
  });

  it('closes on Escape and consumes it: a listener under it never hears the key', () => {
    const onClose = vi.fn();
    const below = vi.fn();
    // eslint-disable-next-line test-flakiness/no-global-state-mutation -- a listener below the layer, removed in this test, proves Escape stops at the layer.
    window.addEventListener('keydown', below);
    render(<Layer onClose={onClose} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Fechar câmera' }), { key: 'Escape' });
    // eslint-disable-next-line test-flakiness/no-global-state-mutation -- removes the listener added above.
    window.removeEventListener('keydown', below);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(below).not.toHaveBeenCalled();
  });

  it('draws nothing and hears nothing while closed', () => {
    const onClose = vi.fn();
    render(<Layer open={false} onClose={onClose} />);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('layer')).toBeNull();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('useEscapeKey (web)', () => {
  function Pane({ onEscape, ignoreInsideDialog }: { onEscape: () => void; ignoreInsideDialog?: boolean }): React.JSX.Element {
    useEscapeKey(onEscape, { active: true, ignoreInsideDialog });
    return (
      <>
        <input aria-label="pane" />
        <div role="dialog">
          <input aria-label="dialog field" />
        </div>
      </>
    );
  }

  it('leaves a key that landed in a dialog to that dialog, when asked', () => {
    const onEscape = vi.fn();
    render(<Pane onEscape={onEscape} ignoreInsideDialog />);
    fireEvent.keyDown(screen.getByLabelText('dialog field'), { key: 'Escape' });
    expect(onEscape).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByLabelText('pane'), { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('hears every Escape otherwise, and no other key', () => {
    const onEscape = vi.fn();
    render(<Pane onEscape={onEscape} />);
    fireEvent.keyDown(screen.getByLabelText('dialog field'), { key: 'Escape' });
    fireEvent.keyDown(screen.getByLabelText('pane'), { key: 'Enter' });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });
});
