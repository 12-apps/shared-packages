import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import type { BoxProps } from './Box.types';
import { RowButton } from '../RowButton/RowButton';
import { Stack } from '../Stack/Stack';
import type { StackProps } from '../Stack/Stack.types';
import { TargetCard } from '../TargetCard/TargetCard';

/** `maxHeight` and `position="sticky"` on the web `Box` and `Stack` (FUT-8178). */

/** Every `maxHeight` MUI takes, still taken by both. */
const muiValues = () => ['20rem', 'calc(100vh - 3rem)', { xs: 120, md: '50vh' }, [100, null, 200], () => '10px'] satisfies BoxProps['maxHeight'][] & StackProps['maxHeight'][];

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box component="section" position="sticky" top={0} maxHeight={{ viewportMinus: 96 }} />
      <Stack component="ul" position="sticky" top={0} maxHeight={{ xs: 120, md: '50vh' }} />
      <RowButton aria-label="x" onClick={() => {}} position="relative" />
      <RowButton aria-label="x" onClick={() => {}} position="absolute" />
      {/* @ts-expect-error a row does not stick: its list does */}
      <RowButton aria-label="x" onClick={() => {}} position="sticky" />
      {/* @ts-expect-error a row has no height cap */}
      <RowButton aria-label="x" onClick={() => {}} maxHeight={10} />
      {/* @ts-expect-error a card does not stick */}
      <TargetCard heading="x" onClick={() => {}} position="sticky" />
      {/* @ts-expect-error a card has no height cap */}
      <TargetCard heading="x" onClick={() => {}} maxHeight={10} />
    </>
  );
}

const theme = createTheme({ typography: { htmlFontSize: 10 } });
const drawn = (element: React.ReactElement) => {
  render(<ThemeProvider theme={theme}>{element}</ThemeProvider>);
  return window.getComputedStyle(screen.getByTestId('box'));
};

describe.each([['Box', Box], ['Stack', Stack]] as const)('%s maxHeight (web)', (_name, Piece) => {
  it.each([
    [240, '240px'],
    [1, '100%'],
    [0.5, '50%'],
    [0, '0'],
    ['50%', '50%'],
    ['20rem', '20rem'],
    [{ viewportMinus: 96 }, 'calc(100dvh - 96px)'],
  ] as const)('draws %j as %s, whatever the type scale', (maxHeight, css) => {
    expect(drawn(<Piece dataTestId="box" maxHeight={maxHeight} />).maxHeight).toBe(css);
  });

  it('stays under the caller\'s sx, and out of the DOM', () => {
    expect(drawn(<Piece dataTestId="box" maxHeight={{ viewportMinus: 96 }} sx={{ maxHeight: '7px' }} />).maxHeight).toBe('7px');
    expect(screen.getByTestId('box')).not.toHaveAttribute('maxheight');
  });

  it('sticks at its offset', () => {
    const style = drawn(<Piece dataTestId="box" position="sticky" top={20} />);
    expect([style.position, style.top]).toEqual(['sticky', '2rem']);
  });

  it('writes no cap and no position when neither is asked for', () => {
    const style = drawn(<Piece dataTestId="box" p={1} />);
    expect([style.maxHeight, style.position]).toEqual(['', '']);
  });
});

it('hands every value MUI takes to MUI untouched', () => {
  render(<>{muiValues().map((value, index) => <Box key={index} dataTestId={`v${index}`} maxHeight={value} />)}</>);
  expect(window.getComputedStyle(screen.getByTestId('v1')).maxHeight).toBe('calc(100vh - 3rem)');
  expect(window.getComputedStyle(screen.getByTestId('v4')).maxHeight).toBe('10px');
});
