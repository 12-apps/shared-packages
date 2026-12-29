import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TextInk } from './Text.base';
import type { InkSource } from './Text.ink';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';
import { cardRun } from '../../layout/Card/Card.look.native';
import { wordsAsTyped } from '../../layout/Box/box-colors';

const COLORS: readonly ColorValue[] = ['neutral', 'primary', 'secondary', 'danger', 'success', 'warning', 'info'];
const INKS: readonly TextInk[] = ['main', 'light', 'dark', 'onTint', 'inverse', 'inverseDefault', 'onFill', 'onSolid', 'onPage', 'onWash'];

/** Every ink a `Text` can name, in every colour, as `Text.native.tsx` asks for it on `theme`. */
const inksOn = (inkOf: (color: ColorValue, ink: TextInk, source: InkSource) => string, theme: UiTheme): string[] => {
  const { mode, text, background, action } = theme.palette;
  return COLORS.flatMap((color) =>
    INKS.flatMap((ink) =>
      [undefined, true].map((quiet) =>
        inkOf(color, ink, { mode, text, paper: background.paper, page: background.default, role: theme.palette[color], washes: [action.hover, action.selected], theme, quiet }),
      ),
    ),
  );
};

/** `inkOf` as it is, or with the reading of the Card around taken out: `inkHere` answering `inkFor` alone. */
const textInk = async (readsTheCard: boolean) => {
  vi.resetModules();
  if (readsTheCard) vi.doUnmock('../../../tokens/words-on-fill');
  else {
    vi.doMock('../../../tokens/words-on-fill', async (actual) => {
      const { inkFor } = await import('../../../tokens/ink-for');
      return { ...(await actual<object>()), inkHere: inkFor };
    });
  }
  return (await import('./Text.ink')).inkOf;
};

afterEach(() => vi.doUnmock('../../../tokens/words-on-fill'));

/** `Text` reads the gradient Card around and nothing else new (FUT-8193). */
describe('the ink of a Text, by what lies around it', () => {
  const grounds: Record<string, (theme: UiTheme) => UiTheme> = {
    'a plain page': (theme) => theme,
    'a filled Box': (theme) => wordsAsTyped(theme, theme.palette.primary.main),
    'a toned Box': (theme) => wordsAsTyped(wordsAsTyped(theme, theme.palette.danger.main), theme.palette.action.selected),
  };

  it.each(Object.keys(grounds).flatMap((ground) => (['light', 'dark'] as const).map((mode) => [ground, mode] as const)))('is what `inkFor` alone answers on %s, %s', async (ground, mode) => {
    const theme = (grounds[ground] as (theme: UiTheme) => UiTheme)(createUiTheme({ mode, palette: { primary: '#d8337b' } }));
    expect(inksOn(await textInk(true), theme)).toEqual(inksOn(await textInk(false), theme));
  });

  it('is another on a gradient Card, so the comparison above can tell', async () => {
    const page = createUiTheme();
    const run = cardRun(page);
    const theme = wordsAsTyped(page, run.shows, { ink: run.ink });
    expect(inksOn(await textInk(true), theme)).not.toEqual(inksOn(await textInk(false), theme));
  });
});
