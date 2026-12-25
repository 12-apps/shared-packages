import { act, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DRAGS, heardOf, LIVE_WEEK, LOST, NEW_HOURS, type Drag } from './__tests__/gone.fixture';
import { givePointers, host, middleOf, pressAndMove, standRows, targetIn } from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';
import type { ScheduleGridProps } from './ScheduleGrid.types.native';
import { Hand } from '../../../__tests__/finger';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';

let hand: Hand;
/** A finger held long enough to drag; the answer lets go. */
const holdAt = (on: Element, day: number): (() => void) => {
  hand.down(0, on, ...middleOf('ana', day));
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
  return () => hand.up(0);
};

/** A live week: `again` is the host's next answer. */
function week() {
  const { on, props } = host();
  const live = { ...props, ...LIVE_WEEK, touchDrag: 'always' } as const;
  const { again } = draw(live);
  return { heard: () => heardOf(on), again: (next: Partial<ScheduleGridProps>) => again({ ...live, ...next }) };
}

/** Each hand carries a drag, and returns how it lets go. */
const HANDS = [
  ['finger', ([name, from, [rowId, day]]: Drag) => {
    const letGo = holdAt(name === 'create' ? targetIn('ana', 2) : at(from), name === 'create' ? 2 : 1);
    hand.move(0, ...middleOf(rowId, day));
    return letGo;
  }],
  ['mouse', ([name, from, [rowId, day]]: Drag) => {
    pressAndMove(name === 'create' ? targetIn('ana', 2) : at(from), [at(`cell-${rowId}-${day}`)]);
    return () => void fireEvent.pointerUp(document.body);
  }],
] as const;

describe('ScheduleGrid (native) and a live host that takes away what is dragged', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
    standRows();
    givePointers();
    hand = new Hand();
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('lets the days scroll again once a block held in place is gone', () => {
    const { heard, again } = week();
    const letGo = holdAt(at('block-s1'), 1);
    again({ groups: [] });
    again({});
    const goesOn = fireEvent(at('block-s1'), new Event('touchmove', { bubbles: true, cancelable: true }));
    letGo();
    expect(goesOn).toBe(true);
    expect(heard()).toEqual({});
  });

  describe.each(HANDS)('by a %s', (_hand, carry) => {
    it.each(LOST)('hears nothing of a %s that lost %s, there or back again', (_drag, _what, drag, next) => {
      for (const isBack of [false, true]) {
        const { heard, again } = week();
        const letGo = carry(drag);
        again(next);
        if (isBack) again({});
        letGo();
        expect(heard()).toEqual({});
        cleanup();
      }
    });

    it.each(DRAGS)('hears of a %s whose block changed its hours under it', (...drag) => {
      const { heard, again } = week();
      const letGo = carry(drag as unknown as Drag);
      again(NEW_HOURS);
      letGo();
      expect(heard()).toEqual(drag[3]);
    });
  });
});
