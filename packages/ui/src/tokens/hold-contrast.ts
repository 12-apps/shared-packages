/**
 * THE ONE CONTRAST CALCULATION, WITH NO RENDERER BEHIND IT (FUT-8028).
 *
 * An ink or an edge, stepped until it reads on what is behind it. The ratio is always the
 * caller's to pass, off its theme (`theme.contrast`): this file states none. A FILL and the ink on
 * it are calculated together, in `./pair`.
 */
import { blend, darken, decomposeColor, exactLuminance, hslToRgb, isReadable, lighten, ratioOf, recomposeColor } from './color';
import { resolveContrast } from './contrast.core';
import { allShades } from './lightness';
import { flatGrounds, type GroundedTheme } from './page-grounds.core';
import { remember } from './remember';

/** How far one step toward a colour goes ({@link nearestToward}); a lightness walks in the steps of `./lightness`. */
const STEP = 0.04;
/** 25 steps of 4% reach the absolute (1.0); past that a step changes nothing. */
const MAX_STEPS = 25;

export interface Absolutes {
  white: string;
  black: string;
}

/** A colour's red, green, blue and (when given) alpha; an `hsl()` is converted, its alpha kept. Throws on one it cannot read. */
export const rgbaValues = (color: string): number[] => {
  if (!isReadable(color)) throw new Error(`@12-apps/ui: unreadable colour "${color}".`);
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
    if (alpha >= 1 || !isReadable(surface)) return ink;
    return blend(surface, recomposeColor({ type: 'rgb', values: values.slice(0, 3) }), alpha);
  } catch {
    return ink;
  }
};

/** `wash` laid over `ground` at `share`; the one of the two that cannot be read stays as typed, and counts as passing in {@link worstRatio}. */
export const laidOver = (ground: string, wash: string, share: number): string =>
  [ground, wash].find((color) => !isReadable(color)) ?? blend(ground, wash, share);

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

/** Each fill as it is painted over each ground; an opaque fill is itself on all of them. */
export const paintedOver = (fills: readonly string[], grounds: readonly string[]): string[] =>
  fills.flatMap((fill) => (isTranslucent(fill) ? grounds.map((ground) => inkOn(fill, ground)) : [fill]));

/**
 * `fill` over `ground` as a screen may paint it: the opacity in 255ths and what each of the two gives a channel cut to a
 * whole level, up to a level and a half under {@link paintedOver}. The faint end of a shadow takes a level off a bare fill.
 */
const cutOver = (fill: string, ground: string): string => {
  const [top, under] = [rgbaValues(fill), rgbaValues(ground)];
  const opacity = Math.round((top[3] ?? 1) * 255);
  const cut = (level: number, share: number): number => Math.floor((Math.round(level) * share) / 255);
  return recomposeColor({ type: 'rgb', values: [0, 1, 2].map((i) => cut(top[i] ?? 0, opacity) + cut(under[i] ?? 0, 255 - opacity)) });
};

/** Each see-through fill over each ground both ways, as it is calculated and as a screen may cut it; an ink is held on the worse of them. */
export const seenOver = (fills: readonly string[], grounds: readonly string[]): string[] => [
  ...new Set([...paintedOver(fills, grounds), ...fills.filter(isTranslucent).flatMap((fill) => grounds.filter(isReadable).map((ground) => cutOver(fill, ground)))]),
];

/** An opacity a colour no ratio can be read from writes itself: `oklch(0.6 0.2 250 / 20%)`. */
const OWN_OPACITY = /\/\s*([\d.]+)(%?)\s*\)$/;
/** What `shareOf` writes for such a colour: a share of it, and the rest `transparent`. */
const MIXED = /^color-mix\([^,]+,\s*(.+?)(?:\s+([\d.]+)%)?\s*,\s*transparent\s*\)$/i;

/** How much of `color` is laid, as far as it says so; a name or a `var()` says nothing, and counts as all of it. */
const shareLaid = (color: string): number => {
  if (isReadable(color)) return rgbaValues(color)[3] ?? 1;
  if (color === 'transparent') return 0;
  const [, mixed, share = '50'] = MIXED.exec(color) ?? [];
  if (mixed) return (shareLaid(mixed) * Number(share)) / 100;
  const [, opacity = '1', percent] = OWN_OPACITY.exec(color) ?? [];
  return Number(opacity) / (percent ? 100 : 1);
};

/** From this share up, a layer hides more of what lies under it than it shows. */
const COVERS = 0.5;

/**
 * The grounds under an ink once `layer` is laid over `grounds` by `over`. One no ratio can be read from is as if it were
 * not there while it shows most of what lies under it, and leaves NO known ground once it covers that: an ink held on
 * what nobody sees would be moved off the colour that was asked. On no ground at all an ink stays as asked.
 */
export const groundsOver = (layer: string | readonly string[], grounds: readonly string[], over: typeof paintedOver): readonly string[] => {
  const colours = [layer].flat();
  const known = colours.filter(isReadable);
  if (known.length > 0) return over(known, grounds);
  return colours.every((color) => shareLaid(color) < COVERS) ? grounds : [];
};

/** The luminance of a colour as it is, and at the 3 decimals MUI keeps. */
interface Light {
  exact: number;
  rounded: number;
}

/** The light of `exact` channels, and of the whole ones they are painted in. */
const lightOf = (exact: readonly number[]): Light => ({ exact: exactLuminance(exact), rounded: Number(exactLuminance(exact.map(Math.round)).toFixed(3)) });

interface Reading extends Light {
  values: readonly number[];
}

const readings = remember<Reading>(5000);

/** A walk asks for the same shades under every ink, so what a colour reads is calculated once. */
const readingOf = (color: string): Reading =>
  readings(color, () => {
    const values = rgbaValues(color);
    return { values, ...lightOf(values.slice(0, 3)) };
  });

/** `top` as it shows over `under`; the exact light is of channels not rounded: a rounded blend reads 4.49 as 4.51. */
const lightOver = (top: Reading, under: Reading): Light => {
  const alpha = top.values[3] ?? 1;
  return alpha >= 1 ? top : lightOf([0, 1, 2].map((i) => (top.values[i] ?? 0) * alpha + (under.values[i] ?? 0) * (1 - alpha)));
};

/**
 * WCAG ratio of two colours, a translucent one composited over the other (the
 * ink sits on the fill). The LOWER of two readings: the unrounded one, so no
 * result is under what the theme declares, and MUI's rounded one, so a host that
 * measures with `getContrastRatio` agrees.
 */
const seenRatio = (a: string, b: string): number => {
  const [top, under] = [readingOf(a), readingOf(b)];
  const [ink, ground] = [lightOver(top, under), lightOver(under, top)];
  return Math.min(ratioOf(ink.exact, ground.exact), ratioOf(ink.rounded, ground.rounded));
};

/** The lowest ratio `color` makes with any of `against`; one that cannot be read (`var(--x)`) counts as passing, and the others are still asked. */
export const worstRatio = (color: string, against: readonly string[], min: number): number =>
  Math.min(
    ...against.map((other) => {
      try {
        return seenRatio(color, other);
      } catch {
        return min;
      }
    }),
  );

export const holdsAt = (fill: string, ink: string, min: number): boolean => worstRatio(ink, [fill], min) >= min;

/** Whether a `shape` filled with one colour is told from the `page` around it at the theme's `min` for a mark. */
export const standsOut = (shape: string, page: string, min: number): boolean => worstRatio(shape, [page], min) >= min;

const STEPS = Array.from({ length: MAX_STEPS }, (_, index) => index + 1);

/** The first of `ladder` whose `ratio` makes `min`, else the best one seen; `best`, at `bestRatio`, is what they have to beat. */
export function firstHeld(ladder: readonly number[], ratio: (step: number) => number, min: number, best: number, bestRatio = -1): number {
  for (const step of ladder) {
    const own = ratio(step);
    if (own >= min) return step;
    if (own > bestRatio) [best, bestRatio] = [step, own];
  }
  return best;
}

/** The walk of a Button's `holdContrast` and of `inkFor`: `color` by 4% steps of `lighten` or `darken`, over any measure: `worst` is the lowest ratio a colour makes where it is painted. */
export function stepUntilHeld(color: string, worst: (candidate: string) => number, min: number, { white, black }: Absolutes): string {
  const own = worst(color);
  if (own >= min) return color;
  const shift = worst(white) > worst(black) ? lighten : darken;
  const at = (step: number): string => (step ? shift(color, step * STEP) : color);
  return at(firstHeld(STEPS, (step) => worst(at(step)), min, 0, own));
}

/**
 * AN INK OR AN EDGE KEEPS ITS RATIO WITH EVERY COLOUR BEHIND IT (FUT-6356).
 *
 * `holdContrast` returns `color` when it already makes `min` with every colour
 * in `against`. Otherwise it moves `color`'s lightness to the nearest step that
 * passes, lighter or darker, so it stays as near to the colour as the ratio
 * allows; of two as near, the one toward the absolute (white or black) that
 * separates better from `against`. When no step passes (a
 * mid-grey `against`, where neither absolute clears `min`) it returns the step
 * with the best ratio it saw rather than throwing inside a style function or
 * returning the failing start.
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
  const holds = (shade: string): boolean => {
    const ratio = worstRatio(shade, against, min);
    if (ratio > bestRatio) [best, bestRatio] = [shade, ratio];
    return ratio >= min;
  };
  const towardsLight = worstRatio(white, against, min) > worstRatio(black, against, min);
  return allShades(color, towardsLight ? 'lighter' : 'darker').find(holds) ?? best;
}

/** The absolute away from `ink`: a wash of it under a label only adds to what the label reads. */
export const absoluteAway = (ink: string, { white, black }: Absolutes): string =>
  worstRatio(white, [ink], 1) > worstRatio(black, [ink], 1) ? white : black;

/** The absolute that reads better on the worst of `grounds`: the stops of one fill may lie on both sides of the middle. */
export const absoluteOver = (grounds: readonly string[], { white, black }: Absolutes): string =>
  worstRatio(white, grounds, 1) > worstRatio(black, grounds, 1) ? white : black;

/** `color` where it reads at `min` on every one of `grounds`, else the absolute that reads better there. */
export const heldOrAbsolute = (color: string, grounds: readonly string[], min: number, absolutes: Absolutes): string =>
  worstRatio(color, grounds, min) < min ? absoluteOver(grounds, absolutes) : color;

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
interface Wash {
  color: string;
  share: number;
}

type WashOf = (ink: string, typed: Wash, theme: GroundedTheme, absolutes: Absolutes) => Wash;

/** The two washes a quiet control may lie on, and what is asked of each: {@link washAway} and {@link washUnder}. */
const washesOf = (ink: string, typed: Wash, theme: GroundedTheme, absolutes: Absolutes) => {
  const away = absoluteAway(ink, absolutes);
  const grounds = flatGrounds(theme);
  const shows = (wash: Wash, on: readonly string[] = grounds): number[] => on.map((ground) => worstRatio(laidOver(ground, wash.color, wash.share), [ground], 1));
  const wanted = shows(typed, theme.typedOn);
  const isFaint = (wash: Wash): boolean => shows(wash).some((ratio, i) => ratio < (wanted[i] ?? 1));
  const laid = (color: string): Wash => {
    if (!isReadable(typed.color) || !isReadable(color)) return typed;
    let share = typed.share;
    while (share < 1 && isFaint({ color, share })) share = Math.min(1, share + 0.01);
    return { color, share: Number(share.toFixed(2)) };
  };
  const { text } = resolveContrast(theme.contrast);
  const reads = ({ color, share }: Wash): boolean => worstRatio(ink, grounds.map((ground) => laidOver(ground, color, share)), text) >= text;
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
const washUnder: WashOf = (...on) => {
  const { wash, other, isFaint, reads } = washesOf(...on);
  return (isFaint(wash) || !reads(wash)) && reads(other) ? other : wash;
};

/** A soft control on the grounds of `theme`: its ink held on them bare, and the {@link washUnder} of its `tint` at each of `shares`. */
export const softOnGrounds = (step: string, tint: string, shares: readonly number[], theme: GroundedTheme, min: number, absolutes: Absolutes): { ink: string; washes: Wash[] } => {
  const ink = holdContrast(step, flatGrounds(theme), min, absolutes);
  return { ink, washes: shares.map((share) => washUnder(ink, { color: tint, share }, theme, absolutes)) };
};

/**
 * The label ink over a translucent wash: the wash is composited on each of `surfaces` first, as the eye sees it.
 *
 * A see-through ink takes its last steps from its own opacity, a hundredth at a time: a
 * whole step of colour for a hair's miss read lower on a bubble the theme does not know.
 * Where even the opaque ink misses, the end of the scale that reads better takes its place.
 */
export const inkOverWash = (
  ink: string,
  wash: string,
  surfaces: string | readonly string[],
  washAlpha: number,
  absolutes: Absolutes,
  min: number,
): string => {
  const grounds = [surfaces].flat().map((surface) => laidOver(surface, wash, washAlpha));
  if (!isTranslucent(ink)) return holdContrast(ink, grounds, min, absolutes);
  let held = holdContrast(ink, grounds, min - 0.01, absolutes);
  const [r = 0, g = 0, b = 0, opacity = 1] = rgbaValues(held);
  const holds = (): boolean => worstRatio(held, grounds, min) >= min;
  for (let share = Math.round(opacity * 100) + 1; share <= 100 && !holds(); share += 1) {
    held = `rgba(${r}, ${g}, ${b}, ${(share / 100).toFixed(2)})`;
  }
  if (holds()) return held;
  const end = absoluteOver(grounds, absolutes);
  return worstRatio(end, grounds, min) > worstRatio(held, grounds, min) ? end : held;
};
