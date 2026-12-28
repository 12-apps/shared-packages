import { type Absolutes, absoluteOver, keptOn, type MovedGrounds, worstRatio } from './hold-contrast';
import { surfaceAround, type SurfaceKeys, type Surfaced } from './page-around';

/** One shade of a role: as the theme states it, and as it was calculated for the page. */
export interface RoleShade {
  typed: string;
  shade: string;
}

/**
 * THE SHADE OF A ROLE THAT READS ON WHAT A FILLED SURFACE PAINTS (FUT-8028).
 *
 * A role is calculated for the page and its paper. On the surface's own fill the calculated shade may read worse
 * than the one typed: there the typed one is drawn again, moved only where the grounds themselves left it worse.
 */
export const shadeOn = ({ typed, shade }: RoleShade, moved: MovedGrounds, min: number, ends: Absolutes): string => {
  const reads = moved.grounds.every((ground, i) => worstRatio(shade, [ground], min) >= Math.min(min, worstRatio(typed, [moved.typedOn[i] ?? ground], min)));
  return reads ? shade : keptOn(typed, absoluteOver(moved.grounds, ends), moved, min);
};

/** What a filled Box paints under its parts. None on the page, and none on stops that moved (a gradient Card's). */
export const boxAround = (around: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }): MovedGrounds | undefined => {
  const surface = surfaceAround(around);
  return surface?.grounds.every((ground, i) => ground === surface.typedOn[i]) ? surface : undefined;
};

/**
 * {@link shadeOn} for the edge of a part that lays a paper of its own inside a filled Box. An edge that frames that
 * `paper` is seen from both sides: where the page's shade reads on it, no other is taken that does not.
 * On stops that moved (a gradient Card's) the page's shade stays.
 */
export const edgeShade = (around: Surfaced & SurfaceKeys & { pageTheme?: Surfaced }, role: RoleShade, paper: string, min: number, ends: Absolutes): string => {
  const box = boxAround(around);
  if (!box) return role.shade;
  const held = shadeOn(role, box, min, ends);
  const frames = (shade: string): boolean => worstRatio(shade, [paper], min) >= min;
  return frames(held) || !frames(role.shade) ? held : role.shade;
};
