import { resolveContrast } from './contrast.core';
import { calculatedRole, declaredPair, hoverOf, tintStep } from './declared-role';
import { absoluteAway, absoluteOver, type Absolutes, holdContrast, inkOn, keptOn, losesOn, type MovedGrounds, pageGrounds, rgbaValues, washAway, worstRatio } from './hold-contrast';
import { alpha, inFormOf } from './color';
import { handedMark } from './faint-mark';
import { ABSOLUTE_INK } from './ink.core';
import { inkOver } from './ink-over';
import { handedDown, pageAround, surfaceAround, type SurfaceKeys } from './page-around';
import { disabledOn, hoverUnder, isRole, type SolidShades, type SolidTheme, themeEnds } from './palette-role';

type Inks = { primary: string; secondary: string; disabled?: string };

/**
 * WHAT A PART THAT PAINTS ITS OWN GROUND (a gradient Card, a filled Box) HANDS DOWN (FUT-8028).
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
    text?: Inks;
    divider?: string;
    action?: { active?: string; hover: string; selected: string; focus: string; disabled?: string; disabledBackground?: string };
    grey?: object;
  };
};

/** The stops, and each under the page's washes: a mark stands on a row's hover or a track too. */
const withWashes = (page: Page, { grounds, typedOn }: MovedGrounds): MovedGrounds => {
  const { hover, selected, focus } = page.palette.action ?? {};
  const under = (on: readonly string[]): string[] => [...on, ...[hover, selected, focus].flatMap((wash) => (wash ? on.map((ground) => inkOn(wash, ground)) : []))];
  return { grounds: under(grounds), typedOn: under(typedOn) };
};

const WASHES = ['hover', 'selected', 'focus', 'disabledBackground'] as const;

/** What the page draws see-through, its divider and the washes of its controls, as it shows on the stops. */
const handedMarks = ({ palette: { action, divider } }: Page, mark: (typed: string) => string): { action?: NonNullable<Page['palette']['action']>; divider?: string } => ({
  ...(divider ? { divider: mark(divider) } : {}),
  ...(action ? { action: { ...action, ...Object.fromEntries(WASHES.flatMap((key) => (action[key] ? [[key, mark(action[key])]] : []))) } } : {}),
});

interface Handing {
  stops: MovedGrounds;
  /** The stops with the page's washes over them, where a shade is judged. */
  seen: MovedGrounds;
  text: number;
  ends: Absolutes;
  /** Whether a role starts from the page's own calculated one, and is typed again only where that one reads worse. */
  fromPage: boolean;
}

/** Whether `shade` reads at `text`, or as well as each of `was` did on the same ground as typed, on every ground. */
const keepsAll = (was: readonly string[], shade: string, { grounds, typedOn }: MovedGrounds, text: number): boolean =>
  grounds.every((ground, i) => worstRatio(shade, [ground], text) >= Math.min(text, Math.max(...was.map((each) => worstRatio(each, [typedOn[i] ?? ground], text)))));

/** `hover` was found for the page's ink: under the ink as typed it is found again, unless it already reads. */
const handedHover = ({ hover, dark, main }: SolidShades, ink: string, shown: (shade: string) => string, { text, ends }: Handing): { hover?: string } =>
  hover === undefined ? {} : { hover: hoverUnder(ink, [hover, dark ?? main].map(shown), text, ends) };

/**
 * The page's calculated role, where each of its shades reads at `text` on the painted ground or as well as the
 * same shade as typed did. `light` is judged alone; `main` and `dark` are one solid, and stay or go together.
 */
const pagesRole = (role: SolidShades, { seen, text }: Handing): { solid: boolean; role: SolidShades } => {
  const { main, light, dark } = role;
  const reads = (was: string, shade: string): boolean => keepsAll([was], shade, seen, text);
  const typedLight = light === undefined ? undefined : tintStep({ light, declared: role.declared }, 'light');
  return {
    solid: reads(declaredPair(role).main, main) && (dark === undefined || reads(tintStep({ dark, declared: role.declared }, 'dark'), dark)),
    role: light === undefined || typedLight === undefined || reads(typedLight, light) ? role : { ...role, light: typedLight },
  };
};

/**
 * `light` is a paper as well (`bgcolor: 'info.light'` under the page's text), so it only ever moves away from that text,
 * and stops at white or black where a stop moved nearer to those than the shade once read.
 */
const handedLight = (page: Page, { light }: SolidShades, shown: (shade: string) => string, { seen, text, ends }: Handing): { light?: string } => {
  if (light === undefined || !losesOn(light, seen, text)) return {};
  const away = absoluteAway(inkOn(page.palette.text?.primary ?? ends.black, page.palette.background.paper), ends);
  return { light: inFormOf(light, keptOn(shown(light), away, seen, text)) };
};

const handedRole = (page: Page, given: SolidShades, handing: Handing): SolidShades => {
  const { stops, seen, text, ends, fromPage } = handing;
  const { solid, role } = fromPage ? pagesRole(given, handing) : { solid: false, role: given };
  const declared = declaredPair(role);
  const typed = { ...role, ...declared, hover: hoverOf(role) };
  const shown = (shade: string): string => inkOn(shade, page.palette.background.paper);
  const light = handedLight(page, role, shown, handing);
  if (solid) return light.light === undefined ? role : { ...role, ...light };
  // `main` and `dark` are one solid and its hover, under one ink: they move together.
  const was = [typed.main, role.dark ?? typed.main];
  if (!was.some((shade) => losesOn(shade, seen, text))) return calculatedRole(role, { ...declared, ...light, ...handedHover(typed, declared.contrastText, shown, handing) });
  const from = shown(typed.main);
  const held = holdContrast(from, stops.grounds, text, ends);
  // The bare stops come first; a shade that also loses nothing on their washes is taken where there is one.
  const main = [held, holdContrast(from, seen.grounds, text, ends), keptOn(from, ends.black, seen, text), keptOn(from, ends.white, seen, text), ends.black, ends.white]
    .find((shade) => keepsAll(was, shade, seen, text)) ?? held;
  return calculatedRole(role, { main, dark: main, hover: main, ...light, contrastText: inkOver([main], declared.contrastText, text) });
};

/** The grey ramp with its middle step, the one drawn as a mark (a neutral dot, bar or part), kept on the stops. */
const handedGrey = (grey: Record<string, string>, { seen, stops, text, ends }: Handing): Record<string, string> => {
  const middle = grey[500];
  if (middle === undefined) return grey;
  return { ...grey, 500: inFormOf(middle, keptOn(middle, absoluteOver(stops.grounds, ends), seen, text)) };
};

/** Whether a stop is not where the host typed it. */
const moved = ({ grounds, typedOn }: MovedGrounds): boolean => grounds.some((ground, i) => ground !== typedOn[i]);

/** `disabled` of the text inks or of the actions (MUI's own disabled Button reads the second), as readable on the stops as it was on them as typed. */
const handedFaint = (page: Page, { disabled }: { disabled?: string }, { seen, ends }: Handing): { disabled?: string } =>
  disabled ? { disabled: disabledOn({ ...page, heldOn: seen.grounds, typedOn: seen.typedOn }, disabled, absoluteOver(seen.grounds, ends)) } : {};

/** An ink of the page held at the theme's number on every stop, and under the page's washes where a shade does both. */
const heldInk = (page: Page, ink: string, { stops, seen, text, ends }: Handing): string => {
  const from = inkOn(ink, page.palette.background.paper);
  const holds = (shade: string): boolean => worstRatio(shade, stops.grounds, text) >= text;
  const keeps = (shade: string): boolean => keepsAll([ink], shade, seen, text);
  if (keeps(ink) && holds(ink)) return ink;
  const bare = holdContrast(from, stops.grounds, text, ends);
  // The bare stops come first; a shade that also reads under their washes is taken where there is one.
  const shades = [holdContrast(from, seen.grounds, text, ends), bare, keptOn(from, absoluteOver(seen.grounds, ends), seen, text), ends.black, ends.white];
  return inFormOf(ink, shades.find((shade) => holds(shade) && keeps(shade)) ?? shades.find(keeps) ?? bare);
};

/**
 * The page's own inks, for what draws them straight from the palette. On a ground that only holds what it is given
 * they move where they would read worse than on the one typed. On stops that calculate (a gradient Card's) and that
 * moved they are held at the theme's number on every one, as the Card's own words are; stops as typed leave them typed.
 */
const handedInks = (page: Page, inks: Inks, handing: Handing, calculates: boolean): Inks => {
  const { stops, seen, text, ends } = handing;
  const kept = (ink: string): string => (losesOn(ink, seen, text) ? inFormOf(ink, keptOn(ink, absoluteOver(seen.grounds, ends), seen, text)) : ink);
  if (!calculates) return { ...inks, primary: kept(inks.primary), secondary: kept(inks.secondary), ...(moved(stops) ? handedFaint(page, inks, handing) : {}) };
  if (!moved(stops)) return inks;
  return { ...inks, primary: heldInk(page, inks.primary, handing), secondary: heldInk(page, inks.secondary, handing), ...handedFaint(page, inks, handing) };
};

/** The page's wash under `ink`: as it is where the ink reads on it, else laid away from that ink and as visible as the typed one was. */
const handedWash = (page: Page, wash: string, ink: string, { stops, text, ends }: Handing): string => {
  if (worstRatio(ink, stops.grounds.map((stop) => inkOn(wash, stop)), text) >= text) return wash;
  const { color, share } = washAway(ink, { color: alpha(wash, 1), share: rgbaValues(wash)[3] ?? 1 }, { ...page, heldOn: stops.grounds, typedOn: stops.typedOn }, ends);
  return alpha(color, share);
};

/** The page's actions on stops that moved: its icon ink is held as a word, since a raw toggle writes in it, and a wash leaves the body ink its number. */
const handedAction = (page: Page, action: NonNullable<Page['palette']['action']>, ink: string | undefined, handing: Handing): object => ({
  ...action,
  ...(ink ? Object.fromEntries((['hover', 'selected', 'focus'] as const).map((key) => [key, handedWash(page, action[key], ink, handing)])) : {}),
  ...(action.active ? { active: heldInk(page, action.active, handing) } : {}),
  ...handedFaint(page, page.palette.action ?? {}, handing),
});

const paletteOn = (page: Page, stops: MovedGrounds, calculates: boolean, fromPage: boolean): object => {
  const { text, nonText } = resolveContrast(page.contrast);
  const ends = { ...ABSOLUTE_INK, ...themeEnds(page) };
  const handing: Handing = { stops, seen: withWashes(page, stops), text, ends, fromPage };
  const roles = Object.entries(page.palette).map(([name, value]) => [name, isRole(value) ? handedRole(page, value, handing) : value]);
  const { grey, text: typedInks } = page.palette;
  const inks = typedInks && handedInks(page, typedInks, handing, calculates);
  const marks = handedMarks(page, (typed) => handedMark(typed, stops, { nonText, ends }));
  // On a fill that moved and only holds what it is given, a disabled ink is all that is calculated.
  const acted = calculates ? handedAction : (_: Page, given: NonNullable<Page['palette']['action']>) => ({ ...given, ...handedFaint(page, given, handing) });
  const action = marks.action && moved(stops) ? { action: acted(page, marks.action, inks?.primary, handing) } : {};
  return { ...Object.fromEntries(roles), ...marks, ...action, ...(grey ? { grey: handedGrey(grey as Record<string, string>, handing) } : {}), ...(inks ? { text: inks } : {}) };
};

const known = new WeakMap<object, Map<string, object>>();

/** The palette of `page` as the surface hands it down; one object for each palette and stops. */
const handedPalette = <T extends Page>(page: T, stops: MovedGrounds, calculates: boolean, fromPage: boolean): T['palette'] => {
  const kept = known.get(page.palette) ?? new Map<string, object>();
  known.set(page.palette, kept);
  const key = JSON.stringify([stops, page.contrast, calculates, fromPage]);
  const handed = (kept.get(key) ?? handedDown(paletteOn(page, stops, calculates, fromPage), page.palette)) as T['palette'];
  kept.set(key, handed);
  return handed;
};

/**
 * `page` with `grounds` behind what is drawn, as data. With `calculates` (a gradient Card) `./palette-role`'s
 * `onGrounds` calculates on them; any other part, and every part without it, reads the palette handed down.
 * `fromPage` ({@link groundTheme}): a role is the page's own calculated one, unless the typed one reads better there.
 */
export const surfaceTheme = <T extends Page>(page: T, grounds: readonly string[], typedOn: readonly string[] = grounds, calculates = true, fromPage = false) => ({
  ...page,
  palette: handedPalette(page, { grounds, typedOn }, calculates, fromPage),
  grounds: calculates ? grounds : undefined,
  typedOn: calculates ? typedOn : undefined,
  paintedOn: calculates ? undefined : { grounds, typedOn },
  fromPage,
  pageTheme: page,
});

/** The colours a part paints under what it holds, and the same ones as the host typed them, one for one. */
export interface Ground {
  fills: readonly string[];
  typed?: readonly string[];
}

/**
 * The theme inside a part that paints `ground` itself: each fill laid over what is behind the part, so a
 * see-through one is read as it shows. What is behind is the surface around it, else the page.
 */
export const groundTheme = <T extends Page & SurfaceKeys & { pageTheme?: T }>(theme: T, { fills, typed = fills }: Ground) => {
  const page = pageAround(theme);
  const own = pageGrounds(theme);
  const behind = surfaceAround(theme) ?? { grounds: own, typedOn: own };
  const laid = behind.grounds.flatMap((ground, g) => fills.map((fill, f) => [inkOn(fill, ground), inkOn(typed[f] ?? fill, behind.typedOn[g] ?? ground)] as const));
  const pairs = [...new Map(laid.map((pair) => [pair.join(), pair])).values()];
  return surfaceTheme(page ?? theme, pairs.map(([painted]) => painted), pairs.map(([, was]) => was), !!page && !!theme.grounds, true);
};

/** `theme` with the page as it shows under `wash`, or with none there. The palette stays the page's: `./page-around`'s `onSurface` reads it. */
export const washedTheme = <T extends Page & SurfaceKeys>(theme: T, wash?: string): T => {
  const under = theme.washedOn?.length ? theme.washedOn : pageGrounds(theme);
  return { ...theme, washedOn: wash === undefined ? [] : [...new Set(under.map((ground) => inkOn(wash, ground)))] };
};
