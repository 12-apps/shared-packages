import type { FillTheme } from './brand-fill';
import { behind, inkThrough } from './brand-ramp';
import { alpha, blend } from './color';
import { resolveContrast } from './contrast.core';
import { type Absolutes, paintedOver, worstRatio } from './hold-contrast';
import type { SurfaceKeys } from './page-around';

/** A pane of glass: `color` at the `share` of it that is painted, laid `layers` times over the same place. */
export interface Glass {
  color: string;
  share: number;
  layers?: number;
}

/** A pane of `color` at `share`. */
export const paneOf = (color: string, share: number): Glass => ({ color, share });

/** The pane as one see-through colour. */
export const glassOf = ({ color, share, layers = 1 }: Glass): string => alpha(color, layers === 1 ? share : 1 - (1 - share) ** layers);

/** `ink` on the pane where it reads over what shows through it, else the absolute that does. */
export const inkOnGlass = (theme: FillTheme & SurfaceKeys, ink: string, glass: Glass, absolutes: Absolutes): string =>
  inkThrough(theme, ink, absolutes, glassOf(glass));

/** `ink` on `fill` where the two are drawn at `share` together: both let what is behind them through, so they are read as they show over it. */
export const inkFadedWith = (theme: FillTheme & SurfaceKeys, ink: string, { color: fill, share }: Glass, absolutes: Absolutes): string => {
  const { brand } = resolveContrast(theme.contrast);
  const under = behind(theme);
  const shows = (typed: string): number => {
    const [solid = typed] = paintedOver([typed], [fill]);
    return Math.min(...under.map((ground) => worstRatio(blend(ground, solid, share), [blend(ground, fill, share)], brand)));
  };
  if (shows(ink) >= brand) return ink;
  return shows(absolutes.white) > shows(absolutes.black) ? absolutes.white : absolutes.black;
};
