/**
 * Where the native strip scrolls, and when it leaves the scroll to the visitor.
 * jsdom lays nothing out, so each chip's and the strip's width is reported
 * through the `onLayout` they were given, and a scroll through the DOM event
 * react-native-web listens to.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SettingsSectionChips } from './SettingsSectionChips.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

type Recorded = Record<string, unknown> & {
  onLayout: (event: { nativeEvent: { layout: { width: number } } }) => void;
  onScrollBeginDrag: () => void;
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
const layout = (id: string, width: number): void =>
  act(() => recorded.get(id)!.onLayout({ nativeEvent: { layout: { width } } }));

/** The browser reports the strip at `left`. */
const scrolledTo = (left: number, content = CONTENT_WIDTH, strip = STRIP_WIDTH): void => {
  Object.defineProperties(node(), {
    scrollLeft: { configurable: true, value: left },
    scrollWidth: { configurable: true, value: content },
    offsetWidth: { configurable: true, value: strip },
  });
  vi.advanceTimersByTime(20);
  fireEvent.scroll(node());
};
/** A finger put on the strip and moved by `x` and `y`. */
const finger = (x: number, y: number): void => {
  const at = (clientX: number, clientY: number) => {
    // The page offsets of a finger that scrolls the page stand still.
    const touch = { identifier: 0, target: node(), force: 1, clientX, clientY, pageX: clientX, pageY: 20 };
    return { touches: [touch], changedTouches: [touch] };
  };
  fireEvent.touchStart(node(), at(100, 20));
  fireEvent.touchMove(node(), at(100 + x, 20 + y));
};
const targets = (): number[] => scroll.mock.calls.map(([to]) => (to as { left: number }).left);
const behaviors = (): (string | undefined)[] =>
  scroll.mock.calls.map(([to]) => (to as ScrollToOptions).behavior);

const strip = (activeItemId: string, ids: string[] = IDS) => (
  <UiProvider theme={createUiTheme({ mode: 'light' })}>
    <SettingsSectionChips
      items={ids.map((id) => ({ id, label: id }))}
      activeItemId={activeItemId}
      ariaLabel="Seções"
      testIdPrefix="s"
    />
  </UiProvider>
);

/** The strip mounted, the motion setting answered, and everything laid out. */
async function mount(activeItemId: string) {
  const view = render(strip(activeItemId));
  await act(async () => {
    await Promise.resolve();
  });
  layout('s-chips', STRIP_WIDTH);
  for (const id of IDS) layout(`s-chip-${id}`, CHIP_WIDTH);
  return view;
}

let motion: (reduced: boolean) => void = () => undefined;
const removed = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  recorded.clear();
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

  it('centres again when a chip before it, or the strip, changes width', async () => {
    await mount('c');
    scrolledTo(164);
    layout('s-chip-a', CHIP_WIDTH + 40);
    layout('s-chips', STRIP_WIDTH - 20);
    expect(targets()).toEqual([164, 204, 214]);
  });

  it('does not restart for a layout that leaves the target where it was', async () => {
    await mount('c');
    layout('s-chip-e', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164]);
  });

  it('never takes its own scroll for the visitor’s', async () => {
    await mount('c');
    for (const left of [40, 90, 164]) scrolledTo(left);
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164, 204]);
  });

  it.each([
    ['a scroll it did not make', () => scrolledTo(300)],
    ['a drag', () => recorded.get('s-chips')!.onScrollBeginDrag()],
    [
      'a sideways wheel during its own scroll',
      () => {
        scrolledTo(40);
        fireEvent.wheel(node(), { deltaX: 30 });
        scrolledTo(90);
      },
    ],
    [
      'a shift wheel during its own scroll',
      () => {
        scrolledTo(40);
        fireEvent.wheel(node(), { deltaY: 30, shiftKey: true });
        scrolledTo(90);
      },
    ],
    [
      'a sideways finger during its own scroll',
      () => {
        scrolledTo(40);
        finger(-30, 10);
        scrolledTo(90);
      },
    ],
    [
      'a key during its own scroll',
      () => {
        scrolledTo(90);
        fireEvent.keyDown(node(), { key: 'ArrowLeft' });
        scrolledTo(50);
      },
    ],
    [
      'a slow scroll away, a pixel at a time',
      () => {
        for (const left of [164, 163, 162]) scrolledTo(left);
      },
    ],
  ])('leaves the strip alone after %s, until the open section changes', async (_, visit) => {
    const { rerender } = await mount('c');
    visit();
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164]);
    rerender(strip('d'));
    expect(targets()).toEqual([164, 310]);
  });

  describe('when rounded widths add up past the real end', () => {
    /** The chips are 2px narrower than their rounded widths say, so the strip stops 2px short of its aim. */
    const NARROWER = CONTENT_WIDTH - 2;

    it('has arrived there, so a scroll back is the visitor’s', async () => {
      await mount('e');
      scrolledTo(FURTHEST - 2, NARROWER);
      scrolledTo(FURTHEST - 120, NARROWER);
      layout('s-chips', STRIP_WIDTH - 20);
      expect(targets()).toEqual([FURTHEST]);
    });

    it('still centres again for a new width', async () => {
      await mount('e');
      scrolledTo(FURTHEST - 2, NARROWER);
      layout('s-chips', STRIP_WIDTH - 20);
      expect(targets()).toEqual([FURTHEST, FURTHEST + 20]);
    });
  });

  it('scrolls to the first section after a wheel took the idle strip to its end', async () => {
    const { rerender } = await mount('b');
    scrolledTo(58);
    fireEvent.wheel(node(), { deltaX: 300 });
    scrolledTo(FURTHEST);
    rerender(strip('a'));
    expect(targets()).toEqual([58, 0]);
  });

  it('scrolls back to the same place after a drag during its own scroll, when the sections change', async () => {
    const { rerender } = await mount('c');
    scrolledTo(40);
    act(() => recorded.get('s-chips')!.onScrollBeginDrag());
    rerender(strip('c', ['a', 'b', 'c', 'd']));
    expect(targets()).toEqual([164, 164]);
  });

  it('takes the strip back when the sections change, not when the host rebuilds the same ones', async () => {
    const { rerender } = await mount('c');
    scrolledTo(300);
    rerender(strip('c', [...IDS]));
    layout('s-chip-a', CHIP_WIDTH + 1);
    expect(targets()).toEqual([164]);
    rerender(strip('c', ['b', 'c', 'd', 'e']));
    expect(targets()).toEqual([164, 58]);
  });

  it.each([
    ['a wheel', () => fireEvent.wheel(node(), { deltaY: 30 })],
    ['a finger', () => finger(-10, -30)],
  ])('is not stopped by %s that scrolls the page', async (_, visit) => {
    await mount('c');
    scrolledTo(40);
    visit();
    scrolledTo(90);
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164, 204]);
  });

  it.each([
    ['a sideways wheel', () => fireEvent.wheel(node(), { deltaX: 30 })],
    ['a sideways finger', () => finger(-30, 10)],
    ['a key', () => fireEvent.keyDown(node(), { key: 'ArrowDown' })],
  ])('is not stopped by %s the browser drops during its scroll', async (_, visit) => {
    await mount('c');
    scrolledTo(40);
    visit();
    for (const left of [90, 164]) scrolledTo(left);
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([164, 204]);
  });

  it('is not stopped by the browser pushing a narrower strip back to its end', async () => {
    await mount('e');
    scrolledTo(FURTHEST);
    scrolledTo(FURTHEST - 50, CONTENT_WIDTH - 50);
    layout('s-chip-a', CHIP_WIDTH - 50);
    layout('s-chip-a', CHIP_WIDTH);
    expect(targets()).toEqual([FURTHEST, FURTHEST]);
  });

  it('is not stopped by a late report of the scroll it replaced', async () => {
    const { rerender } = await mount('e');
    scrolledTo(100);
    rerender(strip('b'));
    for (const left of [130, 58]) scrolledTo(left);
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([FURTHEST, 58, 98]);
  });

  it('nor by one that arrives after the key that opened the other section', async () => {
    const { rerender } = await mount('e');
    scrolledTo(100);
    fireEvent.keyDown(node(), { key: 'Enter' });
    rerender(strip('b'));
    for (const left of [130, 58]) scrolledTo(left);
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([FURTHEST, 58, 98]);
  });

  it('sets off again for the same place when a key stopped it and the sections change', async () => {
    const { rerender } = await mount('c');
    scrolledTo(90);
    fireEvent.keyDown(node(), { key: 'ArrowLeft' });
    scrolledTo(50);
    rerender(strip('c', ['a', 'b', 'c', 'd']));
    expect(targets()).toEqual([164, 164]);
  });

  it('nor by one of a scroll the other way', async () => {
    const { rerender } = await mount('e');
    scrolledTo(FURTHEST);
    rerender(strip('a'));
    scrolledTo(200);
    rerender(strip('e'));
    for (const left of [150, FURTHEST]) scrolledTo(left);
    layout('s-chip-a', CHIP_WIDTH + 40);
    expect(targets()).toEqual([FURTHEST, 0, FURTHEST, FURTHEST + 40]);
  });
});
