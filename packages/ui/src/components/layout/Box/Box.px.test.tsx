import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { parsePx } from './box-px';
import { Stack } from '../Stack/Stack';

/** `px(N)`: an offset or a `minHeight` measured in px, which the type scale must not touch (FUT-7303). */

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box inset="px(8)" right="px(-0.5)" minHeight="px(56.5)" />
      {/* @ts-expect-error a design length: only an offset and `minHeight` are ever measured */}
      <Box width="px(56)" />
      {/* @ts-expect-error not a number */}
      <Box top="px(tall)" />
    </>
  );
}

const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

/** A 20 px root whose type scale says so: a design length grows with it, a measured one must not. */
const draw = (element: React.ReactElement) =>
  render(<ThemeProvider theme={createTheme({ typography: { fontSize: 18, htmlFontSize: 20 } })}>{element}</ThemeProvider>);

describe('Box px(N) (web)', () => {
  it('writes a negative offset as px, while the plain number keeps the type scale', () => {
    draw(<><Box position="sticky" top="px(-16)" dataTestId="px" /><Box position="sticky" top={-16} dataTestId="design" /></>);
    expect(styleOf('px').top).toBe('-16px');
    expect(styleOf('design').top).toMatch(/^-[\d.]+rem$/u);
  });

  it('keeps a fraction, on every side of inset and under a side of its own', () => {
    draw(<Box position="absolute" inset="px(56.5)" left="25%" dataTestId="box" />);
    const { top, right, bottom, left } = styleOf('box');
    expect([top, right, bottom, left]).toEqual(['56.5px', '56.5px', '56.5px', '25%']);
  });

  it('writes each side given on its own as px', () => {
    draw(<Box position="absolute" top="px(1)" right="px(2)" bottom="px(3)" left="px(4)" dataTestId="box" />);
    const { top, right, bottom, left } = styleOf('box');
    expect([top, right, bottom, left]).toEqual(['1px', '2px', '3px', '4px']);
  });

  it('writes minHeight as px, on Stack too', () => {
    draw(<><Box minHeight="px(240.25)" dataTestId="box" /><Stack minHeight="px(0)" dataTestId="stack" /></>);
    expect(styleOf('box').minHeight).toBe('240.25px');
    expect(styleOf('stack').minHeight).toBe('0px');
  });
});

describe('parsePx', () => {
  it.each([['px(56)', 56], ['px(-16)', -16], ['px(0.5)', 0.5], ['px()', null], ['px(tall)', null], ['px(Infinity)', null], ['56px', null], ['50%', null], [56, null]])(
    'reads %s as %s', (value, expected) => expect(parsePx(value)).toBe(expected),
  );
});
