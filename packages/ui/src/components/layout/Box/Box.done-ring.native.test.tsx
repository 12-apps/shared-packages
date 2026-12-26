/**
 * The native `doneRing`, sampled while it runs: react-native-web leaves its
 * animations out when `NODE_ENV` is `test`, so this file runs them as a
 * development build does.
 */
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import { BOX_DONE_RING } from './Box.metrics';
import type { BoxProps } from './Box.types.native';
import { easedStretches, PulseRing } from '../../../platform/pulse-ring.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

vi.hoisted(() => vi.stubEnv('NODE_ENV', 'development'));

const ui = createUiTheme();
const boxOf = (props: BoxProps = {}) => (
  <UiProvider>
    <Box dataTestId="box" {...props} />
  </UiProvider>
);
/** The device says whether it reduces motion a tick after mount. */
const answered = async () => {
  await act(async () => {});
};
const reduceMotion = (reduced: boolean) => vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const ring = (id = 'box-done-ring') => screen.queryByTestId(id);
const px = (value: string) => Number.parseFloat(value);
/** How far out of the box the ring reaches and how strong it is, right now. */
const drawn = (id?: string) => {
  const { style } = ring(id)!;
  return { spread: px(style.borderTopWidth), inset: px(style.top), opacity: Number(style.opacity) };
};
/** A colour as the DOM writes it back. */
const asCss = (color: string): string => Object.assign(document.createElement('i').style, { color }).color;
const { width, alpha, durationMs, peakAt } = BOX_DONE_RING;

beforeEach(() => {
  vi.useFakeTimers();
  reduceMotion(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Box (native): doneRing', () => {
  it('draws no ring without the prop, or with it false', async () => {
    const { rerender } = render(boxOf());
    await answered();
    expect(ring()).toBeNull();
    rerender(boxOf({ doneRing: false }));
    expect(ring()).toBeNull();
  });

  it('is a ring in the success colour over the box, following its corner, taking no touch and no room', async () => {
    render(boxOf({ doneRing: true, radius: 12 }));
    await answered();
    const { style } = ring()!;
    expect(style.position).toBe('absolute');
    expect(style.pointerEvents).toBe('none');
    expect(style.borderTopLeftRadius).toBe('12px');
    expect(style.borderTopColor).toBe(asCss(ui.palette.success.main));
    expect(ring()).toHaveAttribute('aria-hidden', 'true');
    expect(ring()!.parentElement).toBe(screen.getByTestId('box'));
  });

  it('grows to 4px at 35% by 30% of 750ms, then shrinks to nothing as it fades, once', async () => {
    render(boxOf({ doneRing: true }));
    await answered();
    expect(drawn()).toEqual({ spread: 0, inset: 0, opacity: 0 });
    advance(durationMs * peakAt);
    expect(drawn().spread).toBeCloseTo(width, 0);
    expect(drawn().inset).toBeCloseTo(-width, 0);
    expect(drawn().opacity).toBeCloseTo(alpha, 1);
    advance(durationMs * 0.35);
    expect(drawn().spread).toBeLessThan(width);
    expect(drawn().opacity).toBeLessThan(alpha);
    advance(durationMs);
    expect(drawn()).toEqual({ spread: 0, inset: 0, opacity: 0 });
    // Not a loop: left true, nothing more is drawn.
    advance(durationMs * (1 + peakAt));
    expect(drawn()).toEqual({ spread: 0, inset: 0, opacity: 0 });
  });

  it('plays again each time the prop goes from false to true', async () => {
    const { rerender } = render(boxOf({ doneRing: true }));
    await answered();
    advance(durationMs * 2);
    expect(drawn().opacity).toBe(0);
    rerender(boxOf({ doneRing: false }));
    expect(ring()).toBeNull();
    rerender(boxOf({ doneRing: true }));
    await answered();
    advance(durationMs * peakAt);
    expect(drawn().spread).toBeCloseTo(width, 0);
    expect(drawn().opacity).toBeCloseTo(alpha, 1);
  });

  it('draws no ring for a person who asked for less motion', async () => {
    reduceMotion(true);
    render(boxOf({ doneRing: true }));
    await answered();
    advance(durationMs * peakAt);
    expect(ring()).toBeNull();
  });

  it('rings a scrolling box too, outside its viewport, and names the ring after the box', async () => {
    render(
      <UiProvider>
        <Box doneRing scroll testID="list" />
      </UiProvider>,
    );
    await answered();
    expect(ring('list-done-ring')!.parentElement).toBe(screen.getByTestId('list'));
    expect(ring('list-done-ring')).not.toBe(screen.getByTestId('list-viewport'));
  });

  it('follows a corner written as a share of the box', async () => {
    render(boxOf({ doneRing: true, radius: '50%' as BoxProps['radius'] }));
    await answered();
    expect(ring()!.style.borderTopLeftRadius).toBe('50%');
  });

  it('leaves the outline as it is', async () => {
    render(boxOf({ doneRing: true, outline: { width: 2 } }));
    await answered();
    expect(screen.getByTestId('box')).toHaveStyle({ outlineWidth: '2px', outlineStyle: 'solid' });
    expect(ring()).not.toBeNull();
  });
});

describe('PulseRing', () => {
  const pulse = (once: boolean) => (
    <PulseRing once={once} color="rgb(1, 2, 3)" radius={6} spread={10} durationMs={1000} fadeAt={0.5} opacity={0.4} testID="box-done-ring" />
  );

  it('still loops without `once`: strongest at the start of each lap, gone by the fade', () => {
    render(pulse(false));
    expect(drawn().opacity).toBeCloseTo(0.4, 5);
    advance(500);
    expect(drawn().spread).toBeCloseTo(10, 0);
    expect(drawn().opacity).toBeCloseTo(0, 1);
    advance(600);
    expect(drawn().opacity).toBeGreaterThan(0.2);
  });

  it('runs once with `once`: from nothing to its peak at the fade, back to nothing, and no second lap', () => {
    render(pulse(true));
    expect(drawn()).toEqual({ spread: 0, inset: 0, opacity: 0 });
    advance(500);
    expect(drawn().spread).toBeCloseTo(10, 0);
    expect(drawn().opacity).toBeCloseTo(0.4, 1);
    advance(600);
    expect(drawn()).toEqual({ spread: 0, inset: 0, opacity: 0 });
    advance(600);
    expect(drawn()).toEqual({ spread: 0, inset: 0, opacity: 0 });
  });

  it('eases each stretch by itself, meeting the peak at its share of the time', () => {
    expect(easedStretches(0, 0.3)).toBe(0);
    expect(easedStretches(0.3, 0.3)).toBeCloseTo(0.3, 10);
    expect(easedStretches(1, 0.3)).toBeCloseTo(1, 10);
    // CSS `ease` is past half way at half the time.
    expect(easedStretches(0.15, 0.3)).toBeGreaterThan(0.15);
    expect(easedStretches(0.65, 0.3)).toBeGreaterThan(0.65);
  });
});
