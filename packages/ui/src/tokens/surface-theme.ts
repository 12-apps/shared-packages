import { resolveContrast } from './contrast.core';
import { declaredPair } from './declared-role';
import { holdContrast, inkOn, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { inkOver } from './ink-over';
import { handedDown } from './page-around';
import { isRole, type SolidShades, type SolidTheme, themeEnds } from './palette-role';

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
interface Stops {
  grounds: readonly string[];
  typedOn: readonly string[];
}

type Page = SolidTheme & { heldOn?: readonly string[] };

/** Whether `ink` reads under `text` on a ground, and worse than it did on the same ground as typed. */
const loses = (ink: string, { grounds, typedOn }: Stops, text: number): boolean =>
  grounds.some((ground, i) => {
    const now = worstRatio(ink, [ground], text);
    return now < text && now < worstRatio(ink, [typedOn[i] ?? ground], text);
  });

const handedRole = (page: Page, role: SolidShades, stops: Stops): SolidShades => {
  const declared = declaredPair(role);
  const typed = { ...role, ...(role.declared ? declared : {}) };
  const { text } = resolveContrast(page.contrast);
  const lost = (shade: string | undefined): boolean => shade !== undefined && loses(shade, stops, text);
  const ends = { ...ABSOLUTE_INK, ...themeEnds(page) };
  const held = (shade: string): string => holdContrast(inkOn(shade, page.palette.background.paper), stops.grounds, text, ends);
  const light = role.light !== undefined && lost(role.light) ? { light: held(role.light) } : {};
  // `main` and `dark` are one solid and its hover, under one ink: they move together.
  if (!lost(typed.main) && !lost(role.dark)) return { ...typed, ...light };
  const main = held(typed.main);
  return { ...typed, main, dark: main, hover: main, ...light, contrastText: inkOver([main], declared.contrastText, text), declared };
};

const known = new WeakMap<object, Map<string, object>>();

/** The palette of `page` as the surface hands it down; one object for each palette and stops. */
const handedPalette = <T extends Page>(page: T, stops: Stops): T['palette'] => {
  const kept = known.get(page.palette) ?? new Map<string, object>();
  known.set(page.palette, kept);
  const key = JSON.stringify([stops, page.contrast]);
  const handed = (kept.get(key) ?? handedDown(
    Object.fromEntries(Object.entries(page.palette).map(([name, value]) => [name, isRole(value) ? handedRole(page, value, stops) : value])),
    page.palette,
  )) as T['palette'];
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
