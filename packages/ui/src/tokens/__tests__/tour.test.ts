import { describe, expect, it } from 'vitest';

import { getContrastRatio } from '../color';
import { paintedOver } from '../hold-contrast';
import { CELEBRATION_GRADIENTS } from '../ink.core';
import { DARK_TEXT_PRIMARY } from '../ink-over';
import { createUiTheme, type UiTheme } from '../theme';
import { celebrationPaint, tourPaint } from '../tour';

const DIM = 0.7;
const themes = (['light', 'dark'] as const).flatMap((mode) =>
  ['#1a237e', '#ffb300'].flatMap((primary) => [4.5, 7].map((text) => ({ mode, primary, text }))));
const themeOf = ({ mode, primary, text }: (typeof themes)[number]): UiTheme => createUiTheme({ mode, contrast: { text }, palette: { primary } });

/** What `ink` reads at, at worst, on every one of `grounds`. */
const worst = (ink: string, grounds: readonly string[]): number =>
  Math.min(...grounds.map((ground) => getContrastRatio(paintedOver([ink], [ground])[0] ?? '', ground)));

describe.each(themes)('a tour in $mode, brand $primary, at a declared $text', (look) => {
  const theme = themeOf(look);
  const { card, title, body, link, mark, dots } = tourPaint(theme, DIM);
  const { default: page, paper } = theme.palette.background;
  const grounds = paintedOver([...card], [page, paper, ...paintedOver([`rgba(0, 0, 0, ${DIM})`], [page, paper])]);

  it('holds every word of the card on the page as it is and dimmed', () => {
    for (const ink of [title, body, link]) expect(worst(ink, grounds)).toBeGreaterThanOrEqual(look.text);
  });

  it('holds its glyphs and its step dots at the number for a mark', () => {
    for (const ink of [mark, dots.done, dots.current, dots.next]) expect(worst(ink, grounds)).toBeGreaterThanOrEqual(3);
  });

  it.each(['mint', 'violet'] as const)('holds the label of a button in the %s celebration on both of its ends', (name) => {
    const { ink, fills } = celebrationPaint(theme, CELEBRATION_GRADIENTS[name]);
    expect(worst(ink, fills)).toBeGreaterThanOrEqual(look.text);
  });
});

describe('a celebration as the product typed it', () => {
  it('is left alone where one of the two inks already reads on it', () => {
    const { ink, fills } = celebrationPaint(createUiTheme({ mode: 'light' }), CELEBRATION_GRADIENTS.mint);
    expect(ink).toBe(DARK_TEXT_PRIMARY);
    expect(fills).toEqual(CELEBRATION_GRADIENTS.mint);
  });
});
