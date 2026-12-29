import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import type { BoxBaseProps } from './Box.base';
import { alpha, blend, decomposeColor, getContrastRatio, mix } from '../../../tokens/color';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { createUiTheme } from '../../../tokens/theme';
import { QUIET_INK_SHARE } from '../../typography/Text/Text.ink';

/** A colour as the browser writes it back, so `#fff` and `rgb(255, 255, 255)` compare equal. */
function asComputed(color: string): string {
  const probe = document.createElement('div');
  probe.style.backgroundColor = color;
  return probe.style.backgroundColor;
}

/** The white ground, `borderAlpha` and the secondary ink as a tint and a border (FUT-9133), in both schemes. */
describe.each(['light', 'dark'] as const)('Box white ground, borderAlpha and text-secondary (web, %s)', (mode) => {
  const theme = createTheme({ palette: { mode } });
  /** The colours one box computes; it is unmounted before the next is drawn. */
  const styleOf = (props: BoxBaseProps): Pick<CSSStyleDeclaration, 'backgroundColor' | 'borderTopColor' | 'outlineColor'> => {
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        <Box {...props} dataTestId="box" />
      </ThemeProvider>,
    );
    const { backgroundColor, borderTopColor, outlineColor } = getComputedStyle(screen.getByTestId('box'));
    unmount();
    return { backgroundColor, borderTopColor, outlineColor };
  };
  const border = (props: BoxBaseProps): string => styleOf({ bordered: true, ...props }).borderTopColor;

  it('paints bg="white" white whatever the scheme', () => {
    const painted = styleOf({ bg: 'white' }).backgroundColor;
    expect(painted).toBe(asComputed(ABSOLUTE_INK.white));
    expect(painted).toBe('rgb(255, 255, 255)');
  });

  it('paints bg="always-light" the same white', () => {
    expect(styleOf({ bg: 'always-light' }).backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it('washes a text-secondary tint in the secondary ink, not the secondary palette slot', () => {
    const painted = styleOf({ tint: { color: 'text-secondary', alpha: 0.08 } }).backgroundColor;
    expect(painted).toBe(asComputed(alpha(theme.palette.text.secondary, 0.08)));
    expect(painted).not.toBe(asComputed(alpha(theme.palette.secondary.main, 0.08)));
  });

  it('keeps the text tint in the body ink', () => {
    expect(styleOf({ tint: { color: 'text', alpha: 0.08 } }).backgroundColor).toBe(asComputed(alpha(theme.palette.text.primary, 0.08)));
  });

  it('draws a text-secondary border in the secondary ink as the theme writes it', () => {
    expect(border({ borderColor: 'text-secondary' })).toBe(asComputed(theme.palette.text.secondary));
  });

  it.each(['info', 'warning'] as const)('draws a %s border at the alpha asked', (role) => {
    expect(border({ borderColor: role, borderAlpha: 0.25 })).toBe(asComputed(alpha(theme.palette[role].main, 0.25)));
  });

  it('draws info at 0.3, the danger PIN card (FUT-7538)', () => {
    expect(border({ borderColor: 'info', borderAlpha: 0.3 })).toBe(asComputed(alpha(theme.palette.info.main, 0.3)));
  });

  it('applies borderAlpha to the two inks', () => {
    expect(border({ borderColor: 'text-secondary', borderAlpha: 0.25 })).toBe(asComputed(alpha(theme.palette.text.secondary, 0.25)));
    expect(border({ borderColor: 'text', borderAlpha: 0.25 })).toBe(asComputed(alpha(theme.palette.text.primary, 0.25)));
  });

  it('applies borderAlpha to the step borderStep names', () => {
    expect(border({ borderColor: 'info', borderStep: 'light', borderAlpha: 0.3 })).toBe(asComputed(alpha(theme.palette.info.light, 0.3)));
  });

  it.each(['divider', 'field', 'transparent'] as const)('leaves a %s border as it is under borderAlpha', (color) => {
    expect(border({ borderColor: color, borderAlpha: 0.25 })).toBe(border({ borderColor: color }));
  });

  it('leaves the default border as it is under borderAlpha', () => {
    expect(border({ borderAlpha: 0.25 })).toBe(asComputed(theme.palette.divider));
  });

  it('draws nothing without bordered, and puts no attribute on the element', () => {
    render(
      <ThemeProvider theme={theme}>
        <Box borderColor="info" borderAlpha={0.25} dataTestId="plain" />
        <Box dataTestId="bare" />
      </ThemeProvider>,
    );
    const plain = screen.getByTestId('plain');
    expect(getComputedStyle(plain).borderTopStyle).toBe(getComputedStyle(screen.getByTestId('bare')).borderTopStyle);
    expect(getComputedStyle(plain).borderTopColor).toBe(getComputedStyle(screen.getByTestId('bare')).borderTopColor);
    expect(plain.getAttributeNames().map((name) => name.toLowerCase())).not.toContain('borderalpha');
  });

  it('keeps a ring at full strength', () => {
    const style = styleOf({ bordered: true, borderColor: 'info', borderAlpha: 0.25, outline: { width: 2, color: 'text-secondary' } });
    expect(style.outlineColor).toBe(asComputed(theme.palette.text.secondary));
  });

  it('holds an alpha outside 0 to 1 at the nearest end, and ignores one that is no number', () => {
    expect(border({ borderColor: 'info', borderAlpha: 4 })).toBe(asComputed(alpha(theme.palette.info.main, 1)));
    expect(border({ borderColor: 'info', borderAlpha: -1 })).toBe(asComputed(alpha(theme.palette.info.main, 0)));
    expect(border({ borderColor: 'info', borderAlpha: Number.NaN })).toBe(asComputed(theme.palette.info.main));
  });

  it('leaves a border with no borderAlpha as the colour itself', () => {
    expect(border({ borderColor: 'info' })).toBe(asComputed(theme.palette.info.main));
    expect(border({ borderColor: 'text' })).toBe(asComputed(theme.palette.text.primary));
  });
});

/** A translucent colour as the eye sees it over an opaque ground. */
const over = (ground: string, color: string): string => blend(ground, color, decomposeColor(color).values[3] ?? 1);

/** What `Text color="secondary" ink="onTint"` reads at on the no-clock card: the 8% secondary-ink wash over each surface. */
describe.each(['light', 'dark'] as const)('text on a text-secondary tint (%s)', (mode) => {
  const { palette } = createUiTheme({ mode });

  it.each(['paper', 'default'] as const)('holds 4.5:1 over the %s surface', (surface) => {
    const ground = over(palette.background[surface], alpha(palette.text.secondary, 0.08));
    const quietInk = over(ground, mix(palette.text.secondary, palette.text.primary, QUIET_INK_SHARE));
    expect(getContrastRatio(quietInk, ground)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(over(ground, palette.text.primary), ground)).toBeGreaterThanOrEqual(4.5);
  });
});

/** `bg="divider"`: the divider colour as a ground, so the gaps between children read as lines (FUT-9455). */
describe.each(['light', 'dark'] as const)('Box divider ground (web, %s)', (mode) => {
  const theme = createTheme({ palette: { mode } });

  it('paints the theme divider colour', () => {
    render(
      <ThemeProvider theme={theme}>
        <Box bg="divider" dataTestId="lines" />
      </ThemeProvider>,
    );
    const probe = document.createElement('div');
    probe.style.backgroundColor = theme.palette.divider;
    document.body.append(probe);
    expect(getComputedStyle(screen.getByTestId('lines')).backgroundColor).toBe(getComputedStyle(probe).backgroundColor);
    probe.remove();
  });
});
