import { act, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { givePointers, host, middleOf, pressAndMove, standRows, targetIn, type Place } from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';
import { Hand } from '../../../__tests__/finger';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';

let hand: Hand;

/** Each drag the grid has: what it starts on, where that is, and an open day it can end on (not today: jsdom loses that cell's top colour with the ghost). */
const DRAGS: readonly (readonly [name: string, on: () => Element, from: Place, to: Place])[] = [
  ['create', () => targetIn('bia', 3), ['bia', 3], ['bia', 5]],
  ['copy', () => at('grip-l-s1'), ['ana', 1], ['ana', 0]],
  ['move', () => at('block-s1'), ['ana', 1], ['bia', 5]],
];

/** What the grid draws, its styles in one order: jsdom puts a value that came back last. */
const drawn = (): string =>
  at('').innerHTML.replace(/style="([^"]*)"/g, (_whole, style: string) => style.split(/; ?/).filter(Boolean).sort().join(';'));

/** A grid a finger may drag on, and how to see that a drag left nothing behind. */
function week() {
  const { on, props } = host();
  const { again } = draw({ ...props, touchDrag: 'always' });
  const before = drawn();
  return {
    again: (next: Parameters<typeof again>[0]) => again({ ...props, touchDrag: 'always', ...next }),
    expectNoTrace: () => expect(drawn()).toBe(before),
    expectNothingSaid: () => {
      for (const call of Object.values(on)) expect(call).not.toHaveBeenCalled();
    },
  };
}

/** A finger that has carried what is on `on` over to `to`, and is still down. */
function carry(on: Element, from: Place, to: Place): void {
  const before = drawn();
  hand.down(0, on, ...middleOf(...from));
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
  hand.move(0, ...middleOf(...to));
  expect(drawn()).not.toBe(before);
}

describe('ScheduleGrid (native) drags that are abandoned', () => {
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

  it.each(DRAGS)('a finger’s %s ends with nothing reported when a second finger lands', (_name, on, from, to) => {
    const { expectNoTrace, expectNothingSaid } = week();
    carry(on(), from, to);
    hand.down(1, at('cell-ana-6'), ...middleOf('ana', 6));
    expectNoTrace();
    hand.up(1);
    hand.up(0);
    expectNothingSaid();
    expectNoTrace();
  });

  it.each(DRAGS)('a finger’s %s ends with nothing reported when Escape is pressed', (_name, on, from, to) => {
    const { expectNoTrace, expectNothingSaid } = week();
    carry(on(), from, to);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expectNoTrace();
    hand.up(0);
    expectNothingSaid();
    expectNoTrace();
  });

  describe.each([
    ['read-only', { readOnly: true }],
    ['loading', { loading: true }],
  ])('once the week is %s', (_name, closed) => {
    /** A week, and what it draws while closed with no drag. */
    function closingWeek() {
      const grid = week();
      grid.again(closed);
      const quiet = drawn();
      grid.again({});
      return { ...grid, close: () => grid.again(closed), expectQuiet: () => expect(drawn()).toBe(quiet) };
    }

    it.each(DRAGS)('a finger’s %s reports nothing', (_drag, on, from, to) => {
      const { close, expectQuiet, expectNothingSaid } = closingWeek();
      carry(on(), from, to);
      close();
      expectQuiet();
      hand.up(0);
      expectNothingSaid();
    });

    it.each(DRAGS.flatMap(([name, ...drag]) => (['mouse', 'pen'] as const).map((pointer) => [`${name} by a ${pointer}`, ...drag, pointer] as const)))(
      'a %s reports nothing',
      (_drag, on, _from, [rowId, day], pointer) => {
        const { close, expectQuiet, expectNothingSaid } = closingWeek();
        pressAndMove(on(), [at(`cell-${rowId}-${day}`)], pointer);
        close();
        expectQuiet();
        fireEvent.pointerUp(document.body, { pointerType: pointer });
        expectNothingSaid();
      },
    );
  });
});
