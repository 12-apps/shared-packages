import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { ModalLayer } from './modal-layer.native';
import { pressWithMouse, tap } from '../__tests__/press.native';

function Layer({ open = true, onRequestDismiss, children }: { open?: boolean; onRequestDismiss?: () => void; children: React.ReactNode }): React.JSX.Element {
  return (
    <ModalLayer open={open} onRequestDismiss={onRequestDismiss} backdrop={{ testID: 'b' }} layerStyle={{ flex: 1 }} liftStyle={() => null}>
      <View testID="paper">{children}</View>
    </ModalLayer>
  );
}

const BUTTONS = (
  <>
    <Pressable testID="first"><Text>Um</Text></Pressable>
    <Pressable testID="last"><Text>Dois</Text></Pressable>
  </>
);
const holdsFocus = async (testID: string): Promise<void> => {
  await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId(testID)));
};

const moveFocusTo = (node: HTMLElement): void => {
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- every caller waits, in `holdsFocus`, for where the trap sends it.
    node.focus();
  });
};

/** Where Tab lands past the last stop, and Shift+Tab before the first: react-native-web's two brackets around the modal. */
const bracket = (side: 'before' | 'after'): HTMLElement => {
  const trap = screen.getByRole('dialog').parentElement;
  return (side === 'before' ? trap?.previousElementSibling : trap?.nextElementSibling) as HTMLElement;
};

describe('ModalLayer (native), where the focus goes on react-native-web', () => {
  it('opens on the first thing in the paper that takes it, and goes round without the backdrop', async () => {
    render(<Layer>{BUTTONS}</Layer>);
    await holdsFocus('first');
    moveFocusTo(bracket('before'));
    await holdsFocus('last');
    moveFocusTo(bracket('after'));
    await holdsFocus('first');
  });

  it('opens on a text field that comes first', async () => {
    render(<Layer><TextInput testID="field" />{BUTTONS}</Layer>);
    await holdsFocus('field');
  });

  it('opens on the modal itself when nothing inside takes it', async () => {
    render(<Layer><Text>Aviso</Text></Layer>);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('dialog').parentElement));
  });

  it('gives the focus back to what opened it', async () => {
    const page = (open: boolean): React.ReactElement => (
      <>
        <Pressable testID="opener"><Text>Abrir</Text></Pressable>
        <Layer open={open}>{BUTTONS}</Layer>
      </>
    );
    const { rerender } = render(page(false));
    moveFocusTo(screen.getByTestId('opener'));
    rerender(page(true));
    await holdsFocus('first');
    rerender(page(false));
    await holdsFocus('opener');
  });

  it('gives the focus back to what opened it when the paper takes focus in its own mount effect', async () => {
    function TakesFocus(): React.JSX.Element {
      const ref = React.useRef<View | null>(null);
      React.useEffect(() => {
        // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- the paper under test moves focus itself, as the SequenceResolver's title does.
        (ref.current as unknown as HTMLElement | null)?.focus();
      }, []);
      return <View ref={ref} testID="own-title" {...({ tabIndex: -1 } as object)} />;
    }
    const page = (open: boolean): React.ReactElement => (
      <>
        <Pressable testID="opener"><Text>Abrir</Text></Pressable>
        <Layer open={open}><TakesFocus />{BUTTONS}</Layer>
      </>
    );
    const { rerender } = render(page(false));
    moveFocusTo(screen.getByTestId('opener'));
    rerender(page(true));
    await holdsFocus('own-title');
    rerender(page(false));
    await holdsFocus('opener');
  });
});

describe('ModalLayer (native), a press outside the paper', () => {
  it('dismisses once by mouse and once by touch, and the click after the touch is cancelled', () => {
    const dismiss = vi.fn();
    render(<Layer onRequestDismiss={dismiss}>{BUTTONS}</Layer>);
    pressWithMouse(screen.getByTestId('b'));
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(tap(screen.getByTestId('b'))).toEqual({ clickFollows: false });
    expect(dismiss).toHaveBeenCalledTimes(2);
  });

  it('swallows the press when there is no way out, the card that renders the layer included', () => {
    const card = vi.fn();
    render(<Pressable onPress={card}><Layer>{BUTTONS}</Layer></Pressable>);
    pressWithMouse(screen.getByTestId('b'));
    expect(tap(screen.getByTestId('b'))).toEqual({ clickFollows: false });
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    expect(card).not.toHaveBeenCalled();
    expect(screen.getByTestId('paper')).toBeInTheDocument();
  });
});
