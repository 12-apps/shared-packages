/**
 * What a native bar writes reads the declared contrast on what the bar shows: its own fill, the
 * hover of a pressed button, and the page under a bar that lets it through (FUT-8028).
 */
import { describe, expect, it } from 'vitest';

import { barLook } from './Menubar.look.native';
import type { MenubarProps } from './Menubar.types.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { blend } from '../../../tokens/color';
import { pageGrounds, paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

const SEEDS = ['#6366F1', '#0E9F6E', '#D97706', 'rgba(21, 101, 192, 0.6)'];
/** A stock role keeps MUI's fill, on which full black may read under 7 (warning 6.75): it owes AA there, and a seed the declared ratio. */
const STOCK_OWES = 4.5;
const COLORS = ['primary', 'warning', 'info', 'danger'] as const;
const THEMES = (['light', 'dark'] as const).flatMap((mode) => [3, 4.5, 7].flatMap((text) => SEEDS.map((primary) => ({ mode, text, primary }))));

const themeOf = ({ mode, text, primary }: (typeof THEMES)[number]): UiTheme =>
  createUiTheme({ mode, contrast: { text }, palette: { primary } });

/** What `props` paints over the page and over the paper. */
const groundsOf = (theme: UiTheme, props: MenubarProps): string[] => {
  const { backgroundColor } = barLook(theme, props).bar;
  const under = pageGrounds(theme);
  return backgroundColor === 'transparent' ? under : paintedOver([String(backgroundColor)], under);
};

const bar = (props: Pick<MenubarProps, 'variant' | 'color' | 'glass' | 'gradient' | 'transparent'>): MenubarProps => ({ items: [], ariaLabel: 'Main', ...props });

describe.each(THEMES)('a native bar, $mode at $text, $primary', (given) => {
  const theme = themeOf(given);

  it.each([{ transparent: true }, { variant: 'glass' }, { variant: 'glass', glass: true }] as const)(
    'shows the page through and reads on it: %o',
    (look) => {
      for (const color of COLORS) {
        const props = bar({ ...look, color });
        for (const ground of groundsOf(theme, props)) expect(exactSeen(barLook(theme, props).ink, ground)).toBeGreaterThanOrEqual(given.text);
      }
    },
  );

  it.each([{}, { variant: 'gradient' }, { variant: 'gradient', gradient: true }] as const)(
    'reads on its fill, at rest and under a pressed button: %o',
    (look) => {
      for (const color of COLORS) {
        const props = bar({ ...look, color });
        const { ink, pressed } = barLook(theme, props);
        const owed = color === 'primary' ? given.text : Math.min(given.text, STOCK_OWES);
        for (const ground of [...groundsOf(theme, props), pressed]) expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(owed);
      }
    },
  );
});

it('washes a pressed button of a paper bar with its ink', () => {
  const theme = createUiTheme({ mode: 'light' });
  const { ink, pressed } = barLook(theme, bar({}));
  const { paper } = theme.palette.background;
  expect(paintedOver([pressed], [paper])).not.toEqual([paper]);
  expect(exactSeen(ink, blend(paper, theme.palette.text.primary, 0.08))).toBeGreaterThanOrEqual(4.5);
});
