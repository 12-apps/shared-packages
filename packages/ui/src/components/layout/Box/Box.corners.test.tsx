import MuiBox from '@mui/material/Box/index.js';
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { parseCorner, type BoxCorner } from './box-corner';
import { sxRem } from '../../../tokens/relative';
import { Stack } from '../Stack/Stack';

/** Each corner paints exactly what the hand-written `borderRadius` `sx` it replaces paints (FUT-7891). */
const THEMES: ReadonlyArray<readonly [string, Theme]> = [
  ['the default theme', createTheme()],
  ['a changed radius and type scale', createTheme({ shape: { borderRadius: 10 }, typography: { fontSize: 18, htmlFontSize: 20 } })],
  ['a radius written in rem', createTheme({ shape: { borderRadius: '0.5rem' as unknown as number } })],
];

const CORNERS: ReadonlyArray<readonly [BoxCorner, object]> = [
  ...[0, 0.75, 1, 1.25, 1.5, 2.5, 3, 3.5, 5].map((times): [BoxCorner, object] => [`${times}x`, { borderRadius: times }]),
  ['50%', { borderRadius: '50%' }],
  ['12.5%', { borderRadius: '12.5%' }],
  ['rem(12)', { borderRadius: sxRem(12) }],
  ['rem(3)', { borderRadius: sxRem(3) }],
];

const corner = (id: string): string => getComputedStyle(screen.getByTestId(id)).borderRadius;

describe.each(THEMES)('Box corners (web), %s', (_name, theme) => {
  it.each(CORNERS)('paints radius %s as the sx it replaces', (radius, sx) => {
    render(
      <ThemeProvider theme={theme}>
        <Box radius={radius} dataTestId="box" />
        <Stack radius={radius} dataTestId="stack" />
        <MuiBox sx={sx} data-testid="sx" />
      </ThemeProvider>,
    );
    expect(corner('sx')).not.toBe('');
    expect(corner('box')).toBe(corner('sx'));
    expect(corner('stack')).toBe(corner('sx'));
  });

  it('leaves a number and a step of the scale in px', () => {
    render(
      <ThemeProvider theme={theme}>
        <Box radius={12} dataTestId="number" />
        <Box radius="full" dataTestId="step" />
      </ThemeProvider>,
    );
    expect(corner('number')).toBe('12px');
    expect(corner('step')).toBe('9999px');
  });
});

describe('Box corners (web)', () => {
  it('lets the caller sx win', () => {
    render(<Box radius="50%" sx={{ borderRadius: '2px' }} dataTestId="box" />);
    expect(corner('box')).toBe('2px');
  });

  it('paints no corner for a value that spells none', () => {
    render(<Box radius={'-1x' as BoxCorner} dataTestId="box" />);
    expect(corner('box')).toBe('');
  });

  it('reads each spelling, and nothing else', () => {
    expect(parseCorner('1.5x')).toEqual({ unit: 'x', value: 1.5 });
    expect(parseCorner('50%')).toEqual({ unit: '%', value: 50 });
    expect(parseCorner('rem(12)')).toEqual({ unit: 'rem', value: 12 });
    for (const not of [12, undefined, 'lg', 'x', '%', 'rem()', 'remx', '-1x', 'Infinityx', 'rem(a)']) {
      expect(parseCorner(not)).toBeNull();
    }
  });
});
