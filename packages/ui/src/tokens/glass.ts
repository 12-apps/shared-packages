import type { FillTheme } from './brand-fill';
import { behind, inkThrough } from './brand-ramp';
import { ABSOLUTE_INK } from './absolute-ink.core';
import { blend, isReadable, shareOf } from './color';
import { resolveContrast } from './contrast.core';
import { type Absolutes, paintedOver, stepUntilHeld, worstRatio } from './hold-contrast';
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
export const glassOf = ({ color, share, layers = 1 }: Glass): string => shareOf(color, layers === 1 ? share : 1 - (1 - share) ** layers);

/** The pane as a layer an ink is held on. One of a colour no ratio can be read from is that colour, which a reader of layers leaves out. */
export const glassLayer = (pane: Glass): string => (isReadable(pane.color) ? glassOf(pane) : pane.color);

/** `ink` on the pane where it reads over what shows through it, else the absolute that does. */
export const inkOnGlass = (theme: FillTheme & SurfaceKeys, ink: string, glass: Glass, absolutes: Absolutes): string =>
  inkThrough(theme, ink, absolutes, glassOf(glass));

/** What `typed` reads at on a `fill` it is drawn with at `share`: both let what is behind them through, so they are read as they show over it. */
export const fadedRatio = (under: readonly string[], typed: string, { color: fill, share }: Glass, min: number): number => {
  const [solid = typed] = paintedOver([typed], [fill]);
  return Math.min(...under.map((ground) => worstRatio(blend(ground, solid, share), [blend(ground, fill, share)], min)));
};

/** `mark` on `fill` where the two are drawn at `share` together, or its nearest shade that makes the theme's `nonText` as they show. */
export const markFadedWith = (theme: FillTheme & SurfaceKeys, mark: string, glass: Glass): string => {
  const { nonText } = resolveContrast(theme.contrast);
  const reads = (shade: string): number => fadedRatio(behind(theme), shade, glass, nonText);
  return !isReadable(mark) || !isReadable(glass.color) || reads(mark) >= nonText ? mark : stepUntilHeld(mark, reads, nonText, ABSOLUTE_INK);
};

/** `ink` on `fill` where the two are drawn at `share` together, or the absolute that reads better there. */
export const inkFadedWith = (theme: FillTheme & SurfaceKeys, ink: string, glass: Glass, absolutes: Absolutes): string => {
  const { brand } = resolveContrast(theme.contrast);
  const under = behind(theme);
  const shows = (typed: string): number => fadedRatio(under, typed, glass, brand);
  if (shows(ink) >= brand) return ink;
  return shows(absolutes.white) > shows(absolutes.black) ? absolutes.white : absolutes.black;
};
