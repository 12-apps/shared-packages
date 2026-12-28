/**
 * The native seal through react-native-web. Its movements are sampled while
 * they run: react-native-web leaves its animations out when `NODE_ENV` is
 * `test`, so this file runs them as a development build does.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { CornerSeal } from './CornerSeal.native';
import type { CornerSealNarrow, CornerSealProps } from './CornerSeal.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../../layout/Box/Box.native';

vi.hoisted(() => vi.stubEnv('NODE_ENV', 'development'));

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** jsdom lays nothing out: the container's width is supplied, as the `Box` tests supply it. */
function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 120 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const sealOf = (props: Partial<CornerSealProps> = {}) => (
  <UiProvider>
    <CornerSeal top={-22} left={-14} testID="seal" {...props}>
      <span>drawing</span>
    </CornerSeal>
  </UiProvider>
);
const seal = () => screen.getByTestId('seal');
/** The device says whether it reduces motion a tick after mount. */
const answered = async () => {
  await act(async () => {});
};
const draw = async (props: Partial<CornerSealProps> = {}) => {
  const drawn = render(sealOf(props));
  await answered();
  return drawn;
};
const reduceMotion = (reduced: boolean) => vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const opacity = () => Number(seal().style.opacity);
/** `rotate(-12deg) scale(0.3)` read as `{ rotate: -12, scale: 0.3 }`. */
const moved = (): Record<string, number> =>
  Object.fromEntries([...seal().style.transform.matchAll(/(\w+)\((-?[\d.]+)/gu)].map(([, name, value]) => [name, Number(value)]));
const AT_REST = { rotate: -12 };

const original = globalThis.ResizeObserver;
beforeAll(() => {
  globalThis.ResizeObserver = LayoutObserver as unknown as typeof ResizeObserver;
});
afterAll(() => {
  globalThis.ResizeObserver = original;
});

beforeEach(() => {
  vi.useFakeTimers();
  reduceMotion(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('CornerSeal (native)', () => {
  it('is laid over its parent at the offsets given, tilted about its centre, taking no touch', async () => {
    await draw();
    expect(seal()).toHaveStyle({ position: 'absolute', top: '-22px', left: '-14px', zIndex: '1', pointerEvents: 'none', transformOrigin: '50% 50%' });
    expect(moved()).toEqual(AT_REST);
    expect(opacity()).toBe(1);
    expect(seal()).toHaveTextContent('drawing');
  });

  it('draws px(N) offsets at the same dp as the plain numbers', async () => {
    await draw({ top: 'px(-22)', left: 'px(-14.5)' });
    expect(seal()).toHaveStyle({ top: '-22px', left: '-14.5px' });
  });

  it('turns about the origin it is given', async () => {
    await draw({ origin: { x: 30, y: 90 } });
    expect(seal()).toHaveStyle({ transformOrigin: '30% 90%' });
  });

  it('is decoration unless told its drawing carries a name', async () => {
    const { rerender } = await draw();
    expect(seal()).toHaveAttribute('aria-hidden', 'true');
    rerender(sealOf({ decorative: false }));
    expect(seal()).not.toHaveAttribute('aria-hidden');
  });

  it('says its kind, its phase and whether it arrived live', async () => {
    const { rerender } = await draw({ kind: 'called', entrance: true });
    expect(seal()).toHaveAttribute('data-seal', 'called');
    expect(seal()).toHaveAttribute('data-seal-phase', 'shown');
    expect(seal()).toHaveAttribute('data-seal-motion', 'auto');
    rerender(sealOf({ phase: 'exiting' }));
    expect(seal()).not.toHaveAttribute('data-seal');
    expect(seal()).toHaveAttribute('data-seal-phase', 'exiting');
    expect(seal()).toHaveAttribute('data-seal-motion', 'none');
  });

  it('takes the dataTestId as well', async () => {
    render(
      <UiProvider>
        <CornerSeal top={0} left={0} dataTestId="by-data"><span>x</span></CornerSeal>
      </UiProvider>,
    );
    await answered();
    expect(screen.getByTestId('by-data')).toBeInTheDocument();
  });

  it('pops in when it arrives live: unseen and a third of its size, past its size, then at rest in 800ms', async () => {
    await draw({ entrance: true });
    expect(opacity()).toBe(0);
    expect(moved()).toEqual({ rotate: -12, scale: 0.3 });
    advance(400);
    expect(moved().scale).toBeGreaterThan(1);
    expect(opacity()).toBeGreaterThan(0);
    advance(450);
    expect(moved()).toEqual({ rotate: -12, scale: 1 });
    expect(opacity()).toBe(1);
  });

  it('stands still when it was already there, and on arrival when the drawing brings its own', async () => {
    const { unmount } = await draw();
    advance(400);
    expect(moved()).toEqual(AT_REST);
    unmount();
    await draw({ entrance: true, popIn: false });
    advance(400);
    expect(moved()).toEqual(AT_REST);
    expect(opacity()).toBe(1);
  });

  it('fades and shrinks to a fifth over leaveMs while leaving, and stays gone', async () => {
    const { rerender } = await draw();
    rerender(sealOf({ phase: 'leaving', leaveMs: 200 }));
    advance(100);
    expect(opacity()).toBeGreaterThan(0);
    expect(opacity()).toBeLessThan(1);
    expect(moved().scale).toBeLessThan(1);
    advance(150);
    expect(opacity()).toBe(0);
    expect(moved().scale).toBeCloseTo(0.2, 5);
    expect(moved().rotate).toBe(-12);
    advance(1000);
    expect(opacity()).toBe(0);
  });

  it('does not move while leaving without a duration', async () => {
    const { rerender } = await draw();
    rerender(sealOf({ phase: 'leaving' }));
    advance(300);
    expect(moved()).toEqual(AT_REST);
    expect(opacity()).toBe(1);
  });

  it('hops up at 30% of 750ms, then off to the right and gone', async () => {
    const { rerender } = await draw();
    rerender(sealOf({ phase: 'exiting' }));
    advance(750 * 0.3);
    const peak = moved();
    expect(peak.translateY).toBeCloseTo(-12, 0);
    expect(peak.scale).toBeCloseTo(1.12, 1);
    expect(peak.rotate).toBeCloseTo(-2, 0);
    expect(opacity()).toBeCloseTo(1, 1);
    advance(750);
    expect(moved()).toEqual({ translateX: 24, translateY: -56, rotate: 22, scale: 0.55 });
    expect(opacity()).toBe(0);
  });

  it('moves nothing for a person who asked for less motion', async () => {
    reduceMotion(true);
    const { rerender } = await draw({ entrance: true });
    expect(moved()).toEqual({ rotate: -12, scale: 1 });
    expect(opacity()).toBe(1);
    rerender(sealOf({ entrance: true, phase: 'leaving', leaveMs: 200 }));
    advance(300);
    expect(opacity()).toBe(1);
    expect(moved().scale).toBe(1);
    rerender(sealOf({ entrance: true, phase: 'exiting' }));
    advance(800);
    expect(opacity()).toBe(1);
    expect(moved().translateY).toBe(0);
    expect(moved().rotate).toBe(-12);
  });
});

describe('CornerSeal (native): narrow', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  const card = (container: string | undefined, left: CornerSealNarrow['left'] = -8) => (
    <UiProvider>
      <Box container="mesa-card" position="relative" dataTestId="card">
        <CornerSeal top={-22} left={-14} narrow={{ width: 148, container, left }} testID="seal">
          <span>drawing</span>
        </CornerSeal>
      </Box>
    </UiProvider>
  );

  it.each([['the container it names', 'mesa-card'], ['the nearest container', undefined]])('moves closer once %s is measured under the width', async (_, container) => {
    render(card(container));
    expect(seal()).toHaveStyle({ left: '-14px' });
    layOut(screen.getByTestId('card'), 140);
    await waitFor(() => expect(seal()).toHaveStyle({ left: '-8px' }));
    layOut(screen.getByTestId('card'), 148);
    await waitFor(() => expect(seal()).toHaveStyle({ left: '-14px' }));
  });

  it('takes a px(N) narrow offset, and goes back to the left it was given', async () => {
    render(card('mesa-card', 'px(-6)'));
    layOut(screen.getByTestId('card'), 140);
    await waitFor(() => expect(seal()).toHaveStyle({ left: '-6px' }));
    layOut(screen.getByTestId('card'), 148);
    await waitFor(() => expect(seal()).toHaveStyle({ left: '-14px' }));
  });
});
