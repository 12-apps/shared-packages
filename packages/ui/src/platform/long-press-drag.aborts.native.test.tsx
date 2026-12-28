import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LONG_PRESS_MS, useLongPressDrag } from './long-press-drag.native';
import { Hand } from '../__tests__/finger';

const on = { onHold: vi.fn(), onMove: vi.fn(), onDrop: vi.fn(), onCancel: vi.fn() };
let hand: Hand;

/** One thing on a surface, and a place on the page beside it. */
function Board(): React.JSX.Element {
  const surface = React.useRef<View | null>(null);
  const drag = useLongPressDrag<string>({ enabled: true, surface, ...on });
  return (
    <View>
      <View ref={surface} testID="surface" {...drag.surfaceProps}>
        <View testID="thing" onTouchStart={(event) => drag.land(event, 'thing')} />
      </View>
      <View testID="beside" />
      <View testID="state" aria-label={drag.held ? 'held' : 'free'} />
    </View>
  );
}

const state = (): string | null => screen.getByTestId('state').getAttribute('aria-label');
const hold = (): void => {
  hand.down(0, screen.getByTestId('thing'), 100, 100);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
};
/** The held finger goes to that x. */
const slide = (x: number): void => hand.move(0, x, 100);
/** A second finger comes down. */
const second = (where: string): void => hand.down(1, screen.getByTestId(where), 300, 100);
const leave = (finger: number): void => hand.up(finger);
const tap = (): void => hand.down(0, screen.getByTestId('surface'), 100, 100);

describe('useLongPressDrag, let go of while the finger is still down', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    hand = new Hand();
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  describe.each(['surface', 'beside'])('by a second finger on the %s', (where) => {
    it.each([
      ['first', [0, 1]],
      ['second', [1, 0]],
    ] as const)('abandons a drag that has moved, whichever finger lifts first (the %s)', (_which, order) => {
      render(<Board />);
      hold();
      slide(140);
      expect(on.onMove).toHaveBeenCalledOnce();
      second(where);
      expect(on.onCancel).toHaveBeenCalledOnce();
      expect(state()).toBe('free');
      slide(180);
      order.forEach((finger) => leave(finger));
      expect(on.onMove).toHaveBeenCalledOnce();
      expect(on.onDrop).not.toHaveBeenCalled();
      expect(on.onCancel).toHaveBeenCalledOnce();
    });

    it('drops nothing when it lands before the held thing has moved', () => {
      render(<Board />);
      hold();
      second(where);
      slide(140);
      leave(1);
      slide(180);
      leave(0);
      expect(on.onDrop).not.toHaveBeenCalled();
      expect(on.onCancel).toHaveBeenCalledOnce();
    });
  });

  describe('by Escape', () => {
    /** Escape pressed in the page: whether it was kept from everything else that listens for it. */
    const escape = (): boolean => {
      const event = createEvent.keyDown(document.body, { key: 'Escape' });
      const heard = vi.fn();
      document.body.addEventListener('keydown', heard, { once: true });
      fireEvent(document.body, event);
      document.body.removeEventListener('keydown', heard);
      return event.defaultPrevented && heard.mock.calls.length === 0;
    };

    it.each([
      ['at rest', []],
      ['after it moved', [140]],
    ] as const)('abandons what is held, %s, and the key goes no further', (_when, moves) => {
      render(<Board />);
      hold();
      moves.forEach((x) => slide(x));
      expect(escape()).toBe(true);
      expect(on.onCancel).toHaveBeenCalledOnce();
      expect(state()).toBe('free');
      slide(180);
      leave(0);
      expect(on.onMove).toHaveBeenCalledTimes(moves.length);
      expect(on.onDrop).not.toHaveBeenCalled();
      expect(on.onCancel).toHaveBeenCalledOnce();
    });

    it('leaves no click when the finger lifts where it was held, and the next tap is one', () => {
      render(<Board />);
      /** Whether the browser is told that this lift is not a click. */
      const refused = (): boolean => {
        const heard = vi.fn((event: Event) => event.defaultPrevented);
        document.addEventListener('touchend', heard, { once: true });
        leave(0);
        return heard.mock.results[0]?.value === true;
      };
      hold();
      escape();
      expect(refused()).toBe(true);
      tap();
      expect(refused()).toBe(false);
    });

    it('takes no other key, and leaves Escape to the page with nothing held or once the board has left', () => {
      const { unmount } = render(<Board />);
      expect(escape()).toBe(false);
      hold();
      fireEvent.keyDown(document.body, { key: 'a' });
      expect(state()).toBe('held');
      leave(0);
      expect(escape()).toBe(false);
      hold();
      unmount();
      expect(escape()).toBe(false);
    });
  });

  it('holds and drops again once every finger has lifted', () => {
    render(<Board />);
    hold();
    slide(140);
    second('surface');
    leave(1);
    leave(0);
    on.onCancel.mockClear();
    hold();
    slide(160);
    leave(0);
    expect(on.onMove).toHaveBeenLastCalledWith({ x: 160, y: 100 });
    expect(on.onDrop).toHaveBeenCalledOnce();
    expect(on.onCancel).not.toHaveBeenCalled();
  });
});
