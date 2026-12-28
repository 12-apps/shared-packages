import { act, cleanup, fireEvent } from '@testing-library/react';
import type * as React from 'react';
import type * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { host, middleOf, standRows, targetIn, type Place } from './__tests__/native-drag.fixture';
import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';
import { Hand } from '../../../__tests__/finger';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';

const pressables = vi.hoisted((): ReactNative.PressableProps[] => []);

/** A device by its name: nothing of ours hears the page around the grid. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const Pressable = (props: ReactNative.PressableProps & React.RefAttributes<ReactNative.View>): React.JSX.Element => {
    pressables.push(props);
    return <actual.Pressable {...props} />;
  };
  return { ...actual, Pressable, Platform: { ...actual.Platform, OS: 'ios' } };
});

let hand: Hand;
const rest = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
const land = (place: Place): void => hand.down(0, targetIn(...place), ...middleOf(...place));
const slideTo = (...place: Place): void => hand.move(0, ...middleOf(...place));
/** Another finger, on what the first one holds. */
const joinedOn = (place: Place): void => hand.down(1, targetIn(...place), ...middleOf(...place));
/** Another finger, on the page and off the grid. */
const beside = (): void => hand.down(1, document.body, 20, 900);
/** The finger lifts. A device presses what the finger landed on just BEFORE it says that the touch ended. */
const lift = (finger: number, pressed?: Element): void => {
  if (pressed) fireEvent.click(pressed);
  hand.up(finger);
};
/** The days scroll again as soon as nothing is held. */
const scrolls = (): boolean => getComputedStyle(at('scroll')).overflowX !== 'hidden';
const PLACES: [string, Place][] = [
  ['a "+"', ['ana', 5]],
  ['a block', ['ana', 1]],
];

/** What the block of this appointment was last drawn with. */
const drawnAs = (testID: string): ReactNative.PressableProps | undefined =>
  pressables.filter((props) => props.testID === testID).at(-1);

/** The grid with a finger's drag on, and what it reported in all. */
const open = (): { reported: () => unknown[] } => {
  const { on, props } = host();
  draw({ ...props, touchDrag: 'always' });
  return { reported: () => Object.values(on).flatMap((call) => call.mock.calls) };
};

describe('ScheduleGrid (native) under the fingers of a phone', () => {
  beforeEach(() => {
    hand = new Hand();
    pressables.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(390);
    standRows();
  });
  afterEach(() => {
    hand.lift();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe.each(PLACES)('with a second finger beside the grid while one is on %s', (_what, place) => {
    it.each([
      ['before the hold', 100, LONG_PRESS_MS],
      ['after it', LONG_PRESS_MS, LONG_PRESS_MS],
      ['at once, and both lift before the hold', 20, 20],
    ])('reports nothing when it lands %s, whichever lifts first, and the next tap once', (_when, wait, after) => {
      const { reported } = open();
      const target = targetIn(...place);
      for (const isSecondFirst of [true, false]) {
        land(place);
        rest(wait);
        beside();
        rest(after);
        if (isSecondFirst) lift(1);
        lift(0, target);
        if (!isSecondFirst) lift(1);
      }
      expect(reported()).toEqual([]);
      land(place);
      lift(0, target);
      expect(reported()).toHaveLength(1);
    });

    it('never holds when it landed before the time was up', () => {
      open();
      land(place);
      beside();
      rest(LONG_PRESS_MS);
      expect(scrolls()).toBe(true);
    });

    it('reports nothing of two fingers on it, and takes a key’s press and the next held tap once each', () => {
      const { reported } = open();
      const target = targetIn(...place);
      land(place);
      rest(LONG_PRESS_MS);
      joinedOn(place);
      lift(0);
      // The press waits for the last finger on it.
      lift(1, target);
      expect(reported()).toEqual([]);
      fireEvent.click(target);
      expect(reported()).toHaveLength(1);
      land(place);
      rest(LONG_PRESS_MS);
      lift(0, target);
      expect(reported()).toHaveLength(2);
    });
  });

  it('puts a moved block back where it was at the next move after another finger touched the page', () => {
    const { reported } = open();
    land(['ana', 1]);
    rest(LONG_PRESS_MS);
    slideTo('ana', 5);
    beside();
    lift(1);
    expect(scrolls()).toBe(false);
    slideTo('ana', 6);
    expect(scrolls()).toBe(true);
    lift(0);
    expect(reported()).toEqual([]);
  });

  describe('where a view cannot say its place (React Native before 0.82)', () => {
    let method: PropertyDescriptor;
    beforeEach(() => {
      method = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect') ?? {};
      Object.defineProperty(Element.prototype, 'getBoundingClientRect', { ...method, value: undefined });
    });
    afterEach(() => {
      Object.defineProperty(Element.prototype, 'getBoundingClientRect', method);
    });

    it.each(PLACES)('never holds %s, and still takes a plain tap of it once', (_what, place) => {
      const { reported } = open();
      const target = targetIn(...place);
      land(place);
      rest(LONG_PRESS_MS - 1);
      const drawn = at('scroll').outerHTML;
      rest(1);
      expect(at('scroll').outerHTML).toBe(drawn);
      slideTo('ana', 6);
      lift(0);
      expect(reported()).toEqual([]);
      land(place);
      lift(0, target);
      expect(reported()).toHaveLength(1);
    });

    it('still moves a block by a screen reader’s action', () => {
      const { reported } = open();
      const block = drawnAs('sg-block-s1');
      const asked = { nativeEvent: { actionName: 'moveOn' } } as ReactNative.AccessibilityActionEvent;
      act(() => block?.onAccessibilityAction?.(asked));
      expect(reported()).toEqual([['s1', 'ana', 2]]);
    });
  });
});
