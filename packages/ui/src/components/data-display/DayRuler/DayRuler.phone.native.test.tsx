import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayRuler } from './DayRuler.native';
import { DAY_RULER_LABELS } from './day-ruler-words.native';
import { Hand } from '../../../__tests__/finger';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { windowOf } from '../ScheduleGrid/__tests__/native-grid.native';

/** A device by its name: nothing of ours hears the page around the ruler. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  return { ...actual, Platform: { ...actual.Platform, OS: 'ios' } };
});

let hand: Hand;
const at = (suffix: string): HTMLElement => screen.getByTestId(`dr-${suffix}`);
/** The track starts at 0 and gives an hour 50 px, from 06:00. */
const x = (hour: number): number => (hour - 6) * 50;
const rest = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

/** What a finger lands on, at which hour, and what one held there and lifted reports. */
const PLACES = [
  ['a bar', () => at('block-p1'), 10, ['onBlockClick', 'p1']],
  ['a bar’s end', () => at('handle-r-p1').parentElement as Element, 14, ['onBlockClick', 'p1']],
  ['empty track', () => at('create-bia'), 10, ['onCreate', 'bia', 10, 14]],
] as const;

/** Where the other finger lands. */
const SECONDS = [
  ['off the ruler', () => document.body, 900],
  ['on another row', () => at('track-caio'), 100],
] as const;

const land = (finger: number, target: Element, ...place: [number, number]): void => hand.down(finger, target, ...place);
const slide = (...place: [number, number]): void => hand.move(0, ...place);
const liftSecond = (): void => hand.up(1);
/** The finger lifts. A device presses the bar it landed on just BEFORE it says that the touch ended. */
const lift = (from: Element): void => {
  fireEvent.click(from);
  hand.up(0);
};

const on = { onCreate: vi.fn(), onMove: vi.fn(), onResize: vi.fn(), onBlockClick: vi.fn() };
const reported = (): unknown[] => Object.entries(on).flatMap(([name, call]) => call.mock.calls.map((args) => [name, ...args]));

describe('DayRuler (native) under two fingers of a phone', () => {
  beforeEach(() => {
    hand = new Hand();
    vi.useFakeTimers();
    windowOf(390);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 1000, top: 0, height: 40 } as DOMRect);
    render(
      <UiProvider theme={{ mode: 'light' }}>
        <DayRuler
          {...on}
          rows={[
            { id: 'ana', label: 'Ana', blocks: [{ id: 'p1', start: 8, end: 14, label: '08:00–14:00', tone: 'plan', movable: true, resizable: true }] },
            { id: 'bia', label: 'Bia', blocks: [] },
            { id: 'caio', label: 'Caio', blocks: [] },
          ]}
          labels={DAY_RULER_LABELS['pt-BR']}
          dataTestId="dr"
          touchDrag="always"
        />
      </UiProvider>,
    );
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe.each(SECONDS)('with a second finger %s', (_where, second, y) => {
    describe.each(PLACES)('while one is on %s', (_what, first, hour, held) => {
      it.each([
        ['before the hold', 100, LONG_PRESS_MS],
        ['after it', LONG_PRESS_MS, LONG_PRESS_MS],
        ['at once, and both lift before the hold', 20, 20],
      ])('reports nothing when it lands %s, whichever lifts first, and the next hold once', (_when, wait, after) => {
        const from = first();
        for (const isSecondFirst of [true, false]) {
          land(0, from, x(hour), 20);
          rest(wait);
          land(1, second(), x(20), y);
          rest(after);
          if (isSecondFirst) liftSecond();
          lift(from);
          if (!isSecondFirst) liftSecond();
          rest(1);
        }
        expect(reported()).toEqual([]);
        land(0, from, x(hour), 20);
        rest(LONG_PRESS_MS);
        lift(from);
        expect(reported()).toEqual([held]);
      });
    });

    it('opens the bar at the next tap, once', () => {
      const bar = at('block-p1');
      land(0, bar, x(10), 20);
      land(1, second(), x(20), y);
      liftSecond();
      lift(bar);
      land(0, bar, x(10), 20);
      lift(bar);
      expect(reported()).toEqual([['onBlockClick', 'p1']]);
    });

    it('moves nothing that was already on its way', () => {
      const bar = at('block-p1');
      land(0, bar, x(10), 20);
      rest(LONG_PRESS_MS);
      slide(x(12), 20);
      land(1, second(), x(20), y);
      slide(x(13), 20);
      lift(bar);
      liftSecond();
      expect(reported()).toEqual([]);
    });
  });
});
