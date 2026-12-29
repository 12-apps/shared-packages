import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { BoxButton } from '../BoxButton/BoxButton';
import { Stack } from '../Stack/Stack';

/** `px(N)` on the box's own size: a mark drawn in px keeps its box at any text size (FUT-7258). */

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box width="px(24)" height="px(24)" minWidth="px(0)" maxWidth="px(320.5)" />
      {/* @ts-expect-error spacing is the theme's, never measured */}
      <Box p="px(4)" />
      {/* @ts-expect-error not a number */}
      <Box width="px(wide)" />
    </>
  );
}

const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

/** A 20 px root whose type scale says so: a design length grows with it, a measured one must not. */
const draw = (element: React.ReactElement) =>
  render(<ThemeProvider theme={createTheme({ typography: { fontSize: 18, htmlFontSize: 20 } })}>{element}</ThemeProvider>);

const SIZES = ['width', 'height', 'minWidth', 'maxWidth'] as const;

describe('Box px(N) sizes (web)', () => {
  it.each(SIZES)('writes %s as that very px, while the plain number keeps the type scale', (key) => {
    draw(<><Box {...{ [key]: 'px(24.5)' }} dataTestId="px" /><Box {...{ [key]: 24.5 }} dataTestId="design" /></>);
    expect(styleOf('px')[key]).toBe('24.5px');
    expect(styleOf('design')[key]).toMatch(/^[\d.]+rem$/u);
  });

  it('never reads a small one as a fraction of the parent', () => {
    draw(<Box width="px(1)" height="px(0.5)" dataTestId="box" />);
    expect([styleOf('box').width, styleOf('box').height]).toEqual(['1px', '0.5px']);
  });

  it('leaves the words and percentages beside it alone', () => {
    draw(<Box width="50%" height="auto" minWidth="min-content" maxWidth="px(80)" dataTestId="box" />);
    const { width, height, minWidth, maxWidth } = styleOf('box');
    expect([width, height, minWidth, maxWidth]).toEqual(['50%', 'auto', 'min-content', '80px']);
  });

  it('reaches the boxes that share its layout', () => {
    draw(<><Stack width="px(36)" dataTestId="stack" /><BoxButton aria-label="x" onClick={() => {}} height="px(44)" dataTestId="button" /></>);
    expect(styleOf('stack').width).toBe('36px');
    expect(styleOf('button').height).toBe('44px');
  });
});
