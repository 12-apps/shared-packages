import { describe, expect, it, vi } from 'vitest';

import { ANY_SEED, FEW_SEEDS, READS_FOR_SURE } from './any-seed';
import { exactSeen } from './measure';
import { inkFor, type InkTheme, wordOf } from '../ink-for';
import { createUiTheme, type UiTheme } from '../theme';

const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;

/** `theme` counting how often its numbers are asked for, which only a calculation does. */
const counted = <T extends InkTheme>(theme: T): { theme: T; asks: () => number } => {
  const { contrast } = theme;
  const asked = vi.fn(() => contrast);
  return { theme: Object.defineProperty({ ...theme }, 'contrast', { get: asked }), asks: () => asked.mock.calls.length };
};

/** The words `drawnOf` draws in every role: what the theme carries, each calculated once for a theme. */
export function roleInkCases<T extends InkTheme>(renderer: string, themeOf: (ui: UiTheme) => T, drawnOf: (theme: T) => Record<string, unknown>): void {
  describe(`the theme carries each colour as a word, ${renderer} (FUT-8028)`, () => {
    it.each(['light', 'dark'] as const)('%s: every role has its ink, and it reads', (mode) => {
      const { palette } = createUiTheme({ mode });
      const page = palette.background.default;
      for (const name of ROLES) {
        const { main, ink = '' } = palette[name];
        expect(exactSeen(ink, page) * READS_FOR_SURE, name).toBeGreaterThanOrEqual(4.5);
        if (exactSeen(main, page) >= 4.5 * READS_FOR_SURE) expect(ink, name).toBe(main);
      }
    });

    it.each(['light', 'dark'] as const)('%s: any brand colour, the theme says what the calculation says', (mode) => {
      const wrong = ANY_SEED.filter((seed) => {
        const theme = createUiTheme({ mode, palette: { primary: seed } });
        const { ink, main } = theme.palette.primary;
        return ink !== inkFor({ palette: theme.palette, contrast: theme.contrast }, { ink: main, ofRole: true });
      });
      expect(wrong).toEqual([]);
    });

    it.each(FEW_SEEDS)('%s: every word is drawn in the ink of its theme', (seed) => {
      const theme = createUiTheme({ palette: { primary: seed } });
      const drawn = Object.entries(drawnOf(themeOf(theme)));
      expect(drawn.length).toBeGreaterThan(0);
      for (const [what, ink] of drawn) expect(ink, what).toBe(theme.palette.primary.ink);
    });

    it('a second word asks the theme nothing', () => {
      // A bare theme too: with no ink of its own it calculates one, once.
      const { theme, asks } = counted(themeOf(createUiTheme({ palette: { primary: '#fdd835' } })));
      drawnOf(theme);
      const once = asks();
      drawnOf(theme);
      expect(once).toBeGreaterThan(0);
      expect(asks()).toBe(once);
    });

    it('a word on the page is read with no key built for it, and one on a fill is not taken for it', () => {
      const theme = createUiTheme({ palette: { primary: '#fdd835' } });
      const word = wordOf(theme.palette.primary);
      const built = vi.spyOn(JSON, 'stringify');
      const read = [{ ...word }, { ...word, on: [], quiet: undefined }, { ...word, as: 'text' as const }].map((request) => inkFor(theme, request));
      expect(built).not.toHaveBeenCalled();
      built.mockRestore();
      expect(new Set(read)).toEqual(new Set([theme.palette.primary.ink]));
      for (const other of [{ on: ['#1a237e'] }, { quiet: true }, { as: 'nonText' as const }]) expect(inkFor(theme, { ...word, ...other }), JSON.stringify(other)).not.toBe(theme.palette.primary.ink);
    });

    it('a main written over a theme already made is not answered with the ink of the old one', () => {
      const made = createUiTheme({ palette: { primary: '#fdd835' } });
      const theme = { ...made, palette: { ...made.palette, primary: { ...made.palette.primary, main: '#ff9ecb' } } };
      expect(wordOf(theme.palette.primary).known).toBeUndefined();
      const ink = inkFor(theme, wordOf(theme.palette.primary));
      expect(ink).not.toBe(made.palette.primary.ink);
      expect(ink).toBe(inkFor({ palette: theme.palette }, { ink: '#ff9ecb' }));
    });

    it('the ink carried for the page is not drawn on anything else', () => {
      const { palette, contrast } = createUiTheme({ palette: { primary: '#fdd835' } });
      const theme = { palette, contrast };
      const { main } = palette.primary;
      // Black would read on each of these too, so only the request tells them apart.
      const known = '#000000';
      expect(inkFor(theme, { ink: main, known })).toBe(known);
      for (const request of [{ on: ['#fffde7'] }, { as: 'nonText' as const }, { quiet: true }]) {
        expect(inkFor(theme, { ink: main, known, ...request }), JSON.stringify(request)).toBe(inkFor(theme, { ink: main, ...request }));
      }
      const elsewhere = { ...theme, heldOn: ['#fffde7'] };
      expect(inkFor(elsewhere, { ink: main, known })).toBe(inkFor(elsewhere, { ink: main }));
      expect(inkFor(theme, { ink: '#111111', known })).toBe('#111111');
      // Each theme object answers for itself, so an ink that does not read is refused on a new one.
      expect(inkFor({ ...theme }, { ink: main, known: '#ffee58' })).toBe(palette.primary.ink);
    });
  });
}
