/** What a gradient Card hands down, native and through the web's bridge (FUT-8028). */
import { describe, expect, it } from 'vitest';

import { createTheme } from '@mui/material/styles/index.js';
import { muiThemeOptionsFrom, uiThemeFromMui } from '../../../../provider/mui-bridge';
import { themeOnGrounds } from '../../../../provider/PageTheme.native';
import { themeOnGrounds as webOnGrounds } from '../../../../provider/PageTheme';
import { declaredPair } from '../../../../tokens/declared-role';
import { worstRatio } from '../../../../tokens/hold-contrast';
import { pageAround } from '../../../../tokens/page-around';
import { onGrounds, solidRole } from '../../../../tokens/palette-role';
import { createUiTheme, type UiPaletteColor, type UiThemeOptions } from '../../../../tokens/theme';
import { cardGradient } from '../Card.gradient';

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
  'a see-through brand': { palette: { primary: 'rgba(21, 101, 192, 0.4)' } },
  'a pale brand': { palette: { primary: '#A7F3D0', secondary: '#FDE68A' } },
  'a pale brand at 7': { contrast: { text: 7 }, palette: { primary: '#A7F3D0' } },
  'a navy brand, dark': { mode: 'dark', palette: { primary: '#1E3A8A' } },
  'a brand with a hover of its own': { palette: { primary: { main: '#A7F3D0', hover: '#34D399' } } },
};
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const STOPS = ['#6366F1', '#8B5CF6'];

describe('the theme of a gradient Card (FUT-8028)', () => {
  it.each(Object.entries(THEMES))('%s: a part that calculates there starts from the page, not from what is handed down', (_name, options) => {
    const page = createUiTheme(options);
    // `onGrounds` of a theme that states grounds and hands nothing down: the page's own palette on the stops.
    const alone = onGrounds({ ...page, grounds: STOPS, typedOn: STOPS });
    expect(onGrounds(themeOnGrounds(page, STOPS)).palette).toEqual(alone.palette);
    const web = createTheme(muiThemeOptionsFrom(page));
    const { text, action, primary, error } = onGrounds(webOnGrounds(web, STOPS)).palette;
    const { palette: was } = onGrounds({ ...web, grounds: STOPS, typedOn: STOPS });
    expect({ text, action, primary, error }).toEqual({ text: was.text, action: was.action, primary: was.primary, error: was.error });
  });

  it.each(Object.entries(THEMES))('%s: a role as typed is calculated for the page as the page has it', (_name, options) => {
    const page = createUiTheme(options);
    const inside = themeOnGrounds(page, STOPS);
    for (const key of ROLES) {
      const { main, contrastText, hover } = solidRole(inside, inside.palette[key]);
      const was = solidRole(page, page.palette[key]);
      expect({ main, contrastText, hover }, key).toEqual({ main: was.main, contrastText: was.contrastText, hover: was.hover });
    }
  });

  it.each(Object.entries(THEMES))('%s: a `UiTheme` read off the web one calculates to the same palette', (_name, options) => {
    const web = createTheme(muiThemeOptionsFrom(createUiTheme(options)));
    const page = uiThemeFromMui(web);
    const inside = uiThemeFromMui(webOnGrounds(web, STOPS));
    expect(pageAround(inside)?.palette).toEqual(page.palette);
    expect(onGrounds(inside).palette).toEqual(onGrounds(themeOnGrounds(page, STOPS)).palette);
  });

  it.each(Object.entries(THEMES))('%s: a bare mark in a role, and the text on a fill of it, read no worse than on the stops as typed', (_name, options) => {
    const page = createUiTheme(options);
    const { text } = page.contrast;
    for (const interactive of [false, true]) {
      const { grounds, typed } = cardGradient(page, [page.palette.primary, page.palette.secondary], interactive);
      const native = themeOnGrounds(page, grounds, typed).palette;
      const web = webOnGrounds(createTheme(muiThemeOptionsFrom(page)), grounds, typed).palette;
      const role = ({ main, light, dark, contrastText }: UiPaletteColor) => ({ main, light, dark, contrastText });
      expect(role(web.error)).toEqual(role(native.danger));
      expect(role(web.warning)).toEqual(role(native.warning));
      for (const key of ROLES) {
        const [was, now] = [{ ...page.palette[key], ...declaredPair(page.palette[key]) }, native[key]];
        for (const shade of ['main', 'light', 'dark'] as const) for (const [i, ground] of grounds.entries()) {
          const before = Math.min(text, worstRatio(was[shade], [typed[i] ?? ground], text));
          expect(worstRatio(now[shade], [ground], text), `${key}.${shade} ${now[shade]} on ${ground}`).toBeGreaterThanOrEqual(before - 0.02);
        }
        for (const fill of ['main', 'dark'] as const) {
          const before = Math.min(text, worstRatio(was.contrastText, [was[fill]], text));
          expect(worstRatio(now.contrastText, [now[fill]], text), `text on ${key}.${fill}`).toBeGreaterThanOrEqual(before - 0.02);
        }
      }
    }
  });

  it('a stop that moved takes the marks it would sink with it, and one as typed leaves them as typed', () => {
    const handed = (text: number) => {
      const page = createUiTheme({ contrast: { text } });
      const { grounds, typed } = cardGradient(page, [page.palette.primary, page.palette.secondary], false);
      return { page, warning: themeOnGrounds(page, grounds, typed).palette.warning };
    };
    const [moved, still] = [handed(7), handed(4.5)];
    expect(moved.warning.main).not.toBe(declaredPair(moved.page.palette.warning).main);
    expect(still.warning.main).toBe(declaredPair(still.page.palette.warning).main);
  });

  it("a host's own theme spread over the Card's has no grounds and is its own page", () => {
    const outer = webOnGrounds(createTheme(muiThemeOptionsFrom(createUiTheme())), STOPS);
    const own = { ...outer, ...createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark' }))) };
    expect(pageAround(own)).toBeUndefined();
    expect(onGrounds(own)).toBe(own);
    expect(uiThemeFromMui(own).grounds).toBeUndefined();
  });
});
