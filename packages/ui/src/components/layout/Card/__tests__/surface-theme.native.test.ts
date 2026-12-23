/** What a gradient Card hands down, native and through the web's bridge (FUT-8028). */
import { describe, expect, it } from 'vitest';

import { createTheme } from '@mui/material/styles/index.js';
import { muiThemeOptionsFrom, uiThemeFromMui } from '../../../../provider/mui-bridge';
import { themeOnGrounds } from '../../../../provider/PageTheme.native';
import { themeOnGrounds as webOnGrounds } from '../../../../provider/PageTheme';
import { pageAround } from '../../../../tokens/page-around';
import { onGrounds, solidRole } from '../../../../tokens/palette-role';
import { createUiTheme, type UiThemeOptions } from '../../../../tokens/theme';

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
  'a see-through brand': { palette: { primary: 'rgba(21, 101, 192, 0.4)' } },
  'a pale brand': { palette: { primary: '#A7F3D0', secondary: '#FDE68A' } },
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

  it("a host's own theme spread over the Card's has no grounds and is its own page", () => {
    const outer = webOnGrounds(createTheme(muiThemeOptionsFrom(createUiTheme())), STOPS);
    const own = { ...outer, ...createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark' }))) };
    expect(pageAround(own)).toBeUndefined();
    expect(onGrounds(own)).toBe(own);
    expect(uiThemeFromMui(own).grounds).toBeUndefined();
  });
});
