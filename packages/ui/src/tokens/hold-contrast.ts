/**
 * THE ONE CONTRAST CALCULATION, WITH NO RENDERER BEHIND IT (FUT-8028).
 *
 * Written for `Button` (FUT-6356, FUT-4894) and moved here so the theme itself
 * resolves its roles through the same walk: a fill that a `Chip` or a selected
 * page paints is the one a solid button paints. Every floor is an argument that
 * defaults to {@link DEFAULT_CONTRAST}; a caller with a theme passes the
 * theme's own (`theme.contrast`). `form/Button/Button.hover` re-exports it all.
 */
import { blend, darken, decomposeColor, getContrastRatio, hslToRgb, lighten, recomposeColor } from './color';
import { DEFAULT_CONTRAST } from './contrast.core';
import { inkOver } from './ink-over';
import type { InkChoices } from './ink-over';

const STEP = 0.04;
/** 25 steps of 4% reach the absolute (1.0); past that a step changes nothing. */
const MAX_STEPS = 25;

export interface Absolutes {
  white: string;
  black: string;
}

/** A colour's red, green, blue and (when given) alpha; an `hsl()` is converted, its alpha kept. */
export const rgbaValues = (color: string): number[] => {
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
export const fillUnderInk = (fill: string, ink: string, absolutes: Absolutes, min = DEFAULT_CONTRAST.text): string =>
  holdContrast(fill, [ink], min, absolutes);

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
  min = DEFAULT_CONTRAST.text,
): { ink: string; fill: string } {
  if (worstRatio(incumbent, [fill], min) >= min) return { ink: incumbent, fill };
  const ink = inkOver([fill], incumbent, inks);
  return { ink, fill: fillUnderInk(fill, ink, absolutes, min) };
}

/** Each gradient stop stepped until `ink` reads on it at AA; a stop that already holds is kept (FUT-4894). */
export const stopsUnderInk = (
  stops: readonly string[],
  ink: string,
  absolutes: Absolutes,
  min = DEFAULT_CONTRAST.text,
): string[] => stops.map((stop) => fillUnderInk(stop, ink, absolutes, min));

/** The label ink over a translucent wash: the wash is composited on `surface` first, as the eye sees it. */
export const inkOverWash = (
  ink: string,
  wash: string,
  surface: string,
  washAlpha: number,
  absolutes: Absolutes,
  min = DEFAULT_CONTRAST.text,
): string => holdContrast(ink, [blend(surface, wash, washAlpha)], min, absolutes);

/** The border of a control, held at 3:1 from the surface and from the fill it encloses. */
export const edgeOnSurfaces = (
  edge: string,
  surfaces: readonly string[],
  absolutes: Absolutes,
  min = DEFAULT_CONTRAST.nonText,
): string => holdContrast(edge, surfaces, min, absolutes);
