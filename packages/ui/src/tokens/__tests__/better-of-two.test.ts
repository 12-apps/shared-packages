/**
 * Where neither of two choices reaches the declared number, the better one is painted: never an ink or a ground that reads
 * lower than the one the theme had before the swap (FUT-8236). The roles are typed by hand, each with a label of its own,
 * as a host may: no seed of the library makes these pairs.
 */
import { describe, expect, it } from 'vitest';

import { paintedOver, worstRatio } from '../hold-contrast';
import type { InkTheme } from '../ink-for';
import { onWash, paintedBy } from '../page-around';
import { roleMark } from '../role-paint';
import { createUiTheme } from '../theme';
import { hoverUnderWords, markHere, wordHere } from '../words-on-fill';

const TYPED = {
  light: { main: '#ff9800', contrastText: '#4e342e' },
  dark: { main: '#b45309', contrastText: '#ffffff' },
  middle: { main: '#808080', contrastText: '#f0c000' },
  alike: { main: '#7a7a7a', contrastText: '#8a8a8a' },
} as const;
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
const LEVELS = [undefined, { text: 7, nonText: 4.5 }] as const;
const GREYS = Array.from({ length: 52 }, (_, step) => `#${(step * 5).toString(16).padStart(2, '0').repeat(3)}`);
const FILLS = [...GREYS, '#6366f1', '#1b2a4a', '#0288d1', ...Object.values(TYPED).map(({ main }) => main)];

const themes = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.flatMap((contrast) =>
    Object.entries(TYPED).map(([name, role]) => {
      const palette = Object.fromEntries(ROLES.map((key) => [key, role]));
      return [`${mode} at ${contrast?.text ?? 4.5}, ${name}`, createUiTheme({ mode, contrast, palette }), contrast ?? { text: 4.5, nonText: 3 }] as const;
    }),
  ),
);

describe.each(themes)('a hand-typed role, %s', (_name, theme, { text, nonText }) => {
  it('marks a fill with no less than the page’s own mark and the typed colour read there', () => {
    for (const fill of FILLS) {
      const inside = paintedBy(theme, { own: [fill] });
      for (const key of ROLES) {
        const role = theme.palette[key];
        const choices = [roleMark(theme, role), role.main].map((ink) => worstRatio(ink, [fill], nonText));
        const drawn = worstRatio(markHere(inside, role, []), [fill], nonText);
        expect(drawn, `${key} on ${fill}`).toBeGreaterThanOrEqual(Math.min(nonText, Math.max(...choices)));
      }
    }
  });

  it('marks a see-through wash with no less than the page’s own mark reads there', () => {
    for (const wash of ['rgba(128, 128, 128, 0.5)', 'rgba(99, 102, 241, 0.4)']) {
      const washed = onWash<InkTheme>(theme, wash);
      const { page = theme.palette.background.paper, paper } = theme.palette.background as { page?: string; paper: string };
      const grounds = paintedOver([wash], [page, paper]);
      for (const key of ROLES) {
        const was = worstRatio(roleMark(theme, theme.palette[key]), grounds, nonText);
        expect(worstRatio(markHere(washed, theme.palette[key]), grounds, nonText), `${key} on ${wash}`).toBeGreaterThanOrEqual(Math.min(nonText, was));
      }
    }
  });

  it('lays no hover under a row’s words that reads lower than the theme’s own wash', () => {
    for (const fill of FILLS) {
      const inside = paintedBy(theme, { own: [fill] });
      const words = wordHere(inside, 'primary');
      const was = worstRatio(words, paintedOver([theme.palette.action.hover], [fill]), text);
      const now = worstRatio(words, [hoverUnderWords(theme, inside, fill)], text);
      expect(now, `${words} on ${fill}`).toBeGreaterThanOrEqual(Math.min(text, was));
    }
  });
});
