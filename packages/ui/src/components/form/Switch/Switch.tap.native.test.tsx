/**
 * `tapSize` on the native Switch: the press area (`hitSlop`) reaches the number
 * round a smaller control, each way on its own, and the control keeps its box.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SWITCH_SIZES } from './Switch.metrics';
import { Switch } from './Switch.native';

/** Records the props of every press area drawn. */
const drawn = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    drawn(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

afterEach(() => {
  drawn.mockClear();
});

const pressArea = (testID: string) =>
  drawn.mock.calls.map(([props]) => props).filter((props) => props.testID === testID).at(-1);

const slopOf = (testID: string) =>
  pressArea(testID)?.hitSlop as
    | Record<'top' | 'bottom' | 'left' | 'right', number>
    | undefined;

describe('Switch tapSize (native)', () => {
  it('adds no press area when unset', () => {
    render(<Switch dataTestId="plain" />);
    expect(pressArea('plain')).toBeDefined();
    expect(slopOf('plain')).toBeUndefined();
  });

  it.each(['xs', 'sm', 'md', 'lg', 'xl'] as const)('reaches 44px each way round a %s', (size) => {
    render(<Switch dataTestId="s" size={size} tapSize={44} />);
    const { width, height } = SWITCH_SIZES[size];
    const slop = slopOf('s');
    expect(height + (slop?.top ?? 0) + (slop?.bottom ?? 0)).toBe(44);
    expect(width + (slop?.left ?? 0) + (slop?.right ?? 0)).toBe(Math.max(44, width));
    expect(screen.getByTestId('s')).toHaveStyle({ width: `${width}px`, height: `${height}px` });
  });

  it('hands the platform its press area, never the prop', () => {
    render(<Switch dataTestId="s" tapSize={44} />);
    expect(pressArea('s')).not.toHaveProperty('tapSize');
  });
});
