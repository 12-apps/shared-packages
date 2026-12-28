import { act, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { host, middleOf, standRows, type Place } from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';
import { Hand } from '../../../__tests__/finger';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';

/** One day across, and one person down: a scroll not taken off lands on the next cell. */
const SCROLLED = { x: 100, y: 70 };

/** Where a finger on that cell is on the page, which has scrolled. */
const onPage = (...place: Place): [number, number] => {
  const [x, y] = middleOf(...place);
  return [x + SCROLLED.x, y + SCROLLED.y];
};

let hand: Hand;
/** A finger holds the block, carries it from one cell to the other, and lifts. */
const carry = (from: Place, to: Place): void => {
  hand.down(0, at('block-s1'), ...onPage(...from));
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
  hand.move(0, ...onPage(...to));
  hand.up(0);
};

describe('ScheduleGrid (native) on a page that has scrolled', () => {
  beforeEach(() => {
    hand = new Hand();
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    vi.stubGlobal('scrollX', SCROLLED.x);
    vi.stubGlobal('scrollY', SCROLLED.y);
    windowOf(1280);
    standRows();
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('drops a finger’s move on the cell under the finger', () => {
    const { on, props } = host();
    draw({ ...props, touchDrag: 'always' });
    carry(['ana', 1], ['ana', 5]);
    expect(on.onMove).toHaveBeenCalledExactlyOnceWith('s1', 'ana', 5);
  });
});
