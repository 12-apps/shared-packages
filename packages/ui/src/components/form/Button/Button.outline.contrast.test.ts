/**
 * A COLOURED OUTLINE'S LABEL IS HELD AT AA ON ITS GROUND (FUT-6887).
 *
 * The outline wrote in `palette.main` outright. On a dark host theme with an
 * orange brand (rgb 237,123,31) the label read 4.07:1 on a card: the card's
 * paper plus the white overlay MUI paints on an elevation-1 Paper in dark.
 * This reads the rule the Button emits at rest, for each colour, on the two
 * default themes and on that host theme, against every ground the label
 * sits on; and it pins that a theme which already passed keeps `main`.
 */
import { getOverlayAlpha } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { blend, getContrastRatio } from '../../../tokens/color';
import { dialogPaper } from '../../../tokens/dialog-paper';
import { createUiTheme } from '../../../tokens/theme';
import type { UiThemeOptions } from '../../../tokens/theme';
import { buttonVariantStyles, getColorFromTheme } from './Button.styles';

const LABEL = 4.5;
const EDGE = 3;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
/** The host the finding came from: an orange brand on a dark green-grey paper. */
const ORANGE = { main: '#ed7b1f', dark: '#b85a0c', light: '#f39a52', contrastText: '#ffffff' };
const THEMES: Array<[string, UiThemeOptions]> = [
  ['light', { mode: 'light' }],
  ['dark', { mode: 'dark' }],
  [
    'host dark (orange on rgb 40,49,39)',
    { mode: 'dark', palette: { primary: ORANGE, background: { default: '#1c231b', paper: '#283127' } } },
  ],
];

type Rule = Record<string, unknown>;

describe.each(THEMES)('outline Button at rest, %s theme', (_name, options) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme(options)));
  const { paper, default: page } = theme.palette.background;
  const flat = [page, paper];
  // By night a card and a dialog are both lighter than the paper they are drawn in.
  const grounds = theme.palette.mode === 'dark' ? [...flat, ...flat.map((ground) => blend(ground, '#ffffff', getOverlayAlpha(1))), dialogPaper(theme)] : flat;

  it.each(COLORS)('%s: the label makes 4.5:1 on the page, the paper, a card and a dialog', (color) => {
    const palette = getColorFromTheme(theme, color);
    const ink = String((buttonVariantStyles(theme, 'outline', palette, color) as Rule).color);

    for (const ground of grounds) expect(getContrastRatio(ink, ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(LABEL);
  });

  it.each(COLORS)('%s: keeps main as the label and as the border wherever main already passes', (color) => {
    const palette = getColorFromTheme(theme, color);
    const rule = buttonVariantStyles(theme, 'outline', palette, color) as Rule;
    const passes = grounds.every((ground) => getContrastRatio(palette.main, ground) >= LABEL);

    if (passes) expect(rule.color).toBe(palette.main);
    const border = String(rule.border).replace('1px solid ', '');
    if (grounds.every((ground) => getContrastRatio(palette.main, ground) >= EDGE)) expect(border).toBe(palette.main);
    for (const ground of grounds) expect(getContrastRatio(border, ground), `${border} on ${ground}`).toBeGreaterThanOrEqual(EDGE);
  });
});

describe('the finding: orange outline on the dark host card', () => {
  it('was 4.07:1 with main, and is held at AA now', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme(THEMES[2]![1])));
    const card = blend('#283127', '#ffffff', getOverlayAlpha(1));
    const palette = getColorFromTheme(theme, 'primary');
    const ink = String((buttonVariantStyles(theme, 'outline', palette, 'primary') as Rule).color);

    expect(getContrastRatio(ORANGE.main, card)).toBeLessThan(LABEL);
    expect(getContrastRatio(ink, card)).toBeGreaterThanOrEqual(LABEL);
  });
});

describe('a light host whose sunken lane is darker than its paper', () => {
  // A terracota brand on a near-white page, with a darker sunken lane: main
  // makes 4.5:1 on the page and the cards an outline sits on, and only 3.55:1
  // on the lane under them. A label never sits on that lane, so it keeps main.
  const TERRACOTA = { main: '#b4552e', dark: '#9a4927', light: '#c97a57', contrastText: '#ffffff' };
  const base = muiThemeOptionsFrom(
    createUiTheme({ mode: 'light', palette: { primary: TERRACOTA, background: { default: '#f4f6f3', paper: '#f4f6f3' } } }),
  );
  const theme = createTheme({ ...base, uiSurfaces: { sunken: '#d7ddd5', raised: '#fafbf9' } });

  it('keeps main as the label: a theme that passed moves nothing', () => {
    const palette = getColorFromTheme(theme, 'primary');
    const rule = buttonVariantStyles(theme, 'outline', palette, 'primary') as Rule;

    expect(getContrastRatio(TERRACOTA.main, '#d7ddd5')).toBeLessThan(LABEL);
    expect(rule.color).toBe(palette.main);
  });
});
