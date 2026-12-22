import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Keyboard, Text, type KeyboardEvent } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ToastPosition } from './toast-host.base';
import { TOAST_HOST } from './toast-host.metrics';
import { ToastHost, ToastHostItem } from './ToastHost.native';

/**
 * THE LAYER RAISED TOASTS ARE DRAWN IN. jsdom lays nothing out and has no soft
 * keyboard, so the layer's box and the `Keyboard` events are supplied; what the
 * device does with them is driven on screen, not here.
 */
const layout: { notify?: ResizeObserverCallback } = {};
const keyboard: Partial<Record<string, (event: KeyboardEvent) => void>> = {};
const removeKeyboardListener = vi.fn();

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** react-native-web answers `onLayout` a tick after the observer fires. */
async function layOut(element: HTMLElement, height: number): Promise<void> {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: 390 });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  vi.useFakeTimers();
  await act(async () => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    await vi.runAllTimersAsync();
  });
  vi.useRealTimers();
}

function resizeWindow(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 800 });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

const insets = { top: 47, right: 12, bottom: 34, left: 10 };
const stack = (): HTMLElement => screen.getByTestId('host');
const stackStyle = (): CSSStyleDeclaration => window.getComputedStyle(stack());
const showKeyboard = (screenY: number): void =>
  act(() => keyboard.keyboardDidShow?.({ endCoordinates: { screenY } } as KeyboardEvent));
const hideKeyboard = (): void => act(() => keyboard.keyboardDidHide?.({} as KeyboardEvent));

const host = (position: ToastPosition, gap?: number): React.JSX.Element => (
  <SafeAreaInsetsContext.Provider value={insets}>
    <ToastHost position={position} gap={gap} testID="host">
      <ToastHostItem testID="item">
        <Text>Salvo</Text>
      </ToastHostItem>
    </ToastHost>
  </SafeAreaInsetsContext.Provider>
);

describe('ToastHost (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());
  beforeEach(() => {
    removeKeyboardListener.mockClear();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      keyboard[name] = listener;
      return { remove: removeKeyboardListener } as unknown as ReturnType<typeof Keyboard.addListener>;
    });
    resizeWindow(390);
  });
  afterEach(() => vi.restoreAllMocks());

  it('fills the view it is written in, above it, and lets every touch through but the toast', () => {
    const { container } = render(host('top-right'));
    const layer = stack().parentElement as HTMLElement;
    const style = window.getComputedStyle(layer);
    // Drawn in place: no portal and no modal window.
    expect(container.contains(layer)).toBe(true);
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(0);
    expect([style.position, style.top, style.right, style.bottom, style.left]).toEqual([
      'absolute', '0px', '0px', '0px', '0px',
    ]);
    expect(Number(style.zIndex)).toBe(TOAST_HOST.zIndex);
    expect(style.pointerEvents).toBe('none');
    expect(stackStyle().pointerEvents).toBe('none');
    expect(window.getComputedStyle(screen.getByTestId('item')).pointerEvents).toBe('auto');
  });

  it('clears the notch at the top and on both sides (landscape)', () => {
    render(host('top-left'));
    const style = stackStyle();
    expect(style.top).toBe('0px');
    expect(style.paddingTop).toBe('63px');
    expect(style.paddingLeft).toBe('26px');
    expect(style.paddingRight).toBe('28px');
    expect(style.flexDirection).toBe('column');
  });

  it('clears the home indicator at the bottom, the newest farthest from the edge', () => {
    render(host('bottom-center'));
    const style = stackStyle();
    expect(style.bottom).toBe('0px');
    expect(style.paddingBottom).toBe('50px');
    expect(style.flexDirection).toBe('column-reverse');
  });

  it('pads only its own margin with no SafeAreaProvider above it', () => {
    render(<ToastHost position="bottom-left" testID="host" />);
    expect(stackStyle().paddingBottom).toBe('16px');
    expect(stackStyle().paddingLeft).toBe('16px');
  });

  it('rises over the keyboard and never counts the home indicator twice', async () => {
    render(host('bottom-right'));
    await layOut(stack().parentElement as HTMLElement, 800);
    showKeyboard(500);
    expect(stackStyle().paddingBottom).toBe('316px');
    hideKeyboard();
    expect(stackStyle().paddingBottom).toBe('50px');
  });

  it('does not move at the top while the keyboard is up', async () => {
    render(host('top-right'));
    await layOut(stack().parentElement as HTMLElement, 800);
    showKeyboard(500);
    expect(stackStyle().paddingTop).toBe('63px');
  });

  it('lets go of the keyboard on unmount', () => {
    const { unmount } = render(host('bottom-right'));
    const subscribed = vi.mocked(Keyboard.addListener).mock.calls.length;
    unmount();
    expect(removeKeyboardListener).toHaveBeenCalledTimes(subscribed);
  });

  it.each([
    ['top-left', 'flex-start'],
    ['top-center', 'center'],
    ['top-right', 'flex-end'],
    ['bottom-left', 'flex-start'],
    ['bottom-center', 'center'],
    ['bottom-right', 'flex-end'],
  ] as const)('spans a phone at %s and keeps its side on a tablet (%s)', (position, side) => {
    render(host(position));
    expect(stackStyle().alignItems).toBe('stretch');
    resizeWindow(600);
    expect(stackStyle().alignItems).toBe(side);
  });

  it('separates two toasts by the gap', () => {
    const { rerender } = render(host('top-right'));
    expect(stackStyle().gap).toBe('8px');
    rerender(host('top-right', 24));
    expect(stackStyle().gap).toBe('24px');
  });

  it('slides a toast in from its side, and stands still under reduced motion', async () => {
    const timing = vi.spyOn(Animated, 'timing');
    const setting = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const still = render(host('top-right'));
    await act(async () => {});
    expect(timing).not.toHaveBeenCalled();
    expect(screen.getByTestId('item').style.transform).toBe('translateX(0px)');
    still.unmount();

    setting.mockResolvedValue(false);
    // Under test react-native-web ends an animation as it starts; held here, so
    // the frame it starts from can be read.
    const start = vi.fn();
    timing.mockReturnValue({ start, stop: vi.fn(), reset: vi.fn() } as unknown as Animated.CompositeAnimation);
    const { rerender } = render(<ToastHost position="top-left" testID="host" />);
    await act(async () => {});
    rerender(
      <ToastHost position="top-left" testID="host">
        <ToastHostItem testID="item">
          <Text>Salvo</Text>
        </ToastHostItem>
      </ToastHost>,
    );
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.lastCall?.[1]).toMatchObject({ toValue: 1, duration: 300 });
    expect(start).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('item').style.transform).toBe('translateX(-390px)');
  });
});
