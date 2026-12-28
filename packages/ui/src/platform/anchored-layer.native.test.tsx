/**
 * The props of `AnchoredLayer` that no screen shows: react-native-web drops
 * VoiceOver's escape and has no soft keyboard, so both are read off or told here.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text } from 'react-native';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AnchoredLayer } from './anchored-layer.native';
import { drawnAt, layOut, type LaidOut } from './__tests__/laid-out';
import { clickAt, goBack, standAt, tapAt } from './__tests__/pressed-layer';
import { tap } from '../__tests__/press.native';
import { usePressOpen, usePressTrigger } from './press-trigger.native';

const overlap = vi.hoisted(() => vi.fn(() => 0));
const escapes = vi.hoisted(() => vi.fn<(escape: () => void) => void>());
vi.mock('./keyboard-overlap.native', () => ({
  useKeyboardOverlap: () => ({ overlap: overlap(), onLayout: () => undefined }),
}));
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const { forwardRef, createElement } = await import('react');
  const View = forwardRef<unknown, { onAccessibilityEscape?: () => void }>((props, ref) => {
    if (props.onAccessibilityEscape) escapes(props.onAccessibilityEscape);
    return createElement(actual.View as React.ElementType, { ...props, ref });
  });
  View.displayName = 'View';
  return { ...actual, View };
});

/** Until the next test, whose `beforeEach` takes it back. */
const raiseKeyboard = (height: number): void => void overlap.mockReturnValue(height);

let layout: LaidOut;
beforeEach(() => {
  overlap.mockReturnValue(0);
  escapes.mockClear();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => layout.undo());

const WORD = <Text testID="word">Mesa 4</Text>;

function Layered({ onClose, child = WORD }: { onClose?: () => void; child?: React.ReactElement }): React.JSX.Element {
  const { open, toggle, close } = usePressOpen(undefined, onClose);
  const trigger = usePressTrigger({
    child,
    open,
    active: true,
    onToggle: toggle,
    testID: 'trigger',
    namesChild: false,
    hugs: true,
    wholeBox: false,
  });
  return (
    <>
      {trigger.element}
      <AnchoredLayer open={open} onDismiss={close} trigger={trigger} side="bottom" gap={8} edgeGap={16} label="Mesa" testID="layer">
        {({ room }) => <Text testID="room">{`${room.width}x${room.height}`}</Text>}
      </AnchoredLayer>
    </>
  );
}

const openAt = (y: number, onClose?: () => void, child?: React.ReactElement): void => {
  render(<Layered onClose={onClose} child={child} />);
  standAt('word', 100, y);
  fireEvent.click(screen.getByTestId('trigger'));
};
const topOf = (): number => drawnAt(screen.getByTestId('layer-panel')).top;

it('closes on the way out of a screen reader that has no Back', async () => {
  const onClose = vi.fn();
  openAt(200, onClose);
  expect(escapes).toHaveBeenCalled();
  React.act(() => escapes.mock.lastCall?.[0]());
  await waitFor(() => expect(screen.queryByTestId('layer')).toBeNull());
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('keeps the panel over the keyboard, and leaves it that much less room', async () => {
  raiseKeyboard(250);
  openAt(200);
  // Under the trigger it would end at 328, past the 302 the keyboard leaves.
  await waitFor(() => expect(topOf()).toBe(92));
  expect(screen.getByTestId('room').textContent).toBe('288x286');
});

it('closes once for a press on the trigger under it, and for one outside', async () => {
  const onClose = vi.fn();
  openAt(200, onClose);
  await waitFor(() => expect(topOf()).toBe(228));
  tapAt('layer-backdrop', 110, 210);
  await waitFor(() => expect(screen.queryByTestId('layer')).toBeNull());
  expect(onClose).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByTestId('trigger'));
  tapAt('layer-backdrop', 300, 500);
  await waitFor(() => expect(screen.queryByTestId('layer')).toBeNull());
  expect(onClose).toHaveBeenCalledTimes(2);
});

it('presses the trigger under it with a mouse that follows a finger, and not from outside it', async () => {
  const onPress = vi.fn();
  openAt(200, undefined, <Pressable testID="word" onPress={onPress}><Text>Mesa 4</Text></Pressable>);
  const pressed: number[] = [];
  for (const [x, y] of [[110, 210], [300, 500]] as const) {
    await waitFor(() => expect(topOf()).toBe(228));
    tap(screen.getByTestId('layer-backdrop'));
    await waitFor(() => expect(screen.queryByTestId('layer')).toBeNull());
    fireEvent.click(screen.getByTestId('trigger'));
    await waitFor(() => expect(topOf()).toBe(228));
    onPress.mockClear();
    clickAt(screen.getByTestId('layer-backdrop'), x, y);
    await waitFor(() => expect(screen.queryByTestId('layer')).toBeNull());
    pressed.push(onPress.mock.calls.length);
    fireEvent.click(screen.getByTestId('trigger'));
  }
  expect(pressed).toEqual([1, 0]);
});

it('is a dialog with the name it is given, and closes on Back', async () => {
  openAt(200);
  expect(screen.getByRole('dialog', { name: 'Mesa' })).toBeTruthy();
  goBack();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});
