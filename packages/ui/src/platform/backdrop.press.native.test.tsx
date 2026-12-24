/** The `Backdrop` where a mouse follows a finger, and what an anchored layer reads from the same press. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Pressable } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Backdrop } from './backdrop.native';
import { tap } from '../__tests__/press.native';

const backdrop = (): HTMLElement => screen.getByTestId('b');

/** One press of a mouse as a browser sends it, pointer event included, at a point of the window. */
function clickAt(target: HTMLElement, x = 0, y = 0): void {
  const at = { clientX: x, clientY: y, pageX: x, pageY: y, button: 0 };
  fireEvent.pointerDown(target, { ...at, pointerType: 'mouse' });
  fireEvent.mouseDown(target, at);
  act(() => {
    fireEvent.mouseUp(target, at);
    fireEvent.click(target, at);
  });
}

describe('Backdrop (native), a mouse after a finger', () => {
  it('answers the first press of the mouse after a tap, and each one after it, once', () => {
    const onPress = vi.fn();
    render(<Backdrop testID="b" onPress={onPress} />);
    const answered = [tap, clickAt, clickAt].map((press) => {
      press(backdrop());
      return onPress.mock.calls.length;
    });
    expect(answered).toEqual([1, 2, 3]);
    expect(onPress.mock.calls).toEqual([[], [], []]);
  });

  it('keeps that press from a Pressable it is written in', () => {
    const outer = vi.fn();
    render(<Pressable onPress={outer}><Backdrop testID="b" onPress={() => undefined} /></Pressable>);
    tap(backdrop());
    clickAt(backdrop());
    expect(outer).not.toHaveBeenCalled();
  });

  it('tells where on it each of the two landed', () => {
    const onPressAt = vi.fn();
    render(<Backdrop testID="b" onPressAt={onPressAt} />);
    vi.spyOn(backdrop(), 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 300, 500));
    clickAt(backdrop(), 60, 220);
    tap(backdrop());
    clickAt(backdrop(), 60, 220);
    const places = onPressAt.mock.calls.map(([, at]) => at as unknown);
    expect([places[0], places[2]]).toEqual([{ x: 50, y: 200 }, { x: 50, y: 200 }]);
  });

  it('does not answer a click that a press elsewhere left on it, as when a finger opened what it is part of', () => {
    const onPress = vi.fn();
    render(<Backdrop testID="b" onPress={onPress} />);
    fireEvent.click(backdrop());
    expect(onPress).not.toHaveBeenCalled();
  });
});
