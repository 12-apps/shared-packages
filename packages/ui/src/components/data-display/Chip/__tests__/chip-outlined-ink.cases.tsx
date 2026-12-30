import { render, screen } from '@testing-library/react';
import type * as React from 'react';
import { describe, expect, it } from 'vitest';

import type { ChipProps } from '../Chip.types';
import { POPOVER_DARK_LIFT } from '../../Popover/Popover.metrics';
// `.js`, spelled out: under the native lane `./brand-palette` finds its `.native` file, which names itself and comes back empty.
import { solveBrandPalette } from '../../../../tokens/brand-palette.js';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { FEW_SEEDS } from '../../../../tokens/__tests__/any-seed';
import { exactSeen } from '../../../../tokens/__tests__/measure';

/** What the web and the native run of {@link outlinedInkCases} each bring. */
export interface ChipRenderer {
  Chip: React.ComponentType<ChipProps>;
  Box: React.ComponentType<{ bg?: 'primary'; children?: React.ReactNode }>;
  wrap: (theme: UiTheme, children: React.ReactNode) => React.ReactElement;
}

type Colour = NonNullable<ChipProps['color']>;
export const COLOURS: readonly Colour[] = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'];
export const MODES = ['light', 'dark'] as const;
/** The text number a theme declares; the number for a mark is 3 beside 4.5, and 4.5 beside 7. */
export const ASKED = [[4.5, 3], [7, 4.5]] as const;
export const SETTINGS = MODES.flatMap((mode) => ASKED.map(([text, nonText]) => [mode, text, nonText] as const));

const PAGES = { light: { default: '#ffffff', paper: '#ffffff' }, dark: { default: '#121212', paper: '#1e1e1e' } };

export const themeAt = (mode: (typeof MODES)[number], [text, nonText]: readonly [number, number], primary?: string): UiTheme =>
  createUiTheme({ mode, contrast: { text, nonText }, palette: { background: PAGES[mode], ...(primary && { primary }) } });

/** A menu's or a dialog's paper in dark: the theme's own, lifted by the share of white the package lifts it by. */
const raisedOver = (paper: string): string => inkOn(`rgba(255, 255, 255, ${POPOVER_DARK_LIFT})`, paper);

/** The page, the paper and a dark raised surface, each bare and under a hovered and a selected row. */
export const groundsOf = (theme: UiTheme, own = 'rgba(0, 0, 0, 0)'): string[] => {
  const { background, action } = theme.palette;
  const flat = [background.default, background.paper, ...(theme.mode === 'dark' ? [raisedOver(background.paper)] : [])];
  return flat.flatMap((ground) => [ground, inkOn(action.hover, ground), inkOn(action.selected, ground)]).map((ground) => inkOn(own, ground));
};

export const lowest = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));

/** `asked`, or what the page's strongest ink gives there: no ink reads higher (a picked chip on a picked, raised dark row). */
export const within = (theme: UiTheme, asked: number, grounds: readonly string[]): number =>
  Math.min(asked, lowest(theme.mode === 'dark' ? '#ffffff' : '#000000', grounds));

export const drawn = (id: string): { words: string; border: string; ground: string } => {
  const root = getComputedStyle(screen.getByTestId(id));
  return { words: getComputedStyle(screen.getByTestId(`${id}-label`)).color, border: root.borderTopColor, ground: root.backgroundColor };
};

/** MUI's own warning, which reads 3.11 on white, and three invented ones: pale, muted and deep. */
const TYPED_WARNINGS = ['#ed6c02', '#f2c94c', '#b08d57', '#7a3e00'] as const;

/** Words and border of an outlined Chip, at the contrast its theme declares. */
export function outlinedInkCases({ Chip, Box, wrap }: ChipRenderer): void {
  /** The outlined chips waiting screens draw: small, not clickable, not selected. */
  const NAMED: readonly [string, ChipProps][] = [
    ['with no colour given', { label: 'a', variant: 'outlined', size: 'sm' }],
    ...(['primary', 'success', 'warning', 'danger'] as const).map((color): [string, ChipProps] => [`of ${color}`, { label: 'a', variant: 'outlined', size: 'sm', color }]),
  ];

  describe.each(SETTINGS)('an outlined Chip, %s, words at %s and border at %s', (mode, text, nonText) => {
    const theme = themeAt(mode, [text, nonText]);

    it.each(NAMED)('%s reads on the page, in a list row and on a hovered table row', (_name, props) => {
      render(wrap(theme, <Chip {...props} dataTestId="chip" />));
      const { words, border } = drawn('chip');
      expect(lowest(words, groundsOf(theme))).toBeGreaterThanOrEqual(text);
      expect(lowest(border, groundsOf(theme))).toBeGreaterThanOrEqual(nonText);
    });

    it('reads in every colour, dashed, inline and selected', () => {
      for (const color of COLOURS) {
        for (const look of [{}, { dashed: true }, { inline: true }, { selected: true }]) {
          const { unmount } = render(wrap(theme, <Chip label="a" variant="outlined" color={color} {...look} dataTestId="chip" />));
          const { words, border, ground } = drawn('chip');
          const grounds = groundsOf(theme, ground);
          const what = `${color} ${JSON.stringify(look)}`;
          expect(lowest(words, grounds), `${what} words`).toBeGreaterThanOrEqual(within(theme, text, grounds));
          expect(lowest(border, grounds), `${what} border`).toBeGreaterThanOrEqual(within(theme, nonText, grounds));
          unmount();
        }
      }
    });

    it('reads for any brand colour, typed or solved', () => {
      for (const seed of FEW_SEEDS) {
        const solved = createUiTheme({ brandPalette: solveBrandPalette({ mode, primary: seed, contrast: { text, nonText } }) });
        for (const own of [themeAt(mode, [text, nonText], seed), solved]) {
          const { unmount } = render(wrap(own, <Chip label="a" variant="outlined" dataTestId="chip" />));
          const { words, border } = drawn('chip');
          expect(lowest(words, groundsOf(own)), `${seed} words`).toBeGreaterThanOrEqual(text);
          expect(lowest(border, groundsOf(own)), `${seed} border`).toBeGreaterThanOrEqual(nonText);
          unmount();
        }
      }
    });

    it.each(TYPED_WARNINGS)('of warning reads where the theme types %s for it', (main) => {
      const base = themeAt(mode, [text, nonText]);
      const own = createUiTheme({ mode, contrast: { text, nonText }, palette: { background: base.palette.background, warning: { main } } });
      render(wrap(own, <Chip label="a" variant="outlined" color="warning" dataTestId="chip" />));
      const { words, border } = drawn('chip');
      expect(lowest(words, groundsOf(own))).toBeGreaterThanOrEqual(text);
      expect(lowest(border, groundsOf(own))).toBeGreaterThanOrEqual(nonText);
    });

    it('reads inside a Box filled with the brand', () => {
      render(wrap(theme, <Box bg="primary"><Chip label="a" variant="outlined" dataTestId="chip" /></Box>));
      const { words, border } = drawn('chip');
      expect(exactSeen(words, theme.palette.primary.main)).toBeGreaterThanOrEqual(Math.min(text, 4.5));
      expect(exactSeen(border, theme.palette.primary.main)).toBeGreaterThanOrEqual(3);
    });
  });
}
