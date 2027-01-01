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
import { buttonEmphasisStyles, buttonVariantStyles, getColorFromTheme } from './Button.styles';

const themeAt = (mode: 'light' | 'dark', text: number) => createTheme(muiThemeOptionsFrom({ ...createUiTheme({ mode }), contrast: { text } }));

const CASES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ name: `${mode} at ${text}`, theme: themeAt(mode, text), text })));

/** The colours of `styles` that a theme's number decides, at rest and hovered. */
const coloursOf = (styles: ReturnType<typeof buttonVariantStyles>): string => {
  const lit = styles['&:hover'] as Record<string, unknown>;
  return [styles.color, styles.border, lit.color, lit.backgroundColor, lit.borderColor].filter(Boolean).join(' | ');
};

const write = (theme: (typeof CASES)[number]['theme']): Record<string, unknown> => {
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

describe('the colours a button calculates', () => {
  it('are these in each mode, at each number', () => {
    expect(Object.fromEntries(CASES.map(({ name, theme }) => [name, write(theme)]))).toMatchInlineSnapshot(`
      {
        "dark at 4.5": {
          "dialog": "rgba(255, 255, 255, 0.7) | rgb(200, 200, 200)",
          "ghost": "rgb(173, 180, 250) | rgb(173, 180, 250) | rgba(129, 140, 248, 0.1)",
          "glass": "rgb(149, 158, 249) | 1px solid rgba(255, 255, 255, 0.37) | rgb(149, 158, 249) | rgba(18, 18, 18, 0.2) | rgba(255, 255, 255, 0.37)",
          "held": "rgb(46, 46, 46) | rgb(151, 151, 151)",
          "inherit": "#424242 | #616161",
          "outline": "rgb(149, 158, 249) | 1px solid #818CF8 | rgb(164, 172, 249) | rgba(129, 140, 248, 0.1) | rgb(136, 141, 195)",
          "outline neutral": "#fff | 1px solid rgb(135, 135, 135) | #fff | rgba(255, 255, 255, 0.1) | rgba(255, 255, 255, 0.7)",
          "progress": "rgb(129, 140, 248) | rgb(166, 174, 250)",
          "text neutral": "rgb(164, 164, 164) | rgb(168, 168, 168) | rgba(97, 97, 97, 0.1)",
        },
        "dark at 7": {
          "dialog": "rgb(203, 203, 203) | rgb(200, 200, 200)",
          "ghost": "rgb(195, 201, 251) | rgb(209, 213, 252) | rgba(129, 140, 248, 0.1)",
          "glass": "rgb(194, 199, 251) | 1px solid rgba(255, 255, 255, 0.37) | rgb(194, 199, 251) | rgba(18, 18, 18, 0.2) | rgba(255, 255, 255, 0.37)",
          "held": "rgb(46, 46, 46) | rgb(151, 151, 151)",
          "inherit": "#424242 | rgb(85, 85, 85)",
          "outline": "rgb(194, 199, 251) | 1px solid #818CF8 | rgb(209, 213, 252) | rgba(129, 140, 248, 0.1) | rgb(136, 141, 195)",
          "outline neutral": "#fff | 1px solid rgb(135, 135, 135) | #fff | rgba(255, 255, 255, 0.1) | rgba(255, 255, 255, 0.7)",
          "progress": "rgb(147, 157, 249) | rgb(179, 186, 250)",
          "text neutral": "rgb(205, 205, 205) | rgb(209, 209, 209) | rgba(97, 97, 97, 0.1)",
        },
        "light at 4.5": {
          "dialog": "rgba(0, 0, 0, 0.6) | rgb(113, 113, 113)",
          "ghost": "rgb(69, 71, 168) | rgb(69, 71, 168) | rgba(99, 102, 241, 0.1)",
          "glass": "rgb(95, 97, 231) | 1px solid rgba(0, 0, 0, 0.42) | rgb(95, 97, 231) | rgba(255, 255, 255, 0.2) | rgba(0, 0, 0, 0.42)",
          "held": "rgb(224, 224, 224) | rgb(90, 90, 90)",
          "inherit": "#e0e0e0 | #f5f5f5",
          "outline": "rgb(95, 97, 231) | 1px solid #6366F1 | rgb(91, 93, 221) | rgba(95, 97, 231, 0.1) | rgb(69, 71, 168)",
          "outline neutral": "rgba(0, 0, 0, 0.87) | 1px solid rgb(145, 145, 145) | rgba(0, 0, 0, 0.87) | rgba(0, 0, 0, 0.1) | rgba(0, 0, 0, 0.6)",
          "progress": "rgb(99, 102, 241) | rgb(145, 147, 245)",
          "text neutral": "rgb(67, 67, 67) | rgb(67, 67, 67) | rgba(97, 97, 97, 0.1)",
        },
        "light at 7": {
          "dialog": "rgb(89, 89, 89) | rgb(113, 113, 113)",
          "ghost": "rgb(69, 71, 168) | rgb(66, 68, 161) | rgba(99, 102, 241, 0.1)",
          "glass": "rgb(71, 73, 173) | 1px solid rgba(0, 0, 0, 0.42) | rgb(71, 73, 173) | rgba(255, 255, 255, 0.2) | rgba(0, 0, 0, 0.42)",
          "held": "rgb(224, 224, 224) | rgb(90, 90, 90)",
          "inherit": "#e0e0e0 | #f5f5f5",
          "outline": "rgb(71, 73, 173) | 1px solid #6366F1 | rgb(67, 69, 163) | rgba(95, 97, 231, 0.1) | rgb(69, 71, 168)",
          "outline neutral": "rgba(0, 0, 0, 0.87) | 1px solid rgb(145, 145, 145) | rgba(0, 0, 0, 0.87) | rgba(0, 0, 0, 0.1) | rgba(0, 0, 0, 0.6)",
          "progress": "rgb(138, 140, 244) | rgb(173, 174, 247)",
          "text neutral": "rgb(67, 67, 67) | rgb(67, 67, 67) | rgba(97, 97, 97, 0.1)",
        },
      }
    `);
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
