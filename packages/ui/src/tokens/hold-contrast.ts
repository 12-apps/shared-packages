/**
 * THE ONE CONTRAST CALCULATION, WITH NO RENDERER BEHIND IT (FUT-8028).
 *
 * An ink or an edge, stepped until it reads on what is behind it. The ratio is always the
 * caller's to pass, off its theme (`theme.contrast`): this file states none. A FILL and the ink on
 * it are calculated together, in `./pair`. `form/Button/Button.hover` re-exports it all.
 */
import { blend, darken, decomposeColor, getContrastRatio, hslToRgb, lighten, recomposeColor } from './color';
import { resolveContrast, type UiContrastOptions } from './contrast.core';
import { exactRatio } from './exact-luminance';

/** How far one step of the calculation goes. */
export const STEP = 0.04;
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

/**
 * Whether `color` lets what is under it through. Such a FILL has no ratio of its
 * own, so it is kept as typed.
 */
export const isTranslucent = (color: string): boolean => {
  try {
    return (rgbaValues(color)[3] ?? 1) < 1;
  } catch {
    return false;
  }
};

/** What {@link pageGrounds} reads of a theme, on either renderer. */
export interface GroundedTheme {
  /** The theme's own numbers, for a wash that has to weigh its label too. */
  contrast?: UiContrastOptions;
  palette: { background: { default: string; paper: string } };
  /** The grounds this theme is calculated on, where they are not the page and the paper (`palette-role`'s `onGrounds`). */
  heldOn?: readonly string[];
  /** Those grounds as the theme typed them, one for one, where they had to move. */
  typedOn?: readonly string[];
}

/** What lies behind a fill of this theme: the grounds it is calculated on, else its page and its paper. */
export const pageGrounds = ({ palette, heldOn }: GroundedTheme): string[] => [...(heldOn ?? [palette.background.default, palette.background.paper])];

/** Each fill as it is painted over each ground; an opaque fill is itself on all of them. */
export const paintedOver = (fills: readonly string[], grounds: readonly string[]): string[] =>
  fills.flatMap((fill) => (isTranslucent(fill) ? grounds.map((ground) => inkOn(fill, ground)) : [fill]));

/** `color`'s channels over `ground`, not rounded to whole channels: a rounded blend reads 4.49 as 4.51. */
const seenOver = (color: string, ground: string): number[] => {
  const [top, under] = [rgbaValues(color), rgbaValues(ground)];
  const alpha = top[3] ?? 1;
  return [0, 1, 2].map((i) => (top[i] ?? 0) * alpha + (under[i] ?? 0) * (1 - alpha));
};

/**
 * WCAG ratio of two colours, a translucent one composited over the other (the
 * ink sits on the fill). The LOWER of two readings: the unrounded one, so no
 * result is under what the theme declares, and MUI's rounded one, so a host that
 * measures with `getContrastRatio` agrees.
 */
const seenRatio = (a: string, b: string): number =>
  Math.min(exactRatio(seenOver(a, b), seenOver(b, a)), getContrastRatio(inkOn(a, b), inkOn(b, a)));

/** The lowest ratio `color` makes with any of `against`; an unparseable colour (`var(--x)`) counts as passing. */
export const worstRatio = (color: string, against: readonly string[], min: number): number => {
  try {
    return Math.min(...against.map((other) => seenRatio(color, other)));
  } catch {
    return min;
  }
};

export const holdsAt = (fill: string, ink: string, min: number): boolean => worstRatio(ink, [fill], min) >= min;

/**
 * AN INK OR AN EDGE KEEPS ITS RATIO WITH EVERY COLOUR BEHIND IT (FUT-6356).
 *
 * `holdContrast` returns `color` when it already makes `min` with every colour
 * in `against`. Otherwise it steps `color` toward the absolute (white or black)
 * that separates it better from `against`, 4% at a time, and takes the FIRST
 * step that passes, so it stays as near to the colour as the ratio allows; then
 * toward the other one, for two grounds that only a middle tone reads on. When
 * no step passes (a mid-grey `against`, where neither absolute clears `min`) it
 * returns the step with the best ratio it saw rather than throwing inside a
 * style function or returning the failing start.
 */
export function holdContrast(
  color: string,
  against: readonly string[],
  min: number,
  { white, black }: Absolutes,
): string {
  let best = color;
  let bestRatio = worstRatio(color, against, min);
  if (bestRatio >= min) return color;
  const towardsLight = worstRatio(white, against, min) > worstRatio(black, against, min);
  const [first, then] = towardsLight ? [lighten, darken] : [darken, lighten];
  for (let step = 1; step <= 2 * MAX_STEPS; step += 1) {
    const candidate = step <= MAX_STEPS ? first(color, step * STEP) : then(color, (step - MAX_STEPS) * STEP);
    const ratio = worstRatio(candidate, against, min);
    if (ratio >= min) return candidate;
    if (ratio > bestRatio) [best, bestRatio] = [candidate, ratio];
  }
  return best;
}

/** The absolute away from `ink`: a wash of it under a label only adds to what the label reads. */
export const absoluteAway = (ink: string, { white, black }: Absolutes): string =>
  worstRatio(white, [ink], 1) > worstRatio(black, [ink], 1) ? white : black;

/** The absolute that reads better on the worst of `grounds`: the stops of one fill may lie on both sides of the middle. */
export const absoluteOver = (grounds: readonly string[], { white, black }: Absolutes): string =>
  worstRatio(white, grounds, 1) > worstRatio(black, grounds, 1) ? white : black;

/** Grounds a filled surface moved, and the same ones as typed, one for one. */
export interface MovedGrounds {
  grounds: readonly string[];
  typedOn: readonly string[];
}

/** Whether `color` reads under `min` on a ground, and worse than it did on the same ground as typed. */
export const losesOn = (color: string, { grounds, typedOn }: MovedGrounds, min: number): boolean =>
  grounds.some((ground, i) => {
    const now = worstRatio(color, [ground], min);
    return now < min && now < worstRatio(color, [typedOn[i] ?? ground], min);
  });

/** `color` moved `share` of the way to `end`; a see-through one is laid thicker, as the ink it is. */
const toward = (color: string, end: string, share: number): string => {
  const [r = 0, g = 0, b = 0, opacity = 1] = rgbaValues(color);
  return opacity < 1 ? `rgba(${r}, ${g}, ${b}, ${Math.min(1, opacity + share).toFixed(2)})` : blend(color, end, share);
};

/** The first step of `color` toward `end` that `reads`, else `end`. */
export const nearestToward = (color: string, end: string, reads: (next: string) => boolean): string => {
  for (let step = 1; step < MAX_STEPS; step += 1) {
    const next = toward(color, end, step * STEP);
    if (reads(next)) return next;
  }
  return end;
};

/** `color`, or the first step of it toward `end` that {@link losesOn} nothing: as near as typed as the moved grounds leave it. */
export const keptOn = (color: string, end: string, moved: MovedGrounds, min: number): string =>
  losesOn(color, moved, min)
    ? nearestToward(color, end, (next) => !moved.grounds.some((ground, i) => worstRatio(next, [ground], min) < Math.min(min, worstRatio(color, [moved.typedOn[i] ?? ground], min))))
    : color;

/** A quiet control's wash: its colour and how much of it is laid. */
export interface Wash {
  color: string;
  share: number;
}

type WashOf = (ink: string, typed: Wash, theme: GroundedTheme, absolutes: Absolutes) => Wash;

/** The two washes a quiet control may lie on, and what is asked of each: {@link washAway} and {@link washUnder}. */
const washesOf = (ink: string, typed: Wash, theme: GroundedTheme, absolutes: Absolutes) => {
  const away = absoluteAway(ink, absolutes);
  const grounds = pageGrounds(theme);
  const shows = (wash: Wash, on: readonly string[] = grounds): number[] => on.map((ground) => worstRatio(blend(ground, wash.color, wash.share), [ground], 1));
  const wanted = shows(typed, theme.typedOn);
  const isFaint = (wash: Wash): boolean => shows(wash).some((ratio, i) => ratio < (wanted[i] ?? 1));
  const laid = (color: string): Wash => {
    let share = typed.share;
    while (share < 1 && isFaint({ color, share })) share = Math.min(1, share + 0.01);
    return { color, share: Number(share.toFixed(2)) };
  };
  const { text } = resolveContrast(theme.contrast);
  const reads = ({ color, share }: Wash): boolean => worstRatio(ink, grounds.map((ground) => blend(ground, color, share)), text) >= text;
  return { wash: laid(away), other: laid(absoluteAway(away, absolutes)), isFaint, reads };
};

/**
 * The wash of a quiet control on grounds that are not the page. A tint of `typed` can take the label under its number
 * with no ink left to answer, so the wash is of the absolute away from `ink`, laid until it shows as well as the typed one did on those grounds as typed.
 * On a ground too near that absolute to show it, the other end is laid instead, where `ink` still reads on it.
 */
export const washAway: WashOf = (...on) => {
  const { wash, other, isFaint, reads } = washesOf(...on);
  return isFaint(wash) && reads(other) ? other : wash;
};

/** {@link washAway} for an ink that is not calculated again over its wash: where it does not read on that one, the other end is laid if it reads there. */
export const washUnder: WashOf = (...on) => {
  const { wash, other, isFaint, reads } = washesOf(...on);
  return (isFaint(wash) || !reads(wash)) && reads(other) ? other : wash;
};

/** A soft control on the grounds of `theme`: its ink held on them bare, and the {@link washUnder} of its `tint` at each of `shares`. */
export const softOnGrounds = (step: string, tint: string, shares: readonly number[], theme: GroundedTheme, min: number, absolutes: Absolutes): { ink: string; washes: Wash[] } => {
  const ink = holdContrast(step, pageGrounds(theme), min, absolutes);
  return { ink, washes: shares.map((share) => washUnder(ink, { color: tint, share }, theme, absolutes)) };
};

/**
 * The label ink over a translucent wash: the wash is composited on each of `surfaces` first, as the eye sees it.
 *
 * A see-through ink takes its last steps from its own opacity, a hundredth at a time: a
 * whole step of colour for a hair's miss read lower on a bubble the theme does not know.
 */
export const inkOverWash = (
  ink: string,
  wash: string,
  surfaces: string | readonly string[],
  washAlpha: number,
  absolutes: Absolutes,
  min: number,
): string => {
  const grounds = [surfaces].flat().map((surface) => blend(surface, wash, washAlpha));
  if (!isTranslucent(ink)) return holdContrast(ink, grounds, min, absolutes);
  let held = holdContrast(ink, grounds, min - 0.01, absolutes);
  const [r = 0, g = 0, b = 0, opacity = 1] = rgbaValues(held);
  for (let step = 1; opacity + step / 100 <= 1 && !grounds.every((ground) => holdsAt(ground, held, min)); step += 1) {
    held = `rgba(${r}, ${g}, ${b}, ${(opacity + step / 100).toFixed(2)})`;
  }
  return held;
};

/** The border of a control, held at `min` (the theme's `contrast.nonText`) from the surface and from the fill it encloses. */
export const edgeOnSurfaces = (edge: string, surfaces: readonly string[], absolutes: Absolutes, min: number): string =>
  holdContrast(edge, surfaces, min, absolutes);
