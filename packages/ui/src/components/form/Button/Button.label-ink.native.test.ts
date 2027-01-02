import { describe, expect, it } from 'vitest';

import { exactRatio } from './Button.hover';
import { BUTTON_WASH_ALPHA, buttonPalette } from './Button.metrics';
import { paintFor } from './Button.native';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { alpha, blend, rgbValues } from '../../../tokens/color';
import { inverseUiTheme } from '../../feedback/ToastLayer/toast-inverse.native';

/** What each button was painted in before `palette.labelInk` existed: ghost and text, outline, glass, and the pressed wash. */
const BEFORE = [
  ['light', 'primary', 'rgb(69, 71, 168)', 'rgb(95, 97, 231)', 'rgb(95, 97, 231)', 'rgba(99, 102, 241, 0.1)'],
  ['light', 'success', 'rgb(32, 87, 35)', '#2e7d32', '#2e7d32', 'rgba(46, 125, 50, 0.1)'],
  ['light', 'warning', 'rgb(165, 75, 1)', 'rgb(189, 86, 1)', 'rgb(189, 86, 1)', 'rgba(237, 108, 2, 0.1)'],
  ['light', 'info', 'rgb(1, 95, 146)', 'rgb(1, 119, 183)', 'rgb(1, 119, 183)', 'rgba(2, 136, 209, 0.1)'],
  ['light', 'danger', 'rgb(147, 32, 32)', '#d32f2f', '#d32f2f', 'rgba(211, 47, 47, 0.1)'],
  ['light', 'neutral', 'rgb(67, 67, 67)', 'rgba(0, 0, 0, 0.87)', '#616161', 'rgba(97, 97, 97, 0.1)'],
  ['dark', 'primary', 'rgb(173, 180, 250)', 'rgb(149, 158, 249)', 'rgb(149, 158, 249)', 'rgba(129, 140, 248, 0.1)'],
  ['dark', 'success', 'rgb(155, 210, 158)', '#66bb6a', '#66bb6a', 'rgba(102, 187, 106, 0.1)'],
  ['dark', 'warning', 'rgb(255, 197, 113)', '#ffa726', '#ffa726', 'rgba(255, 167, 38, 0.1)'],
  ['dark', 'info', 'rgb(115, 207, 249)', '#29b6f6', '#29b6f6', 'rgba(41, 182, 246, 0.1)'],
  ['dark', 'danger', 'rgb(247, 132, 124)', 'rgb(247, 134, 126)', 'rgb(247, 134, 126)', 'rgba(244, 67, 54, 0.1)'],
  ['dark', 'neutral', 'rgb(152, 152, 152)', '#fff', 'rgb(166, 166, 166)', 'rgba(97, 97, 97, 0.1)'],
] as const;

const inksOf = (theme: UiTheme, color: (typeof BEFORE)[number][1]) => {
  const palette = buttonPalette(theme, color);
  const paint = (variant: 'ghost' | 'text' | 'outline' | 'glass') => paintFor(theme, variant, color, palette, false);
  expect(paint('text').label.color).toBe(paint('ghost').label.color);
  return [paint('ghost').label.color, paint('outline').label.color, paint('glass').label.color, paint('ghost').pressed.backgroundColor];
};

describe('Button on a theme with one ink for every label (native)', () => {
  it.each(BEFORE)('a %s theme without it paints %s as before', (mode, color, ...before) => {
    const theme = createUiTheme({ mode });
    expect('labelInk' in theme.palette).toBe(false);
    expect(inksOf(theme, color)).toEqual(before);
  });

  const COLOURED = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
  const edgeOf = (theme: UiTheme, color: (typeof COLOURED)[number]) =>
    String(paintFor(theme, 'outline', color, buttonPalette(theme, color), false).container.borderColor);

  it.each(['light', 'dark'] as const)('a %s theme without it edges an outline in the colour itself', (mode) => {
    const theme = createUiTheme({ mode });
    COLOURED.forEach((color) => expect(edgeOf(theme, color), color).toBe(buttonPalette(theme, color).main));
  });

  it('a theme without it moves a faint brand colour on its outline until the edge is seen', () => {
    const theme = createUiTheme();
    const faint = { ...theme, palette: { ...theme.palette, primary: { ...theme.palette.primary, main: '#ffe082' } } };
    const edge = edgeOf(faint, 'primary');
    const { paper } = theme.palette.background;
    expect(exactRatio(rgbValues('#ffe082'), rgbValues(paper))).toBeLessThan(3);
    expect(exactRatio(rgbValues(edge), rgbValues(paper))).toBeGreaterThanOrEqual(3);
  });

  it.each(['light', 'dark'] as const)('a card turned over on a %s screen edges every outline at 3:1 or more', (mode) => {
    const card = inverseUiTheme(createUiTheme({ mode }));
    const ground = rgbValues(card.palette.background.paper);
    COLOURED.forEach((color) => expect(exactRatio(rgbValues(edgeOf(card, color)), ground), color).toBeGreaterThanOrEqual(3));
  });

  it.each(['light', 'dark'] as const)('a card turned over on a %s screen keeps the edge at 3:1 against the wash it is pressed in', (mode) => {
    const card = inverseUiTheme(createUiTheme({ mode }));
    const { paper } = card.palette.background;
    COLOURED.forEach((color) => {
      const { pressed } = paintFor(card, 'outline', color, buttonPalette(card, color), false);
      // The wash the press really paints is the card's ink, not the button's colour.
      expect(pressed.backgroundColor, color).toBe(alpha(String(card.palette.labelInk), BUTTON_WASH_ALPHA));
      const fill = blend(paper, String(card.palette.labelInk), BUTTON_WASH_ALPHA);
      for (const ground of [fill, paper]) {
        expect(exactRatio(rgbValues(String(pressed.borderColor)), rgbValues(ground)), `${color} on ${ground}`).toBeGreaterThanOrEqual(3);
      }
    });
  });

  it.each(['primary', 'warning'] as const)('a theme with it writes %s labels in it', (color) => {
    const theme = createUiTheme();
    const inked = { ...theme, palette: { ...theme.palette, labelInk: '#123456' } };
    expect(inksOf(inked, color)).toEqual(['#123456', '#123456', '#123456', expect.stringMatching(/^rgba\(18, ?52, ?86/)]);
  });
});
