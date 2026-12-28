import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { BackHandler, Pressable, Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TopLayer, useEscapeKey } from './TopLayer.native';

/** THE NATIVE `TopLayer`: a `Modal` over everything, closed by Escape (react-native-web) or Back. */
afterEach(() => {
  vi.restoreAllMocks();
});

const noop = (): void => undefined;

interface LayerProps {
  open?: boolean;
  onClose?: () => void;
  closeOnEscape?: boolean;
}

function Layer({ open = true, onClose = noop, closeOnEscape }: LayerProps): React.JSX.Element {
  const close = React.useRef<React.ElementRef<typeof Pressable> | null>(null);
  return (
    <TopLayer open={open} onClose={onClose} closeOnEscape={closeOnEscape} label="Câmera" initialFocusRef={close} dataTestId="layer">
      <Pressable ref={close} role="button" aria-label="Fechar câmera" onPress={onClose}>
        <Text>x</Text>
      </Pressable>
    </TopLayer>
  );
}

describe('TopLayer (native)', () => {
  it('opens as a modal holding the caller children, named by its label', () => {
    render(<Layer />);
    expect(screen.getByRole('dialog').contains(screen.getByTestId('layer'))).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Câmera' })).toBeTruthy();
  });

  it('focuses the way out when it opens', () => {
    render(<Layer />);
    // eslint-disable-next-line test-flakiness/no-focus-check -- the layer focuses its initial control in a mount effect, which render flushes inside act.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fechar câmera' }));
  });

  it('focuses the way out when it opens over another layer, past its own first control', async () => {
    function Two({ open }: { open: boolean }): React.JSX.Element {
      const close = React.useRef<React.ElementRef<typeof Pressable> | null>(null);
      return (
        <TopLayer open onClose={noop} label="Entrega">
          <Pressable role="button" aria-label="Sob a camada" />
          <TopLayer open={open} onClose={noop} label="Câmera" initialFocusRef={close}>
            <Pressable role="button" aria-label="Primeiro" />
            <Pressable ref={close} role="button" aria-label="Fechar câmera" />
          </TopLayer>
        </TopLayer>
      );
    }
    const { rerender } = render(<Two open={false} />);
    rerender(<Two open />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fechar câmera' })).toHaveFocus());
  });

  it('closes on Escape through the Modal', () => {
    const onClose = vi.fn();
    render(<Layer onClose={onClose} />);
    fireEvent.keyUp(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('leaves Escape and Back to the caller with closeOnEscape off, and its own way out still closes', () => {
    const onClose = vi.fn();
    render(<Layer onClose={onClose} closeOnEscape={false} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.keyUp(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar câmera' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('draws nothing while closed', () => {
    render(<Layer open={false} />);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('layer')).toBeNull();
  });
});

describe('useEscapeKey (native)', () => {
  it("listens to Android's Back while active, and consumes it", () => {
    const remove = vi.fn();
    const add = vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    const onEscape = vi.fn();
    function Pane({ active }: { active: boolean }): null {
      useEscapeKey(onEscape, { active });
      return null;
    }
    const { rerender } = render(<Pane active />);
    expect(add).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
    const listener = add.mock.calls[0]?.[1] as () => boolean;
    expect(listener()).toBe(true);
    expect(onEscape).toHaveBeenCalledTimes(1);
    rerender(<Pane active={false} />);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
