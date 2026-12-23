import { act, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { host, middleOf, standRows, targetIn, type Place } from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';
import { Hand } from '../../../__tests__/finger';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';

/** Far enough for a browser to call it a drag, and still inside the 94 px of a day. */
const DRIFTS = [16, 30];

let hand: Hand;

/** The finger lifts, and the browser makes a click of it unless the lift was refused. */
const liftAsABrowser = (on: Element): void => {
  const lifts: Event[] = [];
  on.addEventListener('touchend', (event) => void lifts.push(event), { once: true });
  hand.up(0);
  if (lifts.every((event) => !event.defaultPrevented)) fireEvent.click(on);
};

/** A finger rests on `from`, goes over `through`, comes back to `from` with a drift inside it, and lifts. */
const holdAndDrift = (on: Element, from: Place, drift: number, through: readonly Place[] = []): void => {
  const [x, y] = middleOf(...from);
  hand.down(0, on, x, y);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
  for (const place of through) hand.move(0, ...middleOf(...place));
  if (drift > 0) hand.move(0, x + drift, y);
  liftAsABrowser(on);
};

describe('ScheduleGrid (native) held and lifted in place by a finger', () => {
  beforeEach(() => {
    hand = new Hand();
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', LayoutObserver);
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

  it.each(DRIFTS)('creates on the day it held after a drift of %i px inside it, as a mouse does', (drift) => {
    const { on, props } = host();
    draw({ ...props, touchDrag: 'always' });
    holdAndDrift(targetIn('ana', 0), ['ana', 0], drift);
    expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('ana', [0]);
    expect(on.onBlockClick).not.toHaveBeenCalled();
  });

  it('gives the focus to the block the host puts there, as a tap does', () => {
    const { props } = host();
    const { again } = draw({ ...props, touchDrag: 'always' });
    holdAndDrift(targetIn('ana', 0), ['ana', 0], 16);
    const made = { id: 'new', label: '11:00–19:00', tone: 'plan' } as const;
    again({ ...props, touchDrag: 'always', cell: (rowId, day) => (rowId === 'ana' && day === 0 ? { blocks: [made] } : { blocks: [] }) });
    // eslint-disable-next-line test-flakiness/no-focus-check -- the render is synchronous and the clock is stopped: a wait would hang.
    expect(document.activeElement).toBe(at('block-new'));
  });

  it.each(DRIFTS)('opens the block it held after a drift of %i px on its own day', (drift) => {
    const { on, props } = host();
    draw({ ...props, touchDrag: 'always' });
    holdAndDrift(at('block-s1'), ['ana', 1], drift);
    expect(on.onBlockClick).toHaveBeenCalledExactlyOnceWith('s1');
    expect(on.onMove).not.toHaveBeenCalled();
  });

  it('leaves a lift with no drift to the click that follows it, and reports it once', () => {
    const { on, props } = host();
    draw({ ...props, touchDrag: 'always' });
    holdAndDrift(targetIn('ana', 0), ['ana', 0], 0);
    holdAndDrift(at('block-s1'), ['ana', 1], 0);
    expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('ana', [0]);
    expect(on.onBlockClick).toHaveBeenCalledExactlyOnceWith('s1');
  });

  it('copies nothing and opens nothing when an edge is dropped on the block’s own day, as on the web', () => {
    const { on, props } = host();
    draw({ ...props, touchDrag: 'always' });
    holdAndDrift(at('grip-r-s1'), ['ana', 1], 16);
    expect([on.onCopy, on.onMove, on.onCreate, on.onBlockClick].flatMap((spy) => spy.mock.calls)).toEqual([]);
  });

  it('opens nothing when the block went to another day and came back, as on the web', () => {
    const { on, props } = host();
    draw({ ...props, touchDrag: 'always' });
    holdAndDrift(at('block-s1'), ['ana', 1], 16, [['ana', 2]]);
    expect([on.onMove, on.onBlockClick].flatMap((spy) => spy.mock.calls)).toEqual([]);
  });
});
