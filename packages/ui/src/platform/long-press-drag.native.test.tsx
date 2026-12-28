import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { touch } from './__tests__/touch.fixture';
import { LONG_PRESS_MS, useLongPressDrag } from './long-press-drag.native';

const on = { onHold: vi.fn(), onMove: vi.fn(), onDrop: vi.fn(), onCancel: vi.fn() };

/** A thing inside a thing, on a surface. */
function Board({ enabled = true }: { enabled?: boolean }): React.JSX.Element {
  const surface = React.useRef<View | null>(null);
  const drag = useLongPressDrag<string>({ enabled, surface, ...on });
  return (
    <View ref={surface} testID="surface" {...drag.surfaceProps} style={drag.surfaceStyle}>
      <View testID="outer" onTouchStart={(event) => drag.land(event, 'outer')}>
        <View testID="inner" onTouchStart={(event) => drag.land(event, 'inner')} />
      </View>
      <View testID="state" aria-label={drag.held ? 'held' : 'free'} />
      <Pressable testID="let-go" onPress={drag.cancel} />
    </View>
  );
}

const inner = (): HTMLElement => screen.getByTestId('inner');
const state = (): string | null => screen.getByTestId('state').getAttribute('aria-label');
const rest = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
const land = (): void => touch(inner(), 'touchstart', [100, 100], 1000);
const hold = (): void => {
  land();
  rest(LONG_PRESS_MS);
};

describe('useLongPressDrag', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    touch(document.body, 'touchend', [0, 0], 9000);
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('holds the innermost thing once the finger has rested, and not a moment before', () => {
    render(<Board />);
    land();
    rest(LONG_PRESS_MS - 1);
    expect(on.onHold).not.toHaveBeenCalled();
    rest(1);
    expect(on.onHold).toHaveBeenCalledExactlyOnceWith('inner');
    expect(state()).toBe('held');
  });

  it('follows the finger in the page’s own coordinates, and drops when it lifts', () => {
    render(<Board />);
    hold();
    touch(inner(), 'touchmove', [130, 110], 1500);
    touch(inner(), 'touchmove', [160, 180], 1600);
    expect(on.onMove.mock.calls).toEqual([[{ x: 130, y: 110 }], [{ x: 160, y: 180 }]]);
    touch(inner(), 'touchend', [160, 180], 1700);
    expect(on.onDrop).toHaveBeenCalledExactlyOnceWith({ x: 160, y: 180 }, 'inner');
    expect(on.onCancel).not.toHaveBeenCalled();
    expect(state()).toBe('free');
  });

  it.each([
    ['up or down', [100, 120]],
    ['sideways', [80, 100]],
  ] as const)('leaves a finger that moves %s first to the scroll', (_way, to) => {
    render(<Board />);
    land();
    touch(inner(), 'touchmove', to, 1100);
    rest(LONG_PRESS_MS);
    touch(inner(), 'touchmove', [300, 300], 1600);
    touch(inner(), 'touchend', [300, 300], 1700);
    for (const call of Object.values(on)) expect(call).not.toHaveBeenCalled();
  });

  it('waits out the tremble of a resting finger', () => {
    render(<Board />);
    land();
    touch(inner(), 'touchmove', [102, 101], 1100);
    rest(LONG_PRESS_MS);
    expect(on.onHold).toHaveBeenCalledOnce();
  });

  it('is a tap when it lifts early, and drops where it is when it lifts where it was held', () => {
    render(<Board />);
    land();
    touch(inner(), 'touchend', [100, 100], 1100);
    rest(LONG_PRESS_MS);
    expect(on.onHold).not.toHaveBeenCalled();
    hold();
    touch(inner(), 'touchend', [100, 100], 1600);
    expect(on.onDrop).toHaveBeenCalledExactlyOnceWith({ x: 100, y: 100 }, 'inner');
    expect(on.onCancel).not.toHaveBeenCalled();
    expect(state()).toBe('free');
  });

  it('gives up the wait when a second finger lands', () => {
    render(<Board />);
    land();
    touch(inner(), 'touchstart', [200, 100], 1100, [[100, 100], [200, 100]]);
    rest(LONG_PRESS_MS);
    expect(on.onHold).not.toHaveBeenCalled();
  });

  it('lets go when the system takes the touch, at rest or while it drags', () => {
    render(<Board />);
    hold();
    touch(inner(), 'touchcancel', [100, 100], 1500);
    expect(on.onCancel).toHaveBeenCalledTimes(1);
    hold();
    touch(inner(), 'touchmove', [140, 100], 1500);
    touch(inner(), 'touchcancel', [140, 100], 1600);
    expect(on.onCancel).toHaveBeenCalledTimes(2);
    expect(on.onDrop).not.toHaveBeenCalled();
  });

  it('lets go when it is told to: the rest of that touch does nothing', () => {
    render(<Board />);
    hold();
    touch(inner(), 'touchmove', [140, 100], 1500);
    fireEvent.click(screen.getByTestId('let-go'));
    expect(on.onCancel).toHaveBeenCalledOnce();
    on.onMove.mockClear();
    touch(inner(), 'touchmove', [180, 100], 1600);
    touch(inner(), 'touchend', [180, 100], 1700);
    expect(on.onMove).not.toHaveBeenCalled();
    expect(on.onDrop).not.toHaveBeenCalled();
  });

  it('lets go when it is turned off, and when it leaves the page', () => {
    const { rerender, unmount } = render(<Board />);
    hold();
    rerender(<Board enabled={false} />);
    expect(on.onCancel).toHaveBeenCalledTimes(1);
    touch(document.body, 'touchend', [0, 0], 1700);
    rerender(<Board />);
    hold();
    unmount();
    expect(on.onCancel).toHaveBeenCalledTimes(2);
  });

  it('never holds while it is off, and leaves the page’s own touch alone', () => {
    render(<Board enabled={false} />);
    hold();
    expect(on.onHold).not.toHaveBeenCalled();
    expect(getComputedStyle(screen.getByTestId('surface')).userSelect).not.toBe('none');
  });

  describe('in a browser', () => {
    /** Whether the page's own answer to a finger that moves, or to its menu, was stopped. */
    const scrollStopped = (): boolean => {
      const heard = vi.fn((event: Event) => event.defaultPrevented);
      screen.getByTestId('surface').parentElement?.addEventListener('touchmove', heard, { once: true });
      touch(inner(), 'touchmove', [100, 100], 1500);
      return heard.mock.results[0]?.value === true;
    };
    const menuStopped = (): boolean => {
      const event = createEvent.contextMenu(inner());
      fireEvent(inner(), event);
      return event.defaultPrevented;
    };

    it('keeps the page still only while something is held', () => {
      render(<Board />);
      land();
      expect(scrollStopped()).toBe(false);
      rest(LONG_PRESS_MS);
      expect(scrollStopped()).toBe(true);
    });

    it('opens no menu and selects no words under a resting finger', () => {
      render(<Board />);
      expect(menuStopped()).toBe(false);
      land();
      expect(menuStopped()).toBe(true);
      expect(screen.getByTestId('surface')).toHaveStyle({ userSelect: 'none' });
    });
  });
});
