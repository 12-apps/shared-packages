/**
 * The native growing halo, sampled while it runs: react-native-web leaves its
 * animations out when `NODE_ENV` is `test`, so this file runs them as a
 * development build does.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { growingHalo, type GrowingHaloOptions } from '../../../box-extras/index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { mix } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

vi.hoisted(() => vi.stubEnv('NODE_ENV', 'development'));

const ui = createUiTheme();
const reduceMotion = (reduced: boolean) => vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
const show = async (options?: GrowingHaloOptions, props: BoxProps = { radius: '50%' as BoxProps['radius'] }) => {
  render(<UiProvider><Box {...props} halo={growingHalo('warning', options)} dataTestId="box" /></UiProvider>);
  // The device says whether it reduces motion a tick after mount.
  await act(async () => {});
};
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const discs = () => screen.queryAllByTestId(/^box-halo/);
const asCss = (color: string): string => Object.assign(document.createElement('i').style, { color }).color;
const drawn = (index: number) => {
  const { transform, opacity } = discs()[index]!.style;
  return { scale: Number(/scale\(([\d.]+)\)/u.exec(transform)?.[1]), opacity: Number(opacity) };
};

beforeEach(() => {
  vi.useFakeTimers();
  reduceMotion(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('growingHalo (native)', () => {
  it('fills the box with the role\'s main, in its corners, and takes no press', async () => {
    await show();
    const { style } = discs()[0]!;
    expect(discs()).toHaveLength(1);
    expect(discs()[0]).toHaveAttribute('aria-hidden', 'true');
    expect([style.position, style.pointerEvents]).toEqual(['absolute', 'none']);
    expect([style.top, style.right, style.bottom, style.left]).toEqual(['0px', '0px', '0px', '0px']);
    expect(style.backgroundColor).toBe(asCss(ui.palette.warning.main));
    expect(style.borderTopLeftRadius).toBe('50%');
  });

  it('takes the deeper step of the role where one is named', async () => {
    await show({ step: 'deep' });
    expect(discs()[0]!.style.backgroundColor).toBe(asCss(mix(ui.palette.warning.main, '#000', 0.22)));
  });

  it('follows a corner of its own', async () => {
    await show({ from: 'left' }, { corners: { topRight: 12 } });
    expect(discs()[0]!.style.borderTopRightRadius).toBe('12px');
    expect(discs()[0]!.style.transformOrigin).toContain('left');
  });

  it('grows and fades in one lap, again and again', async () => {
    await show();
    expect(drawn(0)).toEqual({ scale: 1, opacity: 0.3 });
    advance(2950);
    expect(drawn(0).scale).toBeCloseTo(1.4, 1);
    expect(drawn(0).opacity).toBeCloseTo(0, 1);
    advance(150);
    expect(drawn(0).scale).toBeLessThan(1.15);
  });

  it('starts a second disc half a lap later, unseen until then', async () => {
    await show({ pace: 'urgent' });
    expect(discs().map((disc) => disc.dataset.testid)).toEqual(['box-halo', 'box-halo-2']);
    advance(400);
    expect(drawn(0).scale).toBeGreaterThan(1.3);
    expect(drawn(1)).toEqual({ scale: 1, opacity: 0 });
    advance(150);
    advance(200);
    expect(drawn(1).opacity).toBeGreaterThan(0.1);
    expect(drawn(1).scale).toBeGreaterThan(1);
  });

  it('draws nothing for a person who asked for less motion', async () => {
    reduceMotion(true);
    await show({ pace: 'urgent' });
    expect(discs()).toEqual([]);
  });

  it('runs nothing after the box is gone', async () => {
    await show({ pace: 'urgent' });
    advance(100);
    cleanup();
    advance(100);
    expect(vi.getTimerCount()).toBe(0);
  });
});
