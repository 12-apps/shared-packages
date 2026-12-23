import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Dimensions, type ScaledSize } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { RowButton } from '../RowButton/RowButton.native';
import { Stack } from '../Stack/Stack.native';
import { TargetCard } from '../TargetCard/TargetCard.native';

/** `maxHeight` and `position="sticky"` on the native `Box` and `Stack` (FUT-8178). */

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <RowButton aria-label="x" onClick={() => {}} position="absolute" />
      {/* @ts-expect-error a row does not stick: its list does */}
      <RowButton aria-label="x" onClick={() => {}} position="sticky" />
      {/* @ts-expect-error a row has no height cap */}
      <RowButton aria-label="x" onClick={() => {}} maxHeight={10} />
      {/* @ts-expect-error a card does not stick */}
      <TargetCard heading="x" onClick={() => {}} position="sticky" />
      {/* @ts-expect-error a card has no height cap */}
      <TargetCard heading="x" onClick={() => {}} maxHeight={10} />
      {/* @ts-expect-error a CSS length is the web's */}
      <Box maxHeight="20rem" />
    </>
  );
}

const screenSize = { height: 800 };
const listeners = new Set<() => void>();
const dimensions = () => ({ width: 400, height: screenSize.height, scale: 1, fontScale: 1 }) satisfies ScaledSize;

function turnTo(height: number): void {
  screenSize.height = height;
  act(() => listeners.forEach((changed) => changed()));
}

beforeEach(() => {
  screenSize.height = 800;
  vi.spyOn(Dimensions, 'get').mockImplementation(dimensions);
  vi.spyOn(Dimensions, 'addEventListener').mockImplementation(((_type: string, changed: () => void) => {
    listeners.add(changed);
    return { remove: () => void listeners.delete(changed) };
  }) as unknown as typeof Dimensions.addEventListener);
});
afterEach(() => vi.restoreAllMocks());

const styleOf = () => screen.getByTestId('box').style;

describe.each([['Box', Box], ['Stack', Stack]] as const)('%s maxHeight (native)', (_name, Piece) => {
  const cap = (props: Pick<BoxProps, 'maxHeight' | 'minHeight' | 'scroll'>) => {
    render(<Piece testID="box" {...props} />);
    return styleOf().maxHeight;
  };

  it.each([
    [240, '240px'],
    [1, '100%'],
    [0.5, '50%'],
    [0, '0px'],
    ['50%', '50%'],
    [{ viewportMinus: 96 }, '704px'],
    [{ viewportMinus: 900 }, '0px'],
    [-4, ''],
    [Number.NaN, ''],
  ] as const)('draws %j as %s', (maxHeight, drawn) => {
    expect(cap({ maxHeight })).toBe(drawn);
    expect(listeners.size).toBe(typeof maxHeight === 'object' ? 1 : 0);
  });

  it('follows a rotation, and stops listening once gone', () => {
    const { unmount } = render(<Piece testID="box" maxHeight={{ viewportMinus: 100 }} />);
    turnTo(360);
    expect(styleOf().maxHeight).toBe('260px');
    unmount();
    expect(listeners.size).toBe(0);
  });

  it('lets a minHeight win: the cap is raised to it when both are lengths', () => {
    expect(cap({ maxHeight: 100, minHeight: 160 })).toBe('160px');
  });

  it('lets a minHeight win over what a short window leaves', () => {
    expect(cap({ maxHeight: { viewportMinus: 700 }, minHeight: 160 })).toBe('160px');
  });

  it('leaves a percentage against a length to Yoga', () => {
    expect(cap({ maxHeight: '50%', minHeight: 160 })).toBe('50%');
  });

  it('caps the box around the scroller, not its content', () => {
    expect(cap({ maxHeight: 240, scroll: true })).toBe('240px');
    expect(screen.getByTestId('box-viewport').style.maxHeight).toBe('');
  });

  it('draws a sticky box in place, its offsets ignored and its layer kept', () => {
    render(<Piece testID="box" position="sticky" top={20} left={4} zIndex={2} />);
    expect(screen.getByTestId('box')).toHaveStyle({ zIndex: '2' });
    const drawn = window.getComputedStyle(screen.getByTestId('box'));
    expect(drawn.position).not.toBe('sticky');
    expect([styleOf().top, styleOf().left]).toEqual(['', '']);
  });

  it('writes no cap and listens to nothing when none is asked for', () => {
    expect(cap({})).toBe('');
    expect(listeners.size).toBe(0);
  });
});
