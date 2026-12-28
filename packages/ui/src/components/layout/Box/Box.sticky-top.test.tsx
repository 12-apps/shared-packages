import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { isLengthExpression } from './box-expression';
import { RowButton } from '../RowButton/RowButton';
import { Stack } from '../Stack/Stack';
import { TargetCard } from '../TargetCard/TargetCard';

/** `top` as a CSS length expression: a layer that sticks under a bar whose height is in a custom property (FUT-8509). */

const BAR = 'calc(var(--bar-height, 0px) - var(--page-inset, 0px))';
const topOf = (id: string): string => getComputedStyle(screen.getByTestId(id)).top;

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box position="sticky" top="env(safe-area-inset-top)" />
      {/* @ts-expect-error an expression, not any CSS string */}
      <Box position="sticky" top="2rem" />
      {/* @ts-expect-error only `top`: a pane sticks under a bar, and nothing asks it of the other sides */}
      <Box position="sticky" bottom="var(--bar-height)" />
      <RowButton onClick={() => undefined} position="relative" top="px(4)" />
      {/* @ts-expect-error a row never sticks, so an expression could write nothing */}
      <RowButton onClick={() => undefined} position="relative" top="var(--bar-height)" />
      <TargetCard heading="a" onClick={() => undefined} top="px(4)" />
      {/* @ts-expect-error a card never sticks */}
      <TargetCard heading="a" onClick={() => undefined} top="var(--bar-height)" />
    </>
  );
}

describe('Box top as an expression (web)', () => {
  it('is written as it is on a sticky box, on Stack too', () => {
    render(<><Box position="sticky" top={BAR} dataTestId="box" /><Stack position="sticky" top="var(--bar-height, 0px)" dataTestId="stack" /></>);
    expect(topOf('box')).toBe(BAR);
    expect(topOf('stack')).toBe('var(--bar-height, 0px)');
  });

  it('writes nothing on a box that is not sticky, which keeps its inset', () => {
    render(<><Box position="relative" top={BAR} dataTestId="relative" /><Box position="absolute" inset="px(4)" top={BAR} dataTestId="inset" /></>);
    expect(topOf('relative')).toBe('');
    expect(topOf('inset')).toBe('4px');
  });

  it('leaves every other top as it was', () => {
    render(<><Box position="sticky" top="px(16)" dataTestId="px" /><Box position="absolute" top="50%" dataTestId="percent" /><Box position="sticky" dataTestId="unset" /></>);
    expect([topOf('px'), topOf('percent'), topOf('unset')]).toEqual(['16px', '50%', '']);
  });
});

describe('isLengthExpression', () => {
  it.each([['calc(1px + 2px)', true], ['var(--a)', true], ['env(safe-area-inset-top)', true], ['px(16)', false], ['50%', false], ['recalc(1px)', false], [16, false], [undefined, false]])(
    'reads %s as %s', (value, expected) => expect(isLengthExpression(value)).toBe(expected),
  );
});
