import { recomposeColor } from '../../../tokens/color';
import { DEFAULT_CONTRAST } from '../../../tokens/contrast.core';
import { exactRatio, type Rgb } from '../../../tokens/exact-luminance';
import { readsOnGrounds, rgbaValues } from '../../../tokens/hold-contrast';

// The walk moved to `tokens/` (FUT-8028); this path keeps every name it had.
export {
  edgeOnSurfaces,
  fillUnderInk,
  holdContrast,
  inkOn,
  inkOverWash,
  solidAtRest,
  stopsUnderInk,
} from '../../../tokens/hold-contrast';
export type { Absolutes } from '../../../tokens/hold-contrast';

/** The defaults of the theme's `contrast.text` and `contrast.nonText`; a component with a theme reads the theme. */
export const LABEL_MIN_CONTRAST = DEFAULT_CONTRAST.text;
export const BOUNDARY_MIN_CONTRAST = DEFAULT_CONTRAST.nonText;

/** The factor of a hovered gradient, where its label holds on it. */
const HOVER_LOOK = 1.1;

/** Nearest to the look first, alternating sides, so the first pass is the smallest change that holds. */
const BRIGHTNESS_LADDER = [HOVER_LOOK, 0.9, 1.15, 0.85, 1.2, 0.8, 1.25, 0.75, 1.3, 0.7, 1.4, 0.6];

/**
 * `color` as CSS `brightness(factor)` paints it: r, g and b multiplied, capped
 * at 255 and ROUNDED as the browser rounds them (`recomposeColor` truncates),
 * then laid over `ground` (painted r, g, b) when translucent.
 */
const litOver = (color: string, factor: number, ground: Rgb): number[] => {
  const values = rgbaValues(color);
  const lit = values.slice(0, 3).map((v) => Math.min(255, Math.round(v * factor)));
  const alpha = values[3] ?? 1;
  return alpha >= 1 ? lit : lit.map((v, i) => Math.round(v * alpha + (ground[i] ?? 0) * (1 - alpha)));
};

/**
 * The worst ratio `ink` makes over `fills` under `brightness(factor)`, as the
 * browser paints it: the filter multiplies the fill AND the label. A
 * translucent fill is laid over each of `grounds`, which the filter does not
 * reach; with no fill of its own the label is read on the grounds themselves.
 */
const worstUnderFilter = (ink: string, fills: readonly string[], grounds: readonly string[], factor: number): number => {
  const unlit = grounds.map((ground) => litOver(ground, 1, [0, 0, 0]));
  const surfaces = fills.length === 0 ? unlit : fills.flatMap((fill) => unlit.map((ground) => litOver(fill, factor, ground)));
  return Math.min(...surfaces.map((surface) => exactRatio(litOver(ink, factor, surface), surface)));
};

/**
 * The `filter: brightness()` of a hovered gradient button. 1.1 is the look; where
 * the label cannot hold AA over the brightened stops the filter moves along the
 * ladder (0.9, 1.15, 0.85, ...) and the first factor that passes is kept.
 *
 * The label is measured under the filter too (FUT-7096): `brightness(0.9)`
 * paints white as #e6e6e6, and measuring it unscaled let a hovered light
 * primary read 4.32:1. With a white label near AA every factor but 1 loses
 * contrast, so when no rung holds the filter is 1: the held stops hold there
 * by construction. A rung that sinks a stop into the `grounds` is skipped; where every rung
 * does (a stop darker than a dark page), the look stays. Only a pair that fails even at 1 gets the best rung seen.
 */
export function gradientHoverBrightness(
  ink: string,
  stops: readonly string[],
  min: number,
  grounds: readonly string[],
): number {
  let best = 1;
  let bestRatio = -1;
  const stands = (factor: number): boolean => stops.every((stop) => readsOnGrounds(recomposeColor({ type: 'rgb', values: litOver(stop, factor, [0, 0, 0]) }), stop, grounds));
  try {
    const standing = BRIGHTNESS_LADDER.filter(stands);
    for (const factor of [...(standing.length ? standing : [HOVER_LOOK]), 1]) {
      const ratio = worstUnderFilter(ink, stops, stops, factor);
      if (ratio >= min) return factor;
      if (ratio > bestRatio) {
        best = factor;
        bestRatio = ratio;
      }
    }
  } catch {
    return 1.1;
  }
  return best;
}

/** How far one rung of the glow's ladder lowers its factor. */
const GLOW_STEP = 0.01;

/**
 * THE GLOW'S `brightness()` KEEPS A HELD LABEL AT AA (FUT-7096).
 *
 * `glow` lays `filter: brightness()` over the whole button, at `look` (1.05 at
 * rest, 1.1 hovered). The filter multiplies the fill AND the label, so white
 * on a fill held just over AA lost it: #3a853d read 4.56:1, 4.18:1 under 1.05
 * and 3.88:1 under 1.1. The label is measured over each of `fills` as the
 * filter paints them; a translucent fill is laid over each of `grounds` (the
 * page and the paper, which the filter does not reach), and a button with no
 * fill of its own is read on the grounds themselves. Channels are rounded as
 * the browser rounds them and the ratio is unrounded, so the factor holds on
 * screen, not only in MUI's rounded arithmetic.
 *
 * The look is kept wherever it still holds `min` (the theme's `contrast.text`). Otherwise the factor steps
 * DOWN toward 1 ({@link GLOW_STEP} at a time) and the first that holds is
 * kept, so the glow brightens as much as the pair allows; 1 is the pair as
 * painted, so a held pair always finds one. A glow never darkens, which is why
 * this is not the gradient's two-sided {@link gradientHoverBrightness} ladder.
 * A pair that does not hold even at 1 gets the best factor seen; a colour it
 * cannot read (`var(--x)`) keeps the look.
 */
export function glowBrightness(
  look: number,
  ink: string,
  fills: readonly string[],
  grounds: readonly string[],
  min: number = LABEL_MIN_CONTRAST,
): number {
  let best = look;
  let bestRatio = -1;
  try {
    for (let step = 0; look - step * GLOW_STEP >= 1 - 1e-9; step += 1) {
      const factor = Math.round((look - step * GLOW_STEP) * 100) / 100;
      const ratio = worstUnderFilter(ink, fills, grounds, factor);
      if (ratio >= min) return factor;
      if (ratio > bestRatio) {
        best = factor;
        bestRatio = ratio;
      }
    }
  } catch {
    return look;
  }
  return best;
}
