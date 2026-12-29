import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Animated } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { progressPalette } from './Progress.metrics';
import { Progress } from './Progress.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { createUiTheme } from '../../../tokens/theme';

vi.mock('../../../platform/reduced-motion.native', () => ({ useReducedMotion: vi.fn(() => false) }));

const theme = createUiTheme();
const track = (): HTMLElement => screen.getByTestId('progress-linear');
const bar = (): HTMLElement => track().firstElementChild as HTMLElement;
const width = (): number => Number.parseFloat(bar().style.width);
/** The timings that are running, each moved on by hand. */
const running = new Set<(ms: number) => void>();
const after = (ms: number): void => {
  act(() => {
    for (const moveOn of running) moveOn(ms);
  });
};
const paint = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.backgroundColor = color;
  return probe.style.backgroundColor;
};

/**
 * react-native-web ends every animation at once under test, so this one moves
 * a timing only when `after` says so: evenly over `duration`, from where it is.
 */
const runByHand = (): void => {
  vi.spyOn(Animated, 'timing').mockImplementation((animated, { toValue, duration = 0 }) => {
    const value = animated as unknown as { __getValue: () => number; setValue: (v: number) => void };
    const from = value.__getValue();
    const moveOn = (ms: number): void =>
      value.setValue(
        Math.min(toValue as number, value.__getValue() + (((toValue as number) - from) * ms) / duration),
      );
    return {
      start: () => running.add(moveOn),
      stop: () => running.delete(moveOn),
      reset: vi.fn(),
    } as unknown as Animated.CompositeAnimation;
  });
};

describe('Progress that fills by itself (native)', () => {
  beforeEach(() => {
    running.clear();
    vi.mocked(useReducedMotion).mockReturnValue(false);
    runByHand();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fills at an even pace over the time asked for', () => {
    render(<Progress fillMs={3000} />);
    expect(width()).toBe(0);
    after(1500);
    expect(width()).toBeCloseTo(50, 0);
    after(1600);
    expect(width()).toBe(100);
  });

  it('holds its place while paused and goes on with the time that was left', () => {
    const view = render(<Progress fillMs={3000} />);
    after(1500);
    view.rerender(<Progress fillMs={3000} paused />);
    const held = width();
    expect(held).toBeCloseTo(50, 0);
    expect(bar().style.backgroundColor).toBe(paint(theme.palette.text.secondary));
    after(5000);
    expect(width()).toBe(held);
    view.rerender(<Progress fillMs={3000} />);
    expect(bar().style.backgroundColor).toBe(paint(theme.palette.primary.main));
    after(750);
    expect(width()).toBeCloseTo(75, 0);
    after(900);
    expect(width()).toBe(100);
  });

  it('keeps the place when fillMs changes, and fills what is left at the new pace', () => {
    const view = render(<Progress fillMs={3000} />);
    after(1500);
    view.rerender(<Progress fillMs={6000} />);
    expect(width()).toBeCloseTo(50, 0);
    after(1500);
    expect(width()).toBeCloseTo(75, 0);
    view.rerender(<Progress fillMs={2000} />);
    expect(width()).toBeCloseTo(75, 0);
    after(500);
    expect(width()).toBe(100);
  });

  it('stays full once full, also after a while with a value', () => {
    const view = render(<Progress fillMs={3000} />);
    after(3000);
    view.rerender(<Progress value={30} />);
    expect(width()).toBe(30);
    view.rerender(<Progress fillMs={5000} />);
    expect(width()).toBe(100);
  });

  it('never steps back when fillMs changes for someone who asked for less motion', () => {
    vi.mocked(useReducedMotion).mockReturnValue(true);
    const view = render(<Progress fillMs={6000} />);
    after(3300);
    expect(width()).toBe(50);
    view.rerender(<Progress fillMs={3000} />);
    expect(width()).toBe(50);
  });

  it('is empty when it starts paused', () => {
    render(<Progress fillMs={3000} paused />);
    after(4000);
    expect(width()).toBe(0);
  });

  it('steps once a second for someone who asked for less motion', () => {
    vi.mocked(useReducedMotion).mockReturnValue(true);
    render(<Progress fillMs={4000} />);
    after(900);
    expect(width()).toBe(0);
    after(600);
    expect(width()).toBe(25);
    after(3000);
    expect(width()).toBe(100);
  });

  it('is hidden, reports no value, and does not pulse', () => {
    render(<Progress fillMs={3000} value={40} pulse />);
    expect(track()).toHaveAttribute('aria-hidden', 'true');
    expect(track()).not.toHaveAttribute('aria-valuenow');
    expect(bar().style.opacity).toBe('');
    expect(bar().style.borderTopRightRadius).toBe('0px');
  });

  it('draws the track in the divider or in a named colour', () => {
    const view = render(<Progress fillMs={3000} track />);
    expect(track().style.backgroundColor).toBe(paint(theme.palette.divider));
    view.rerender(<Progress fillMs={3000} track="danger" />);
    expect(track().style.backgroundColor).toBe(paint(progressPalette(theme, 'danger').main));
  });

  it('draws a bar with a value as before, whatever track and paused say', () => {
    const view = render(<Progress value={40} />);
    const plain = view.container.innerHTML;
    view.rerender(<Progress value={40} track paused />);
    expect(view.container.innerHTML).toBe(plain);
  });
});
