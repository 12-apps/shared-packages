import MuiBox from '@mui/material/Box/index.js';
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { sxRem } from '../../../tokens/relative';
import { Stack } from '../Stack/Stack';

/** `gap="rem(N)"` paints exactly what the `sx={{ gap: sxRem(N) }}` it replaces paints (FUT-9319). */
const THEMES: ReadonlyArray<readonly [string, Theme]> = [
  ['the default theme', createTheme()],
  ['a changed spacing and type scale', createTheme({ spacing: 10, typography: { fontSize: 18, htmlFontSize: 20 } })],
];

const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

describe.each(THEMES)('Box rem gap (web), %s', (_name, theme) => {
  it.each([4, 14, 20, 0])('paints rem(%s) as the sx it replaces, on a flex column', (px) => {
    render(
      <ThemeProvider theme={theme}>
        <Box gap={`rem(${px})`} dataTestId="box" />
        <Stack component="ul" gap={`rem(${px})`} dataTestId="stack" />
        <MuiBox sx={{ gap: sxRem(px) }} data-testid="sx" />
      </ThemeProvider>,
    );
    expect(styleOf('sx').gap).toMatch(/rem$/u);
    for (const id of ['box', 'stack']) {
      expect(styleOf(id).gap).toBe(styleOf('sx').gap);
      expect(styleOf(id).display).toBe('flex');
      expect(styleOf(id).flexDirection).toBe('column');
    }
  });
});

describe('Box rem gap (web)', () => {
  it('leaves a number in spacing units, in px', () => {
    render(<Box gap={2.5} dataTestId="box" />);
    expect(styleOf('box').gap).toBe('20px');
  });

  it('lets an axis of its own, and the caller sx, win over it', () => {
    render(
      <>
        <Box gap="rem(20)" rowGap={1} dataTestId="axis" />
        <Box gap="rem(20)" sx={{ gap: '2px' }} dataTestId="sx" />
      </>,
    );
    expect(styleOf('axis').rowGap).toBe('8px');
    expect(styleOf('axis').gap).toBe('1.25rem');
    // `gap` is a shorthand: written after `row-gap` it would reset it in a browser, which jsdom does not show.
    const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).map((rule) => rule.cssText);
    expect(rules.find((css) => css.includes('row-gap: 8px'))).toMatch(/[ ;{]gap: 1\.25rem;.*row-gap: 8px/u);
    expect(styleOf('sx').gap).toBe('2px');
  });

  it('takes the gap from a grid that keeps a least number of columns', () => {
    render(
      <>
        <Box columns={{ min: 100, atLeast: 2 }} gap="rem(16)" dataTestId="rem" />
        <Box columns={{ min: 100, atLeast: 2 }} gap="rem(16)" columnGap={1} dataTestId="axis" />
        <Box columns={{ min: 100, atLeast: 3 }} gap="rem(16)" dataTestId="two" />
      </>,
    );
    expect(styleOf('rem').gridTemplateColumns).toContain('1rem');
    expect(styleOf('axis').gridTemplateColumns).toContain('8px');
    expect(styleOf('two').gridTemplateColumns).toContain('2rem');
    expect(styleOf('rem').gridTemplateColumns).not.toContain('NaN');
  });

  it('paints no gap for a string that is not a rem length', () => {
    const untyped = ['1.5x', '50%', 'rem(a)', 'rem(-4)', '20'].map((gap) => ({ gap }) as object);
    render(
      <>
        <Box direction="row" dataTestId="none" />
        {untyped.map((props, index) => (
          <Box key={index} direction="row" {...props} dataTestId={`not-${index}`} />
        ))}
      </>,
    );
    untyped.forEach((_, index) => expect(styleOf(`not-${index}`).gap).toBe(styleOf('none').gap));
  });
});
