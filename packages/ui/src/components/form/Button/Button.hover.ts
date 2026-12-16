import { blend, darken, decomposeColor, getContrastRatio, hslToRgb, lighten, recomposeColor } from '../../../tokens/color';
import { inkOver } from '../../../tokens/ink-over';
import type { InkChoices } from '../../../tokens/ink-over';

/** WCAG 2.1 AA for normal-size text: what a label needs from the fill under it. */
export const LABEL_MIN_CONTRAST = 4.5;
/** WCAG 2.1 1.4.11: what the boundary of a control needs from what it sits on. */
export const BOUNDARY_MIN_CONTRAST = 3;
const STEP = 0.04;
/** 25 steps of 4% reach the absolute (1.0); past that a step changes nothing. */
const MAX_STEPS = 25;

/** Nearest to the look (1.1) first, alternating sides, so the first pass is the smallest change that holds. */
const BRIGHTNESS_LADDER = [1.1, 0.9, 1.15, 0.85, 1.2, 0.8, 1.25, 0.75, 1.3, 0.7, 1.4, 0.6];

export interface Absolutes {
  white: string;
  black: string;
}

/** A colour's red, green, blue and (when given) alpha; an `hsl()` is converted, its alpha kept. */
const rgbaValues = (color: string): number[] => {
  const own = decomposeColor(color);
  if (!own.type.startsWith('hsl')) return own.values;
  return [...decomposeColor(hslToRgb(color)).values.slice(0, 3), ...own.values.slice(3)];
};

/**
 * `ink` as the eye sees it over `surface`. `getContrastRatio` reads only the rgb
 * of a colour, so a translucent ink (`rgba(0,0,0,.87)`) was measured as opaque
 * black. An opaque or unreadable colour is returned as it is.
 */
export const inkOn = (ink: string, surface: string): string => {
  try {
    const values = rgbaValues(ink);
    const alpha = values[3] ?? 1;
    if (alpha >= 1) return ink;
    return blend(surface, recomposeColor({ type: 'rgb', values: values.slice(0, 3) }), alpha);
  } catch {
    return ink;
  }
};

/** WCAG ratio of two colours, a translucent one composited over the other (the ink sits on the fill). */
const seenRatio = (a: string, b: string): number => getContrastRatio(inkOn(a, b), inkOn(b, a));

/** The lowest ratio `color` makes with any of `against`; an unparseable colour (`var(--x)`) counts as passing. */
const worstRatio = (color: string, against: readonly string[], min: number): number => {
  try {
    return Math.min(...against.map((other) => seenRatio(color, other)));
  } catch {
    return min;
  }
};

/**
 * THE HOVER OF A BUTTON KEEPS ITS PAIRS AT AA (FUT-6356).
 *
 * A hover state paints a colour that was chosen for another job: `palette.dark`
 * is a border and a gradient end, and a tinted wash moves the surface toward
 * the label. In a dark theme the label is dark and `dark` is the DARKER step,
 * so a label at 6.97:1 at rest fell to 3.83:1 hovered (every InlineConfirm
 * verb in night mode).
 *
 * `holdContrast` returns `color` when it already makes `min` with every colour
 * in `against`. Otherwise it steps `color` toward the absolute (white or black)
 * that separates it better from `against`, 4% at a time, and takes the FIRST
 * step that passes, so the visible shift is kept for as long as AA allows. The
 * loop is capped at {@link MAX_STEPS}. When no step passes (a mid-grey
 * `against`, where neither absolute clears `min`) it returns the step with the
 * best ratio it saw rather than throwing inside a style function or returning
 * the failing start.
 */
export function holdContrast(
  color: string,
  against: readonly string[],
  min: number,
  { white, black }: Absolutes,
): string {
  if (worstRatio(color, against, min) >= min) return color;
  const towardsLight = worstRatio(white, against, min) > worstRatio(black, against, min);
  let best = color;
  let bestRatio = worstRatio(color, against, min);
  for (let step = 1; step <= MAX_STEPS; step += 1) {
    const candidate = towardsLight ? lighten(color, step * STEP) : darken(color, step * STEP);
    const ratio = worstRatio(candidate, against, min);
    if (ratio >= min) return candidate;
    if (ratio > bestRatio) {
      best = candidate;
      bestRatio = ratio;
    }
  }
  return best;
}

/** The fill a hovered or pressed button paints under its label: `fill`, stepped until `ink` reads on it at AA. */
export const fillUnderInk = (fill: string, ink: string, absolutes: Absolutes): string =>
  holdContrast(fill, [ink], LABEL_MIN_CONTRAST, absolutes);

/**
 * A SOLID BUTTON'S LABEL MAKES AA AT REST, NOT ONLY HOVERED (FUT-4894).
 *
 * The rest state painted the palette's `contrastText` on its `main` as given,
 * and MUI's rule behind `contrastText` takes white wherever white clears 3:1,
 * so the default seeds read 3.11-4.47:1 in light (warning, info, primary,
 * secondary) and white on the dark danger seed 3.68:1; a host's contained
 * "Confirmar" read 4.49:1 (FUT-6837). A pair that already makes 4.5:1 is
 * returned untouched, so a palette that passed moves nothing. Otherwise the
 * ink is chosen by contrast ({@link inkOver}: the other ink only for a material
 * gain) and the fill is stepped under it until the pair holds, keeping the hue.
 * `inks` defaults to MUI's pair, as `inkOver`'s does; the web passes its theme's.
 */
export function solidAtRest(
  fill: string,
  incumbent: string,
  absolutes: Absolutes,
  inks?: InkChoices,
): { ink: string; fill: string } {
  if (worstRatio(incumbent, [fill], LABEL_MIN_CONTRAST) >= LABEL_MIN_CONTRAST) return { ink: incumbent, fill };
  const ink = inkOver([fill], incumbent, inks);
  return { ink, fill: fillUnderInk(fill, ink, absolutes) };
}

/** Each gradient stop stepped until `ink` reads on it at AA; a stop that already holds is kept (FUT-4894). */
export const stopsUnderInk = (stops: readonly string[], ink: string, absolutes: Absolutes): string[] =>
  stops.map((stop) => fillUnderInk(stop, ink, absolutes));

/** The label ink over a translucent wash: the wash is composited on `surface` first, as the eye sees it. */
export const inkOverWash = (ink: string, wash: string, surface: string, washAlpha: number, absolutes: Absolutes): string =>
  holdContrast(ink, [blend(surface, wash, washAlpha)], LABEL_MIN_CONTRAST, absolutes);

/** The border of a control, held at 3:1 from the surface and from the fill it encloses. */
export const edgeOnSurfaces = (edge: string, surfaces: readonly string[], absolutes: Absolutes): string =>
  holdContrast(edge, surfaces, BOUNDARY_MIN_CONTRAST, absolutes);

/**
 * The `filter: brightness()` of a hovered gradient button. 1.1 is the look; where
 * the label cannot hold AA over the brightened stops (white ink over a lighter
 * stop) the filter moves along the ladder (0.9, 1.15, 0.85, ...) and the first
 * factor that passes is kept. If none does the best factor seen is returned.
 */
export function gradientHoverBrightness(ink: string, stops: readonly string[]): number {
  // CSS `brightness(f)` multiplies each channel by f.
  const scaled = (factor: number): string[] =>
    stops.map((stop) => {
      const [r = 0, g = 0, b = 0] = rgbaValues(stop).slice(0, 3).map((v) => Math.min(255, v * factor));
      return recomposeColor({ type: 'rgb', values: [r, g, b] });
    });
  let best = 1.1;
  let bestRatio = -1;
  try {
    for (const factor of BRIGHTNESS_LADDER) {
      const ratio = worstRatio(ink, scaled(factor), LABEL_MIN_CONTRAST);
      if (ratio >= LABEL_MIN_CONTRAST) return factor;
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

/** `color` as CSS `brightness(factor)` paints it: r, g and b multiplied, capped at 255, laid over `ground` when translucent. */
const litOver = (color: string, factor: number, ground: string): string => {
  const values = rgbaValues(color);
  const rgb = recomposeColor({ type: 'rgb', values: values.slice(0, 3).map((v) => Math.min(255, v * factor)) });
  const alpha = values[3] ?? 1;
  return alpha >= 1 ? rgb : blend(ground, rgb, alpha);
};

/**
 * THE GLOW'S `brightness()` KEEPS A HELD LABEL AT AA (FUT-7096).
 *
 * `glow` lays `filter: brightness()` over the whole button, at `look` (1.05 at
 * rest, 1.1 hovered). The filter multiplies the fill AND the label, so white
 * on a fill held just over AA lost it: #3a853d read 4.56:1, 4.18:1 under 1.05
 * and 3.88:1 under 1.1. The label is measured over each of `fills` as the
 * filter paints them; a translucent fill is laid over each of `grounds` (the
 * page and the paper, which the filter does not reach), and a button with no
 * fill of its own is read on the grounds themselves.
 *
 * The look is kept wherever it still holds 4.5:1. Otherwise the factor steps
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
): number {
  const worstAt = (factor: number): number => {
    const surfaces = fills.length === 0 ? grounds : fills.flatMap((fill) => grounds.map((ground) => litOver(fill, factor, ground)));
    return Math.min(...surfaces.map((surface) => getContrastRatio(litOver(ink, factor, surface), surface)));
  };
  let best = look;
  let bestRatio = -1;
  try {
    for (let step = 0; look - step * GLOW_STEP >= 1 - 1e-9; step += 1) {
      const factor = Math.round((look - step * GLOW_STEP) * 100) / 100;
      const ratio = worstAt(factor);
      if (ratio >= LABEL_MIN_CONTRAST) return factor;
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
