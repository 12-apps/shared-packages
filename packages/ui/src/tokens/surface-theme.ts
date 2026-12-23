import { resolveContrast } from './contrast.core';
import { declaredPair } from './declared-role';
import { absoluteAway, type Absolutes, holdContrast, inkOn, keptOn, losesOn, type MovedGrounds, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { inkOver } from './ink-over';
import { handedDown } from './page-around';
import { hoverUnder, isRole, type SolidShades, type SolidTheme, themeEnds } from './palette-role';

/**
 * WHAT A FILLED SURFACE (a gradient Card) HANDS DOWN (FUT-8028).
 *
 * Its palette gives each brand role as the host typed it. The page's roles are calculated for the
 * page and its paper: on the brand's own stops the calculated shade only comes nearer to what is
 * behind it, and nothing there but the parts that calculate on `grounds` would make up for it.
 *
 * A stop moves where the theme's contrast asks it to, and may come nearer to a role as typed. A role
 * that would lose by that is handed down calculated on the stops instead, whatever draws with it.
 */
type Page = SolidTheme & {
  heldOn?: readonly string[];
  palette: SolidTheme['palette'] & {
    text?: { primary: string };
    action?: { hover: string; selected: string; focus: string };
    grey?: object;
  };
};

/** The stops, and each under the page's washes: a mark stands on a row's hover or a track too. */
const withWashes = (page: Page, { grounds, typedOn }: MovedGrounds): MovedGrounds => {
  const { hover, selected, focus } = page.palette.action ?? {};
  const under = (on: readonly string[]): string[] => [...on, ...[hover, selected, focus].flatMap((wash) => (wash ? on.map((ground) => inkOn(wash, ground)) : []))];
  return { grounds: under(grounds), typedOn: under(typedOn) };
};

interface Handing {
  stops: MovedGrounds;
  /** The stops with the page's washes over them, where a shade is judged. */
  seen: MovedGrounds;
  text: number;
  ends: Absolutes;
}

/** Whether `shade` reads at `text`, or as well as each of `was` did on the same ground as typed, on every ground. */
const keepsAll = (was: readonly string[], shade: string, { grounds, typedOn }: MovedGrounds, text: number): boolean =>
  grounds.every((ground, i) => worstRatio(shade, [ground], text) >= Math.min(text, Math.max(...was.map((each) => worstRatio(each, [typedOn[i] ?? ground], text)))));

/** `hover` was found for the page's ink: under the ink as typed it is found again, unless it already reads. */
const handedHover = ({ hover, dark, main }: SolidShades, ink: string, shown: (shade: string) => string, { text, ends }: Handing): { hover?: string } =>
  hover === undefined ? {} : { hover: hoverUnder(ink, [hover, dark ?? main].map(shown), text, ends) };

const handedRole = (page: Page, role: SolidShades, handing: Handing): SolidShades => {
  const { stops, seen, text, ends } = handing;
  const declared = declaredPair(role);
  const typed = { ...role, ...(role.declared ? declared : {}) };
  const shown = (shade: string): string => inkOn(shade, page.palette.background.paper);
  // `light` is a paper as well (`bgcolor: 'info.light'` under the page's text), so it only ever moves away from that text,
  // and stops at white or black where a stop moved nearer to those than the shade once read.
  const away = absoluteAway(inkOn(page.palette.text?.primary ?? ends.black, page.palette.background.paper), ends);
  const light = role.light !== undefined && losesOn(role.light, seen, text) ? { light: keptOn(shown(role.light), away, seen, text) } : {};
  // `main` and `dark` are one solid and its hover, under one ink: they move together.
  const was = [typed.main, role.dark ?? typed.main];
  if (!was.some((shade) => losesOn(shade, seen, text))) return { ...typed, ...light, ...handedHover({ ...typed, hover: role.hover }, typed.contrastText, shown, handing) };
  const from = shown(typed.main);
  const held = holdContrast(from, stops.grounds, text, ends);
  // The bare stops come first; a shade that also loses nothing on their washes is taken where there is one.
  const main = [held, holdContrast(from, seen.grounds, text, ends), keptOn(from, ends.black, seen, text), keptOn(from, ends.white, seen, text), ends.black, ends.white]
    .find((shade) => keepsAll(was, shade, seen, text)) ?? held;
  return { ...typed, main, dark: main, hover: main, ...light, contrastText: inkOver([main], declared.contrastText, text), declared };
};

/** The grey ramp with its middle step, the one drawn as a mark (a neutral dot, bar or part), kept on the stops. */
const handedGrey = (grey: Record<string, string>, { seen, stops, text, ends }: Handing): Record<string, string> => {
  const middle = grey[500];
  if (middle === undefined) return grey;
  const against = worstRatio(ends.white, stops.grounds, text) > worstRatio(ends.black, stops.grounds, text) ? ends.white : ends.black;
  return { ...grey, 500: keptOn(middle, against, seen, text) };
};

const paletteOn = (page: Page, stops: MovedGrounds): object => {
  const { text } = resolveContrast(page.contrast);
  const handing: Handing = { stops, seen: withWashes(page, stops), text, ends: { ...ABSOLUTE_INK, ...themeEnds(page) } };
  const roles = Object.entries(page.palette).map(([name, value]) => [name, isRole(value) ? handedRole(page, value, handing) : value]);
  const { grey } = page.palette;
  return { ...Object.fromEntries(roles), ...(grey ? { grey: handedGrey(grey as Record<string, string>, handing) } : {}) };
};

const known = new WeakMap<object, Map<string, object>>();

/** The palette of `page` as the surface hands it down; one object for each palette and stops. */
const handedPalette = <T extends Page>(page: T, stops: MovedGrounds): T['palette'] => {
  const kept = known.get(page.palette) ?? new Map<string, object>();
  known.set(page.palette, kept);
  const key = JSON.stringify([stops, page.contrast]);
  const handed = (kept.get(key) ?? handedDown(paletteOn(page, stops), page.palette)) as T['palette'];
  kept.set(key, handed);
  return handed;
};

/** `page` with `grounds` behind what is drawn, as data: only `./palette-role`'s `onGrounds` calculates on them. Any other part reads the palette handed down. */
export const surfaceTheme = <T extends Page>(page: T, grounds: readonly string[], typedOn: readonly string[] = grounds) => ({
  ...page,
  palette: handedPalette(page, { grounds, typedOn }),
  grounds,
  typedOn,
  pageTheme: page,
});
