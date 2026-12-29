/**
 * The native halo, sampled while it runs: react-native-web leaves its
 * animations out when `NODE_ENV` is `test`, so this file runs them as a
 * development build does.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { breathingHalo } from '../../../box-extras/index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

vi.hoisted(() => vi.stubEnv('NODE_ENV', 'development'));

const ui = createUiTheme();
const halo = breathingHalo('danger');
const show = async (props: BoxProps) => {
  const view = render(<UiProvider><Box dataTestId="box" {...props} /></UiProvider>);
  // The device says whether it reduces motion a tick after mount.
  await act(async () => {});
  return view;
};
const reduceMotion = (reduced: boolean) => vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const ring = () => screen.queryByTestId('box-halo');
const styleOf = () => ring()!.style;
const px = (value: string) => Number.parseFloat(value);
const asCss = (color: string): string => Object.assign(document.createElement('i').style, { color }).color;
/** How wide and how strong the ring is right now. */
const drawn = () => ({ spread: px(styleOf().borderTopWidth), opacity: Number(styleOf().opacity) });

beforeEach(() => {
  vi.useFakeTimers();
  reduceMotion(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Box (native): halo', () => {
  it('draws no ring without the prop', async () => {
    await show({});
    expect(ring()).toBeNull();
  });

  it('is a ring in the colour asked for, taking no touch and no room', async () => {
    await show({ halo });
    expect(ring()!.parentElement).toBe(screen.getByTestId('box'));
    expect(ring()).toHaveAttribute('aria-hidden', 'true');
    expect(styleOf().position).toBe('absolute');
    expect(styleOf().pointerEvents).toBe('none');
    expect(styleOf().borderTopColor).toBe(asCss(ui.palette.danger.main));
  });

  it('breathes from 2 at 15% to 5 at 45% and back in 1600ms, again and again', async () => {
    await show({ halo });
    expect(drawn()).toEqual({ spread: 2, opacity: 0.15 });
    for (let lap = 0; lap < 2; lap += 1) {
      advance(800);
      expect(drawn().spread).toBeCloseTo(5, 0);
      expect(drawn().opacity).toBeCloseTo(0.45, 1);
      advance(800);
      expect(drawn().spread).toBeCloseTo(2, 0);
      expect(drawn().opacity).toBeCloseTo(0.15, 1);
    }
  });

  it('eases each half by itself: a quarter of the time is about an eighth of the way', async () => {
    await show({ halo });
    advance(200);
    // `ease-in-out` is at 0.13 of the way at a quarter of its time.
    expect(drawn().spread).toBeGreaterThan(2.2);
    expect(drawn().spread).toBeLessThan(2.6);
    advance(800);
    expect(drawn().spread).toBeGreaterThan(4.4);
  });

  it('stands still at 3 and 35% for a person who asked for less motion', async () => {
    reduceMotion(true);
    await show({ halo });
    expect(drawn()).toEqual({ spread: 3, opacity: 0.35 });
    advance(800);
    expect(drawn()).toEqual({ spread: 3, opacity: 0.35 });
  });

  it('starts outside the border and rounds with the corner', async () => {
    reduceMotion(true);
    await show({ halo, bordered: true, borderWidth: 2, radius: 12 });
    expect([styleOf().top, styleOf().right, styleOf().bottom, styleOf().left]).toEqual(['-5px', '-5px', '-5px', '-5px']);
    expect(styleOf().borderTopLeftRadius).toBe('15px');
  });

  it('starts outside a border on one side alone, and leaves a square corner square', async () => {
    reduceMotion(true);
    await show({ halo, bordered: 'left', borderWidth: 4 });
    expect([styleOf().top, styleOf().right, styleOf().bottom, styleOf().left]).toEqual(['-3px', '-3px', '-3px', '-7px']);
    expect(px(styleOf().borderTopLeftRadius)).toBe(0);
  });

  it('follows a corner written as a share of the box', async () => {
    await show({ halo, radius: '50%' as BoxProps['radius'] });
    expect(styleOf().borderTopLeftRadius).toBe('50%');
  });

  it('runs no animation while it stands still, nor after the box is gone', async () => {
    await show({ halo });
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    cleanup();
    advance(100);
    expect(vi.getTimerCount()).toBe(0);
    reduceMotion(true);
    await show({ halo });
    advance(100);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is named after its box', async () => {
    await show({ halo, dataTestId: 'card' });
    expect(screen.getByTestId('card-halo')).toBeInTheDocument();
  });

  it('is drawn instead of a doneRing on the same box', async () => {
    await show({ halo, doneRing: true });
    expect(screen.getAllByTestId(/^box-(halo|done-ring)$/).map((drawnRing) => drawnRing.dataset.testid)).toEqual(['box-halo']);
  });
});
