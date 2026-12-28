import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import type * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayRuler } from './DayRuler.native';
import type { DayRulerBlock, DayRulerProps } from './DayRuler.types.native';
import { DAY_RULER_LABELS } from './day-ruler-words.native';
import { Hand } from '../../../__tests__/finger';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { givePointers } from '../ScheduleGrid/__tests__/native-drag.fixture';
import { windowOf } from '../ScheduleGrid/__tests__/native-grid.native';

let hand: Hand;

const at = (suffix: string): HTMLElement => screen.getByTestId(`dr-${suffix}`);
/** The track starts at 0 and gives an hour 50 px, from 06:00. */
const x = (hour: number): number => (hour - 6) * 50;

const HELD: DayRulerBlock = { id: 'p1', start: 8, end: 14, label: '08:00–14:00', tone: 'plan', movable: true, resizable: true };
const NEW: DayRulerBlock = { ...HELD, id: 'p2', start: 9, end: 15, label: '09:00–15:00' };
const dayOf = (...blocks: DayRulerBlock[]): DayRulerProps['rows'] => [
  { id: 'ana', label: 'Ana', blocks },
  { id: 'bia', label: 'Bia', blocks: [] },
];

/** What a finger holds of the bar, and at which hour. The end is the layer round the mouse's handle. */
const PARTS = [
  ['its middle', () => at('block-p1'), 10],
  ['its end', () => at('handle-r-p1').parentElement as Element, 14],
] as const;

/** A ruler a finger may drag on, whose host changes it while the finger is down. */
function day() {
  const on = { onCreate: vi.fn(), onMove: vi.fn(), onResize: vi.fn(), onBlockClick: vi.fn() };
  const tree = (more: Partial<DayRulerProps>): React.JSX.Element => (
    <UiProvider theme={{ mode: 'light' }}>
      <DayRuler
        {...on}
        rows={dayOf(HELD)}
        labels={DAY_RULER_LABELS['pt-BR']}
        aria-label="Day"
        dataTestId="dr"
        touchDrag="always"
        {...more}
      />
    </UiProvider>
  );
  const { rerender } = render(tree({}));
  return {
    on,
    change: (more: Partial<DayRulerProps>) => rerender(tree(more)),
    expectNothingSaid: () => {
      for (const report of Object.values(on)) expect(report).not.toHaveBeenCalled();
    },
  };
}

const land = (on: Element, hour: number): void => hand.down(0, on, x(hour), 20);
const slideTo = (hour: number): void => hand.move(0, x(hour), 20);

/** A finger that rests on `on` until it holds. */
function hold(on: Element, hour: number): Element {
  land(on, hour);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
  return on;
}

/**
 * The finger lifts, and the browser clicks what is there now unless the lift
 * was refused. The lift goes to what was held, on the page or not.
 */
function liftOver(held: Element, on: () => Element): void {
  const lift = vi.fn<(event: Event) => void>();
  held.addEventListener('touchend', lift, { once: true });
  hand.up(0);
  expect(lift).toHaveBeenCalledTimes(1);
  if (!lift.mock.calls[0]![0].defaultPrevented) fireEvent.click(on());
}

describe('DayRuler (native) that changes under a finger', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    windowOf(1280);
    givePointers();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0, x: 0, width: 1000, right: 1000, top: 0, y: 0, height: 40, bottom: 40,
    } as DOMRect);
    hand = new Hand();
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe.each(PARTS)('and holds a bar by %s', (_part, on, hour) => {
    it('opens the bar it holds, not the one that came on top of it', () => {
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      const { on: said, change } = day();
      const held = hold(on(), hour);
      change({ rows: dayOf(HELD, NEW) });
      liftOver(held, () => at('block-p2'));
      expect(said.onBlockClick.mock.calls).toEqual([['p1']]);
      // As a tap gives it: with no ring.
      expect(focus).toHaveBeenCalledExactlyOnceWith({ focusVisible: false });
      expect(focus.mock.contexts[0]).toBe(at('block-p1'));
    });

    it('opens the bar it holds when its hours went from under the finger', () => {
      const { on: said, change } = day();
      const held = hold(on(), hour);
      change({ rows: dayOf({ ...HELD, start: 18, end: 22 }) });
      liftOver(held, () => at('track-ana'));
      expect(said.onBlockClick.mock.calls).toEqual([['p1']]);
      expect(said.onMove).not.toHaveBeenCalled();
      expect(said.onResize).not.toHaveBeenCalled();
    });

    it('opens nothing when its row went from under the finger', () => {
      const { change, expectNothingSaid } = day();
      const held = hold(on(), hour);
      vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue({ left: 0, width: 1000, top: 40, height: 40 } as DOMRect);
      change({ rows: [...dayOf(HELD)].reverse() });
      liftOver(held, () => at('track-bia'));
      expectNothingSaid();
    });

    it('opens nothing once the ruler is read-only, and the next press opens', () => {
      const { on: said, change, expectNothingSaid } = day();
      const held = hold(on(), hour);
      change({ readOnly: true });
      liftOver(held, () => at('block-p1'));
      expectNothingSaid();
      // A key's press, or a mouse's.
      fireEvent.click(at('block-p1'));
      expect(said.onBlockClick.mock.calls).toEqual([['p1']]);
    });

    it('reports nothing when the bar is gone', () => {
      const { change, expectNothingSaid } = day();
      const held = hold(on(), hour);
      slideTo(hour + 2);
      change({ rows: dayOf() });
      liftOver(held, () => at('track-ana'));
      expectNothingSaid();
    });
  });

  it('opens the bar at the next tap after a drag was given up', () => {
    const { on, change } = day();
    const held = hold(at('block-p1'), 10);
    change({ readOnly: true });
    liftOver(held, () => at('block-p1'));
    land(held, 10);
    liftOver(held, () => at('block-p1'));
    expect(on.onBlockClick.mock.calls).toEqual([['p1']]);
  });

  it('asks nothing of a lift the browser no longer lets it refuse, as while it scrolls', () => {
    const { change } = day();
    const held = hold(at('block-p1'), 10);
    change({ readOnly: true });
    const lift = createEvent.touchEnd(held, { touches: [], changedTouches: [{ identifier: 0, target: held, pageX: x(10), pageY: 20, force: 1 }], cancelable: false });
    const refuse = vi.spyOn(lift, 'preventDefault');
    fireEvent(held, lift);
    expect(refuse).not.toHaveBeenCalled();
  });

  it.each([['where it was held', 10], ['further along', 13]])('creates nothing for a person who is gone, let go %s', (_where, hour) => {
    const { change, expectNothingSaid } = day();
    const held = hold(at('track-bia'), 10);
    if (hour !== 10) slideTo(hour);
    change({ rows: dayOf(HELD).slice(0, 1) });
    liftOver(held, () => at('track-ana'));
    expectNothingSaid();
  });
});
