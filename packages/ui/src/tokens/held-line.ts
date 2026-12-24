import { resolveContrast } from './contrast.core';
import { edgeOnSurfaces } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import type { SurfaceKeys } from './page-around';
import { onGrounds, type SolidTheme, themeEnds } from './palette-role';

type Around = SolidTheme & SurfaceKeys & { pageTheme?: SolidTheme };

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
