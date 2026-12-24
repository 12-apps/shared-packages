import { resolveContrast } from './contrast.core';
import { edgeOnSurfaces, keptOn, worstRatio } from './hold-contrast';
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

/** Whether `theme` is one a gradient Card handed down, where {@link keptLine} may move a grey. */
export const onCardStops = (theme: Around): boolean => Boolean(onGrounds(theme).heldOn);
