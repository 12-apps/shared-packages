import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { type ChipRenderer, COLOURS, groundsOf, lowest, SETTINGS, themeAt } from './chip-outlined-ink.cases';
// `.js`, spelled out: under the native lane `./brand-palette` finds its `.native` file, which names itself and comes back empty.
import { solveBrandPalette } from '../../../../tokens/brand-palette.js';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';

export interface SolidRenderer extends ChipRenderer {
  /** The delete glyph's colour. */
  glyph: (id: string) => string;
  /** The line drawn round a fill, inside its box; none where there is none. */
  edge: (id: string) => string | undefined;
}

/** `asked`, or what the better of pure white and black gives there: no ink reads higher. */
const reachable = (asked: number, grounds: readonly string[]): number => Math.min(asked, Math.max(lowest('#ffffff', grounds), lowest('#000000', grounds)));
const nothing = (): void => undefined;
const fillOf = (theme: UiTheme, color: (typeof COLOURS)[number]): string => (color === 'neutral' ? theme.palette.action.selected : theme.palette[color].main);

/** Words, glyph and fill of a filled and of a soft Chip, at the contrast its theme declares. */
export function solidInkCases({ Chip, Box, wrap, glyph, edge }: SolidRenderer): void {
  const read = (id: string) => ({
    words: getComputedStyle(screen.getByTestId(`${id}-label`)).color,
    ground: getComputedStyle(screen.getByTestId(id)).backgroundColor,
    glyph: screen.queryByTestId(`${id}-delete`) ? glyph(id) : 'none',
  });

  describe.each(SETTINGS)('a Chip with a ground of its own, %s, words at %s and glyph at %s', (mode, text, nonText) => {
    const theme = themeAt(mode, [text, nonText]);
    const solved = (primary: string): UiTheme => createUiTheme({ brandPalette: solveBrandPalette({ mode, primary, contrast: { text, nonText } }) });

    it.each(COLOURS)('reads in %s, filled and soft, wherever it stands', (color) => {
      for (const variant of ['filled', 'soft'] as const) {
        const { unmount } = render(wrap(theme, <Chip label="a" variant={variant} color={color} deletable onDelete={nothing} dataTestId="chip" />));
        const seen = read('chip');
        const grounds = groundsOf(theme, seen.ground);
        expect(lowest(seen.words, grounds), `${variant} words`).toBeGreaterThanOrEqual(reachable(text, grounds));
        expect(lowest(seen.glyph, grounds), `${variant} glyph`).toBeGreaterThanOrEqual(reachable(nonText, grounds));
        unmount();
      }
    });

    it.each(COLOURS)('keeps the fill of %s as the theme states it', (color) => {
      render(wrap(theme, <Chip label="a" color={color} dataTestId="chip" />));
      expect(exactSeen(fillOf(theme, color), read('chip').ground)).toBeCloseTo(1, 2);
    });

    it('a small success chip, filled, as a waiting screen draws it, reads on its fill', () => {
      render(wrap(theme, <Chip label="a" size="sm" color="success" dataTestId="chip" />));
      const { words, ground } = read('chip');
      expect(exactSeen(words, ground)).toBeGreaterThanOrEqual(reachable(text, [ground]));
    });

    it('draws a typed and a solved brand as the shared table says, at the contrast asked', () => {
      for (const seed of ['#ec54c0', '#fdf3d8', '#000000']) {
        for (const own of [themeAt(mode, [text, nonText], seed), solved(seed)]) {
          for (const variant of ['filled', 'soft'] as const) {
            const { unmount } = render(wrap(own, <Chip label="a" variant={variant} dataTestId="chip" deletable onDelete={nothing} />));
            const seen = read('chip');
            const grounds = groundsOf(own, seen.ground);
            expect(lowest(seen.words, grounds), `${seed} ${variant} words`).toBeGreaterThanOrEqual(reachable(text, grounds));
            expect(lowest(seen.glyph, grounds), `${seed} ${variant} glyph`).toBeGreaterThanOrEqual(reachable(nonText, grounds));
            unmount();
          }
        }
      }
    });

    it('rings a solved fill the page swallows, and no other', () => {
      for (const seed of ['#ffffff', '#111111', '#777777']) {
        const own = solved(seed);
        const { outline } = own.palette.primary as { outline?: string | null };
        const { unmount } = render(wrap(own, <Chip label="a" dataTestId="chip" />));
        const line = edge('chip');
        if (outline) expect(lowest(line ?? 'rgb(0, 0, 0, 0)', [own.palette.background.default, own.palette.background.paper]), seed).toBeGreaterThanOrEqual(nonText);
        else expect(line, seed).toBeUndefined();
        unmount();
      }
    });

    it('a soft one reads inside a Box filled with the brand', () => {
      render(wrap(theme, <Box bg="primary"><Chip label="a" variant="soft" color="neutral" dataTestId="chip" /></Box>));
      const { words, ground } = read('chip');
      expect(lowest(words, [inkOn(ground, theme.palette.primary.main)])).toBeGreaterThanOrEqual(4.5);
    });
  });
}
