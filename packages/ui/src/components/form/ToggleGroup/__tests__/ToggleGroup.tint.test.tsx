/** `selection={tinted}`: outlined options, the chosen one in a wash of the colour. */
import { alpha, createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { contrastRange, css, drawnContrast } from './off-pairs';
import { tinted } from '../../../../toggle-group-extras';
import { ToggleGroup } from '../ToggleGroup';
import type { ToggleGroupProps } from '../ToggleGroup.types';

const options = [
  { value: 'late', label: 'Demorou' },
  { value: 'wrong', label: 'Veio errado' },
  { value: 'other', label: 'Outro' },
];

function draw(mode: 'light' | 'dark', props: Pick<ToggleGroupProps, 'color' | 'disabled' | 'gradient' | 'look' | 'selection'> = {}) {
  const theme = createTheme({ palette: { mode, primary: { main: '#c0392b' } } });
  render(
    <ThemeProvider theme={theme}>
      <ToggleGroup variant="exclusive" options={options} value="wrong" selection={tinted} dataTestId="why" {...props} />
    </ThemeProvider>,
  );
  const part = (value: string) => getComputedStyle(screen.getByTestId(`why-item-${value}`));
  return { palette: theme.palette, part };
}

describe.each(['light', 'dark'] as const)('ToggleGroup selection={tinted}, %s theme', (mode) => {
  it('outlines an unchosen option in the divider, on the paper', () => {
    const { palette, part } = draw(mode);
    for (const value of ['late', 'other']) {
      const style = part(value);
      expect([style.borderTopWidth, style.borderLeftWidth, style.borderTopColor, style.borderLeftColor]).toEqual(['1px', '1px', css(palette.divider), css(palette.divider)]);
      expect([style.backgroundColor, style.color]).toEqual([css(palette.background.paper), css(palette.text.primary)]);
    }
  });

  it('folds a long label as a filled option does: never cut, never inside a word', () => {
    const wrapping = (selection: ToggleGroupProps['selection']) => {
      const { part } = draw(mode, { selection });
      const drawn = ['late', 'wrong'].map(part).map(({ whiteSpace, overflow, overflowWrap, wordBreak, minWidth }) => [whiteSpace, overflow, overflowWrap, wordBreak, minWidth]);
      cleanup();
      return drawn;
    };
    const tint = wrapping(tinted);
    expect(tint).toEqual(wrapping('fill'));
    expect(tint.flat()).not.toContainEqual(expect.stringMatching(/nowrap|hidden|clip|anywhere|break/u));
  });

  it('draws the chosen one in a tenth of the colour, the colour\'s line and a readable dark ink', () => {
    const { palette, part } = draw(mode);
    const { main, dark } = palette.primary;
    const style = part('wrong');
    expect([style.backgroundColor, style.borderTopColor, style.borderLeftColor]).toEqual([css(alpha(main, 0.1)), css(main), css(main)]);
    if (mode === 'light') expect(style.color).toBe(css(dark));
    expect(drawnContrast(style.color, style.backgroundColor, palette.background.paper)).toBeGreaterThanOrEqual(4.5);
  });
});

it('takes the wash, the line and the ink from `color`', () => {
  const { palette, part } = draw('light', { color: 'success' });
  expect([part('wrong').backgroundColor, part('wrong').borderTopColor]).toEqual([css(alpha(palette.success.main, 0.1)), css(palette.success.main)]);
});

it('draws an option that is off, chosen or not, in the disabled ink', () => {
  const { palette, part } = draw('light', { disabled: true });
  for (const value of ['wrong', 'late']) contrastRange(part(value).color, part(value).backgroundColor, palette.background.default);
});

it('draws no gradient over the wash', () => {
  expect(draw('light', { gradient: true }).part('wrong').backgroundImage).not.toContain('gradient');
});

it.each(['framed', 'segmented'] as const)('is drawn filled by the %s look', (look) => {
  const { palette, part } = draw('light', { look });
  expect([part('wrong').backgroundColor, part('wrong').color]).toEqual([css(palette.primary.main), css(palette.primary.contrastText)]);
});

it('draws the line over the frameless rule of the group, whose selector weighs more', () => {
  draw('light');
  const linesOf = (value: string) =>
    Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && /border(-color)?:[^;]*!important/.test(rule.cssText))
      .filter((rule) => screen.getByTestId(`why-item-${value}`).matches(rule.selectorText));
  expect([linesOf('late').length, linesOf('wrong').length]).toEqual([1, 2]);
});
