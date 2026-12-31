import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { RowButton } from '../RowButton/RowButton';
import { Stack } from '../Stack/Stack';
import { TargetCard } from '../TargetCard/TargetCard';

/** `height` and `minHeight` as a CSS length expression, and `position="fixed"` (FUT-9657). */

const REST = 'calc(100dvh - var(--bar-height, 0px))';
const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box component="section" position="fixed" height="var(--panel)" minHeight="max(50%, 20px)" />
      {/* @ts-expect-error an expression, not any CSS string */}
      <Box height="100dvh" />
      {/* @ts-expect-error an expression, not any CSS string */}
      <Box minHeight="2rem" />
      {/* @ts-expect-error only the two heights: nothing asks it of a width */}
      <Box width="calc(100% - 2px)" />
      {/* @ts-expect-error a row stays in its list */}
      <RowButton onClick={() => undefined} position="fixed" />
      {/* @ts-expect-error a card stays in its place */}
      <TargetCard heading="a" onClick={() => undefined} position="fixed" />
    </>
  );
}

describe.each([['Box', Box], ['Stack', Stack]] as const)('%s (web)', (_name, Piece) => {
  it('writes an expression as it is, in height and in minHeight', () => {
    render(<Piece height={REST} minHeight="var(--floor, 0px)" dataTestId="box" />);
    expect(styleOf('box').height).toBe(REST);
    expect(styleOf('box').minHeight).toBe('var(--floor, 0px)');
  });

  it('fixes the box with its offsets and its layer', () => {
    render(<Piece position="fixed" inset={0} zIndex={5} dataTestId="box" />);
    const { position, top, right, bottom, left, zIndex } = styleOf('box');
    expect({ position, zIndex }).toEqual({ position: 'fixed', zIndex: '5' });
    expect([top, right, bottom, left].map(Number.parseFloat)).toEqual([0, 0, 0, 0]);
  });

  it('leaves every other height as it was', () => {
    render(<><Piece height="px(16)" minHeight="50%" dataTestId="set" /><Piece dataTestId="unset" /></>);
    expect([styleOf('set').height, styleOf('set').minHeight]).toEqual(['16px', '50%']);
    expect([styleOf('unset').height, styleOf('unset').position]).toEqual(['', '']);
  });
});
