/**
 * Where the native strip scrolls, and when it leaves the scroll to the visitor.
 * jsdom lays nothing out, so each chip's, the strip's and its content's width is
 * reported through the handler they were given, and a scroll through the DOM
 * event react-native-web listens to.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SCROLL_QUIET_MS } from './SettingsLayout.metrics';
import { SettingsSectionChips } from './SettingsSectionChips.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

type Recorded = Record<string, unknown> & {
  onLayout: (event: { nativeEvent: { layout: { width: number } } }) => void;
  onContentSizeChange: (width: number, height: number) => void;
  onScrollBeginDrag: () => void;
  onScroll: (event: unknown) => void;
  onMomentumScrollEnd: (event: unknown) => void;
};
const recorded = new Map<string, Recorded>();

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const record = (name: 'Pressable' | 'ScrollView') =>
    React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      recorded.set(String(props.testID), props as Recorded);
      return React.createElement(actual[name] as React.ElementType, { ...props, ref });
    });
  return { ...actual, Pressable: record('Pressable'), ScrollView: record('ScrollView') };
});

const IDS = ['a', 'b', 'c', 'd', 'e'];
const CHIP_WIDTH = 100;
const STRIP_WIDTH = 200;
/** start 2 + five chips + four gaps of 6 + end 6. */
const CONTENT_WIDTH = 532;
const FURTHEST = CONTENT_WIDTH - STRIP_WIDTH;

const scroll = vi.fn();
const node = (): HTMLElement => screen.getByTestId('s-chips');
/** The widths last laid out: the chips, and the content, which the chips' rounded widths need not add up to. */
const laidOut = new Map<string, number>();
const contentIs = (width: number): void => {
  laidOut.set('content', width);
  act(() => recorded.get('s-chips')!.onContentSizeChange(width, 44));
};
/** Lays out the strip, or a chip and then, once there is one, the content that grew or shrank with it. */
const layout = (id: string, width: number): void => {
  act(() => recorded.get(id)!.onLayout({ nativeEvent: { layout: { width } } }));
  if (id === 's-chips') return;
  const before = laidOut.get(id) ?? -6;
  laidOut.set(id, width);
  const content = laidOut.get('content');
  if (content !== undefined) contentIs(content + width - before);
};

/** Where the browser has the strip, and its sizes, before it reports them. */
const placed = (left: number, content = CONTENT_WIDTH, strip = STRIP_WIDTH): void => {
  Object.defineProperties(node(), {
    scrollLeft: { configurable: true, value: left },
    scrollWidth: { configurable: true, value: content },
    offsetWidth: { configurable: true, value: strip },
  });
};
/** The browser reports the strip at `left`. */
const scrolledTo = (left: number, content?: number, strip?: number): void => {
  placed(left, content, strip);
  vi.advanceTimersByTime(20);
  fireEvent.scroll(node());
};
/** Reports have gone quiet: react-native-web's own last one, then the quiet spell and a frame. */
const settled = (): void => {
  act(() => {
    vi.advanceTimersByTime(400);
  });
};
/** What a device reports, which jsdom cannot scroll to. */
const reported = (x: number, strip: number) => ({
  nativeEvent: { contentOffset: { x }, contentSize: { width: CONTENT_WIDTH }, layoutMeasurement: { width: strip } },
});
const key = (name: string): boolean => fireEvent.keyDown(node(), { key: name });
const wheel = (): boolean => fireEvent.wheel(node(), { deltaX: 30 });
const finger = (): boolean => {
  const touch = { identifier: 0, target: node(), force: 1, clientX: 100, clientY: 20, pageX: 100, pageY: 20 };
  return fireEvent.touchMove(node(), { touches: [touch], changedTouches: [touch] });
};
/** What a visitor can do during a glide that may stop it, or not. */
const GESTURES: [string, () => void][] = [
  ['a key', () => key('ArrowDown')],
  ['a wheel', wheel],
  ['a finger', finger],
];
const targets = (): number[] => scroll.mock.calls.map(([to]) => (to as { left: number }).left);
const behaviors = (): (string | undefined)[] =>
  scroll.mock.calls.map(([to]) => (to as ScrollToOptions).behavior);

const strip = (activeItemId: string, ids: string[] = IDS, spacingUnit?: number) => (
  <UiProvider theme={createUiTheme({ mode: 'light', spacingUnit })}>
    <SettingsSectionChips
      items={ids.map((id) => ({ id, label: id }))}
      activeItemId={activeItemId}
      ariaLabel="Seções"
      testIdPrefix="s"
    />
  </UiProvider>
);

/** The strip mounted, the motion setting answered, and everything laid out; the chips are `short` px less than their rounded widths add up to. */
async function mount(activeItemId: string, short = 0) {
  const view = render(strip(activeItemId));
  await act(async () => {
    await Promise.resolve();
  });
  layout('s-chips', STRIP_WIDTH);
  for (const id of IDS) layout(`s-chip-${id}`, CHIP_WIDTH);
  contentIs(CONTENT_WIDTH - short);
  return view;
}

let motion: (reduced: boolean) => void = () => undefined;
const removed = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  recorded.clear();
  laidOut.clear();
  scroll.mockClear();
  removed.mockClear();
  Object.defineProperty(HTMLElement.prototype, 'scroll', { configurable: true, value: scroll });
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((_: string, listener: typeof motion) => {
    motion = listener;
    return { remove: removed };
  }) as never);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, 'scroll');
});

describe('SettingsSectionChips scroll (native)', () => {
  it('unmounts where the browser has no matchMedia, so no motion listener', async () => {
    vi.mocked(AccessibilityInfo.addEventListener).mockReturnValue(undefined as never);
    const { unmount } = await mount('a');
    expect(() => unmount()).not.toThrow();
  });

  it('centres the open chip once everything is laid out, gliding', async () => {
    await mount('c');
    expect(targets()).toEqual([164]);
    expect(behaviors()).toEqual(['smooth']);
  });

  it('stops at the end of the strip', async () => {
    await mount('e');
    expect(targets()).toEqual([FURTHEST]);
  });

  it('does not move for the first chip', async () => {
    await mount('a');
    expect(targets()).toEqual([]);
  });

  it('jumps under reduced motion, also when it is switched on later', async () => {
    vi.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const { rerender, unmount } = await mount('c');
    expect(behaviors()).toEqual(['auto']);
    motion(false);
    rerender(strip('e'));
    expect(behaviors()).toEqual(['auto', 'smooth']);
    motion(true);
    rerender(strip('a'));
    expect(behaviors()).toEqual(['auto', 'smooth', 'auto']);
    unmount();
    expect(removed).toHaveBeenCalledTimes(1);
  });

  it('jumps until the system has said whether motion is reduced', () => {
    render(strip('c'));
    layout('s-chips', STRIP_WIDTH);
    for (const id of IDS) layout(`s-chip-${id}`, CHIP_WIDTH);
    contentIs(CONTENT_WIDTH);
    expect(behaviors()).toEqual(['auto']);
  });

  it('jumps when the system cannot say', async () => {
    vi.mocked(AccessibilityInfo.isReduceMotionEnabled).mockRejectedValue(new Error('unavailable'));
    await mount('c');
    expect(behaviors()).toEqual(['auto']);
  });

  it('centres again when a chip before it, or the strip, changes width', async () => {
    await mount('c');
    scrolledTo(164);
    settled();
    layout('s-chip-a', CHIP_WIDTH + 40);
    layout('s-chips', STRIP_WIDTH - 20);
    expect(targets()).toEqual([164, 204, 214]);
  });

  it('does not restart for a layout that leaves the target where it was, on its way or there', async () => {
    await mount('c');
    layout('s-chip-e', CHIP_WIDTH + 40);
    scrolledTo(164);
    settled();
    layout('s-chip-e', CHIP_WIDTH);
    expect(targets()).toEqual([164]);
  });

  it('never takes its own scroll for the visitor’s', async () => {
    await mount('c');
    for (const left of [40, 90, 164]) scrolledTo(left);
    settled();
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164, 204]);
  });

  it('does not take a pause between two reports for the end of its scroll', async () => {
    await mount('c');
    scrolledTo(40);
    act(() => void vi.advanceTimersByTime(200));
    scrolledTo(90);
    act(() => void vi.advanceTimersByTime(200));
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164, 204]);
  });

  it('lets a report that a busy thread held up come before the verdict', async () => {
    await mount('c');
    recorded.get('s-chips')!.onScroll(reported(90, STRIP_WIDTH));
    vi.advanceTimersByTime(SCROLL_QUIET_MS);
    recorded.get('s-chips')!.onScroll(reported(120, STRIP_WIDTH));
    vi.advanceTimersByTime(100);
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164, 204]);
  });

  it('has arrived on the nearest device pixel, and stays there when that is reported twice', async () => {
    await mount('c');
    scrolledTo(163.4);
    settled();
    scrolledTo(163.4);
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164, 204]);
  });

  it('gives a new scroll its own time to start', async () => {
    const { rerender } = await mount('c');
    scrolledTo(164);
    act(() => void vi.advanceTimersByTime(340));
    rerender(strip('d'));
    settled();
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164, 270, 310]);
  });

  describe('once the visitor has the strip', () => {
    it.each<[string, () => void]>([
      ['a scroll at rest', () => (scrolledTo(164), settled(), scrolledTo(300))],
      ['a scroll at rest to the very end', () => (scrolledTo(164), settled(), scrolledTo(FURTHEST))],
      [
        'a slow scroll at rest, a pixel at a time',
        () => {
          scrolledTo(164);
          settled();
          for (const left of [163, 162]) scrolledTo(left);
        },
      ],
      ['a drag', () => recorded.get('s-chips')!.onScrollBeginDrag()],
      ['a scroll that stopped short with no gesture seen', () => (scrolledTo(90), scrolledTo(50), settled())],
      ...GESTURES.map(([name, gesture]): [string, () => void] => [
        `${name} that stopped its scroll short`,
        () => (scrolledTo(90), gesture(), scrolledTo(50), settled()),
      ]),
      ['a key before its scroll was reported at all', () => (key('ArrowLeft'), settled())],
    ])('by %s, leaves it alone until the open section changes', async (_, visit) => {
      const { rerender } = await mount('c');
      visit();
      layout('s-chip-a', CHIP_WIDTH + 40);
      settled();
      expect(targets()).toEqual([164]);
      rerender(strip('d'));
      expect(targets()).toEqual([164, 310]);
    });

    it('takes it back when the sections change, not when the host rebuilds the same ones', async () => {
      const { rerender } = await mount('c');
      scrolledTo(300);
      settled();
      rerender(strip('c', [...IDS]));
      layout('s-chip-a', CHIP_WIDTH + 1);
      expect(targets()).toEqual([164]);
      rerender(strip('c', ['b', 'c', 'd', 'e']));
      expect(targets()).toEqual([164, 58]);
    });

    it('leaves it alone when only the theme changes its spacing', async () => {
      const { rerender } = await mount('c');
      scrolledTo(300);
      settled();
      rerender(strip('c', IDS, 10));
      expect(targets()).toEqual([164]);
    });

    it.each<[string, () => void]>([
      ['a scroll at rest', () => (scrolledTo(164), settled(), scrolledTo(300))],
      ['a drag during its scroll', () => (scrolledTo(40), recorded.get('s-chips')!.onScrollBeginDrag())],
      ['a key, already judged', () => (scrolledTo(90), key('ArrowLeft'), scrolledTo(50), settled())],
      ['a key, not judged yet', () => (scrolledTo(90), key('ArrowLeft'), scrolledTo(50))],
    ])('by %s, scrolls back to the same place when the sections change', async (_, visit) => {
      const { rerender } = await mount('c');
      visit();
      rerender(strip('c', ['a', 'b', 'c', 'd']));
      layout('s-chip-d', CHIP_WIDTH + 40);
      expect(targets()).toEqual([164, 164]);
    });

    it('scrolls to the first section after a wheel took the idle strip to its end', async () => {
      const { rerender } = await mount('b');
      scrolledTo(58);
      settled();
      wheel();
      scrolledTo(FURTHEST);
      rerender(strip('a'));
      expect(targets()).toEqual([58, 0]);
    });
  });

  describe.each(GESTURES)('%s during its scroll', (_, gesture) => {
    it('does not stop a scroll that still arrives', async () => {
      await mount('c');
      scrolledTo(40);
      gesture();
      for (const left of [90, 164]) scrolledTo(left);
      settled();
      layout('s-chip-a', CHIP_WIDTH + 40);
      scrolledTo(180);
      layout('s-chips', STRIP_WIDTH - 20);
      expect(targets()).toEqual([164, 204, 214]);
    });

    it('holds a centring until that scroll has settled, then runs it once', async () => {
      await mount('c');
      scrolledTo(40);
      gesture();
      layout('s-chip-a', CHIP_WIDTH + 40);
      expect(targets()).toEqual([164]);
      for (const left of [90, 164]) scrolledTo(left);
      settled();
      expect(targets()).toEqual([164, 204]);
      scrolledTo(204);
      settled();
      expect(targets()).toEqual([164, 204]);
    });
  });

  it('runs a held centring for the section that is open by then', async () => {
    const { rerender } = await mount('c');
    rerender(strip('b'));
    scrolledTo(40);
    key('ArrowDown');
    layout('s-chip-a', CHIP_WIDTH + 40);
    scrolledTo(58);
    settled();
    expect(targets()).toEqual([164, 58, 98]);
  });

  it('is not held up by a key pressed for the section before', async () => {
    const { rerender } = await mount('c');
    key('Enter');
    rerender(strip('d'));
    expect(targets()).toEqual([164, 270]);
  });

  it('is not held up by a key once it is at rest', async () => {
    await mount('c');
    scrolledTo(164);
    settled();
    key('Tab');
    layout('s-chip-a', CHIP_WIDTH + 40);
    scrolledTo(180);
    layout('s-chips', STRIP_WIDTH - 20);
    expect(targets()).toEqual([164, 204, 214]);
  });

  describe('when the strip stops a pixel before its end as laid out', () => {
    it('has arrived there, so a scroll back is the visitor’s', async () => {
      await mount('e');
      scrolledTo(FURTHEST - 1);
      settled();
      scrolledTo(FURTHEST - 120);
      layout('s-chips', STRIP_WIDTH - 20);
      expect(targets()).toEqual([FURTHEST]);
    });

    it('still centres again for a new width', async () => {
      await mount('e');
      scrolledTo(FURTHEST - 1);
      settled();
      layout('s-chips', STRIP_WIDTH - 20);
      expect(targets()).toEqual([FURTHEST, FURTHEST + 20]);
    });
  });

  it('is not held up by a key when a new section moves nothing', async () => {
    const { rerender } = await mount('a');
    layout('s-chips', 360);
    rerender(strip('d'));
    scrolledTo(172, CONTENT_WIDTH, 360);
    settled();
    rerender(strip('e'));
    key('Shift');
    layout('s-chips', 340);
    settled();
    expect(targets()).toEqual([172, 172, 192]);
  });

  it('knows a shorter list’s end before its content is laid out', async () => {
    const { rerender } = await mount('b');
    scrolledTo(58);
    settled();
    rerender(strip('c', ['a', 'b', 'c']));
    expect(targets()).toEqual([58, 120]);
  });

  describe.each([2, 5])('when the strip ends %i px before its rounded widths say', (short) => {
    const real = CONTENT_WIDTH - short;

    /** The last chip, and one whose place is the end only because the strip is wide. */
    it.each<[string, number, string, () => void]>([
      ['e', STRIP_WIDTH, 'a narrower strip', () => layout('s-chips', STRIP_WIDTH - 15)],
      ['d', 340, 'a narrower strip', () => layout('s-chips', 325)],
      ['e', STRIP_WIDTH, 'a longer label before it', () => layout('s-chip-a', CHIP_WIDTH + 15)],
      ['d', 340, 'a longer label before it', () => layout('s-chip-a', CHIP_WIDTH + 15)],
    ])('goes on to the new end for %s in %i px after a key and %s', async (open, width, _, change) => {
      const { rerender } = await mount('a', short);
      layout('s-chips', width);
      rerender(strip(open));
      for (const left of [60, 120]) scrolledTo(left, real, width);
      key('Shift');
      change();
      for (const left of [150, real - width]) scrolledTo(left, real + 15, width);
      settled();
      expect(targets()).toEqual([real - width, real - width + 15]);
    });

    it.each([true, false])('goes back to the open chip when a strip only partly wider narrows again after a key (scroll reported first: %s)', async (first) => {
      await mount('d', short);
      for (const left of [90, 180, 270]) scrolledTo(left, real);
      if (!first) layout('s-chips', 340);
      scrolledTo(real - 340, real, 340);
      if (first) layout('s-chips', 340);
      key('Shift');
      placed(real - 340, real);
      layout('s-chips', STRIP_WIDTH);
      settled();
      expect(targets()).toEqual([270, real - 340, 270]);
    });
  });

  describe('when the browser pushes the strip back to a nearer end', () => {
    it('is not stopped by content that got narrower', async () => {
      await mount('e');
      scrolledTo(FURTHEST);
      settled();
      scrolledTo(FURTHEST - 50, CONTENT_WIDTH - 50);
      layout('s-chip-a', CHIP_WIDTH - 50);
      layout('s-chip-a', CHIP_WIDTH);
      expect(targets()).toEqual([FURTHEST, FURTHEST]);
    });

    it('is not stopped by an end that is reported rounded up', async () => {
      await mount('e');
      scrolledTo(FURTHEST);
      settled();
      scrolledTo(FURTHEST - 50.4, CONTENT_WIDTH - 50);
      layout('s-chip-a', CHIP_WIDTH - 50);
      layout('s-chip-a', CHIP_WIDTH);
      expect(targets()).toEqual([FURTHEST, FURTHEST]);
    });

    it('scrolls to the open section again when it left the list and came back', async () => {
      const { rerender } = await mount('e');
      scrolledTo(FURTHEST);
      settled();
      rerender(strip('e', ['a', 'b', 'c', 'd']));
      scrolledTo(226, 426);
      settled();
      rerender(strip('e'));
      expect(targets()).toEqual([FURTHEST, FURTHEST]);
    });

    it('scrolls to it again when that happened during its scroll', async () => {
      const { rerender } = await mount('e');
      scrolledTo(300);
      rerender(strip('e', ['a', 'b', 'c', 'd']));
      scrolledTo(226, 426);
      rerender(strip('e'));
      expect(targets()).toEqual([FURTHEST, FURTHEST]);
    });

    it('scrolls to it again when it came back before that push was reported', async () => {
      const { rerender } = await mount('e');
      scrolledTo(FURTHEST);
      settled();
      rerender(strip('e', ['a', 'b', 'c', 'd']));
      rerender(strip('e'));
      for (const left of [226, FURTHEST]) scrolledTo(left);
      settled();
      layout('s-chip-a', CHIP_WIDTH + 40);
      expect(targets()).toEqual([FURTHEST, FURTHEST, FURTHEST + 40]);
    });

    it.each([true, false])('is not stopped by a strip that everything fits in (at rest: %s)', async (rest) => {
      await mount('e');
      if (rest) {
        scrolledTo(FURTHEST);
        settled();
      }
      act(() => recorded.get('s-chips')!.onScroll(reported(0, 600)));
      settled();
      layout('s-chips', 600);
      layout('s-chips', STRIP_WIDTH);
      expect(targets()).toEqual([FURTHEST, FURTHEST]);
    });

    describe('and the end is back before its scroll was judged', () => {
      /** Where the strip is left while everything fits, and while the last label is 80px shorter. */
      const PUSHES: [string, number, number, number][] = [
        ['the strip was wider', 0, CONTENT_WIDTH, 600],
        ['a label was shorter', FURTHEST - 80, CONTENT_WIDTH - 80, STRIP_WIDTH],
        ['the same, resting a fraction before that end', FURTHEST - 80.4, CONTENT_WIDTH - 80, STRIP_WIDTH],
      ];

      it.each(PUSHES.flatMap((push) => [20, 60, 90].map((ms) => [...push, ms] as const)))(
        'runs the centring a key held up: %s (left at %i, content %i, strip %i, for %i ms)',
        async (_, left, content, width, ms) => {
          await mount('d');
          for (const at of [90, 180, 270]) scrolledTo(at);
          key('Shift');
          scrolledTo(left, content, width);
          layout('s-chips', width);
          layout('s-chip-e', CHIP_WIDTH - (CONTENT_WIDTH - content));
          act(() => void vi.advanceTimersByTime(ms));
          // react-native-web reports once more by itself, with the sizes of that moment.
          placed(left);
          layout('s-chips', STRIP_WIDTH);
          layout('s-chip-e', CHIP_WIDTH);
          settled();
          expect(targets()).toEqual([270, 270]);
        },
      );

      it('runs it too when the key came after the push', async () => {
        await mount('d');
        scrolledTo(FURTHEST - 80, CONTENT_WIDTH - 80);
        key('Shift');
        scrolledTo(FURTHEST - 80);
        settled();
        expect(targets()).toEqual([270, 270]);
      });

      it('leaves the strip to a visitor who stops the next scroll where that end was', async () => {
        await mount('e');
        scrolledTo(FURTHEST - 50, CONTENT_WIDTH - 50);
        layout('s-chip-a', CHIP_WIDTH - 50);
        layout('s-chip-a', CHIP_WIDTH);
        key('ArrowLeft');
        scrolledTo(FURTHEST - 49.5);
        settled();
        layout('s-chip-a', CHIP_WIDTH + 40);
        expect(targets()).toEqual([FURTHEST, FURTHEST - 50, FURTHEST]);
      });

      it('leaves the strip to a visitor who scrolls on from that end', async () => {
        await mount('e');
        scrolledTo(FURTHEST - 50, CONTENT_WIDTH - 50);
        key('ArrowLeft');
        for (const left of [FURTHEST - 50, FURTHEST - 80]) scrolledTo(left);
        settled();
        layout('s-chip-a', CHIP_WIDTH + 40);
        expect(targets()).toEqual([FURTHEST]);
      });

      it.each([18, 4])('has arrived when its scroll goes on to its aim, %i px past that end', async (past) => {
        await mount('d');
        scrolledTo(270 - past, STRIP_WIDTH + 270 - past);
        scrolledTo(270);
        settled();
        layout('s-chip-a', CHIP_WIDTH + 40);
        expect(targets()).toEqual([270, 310]);
      });
    });
  });

  describe('after a key stopped its scroll', () => {
    const stopped = async () => {
      const view = await mount('c');
      scrolledTo(90);
      key('ArrowLeft');
      scrolledTo(50);
      return view;
    };

    it.each([
      ['the open section left the list', strip('c', ['a', 'b', 'd', 'e'])],
      ['no section was open', strip('none')],
    ])('scrolls again when %s and came back', async (_, without) => {
      const { rerender } = await stopped();
      rerender(without);
      settled();
      rerender(strip('c'));
      expect(targets()).toEqual([164, 164]);
    });

    it('scrolls again once a new section is measured', async () => {
      const { rerender } = await stopped();
      rerender(strip('c', [...IDS, 'f']));
      settled();
      layout('s-chip-f', CHIP_WIDTH);
      expect(targets()).toEqual([164, 164]);
    });
  });

  it('counts the offset a device ends a scroll with', async () => {
    await mount('c');
    scrolledTo(150);
    act(() => recorded.get('s-chips')!.onMomentumScrollEnd(reported(164, STRIP_WIDTH)));
    act(() => void vi.advanceTimersByTime(300));
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164, 204]);
  });

  it.each([0, SCROLL_QUIET_MS])('leaves no timer behind, %i ms after a report', async (since) => {
    const { unmount } = await mount('c');
    recorded.get('s-chips')!.onScroll(reported(40, STRIP_WIDTH));
    vi.advanceTimersByTime(since);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is not stopped by a late report of the scroll it replaced', async () => {
    const { rerender } = await mount('e');
    scrolledTo(100);
    key('Enter');
    rerender(strip('b'));
    for (const left of [130, 58]) scrolledTo(left);
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([FURTHEST, 58, 98]);
  });

  it('is not stopped by its own overshoot when a new section turns it back', async () => {
    const { rerender } = await mount('e');
    for (const left of [40, 100]) scrolledTo(left);
    rerender(strip('b'));
    // The open chip's label is bolder, so widths, and with them the place, move a little just after the turn.
    layout('s-chip-a', CHIP_WIDTH + 2);
    for (const left of [130, 145, 120, 60]) scrolledTo(left);
    settled();
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([FURTHEST, 58, 60, 98]);
  });

  it('sets off for a section whose place the scroll it replaces is passing', async () => {
    const { rerender } = await mount('e');
    scrolledTo(164);
    rerender(strip('c'));
    expect(targets()).toEqual([FURTHEST, 164]);
  });
});
