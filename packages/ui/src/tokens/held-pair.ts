import { blend, exactLuminance, ratioOf, rgbValues } from './color';
import { resolveContrast } from './contrast.core';
import { type Absolutes, firstHeld, inkOn, rgbaValues, stepUntilHeld, worstRatio } from './hold-contrast';
import { DARK_TEXT_PRIMARY, inkOver, LIGHT_TEXT_PRIMARY } from './ink-over';
import type { InkChoices } from './ink-over';

/**
 * A FILL AND THE INK ON IT, HELD TOGETHER: the arithmetic behind a control whose fill may move (a signal's solid, a
 * gradient's stops, a hovered wash), on either renderer. Each `min` is the number the caller's theme declares
 * (`resolveContrast(theme.contrast)`); left out, it is the default theme's.
 */
const DEFAULTS = resolveContrast();

/** What a label needs from the fill under it where no theme says otherwise. */
export const LABEL_MIN_CONTRAST = DEFAULTS.text;
/** What the boundary of a control needs from what it sits on where no theme says otherwise. */
export const BOUNDARY_MIN_CONTRAST = DEFAULTS.nonText;

/**
 * How far over its WCAG floor a pair on a coloured ground is held. The browser composites
 * a wash in its own rounding, up to one step of a channel from the arithmetic
 * here, which moved a pair held at exactly 3:1 to 2.97 on screen.
 */
export const CONTRAST_MARGIN = 0.08;
/** A 3:1 edge with that margin. */
export const EDGE_FLOOR = BOUNDARY_MIN_CONTRAST + CONTRAST_MARGIN;

/** Nearest to the look (1.1) first, alternating sides, so the first pass is the smallest change that holds; no change (1) last. */
const BRIGHTNESS_LADDER = [1.1, 0.9, 1.15, 0.85, 1.2, 0.8, 1.25, 0.75, 1.3, 0.7, 1.4, 0.6, 1];

export { inkOn, stepUntilHeld };
export type { Absolutes };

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
 * loop is capped at 25 steps. When no step passes (a mid-grey
 * `against`, where neither absolute clears `min`) it returns the step with the
 * best ratio it saw rather than throwing inside a style function or returning
 * the failing start.
 */
export const holdContrast = (color: string, against: readonly string[], min: number, absolutes: Absolutes): string =>
  stepUntilHeld(color, (candidate) => worstRatio(candidate, against, min), min, absolutes);

/** The fill a hovered or pressed button paints under its label: `fill`, stepped until `ink` reads on it at AA. */
export const fillUnderInk = (fill: string, ink: string, absolutes: Absolutes, min = LABEL_MIN_CONTRAST): string =>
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
  min = LABEL_MIN_CONTRAST,
): { ink: string; fill: string } {
  if (worstRatio(incumbent, [fill], min) >= min) return { ink: incumbent, fill };
  const ink = inkOver([fill], incumbent, inks);
  return { ink, fill: fillUnderInk(fill, ink, absolutes, min) };
}

/** The two ends a colour is stepped towards when its text would read under 4.5:1: the theme's two body inks. */
export const INK_ENDS: Absolutes = { white: LIGHT_TEXT_PRIMARY, black: DARK_TEXT_PRIMARY };

/** A ground and the ink on it. */
export interface Look {
  ground: string;
  ink: string;
}

/**
 * Text on a palette colour's own fill, at 4.5:1: the look a native solid
 * `Button` has at rest ({@link solidAtRest} with {@link INK_ENDS}). ONE
 * implementation for every renderer: native tabs, `Box`'s `bgStep="solid"`
 * and `Text`'s `ink="onSolid"` all read it.
 */
export function solidLook({ main, contrastText }: { main: string; contrastText: string }, min?: number): Look {
  const { ink, fill } = solidAtRest(main, contrastText, INK_ENDS, undefined, min);
  return { ground: fill, ink };
}

/** Each gradient stop stepped until `ink` reads on it at AA; a stop that already holds is kept (FUT-4894). */
export const stopsUnderInk = (stops: readonly string[], ink: string, absolutes: Absolutes, min?: number): string[] =>
  stops.map((stop) => fillUnderInk(stop, ink, absolutes, min));

/** The label ink over a translucent wash: the wash is composited on `surface` first, as the eye sees it. */
export const inkOverWash = (ink: string, wash: string, surface: string, washAlpha: number, absolutes: Absolutes, min = LABEL_MIN_CONTRAST): string =>
  holdContrast(ink, [blend(surface, wash, washAlpha)], min, absolutes);

/** The lowest ratio `ink` makes on `grounds`, its own alpha counted, unrounded. */
const worstOn = (ink: string, grounds: readonly string[]): number =>
  Math.min(...grounds.map((ground) => exactRatio(rgbValues(inkOn(ink, ground)), rgbValues(ground))));

/**
 * Text that is a palette colour on `grounds`: the colour itself where it reads
 * at 4.5:1 as it is painted, else the nearest solid one that does (FUT-7781). A
 * colour or a ground it cannot read (`var(--x)`) leaves the ink as it is, which
 * is why the grounds are asked for here.
 */
export function heldText(ink: string, grounds: () => readonly string[], absolutes: Absolutes, min = LABEL_MIN_CONTRAST): string {
  try {
    const on = grounds();
    if (worstOn(ink, on) >= min) return ink;
    return stepUntilHeld(inkOn(ink, on[0] as string), (candidate) => worstOn(candidate, on), min, absolutes);
  } catch {
    return ink;
  }
}

/** The border of a control, held at 3:1 from the surface and from the fill it encloses. */
export const edgeOnSurfaces = (edge: string, surfaces: readonly string[], absolutes: Absolutes, min = BOUNDARY_MIN_CONTRAST): string =>
  holdContrast(edge, surfaces, min, absolutes);

type Rgb = readonly number[];

/** The WCAG ratio of two painted colours, unrounded, so a pair at 4.49 is not read as 4.5. */
export const exactRatio = (a: Rgb, b: Rgb): number => ratioOf(exactLuminance(a), exactLuminance(b));

/**
 * `color` as CSS `brightness(factor)` paints it: r, g and b multiplied, capped
 * at 255 and ROUNDED as the browser rounds them (`recomposeColor` truncates),
 * then laid over `ground` (painted r, g, b) when translucent.
 */
export const litOver = (color: string, factor: number, ground: Rgb): number[] => {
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
 * The first factor of `ladder` that keeps the label at `min` over `fills`, else
 * the best one seen; `unread` for a colour it cannot read, `start` where no
 * factor measures at all.
 */
function heldBrightness(ladder: readonly number[], [ink, fills, grounds]: [string, readonly string[], readonly string[]], unread: number, start: number, min = LABEL_MIN_CONTRAST): number {
  try {
    return firstHeld(ladder, (factor) => worstUnderFilter(ink, fills, grounds, factor), min, start);
  } catch {
    return unread;
  }
}

/**
 * The `filter: brightness()` of a hovered gradient button. 1.1 is the look; where
 * the label cannot hold AA over the brightened stops the filter moves along the
 * ladder (0.9, 1.15, 0.85, ...) and the first factor that passes is kept.
 *
 * The label is measured under the filter too (FUT-7096): `brightness(0.9)`
 * paints white as #e6e6e6, and measuring it unscaled let a hovered light
 * primary read 4.32:1. With a white label near AA every factor but 1 loses
 * contrast, so when no rung holds the filter is 1: the held stops hold there
 * by construction. Only a pair that fails even at 1 gets the best rung seen.
 */
export const gradientHoverBrightness = (ink: string, stops: readonly string[], min?: number): number =>
  heldBrightness(BRIGHTNESS_LADDER, [ink, stops, stops], 1.1, 1, min);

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
 * The look is kept wherever it still holds 4.5:1. Otherwise the factor steps
 * DOWN toward 1 (a hundredth at a time) and the first that holds is
 * kept, so the glow brightens as much as the pair allows; 1 is the pair as
 * painted, so a held pair always finds one. A glow never darkens, which is why
 * this is not the gradient's two-sided {@link gradientHoverBrightness} ladder.
 * A pair that does not hold even at 1 gets the best factor seen; a colour it
 * cannot read (`var(--x)`) keeps the look. `min` is for a part that holds its
 * words at the number its theme declares (a `Badge`).
 */
export const glowBrightness = (look: number, ink: string, fills: readonly string[], grounds: readonly string[], min = LABEL_MIN_CONTRAST): number => {
  const hundredths = Math.round(look * 100);
  const ladder = Array.from({ length: hundredths - 99 }, (_, step) => (hundredths - step) / 100);
  return heldBrightness(ladder, [ink, fills, grounds], look, look, min);
};

/** The label of a gradient: the ink that reads better on the worst of its `stops`, the `incumbent` kept unless the gain is material. */
export const gradientLabel = (stops: readonly string[], incumbent: string, inks?: InkChoices): string => inkOver(stops, incumbent, inks);
