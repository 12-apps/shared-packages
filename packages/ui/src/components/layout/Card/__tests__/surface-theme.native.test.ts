/** What a gradient Card hands down, native and through the web's bridge (FUT-8028). */
import { describe, expect, it } from 'vitest';

import { createTheme } from '@mui/material/styles/index.js';
import { muiThemeOptionsFrom, uiThemeFromMui } from '../../../../provider/mui-bridge';
import { themeOnGrounds } from '../../../../provider/PageTheme.native';
import { themeOnGrounds as webOnGrounds } from '../../../../provider/PageTheme';
import { declaredPair, tintOf, tintStep } from '../../../../tokens/declared-role';
import { fieldEdge, groundFieldEdge } from '../../../../tokens/field-edge';
import { controlEdge } from '../../../../tokens/field-edge.core';
import { inkOn, isTranslucent, worstRatio } from '../../../../tokens/hold-contrast';
import { neutralTones } from '../../../../tokens/neutral-tones';
import { pageAround } from '../../../../tokens/page-around';
import { onGrounds, solidRole, stepAsText } from '../../../../tokens/palette-role';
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
/** What 8 bits a channel can lose of a ratio. */
const ROUNDED = 0.02;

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

  it.each(Object.entries(THEMES))('%s: a role is painted as on the page, unless it would sink into the stops where the typed one does not', (_name, options) => {
    const page = createUiTheme(options);
    const inside = themeOnGrounds(page, STOPS);
    const { text, nonText } = page.contrast;
    const on = (fill: string, ground: string): number => worstRatio(fill, [ground], nonText);
    for (const key of ROLES) {
      const role = page.palette[key];
      const { main, contrastText, hover } = solidRole(inside, inside.palette[key]);
      const was = solidRole(page, role);
      // Each stop on its own: the fill at rest is asked the typed one, and a hover the better of the typed one and its `dark`.
      const [atRest, pointed] = [[tintOf(role)], [tintOf(role), tintStep(role, 'dark')]].map((typed) => STOPS.map((stop) => Math.min(nonText, Math.max(...typed.map((fill) => on(fill, stop)))) - ROUNDED)) as [number[], number[]];
      const holds = (fill: string, floors: number[]): boolean => STOPS.every((stop, i) => on(fill, stop) >= (floors[i] ?? 0));
      if (holds(was.main, atRest) && holds(was.hover, pointed)) {
        expect({ main, contrastText }, key).toEqual({ main: was.main, contrastText: was.contrastText });
        expect(worstRatio(hover, [page.palette.background.default, page.palette.background.paper], nonText), key).toBeGreaterThanOrEqual(nonText - 0.01);
      }
      // A see-through fill takes the colour of the stop behind it, so what it reads there is no floor for a solid one: it keeps the page's.
      if (isTranslucent(tintOf(role))) expect({ main, hover }, key).toEqual({ main: was.main, hover: was.hover });
      else {
        expect(holds(main, atRest), `${key} at rest: ${main}`).toBe(true);
        expect(holds(hover, pointed), `${key} hovered: ${hover}`).toBe(true);
      }
      // The hover handed down reads under the ink as typed, so it may lie a step further than the page's.
      for (const fill of [main, hover]) expect(worstRatio(contrastText, [fill], text), key).toBeGreaterThanOrEqual(text - 0.01);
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
          // A `light` is a paper under the page's text too: it goes no further than the end away from that text.
          const most = shade === 'light' ? worstRatio(page.mode === 'dark' ? '#000' : '#fff', [ground], text) : text;
          const before = Math.min(most, worstRatio(was[shade], [typed[i] ?? ground], text));
          expect(worstRatio(now[shade], [ground], text), `${key}.${shade} ${now[shade]} on ${ground}`).toBeGreaterThanOrEqual(before - 0.02);
        }
        for (const fill of ['main', 'dark'] as const) {
          const before = Math.min(text, worstRatio(was.contrastText, [was[fill]], text));
          expect(worstRatio(now.contrastText, [now[fill]], text), `text on ${key}.${fill}`).toBeGreaterThanOrEqual(before - 0.02);
        }
      }
    }
  });

  it.each(Object.entries(THEMES))("%s: the page's two inks, read straight from the palette, read on every stop of a Card whose stops moved", (_name, options) => {
    const page = createUiTheme(options);
    const { text } = page.contrast;
    const muiPage = createTheme(muiThemeOptionsFrom(page));
    for (const interactive of [false, true]) {
      const { grounds, typed } = cardGradient(page, [page.palette.primary, page.palette.secondary], interactive);
      const moved = grounds.some((ground, i) => ground !== typed[i]);
      for (const { palette } of [themeOnGrounds(page, grounds, typed), webOnGrounds(muiPage, grounds, typed)]) for (const key of ['primary', 'secondary'] as const) {
        const [was, now] = [page.palette.text[key], palette.text[key]];
        if (!moved) expect(now, key).toBe(was);
        // Where neither black nor white reads on all of them, the furthest there is.
        const furthest = Math.max(...['#000', '#fff'].map((end) => worstRatio(end, grounds, text)));
        for (const [i, ground] of grounds.entries()) {
          const least = moved ? Math.min(text, furthest) - 0.02 : 0;
          const before = Math.min(text, worstRatio(was, [typed[i] ?? ground], text)) - 0.02;
          expect(worstRatio(now, [ground], text), `text.${key} ${was} -> ${now} on ${ground}, typed ${typed[i]}`).toBeGreaterThanOrEqual(Math.max(least, before));
        }
      }
    }
  });

  it.each(Object.entries(THEMES))('%s: a paper in a light shade, a mark on a wash, a field edge, a grey mark and a text step lose nothing', (_name, options) => {
    const page = createUiTheme(options);
    const { text, nonText } = page.contrast;
    const muiPage = createTheme(muiThemeOptionsFrom(page));
    for (const interactive of [false, true]) {
      const { grounds, typed } = cardGradient(page, [page.palette.primary, page.palette.secondary], interactive);
      const native = themeOnGrounds(page, grounds, typed);
      const web = webOnGrounds(muiPage, grounds, typed);
      const held = onGrounds(native);
      const keeps = (name: string, now: string, was: string, min: number, on = grounds, onTyped = typed): void => {
        for (const [i, ground] of on.entries()) {
          const before = Math.min(min, worstRatio(was, [onTyped[i] ?? ground], min));
          expect(worstRatio(now, [ground], min), `${name} ${was} -> ${now} on ${ground}`).toBeGreaterThanOrEqual(before - 0.02);
        }
      };
      for (const key of ROLES) {
        const [was, now] = [{ ...page.palette[key], ...declaredPair(page.palette[key]) }, native.palette[key]];
        const paper = (shade: string): string[] => [inkOn(shade, page.palette.background.paper)];
        keeps(`text on ${key}.light`, page.palette.text.primary, page.palette.text.primary, text, paper(now.light), paper(was.light));
        for (const wash of ['hover', 'selected', 'focus'] as const) {
          const washed = (on: readonly string[]): string[] => on.map((ground) => inkOn(page.palette.action[wash], ground));
          const [on, onTyped] = [washed(grounds), washed(typed)];
          // Where neither black nor white reads there as the shade did, no colour does.
          const can = ['#000', '#fff'].some((end) => on.every((ground, i) => worstRatio(end, [ground], text) >= Math.min(text, worstRatio(was.main, [onTyped[i] ?? ground], text))));
          if (can) keeps(`${key} on ${wash}`, now.main, was.main, text, on, onTyped);
        }
        for (const step of ['light', 'dark'] as const) keeps(`Text ${key} ${step}`, stepAsText(held, held.palette[key][step]), page.palette[key][step], text);
      }
      keeps('grey', neutralTones(native).muted, neutralTones(page).muted, text);
      const paper = page.palette.background.paper;
      keeps('native field', controlEdge(native, nonText), controlEdge(page, nonText), nonText);
      keeps('web field', fieldEdge(web), fieldEdge(muiPage), nonText);
      keeps('web field on its surface', fieldEdge(web, paper), fieldEdge(muiPage, paper), nonText);
      keeps('web setting', groundFieldEdge(web), groundFieldEdge(muiPage), nonText);
      expect(worstRatio(controlEdge(native, nonText), [paper], nonText)).toBeGreaterThanOrEqual(nonText - 0.01);
    }
  });

  it.each(Object.entries(THEMES))('%s: the hover handed down reads under the ink handed down, and one that already does is kept', (_name, options) => {
    const page = createUiTheme(options);
    const { text } = page.contrast;
    for (const interactive of [false, true]) {
      const { grounds, typed } = cardGradient(page, [page.palette.primary, page.palette.secondary], interactive);
      const { palette } = themeOnGrounds(page, grounds, typed);
      for (const key of ROLES) {
        const { contrastText, hover } = palette[key];
        expect(worstRatio(contrastText, [hover as string], text), `${key} ${contrastText} on ${hover}`).toBeGreaterThanOrEqual(text - 0.01);
        const { hover: stated, declared } = page.palette[key];
        // A role that kept its ink kept its hover.
        if (!declared && contrastText === page.palette[key].contrastText && palette[key].main === page.palette[key].main) expect(hover, key).toBe(stated);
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
