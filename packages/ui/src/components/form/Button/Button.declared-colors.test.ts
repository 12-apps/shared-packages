/** THE COLOURS A BUTTON CALCULATES, WRITTEN DOWN (FUT-8231): one that moves and still reads is a change of look all the same. */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { rgbValues } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { controlEdge, controlWord, pageWord } from '../../../tokens/control-ink';
import { heldColors } from '../../../tokens/held-look';
import { inheritFill } from '../../../tokens/inherit-fill';
import { buttonProgressColors } from '../../../tokens/progress-track';
import { createUiTheme } from '../../../tokens/theme';
import { dialogCloseInk, dialogWordsInk } from '../../data-display/AlertDialog/AlertDialog.look';
import { readingsAcross } from './__tests__/Button.disabled.cases';
import { WEB_COLOURS } from './__tests__/Button.written-colors';
import { buttonEmphasisStyles, buttonVariantStyles, getColorFromTheme } from './Button.styles';

const themeAt = (mode: 'light' | 'dark', text: number) => createTheme(muiThemeOptionsFrom({ ...createUiTheme({ mode }), contrast: { text } }));

const CASES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ name: `${mode} at ${text}`, theme: themeAt(mode, text), text })));

/** The colours of `styles` that a theme's number decides, at rest and hovered. */
const coloursOf = (styles: ReturnType<typeof buttonVariantStyles>): string => {
  const lit = styles['&:hover'] as Record<string, unknown>;
  return [styles.color, styles.border, lit.color, lit.backgroundColor, lit.borderColor].filter(Boolean).join(' | ');
};

const writeOne = (theme: (typeof CASES)[number]['theme']): Record<string, unknown> => {
  const of = (variant: string, color: string): string => coloursOf(buttonVariantStyles(theme, variant, getColorFromTheme(theme, color), color));
  const { main, contrastText } = getColorFromTheme(theme, 'primary');
  return {
    outline: of('outline', 'primary'),
    'outline neutral': of('outline', 'neutral'),
    glass: of('glass', 'primary'),
    ghost: of('ghost', 'primary'),
    'text neutral': of('text', 'neutral'),
    held: Object.values(heldColors(theme)).join(' | '),
    inherit: [inheritFill(theme, false), inheritFill(theme, true)].join(' | '),
    progress: Object.values(buttonProgressColors(main, contrastText, resolveContrast(theme.contrast).text)).join(' | '),
    dialog: [dialogWordsInk(theme, 'default'), dialogCloseInk(theme, 'default')].join(' | '),
  };
};

const write = (): Record<string, unknown> => Object.fromEntries(CASES.map(({ name, theme }) => [name, writeOne(theme)]));

describe('the colours a button calculates', () => {
  it('are these in each mode, at each number', () => {
    expect(write()).toEqual(WEB_COLOURS);
  });

  it.each(CASES)('a glow keeps its words at the number in $name', ({ theme, text }) => {
    const palette = getColorFromTheme(theme, 'success');
    const { color, backgroundColor } = buttonVariantStyles(theme, 'solid', palette, 'success');
    const filter = String(buttonEmphasisStyles(theme, palette, true, false, 'solid', 'success').filter);
    const factor = Number(/[\d.]+/u.exec(filter)?.[0]);
    const lit = (colour: unknown): string => `rgb(${rgbValues(String(colour)).map((value) => Math.min(255, Math.round(value * factor))).join(', ')})`;
    expect(filter).toMatch(/^brightness\(/u);
    expect(readingsAcross(lit(color), [], [lit(backgroundColor)]).low).toBeGreaterThanOrEqual(text - 0.01);
  });
});

it('a colour no ratio can be read from is drawn as it was given', () => {
  const theme = themeAt('light', 7);
  const brand = 'var(--brand)';
  expect([controlWord(theme, [brand]), controlEdge(theme, [brand], brand), pageWord(theme, brand)]).toEqual([brand, brand, brand]);
  const step = { ...theme, palette: { ...theme.palette, grey: { ...theme.palette.grey, 300: brand, A100: brand } } } as typeof theme;
  expect([inheritFill(step, false), inheritFill(step, true)]).toEqual([brand, brand]);
  const palette = { ...theme.palette.primary, main: brand, dark: brand, light: brand };
  for (const variant of ['outline', 'glass', 'ghost', 'text']) expect(buttonVariantStyles(theme, variant, palette, 'primary').color).toBe(brand);
});
