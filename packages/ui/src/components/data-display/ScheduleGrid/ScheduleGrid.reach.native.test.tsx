import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { at, draw, LayoutObserver, layOut, windowOf } from './__tests__/native-grid.native';

/** One day of 152 px with its gap, and what scrolls: seven days, their gaps and the narrow total. */
const DAY = 158;
const REACH = 7 * 152 + 40 + 7 * 6;

const scroller = (): HTMLElement => at('scroll');
// eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: `layOut` pins every width
const scrolled = (): number => scroller().scrollLeft;
const scrollTo = (left: number): void => {
  // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the subject is scrolling itself: `layOut` pins every width
  scroller().scrollLeft = left;
  fireEvent.scroll(scroller());
};
/** Whole layout pass of a pane `width` wide, in the order a device may send it. */
async function settle(width: number, inner: number): Promise<void> {
  await layOut(at('').firstElementChild as Element, { width, height: 300 });
  await layOut(scroller(), { width: width - 146, height: 300 });
  await layOut(scroller().firstElementChild as Element, { width: inner, height: 300 });
}
/** jsdom does not work out `:focus-visible`: the browser's verdict is supplied. */
const reach = (day: number, how: 'key' | 'mouse' = 'key'): void => {
  const plus = at(`cell-bia-${day}`).querySelector('[role="button"]') as HTMLElement;
  vi.spyOn(plus, 'matches').mockImplementation((selector) => how === 'key' && selector === ':focus-visible');
  fireEvent.focusIn(plus);
};

describe('ScheduleGrid (native): the day the keyboard reaches', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('comes whole into view with its ring, from either edge', async () => {
    draw({ onCreate: vi.fn() });
    await settle(704, REACH);
    reach(6);
    expect(scrolled()).toBe(7 * DAY - 558);
    fireEvent.scroll(scroller());
    reach(2);
    expect(scrolled()).toBe(2 * DAY - 6);
  });

  it('stays where it is when it is whole already, when a mouse focused it, and when the days fit', async () => {
    draw({ onCreate: vi.fn() });
    await settle(704, REACH);
    scrollTo(100);
    reach(1);
    expect(scrolled()).toBe(100);
    reach(6, 'mouse');
    expect(scrolled()).toBe(100);
    await settle(1280, 1080);
    reach(6);
    expect(scrolled()).toBe(100);
  });

  it('the "+" is never what a press lands on: a mouse takes it away, and its click with it', () => {
    draw({ onCreate: vi.fn() });
    const plus = screen.getAllByTestId('icon-Add').map((icon) => getComputedStyle(icon).pointerEvents);
    expect(plus.length).toBeGreaterThan(0);
    expect(new Set(plus)).toEqual(new Set(['none']));
  });
});
