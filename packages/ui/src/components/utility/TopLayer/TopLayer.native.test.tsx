import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { BackHandler, Pressable, Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TopLayer, useEscapeKey } from './TopLayer.native';

/** THE NATIVE `TopLayer`: a `Modal` over everything, closed by Escape (react-native-web) or Back. */
afterEach(() => {
  vi.restoreAllMocks();
});

function Layer({ open = true, onClose = () => undefined }: { open?: boolean; onClose?: () => void }): React.JSX.Element {
  const close = React.useRef<React.ElementRef<typeof Pressable> | null>(null);
  return (
    <TopLayer open={open} onClose={onClose} label="Câmera" initialFocusRef={close} dataTestId="layer">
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
    expect(screen.getByTestId('layer').getAttribute('aria-label')).toBe('Câmera');
  });

  it('focuses the way out when it opens', () => {
    render(<Layer />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fechar câmera' }));
  });

  it('closes on Escape through the Modal', () => {
    const onClose = vi.fn();
    render(<Layer onClose={onClose} />);
    fireEvent.keyUp(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('draws nothing while closed', () => {
    render(<Layer open={false} />);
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
