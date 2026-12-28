import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LONG_PRESS_MS, useLongPressDrag } from './long-press-drag.native';
import { Hand } from '../__tests__/finger';

const on = { onHold: vi.fn(), onMove: vi.fn(), onDrop: vi.fn(), onCancel: vi.fn() };
let hand: Hand;

/** One thing on a surface, and the rest of the page beside it. */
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
const rest = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
const land = (): void => hand.down(0, screen.getByTestId('thing'), 100, 100);
const other = (finger: number, where: string): void => hand.down(finger, screen.getByTestId(where), 300, 100 * finger);
const leave = (finger: number): void => hand.up(finger);
/** The finger lifts: whether the browser is told that it is not a click. */
const isLiftRefused = (finger: number): boolean => {
  const heard = vi.fn((event: Event) => event.defaultPrevented);
  document.addEventListener('touchend', heard, { once: true });
  hand.up(finger);
  return heard.mock.results[0]?.value === true;
};

const WHERE = ['thing', 'surface', 'beside'];
const LIFTS = [
  ['the second', [1, 0]],
  ['the held one', [0, 1]],
] as const;
const cases = WHERE.flatMap((where) => LIFTS.map(([which, order]) => ({ where, which, order })));

describe('useLongPressDrag, with a second finger anywhere on the page', () => {
  beforeEach(() => {
    hand = new Hand();
    vi.useFakeTimers();
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it.each(cases)('lets go at once and drops nothing: on the $where, neither moves, $which lifts first', ({ where, order }) => {
    render(<Board />);
    land();
    rest(LONG_PRESS_MS);
    other(1, where);
    expect(state()).toBe('free');
    expect(on.onCancel).toHaveBeenCalledOnce();
    order.forEach((finger) => leave(finger));
    expect(on.onDrop).not.toHaveBeenCalled();
    expect(on.onCancel).toHaveBeenCalledOnce();
  });

  it.each(cases)('never holds when it lands before the time is up: on the $where, $which lifts first', ({ where, order }) => {
    render(<Board />);
    land();
    rest(LONG_PRESS_MS / 4);
    other(1, where);
    rest(LONG_PRESS_MS);
    order.forEach((finger) => leave(finger));
    for (const call of Object.values(on)) expect(call).not.toHaveBeenCalled();
  });

  it('never holds a finger whose second came and went before the time was up', () => {
    render(<Board />);
    land();
    other(1, 'beside');
    leave(1);
    rest(LONG_PRESS_MS);
    leave(0);
    for (const call of Object.values(on)) expect(call).not.toHaveBeenCalled();
  });

  it('stays let go of with a third finger, and refuses the click of the lift', () => {
    render(<Board />);
    land();
    rest(LONG_PRESS_MS);
    other(1, 'surface');
    other(2, 'beside');
    leave(1);
    leave(2);
    expect(isLiftRefused(0)).toBe(true);
    expect(on.onDrop).not.toHaveBeenCalled();
    expect(on.onCancel).toHaveBeenCalledOnce();
  });

  it('leaves the second finger’s own tap elsewhere alone, and holds and drops once after it', () => {
    render(<Board />);
    land();
    rest(LONG_PRESS_MS);
    other(1, 'beside');
    expect(isLiftRefused(1)).toBe(false);
    leave(0);
    land();
    rest(LONG_PRESS_MS);
    leave(0);
    expect(on.onDrop).toHaveBeenCalledExactlyOnceWith({ x: 100, y: 100 }, 'thing');
  });

  it('asks nothing of a lift the browser no longer lets it refuse, as while it scrolls', () => {
    render(<Board />);
    land();
    rest(LONG_PRESS_MS);
    const target = screen.getByTestId('thing');
    const changedTouches = [{ identifier: 0, target, pageX: 100, pageY: 100, force: 1 }];
    const lift = createEvent.touchEnd(target, { touches: [], changedTouches, cancelable: false });
    const refuse = vi.spyOn(lift, 'preventDefault');
    fireEvent(target, lift);
    expect(refuse).not.toHaveBeenCalled();
  });

  it('listens to the page only while it is there', () => {
    const heard = vi.spyOn(globalThis, 'addEventListener');
    const forgotten = vi.spyOn(globalThis, 'removeEventListener');
    const touches = (calls: unknown[][]) => calls.filter(([type]) => type === 'touchstart');
    const { unmount } = render(<Board />);
    const added = touches(heard.mock.calls);
    expect(added).toHaveLength(1);
    unmount();
    expect(touches(forgotten.mock.calls)).toEqual(added);
    vi.restoreAllMocks();
  });
});
