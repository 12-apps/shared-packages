/**
 * A colour no ratio is read from (`color(display-p3 …)`, a `var()` of a host's own theme, `transparent`) is drawn as the theme
 * types it: the menus and the section nav never solve it, never swap it and never throw over it (FUT-8241).
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { Shell } from '../../../test-utils/__tests__/contrast-grid';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

const TYPED = ['color(display-p3 0.4 0.4 0.9)', 'var(--brand)', 'transparent'] as const;
const PLACES = ['page', 'danger Box', 'tinted Box'] as const;

type Palette = UiTheme['palette'];
type Typed = (palette: Palette, typed: string) => Partial<Palette>;
const brand: Typed = ({ primary }, typed) => ({ primary: { ...primary, main: typed, dark: typed, light: typed, hover: typed } });
const words: Typed = ({ text }, typed) => ({ text: { ...text, primary: typed, secondary: typed } });
const grounds: Typed = ({ background }, typed) => ({ background: { ...background, default: typed, paper: typed }, divider: typed });
/** What of the theme is typed in that colour. */
const WHERE: Record<string, Typed> = { brand, words, grounds, 'brand, words and grounds': (...of) => ({ ...brand(...of), ...words(...of), ...grounds(...of) }) };

interface Family {
  /** What each component draws, and the control that opens the rest of it, when it has one. */
  draws: Record<string, { element: React.ReactElement; opens?: string }>;
  /** The brand's marks and fills: each is the typed colour. */
  marks: Record<string, (theme: UiTheme) => string>;
  /** The words: each is the typed ink. */
  inks: Record<string, (theme: UiTheme) => string>;
}

/** `shell.wrap` takes a theme with any colour in it. */
export const drawsWhatItCannotRead = (shell: Shell, useTheme: () => unknown, { draws, marks, inks }: Family): void => {
  const themed = (mode: 'light' | 'dark', where: string, typed: string): UiTheme => {
    const theme = createUiTheme({ mode, contrast: { text: 7, nonText: 4.5 } });
    return { ...theme, palette: { ...theme.palette, ...WHERE[where]?.(theme.palette, typed) } };
  };
  const show = (theme: UiTheme, place: string, children: React.ReactNode) => render(shell.wrap(theme, shell.places[place]?.(children)));
  const read = (theme: UiTheme, of: Record<string, (theme: UiTheme) => string>): Record<string, string> => {
    const painted: Record<string, string> = {};
    const Reads = () => {
      const around = useTheme() as UiTheme;
      for (const [name, paint] of Object.entries(of)) painted[name] = paint(around);
      return null;
    };
    show(theme, 'page', <Reads />);
    return painted;
  };
  const all = (of: Record<string, unknown>, typed: string) => Object.fromEntries(Object.keys(of).map((name) => [name, typed]));

  afterEach(cleanup);
  describe.each((['light', 'dark'] as const).flatMap((mode) => TYPED.map((typed) => [mode, typed] as const)))('%s, %s', (mode, typed) => {
    it.each(Object.keys(WHERE).flatMap((where) => PLACES.map((place) => [where, place] as const)))('typed for the %s, every part draws on the %s', (where, place) => {
      const thrown = Object.entries(draws).flatMap(([name, { element, opens }]) => {
        try {
          const { container } = show(themed(mode, where, typed), place, element);
          const drawn = container.textContent !== '';
          const opener = opens ? container.querySelector<HTMLElement>(opens) : null;
          if (opener) fireEvent.click(opener);
          return drawn && (!opens || opener) ? [] : [`${name} drew nothing`];
        } catch (error) {
          return [`${name}: ${String(error)}`];
        } finally {
          cleanup();
        }
      });
      expect(thrown).toEqual([]);
    });

    it('a mark and a fill of the brand, and a word, stay as they are typed', () => {
      expect(read(themed(mode, 'brand', typed), marks)).toEqual(all(marks, typed));
      expect(read(themed(mode, 'words', typed), inks)).toEqual(all(inks, typed));
    });
  });
};
