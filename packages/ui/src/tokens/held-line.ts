import { alpha } from './color';
import { resolveContrast } from './contrast.core';
import { edgeOnSurfaces, keptOn, rgbaValues, STEP, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import type { SurfaceKeys } from './page-around';
import { onGrounds, type SolidTheme, themeEnds } from './palette-role';

export type Around = SolidTheme & SurfaceKeys & { pageTheme?: SolidTheme };

/**
 * An unaccented hairline that a part draws from the grey ramp, straight on what is around it: `line` on the page, and
 * held at the theme's `nonText` on the stops of a gradient Card, which are not the page the grey was chosen for (FUT-8028).
 */
export const heldLine = (theme: Around, line: string): string => heldEdge(theme, line) ?? line;

/** {@link heldLine} and nothing on the page: for a part that leaves the line to MUI there, or that has none. */
export const heldEdge = (theme: Around, line: string): string | undefined => {
  const { heldOn } = onGrounds(theme);
  return heldOn && edgeOnSurfaces(line, heldOn, { ...ABSOLUTE_INK, ...themeEnds(theme) }, resolveContrast(theme.contrast).nonText);
};

/** {@link heldEdge} for the hairline MUI gives an outlined Chip. */
export const chipEdge = (theme: Around & { palette: { mode: string; grey: Record<400 | 700, string> } }): string | undefined =>
  heldEdge(theme, theme.palette.grey[theme.palette.mode === 'dark' ? 700 : 400]);

/**
 * {@link heldEdge} for a grey that says less than a role does (a step still ahead, a disabled slider): it reads as the
 * theme typed it or at `nonText`, whichever is less, so it never ends stronger than an enabled part. It takes the nearer
 * of the two ends that get there: a light grey that carries a dark number stays light.
 */
export const keptEdge = (theme: Around, line: string): string | undefined => {
  const { heldOn: grounds, typedOn = grounds } = onGrounds(theme);
  if (!grounds || !typedOn) return undefined;
  const { white, black } = { ...ABSOLUTE_INK, ...themeEnds(theme) };
  const { nonText } = resolveContrast(theme.contrast);
  const [light, dark] = [keptOn(line, white, { grounds, typedOn }, nonText), keptOn(line, black, { grounds, typedOn }, nonText)];
  const [lightGets, darkGets] = [light, dark].map((step) =>
    grounds.every((ground, i) => worstRatio(step, [ground], nonText) >= Math.min(nonText, worstRatio(line, [typedOn[i] ?? ground], nonText))),
  );
  if (lightGets !== darkGets) return lightGets ? light : dark;
  return worstRatio(light, [line], 1) <= worstRatio(dark, [line], 1) ? light : dark;
};

/** {@link keptEdge} for the grey MUI gives a disabled Slider. */
export const offEdge = (theme: Around & { palette: { grey: Record<400, string> } }): string | undefined => keptEdge(theme, theme.palette.grey[400]);

/** {@link keptEdge}, and `line` itself on the page. */
export const keptLine = (theme: Around, line: string): string => keptEdge(theme, line) ?? line;

/** `color` drawn at `opacity`, its own transparency kept. */
const faded = (color: string, opacity: number): string => alpha(color, (rgbaValues(color)[3] ?? 1) * opacity);

/**
 * The opacity a part lays over its line or its edge: as asked on the page, and on the stops of a gradient Card the first
 * step up from it at which `drawn` reads as `typed` did there, or at `nonText`. An opacity thins a held colour again.
 */
export const heldOpacity = (theme: Around, { drawn, typed = drawn }: { drawn: string; typed?: string }, opacity: number): number => {
  const { heldOn: grounds, typedOn = grounds } = onGrounds(theme);
  if (!grounds || !typedOn) return opacity;
  const { nonText } = resolveContrast(theme.contrast);
  const asked = grounds.map((ground, i) => Math.min(nonText, worstRatio(faded(typed, opacity), [typedOn[i] ?? ground], nonText)));
  const reads = (at: number): boolean => grounds.every((ground, i) => worstRatio(faded(drawn, at), [ground], nonText) >= (asked[i] ?? nonText));
  let held = opacity;
  while (held < 1 && !reads(held)) held = Math.min(1, held + STEP);
  return held;
};

/** Whether `theme` is one a gradient Card handed down, where {@link keptLine} may move a grey. */
export const onCardStops = (theme: Around): boolean => Boolean(onGrounds(theme).heldOn);
