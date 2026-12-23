/**
 * THE ONE CONTRAST CALCULATION, WITH NO RENDERER BEHIND IT (FUT-8028).
 *
 * The theme resolves its roles through it, and so does every component. A floor
 * defaults to {@link DEFAULT_CONTRAST}; a caller with a theme passes the
 * theme's own (`theme.contrast`). `form/Button/Button.hover` re-exports it all.
 */
import { blend, darken, decomposeColor, getContrastRatio, hslToRgb, lighten, recomposeColor } from './color';
import { DEFAULT_CONTRAST } from './contrast.core';
import { exactRatio } from './exact-luminance';
import { DARK_TEXT_PRIMARY, type InkChoices, inkOver, LIGHT_TEXT_PRIMARY } from './ink-over';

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

/** The page and the paper of a theme: what shows through a translucent fill. */
export const pageGrounds = ({ palette }: { palette: { background: { default: string; paper: string } } }): string[] => [
  palette.background.default,
  palette.background.paper,
];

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

/**
 * The fill a hovered or pressed button paints under its label: `fill`, stepped
 * until `ink` reads on it at AA. A translucent fill is kept ({@link isTranslucent}).
 */
export const fillUnderInk = (fill: string, ink: string, absolutes: Absolutes, min = DEFAULT_CONTRAST.text): string =>
  isTranslucent(fill) ? fill : holdContrast(fill, [ink], min, absolutes);

/**
 * A SOLID BUTTON'S LABEL MAKES AA AT REST, NOT ONLY HOVERED (FUT-4894).
 *
 * The rest state painted the palette's `contrastText` on its `main` as given,
 * and MUI's rule behind `contrastText` takes white wherever white clears 3:1,
 * so the default seeds read 3.11-4.47:1 in light (warning, info, primary,
 * secondary) and white on the dark danger seed 3.68:1; a host's contained
 * "Confirmar" read 4.49:1 (FUT-6837). A pair that already makes 4.5:1 is
 * returned untouched, so a palette that passed moves nothing. Otherwise the
 * ink and the step are {@link heldPair}'s, so the fill still stands on `grounds`.
 * A translucent fill keeps its pair ({@link isTranslucent}).
 */
export function solidAtRest(
  fill: string,
  incumbent: string,
  absolutes: Absolutes,
  inks: InkChoices | undefined,
  min: number,
  grounds: readonly string[],
): { ink: string; fill: string } {
  if (isTranslucent(fill) || holdsAt(fill, incumbent, min)) return { ink: incumbent, fill };
  const { ink, fills } = heldPair([fill], incumbent, absolutes, inks, min, grounds);
  return { ink, fill: fills[0] ?? fill };
}

/** The inks to try after `own`: after white the dark one and full black, after the dark one full black and white. */
const otherInks = (own: string, inks: InkChoices, absolutes: Absolutes): string[] =>
  own === inks.light ? [inks.dark, absolutes.black] : [absolutes.black, inks.light];

/**
 * The one ink of `fills` (a solid's one, a gradient's stops) and each fill stepped under it. The
 * first ink on whose step every fill holds `min` and still stands on the `grounds`
 * ({@link readsOnGrounds}): {@link inkOver}'s own, full black, then the other. A step under the dark
 * ink sinks into a light page, and one under white into a dark page: a warning at a declared 7 fell
 * from 3.11 to 2.52. Each fill owes what it reads as typed (a see-through `typed`, with no opacity) and
 * at AA under its own ink; where no pair reaches both, the first of them, then `fills`, what it shows.
 * Where none does, `inkOver`'s own at its best step.
 *
 * Fills that already hold stay as typed, but for one case above AA: white on a fill that sinks into a
 * dark page leaves its hover no room to step away from it. The dark ink holds both, so it is taken.
 */
export function heldPair(
  fills: readonly string[],
  incumbent: string,
  absolutes: Absolutes,
  inks: InkChoices = { light: LIGHT_TEXT_PRIMARY, dark: DARK_TEXT_PRIMARY },
  min: number,
  grounds: readonly string[],
  typed = fills,
): { ink: string; fills: string[] } {
  const own = inkOver(typed, incumbent, inks);
  const under = (ink: string, at = min) => ({ ink, fills: stopsUnderInk(fills, ink, absolutes, at) });
  const wide = Math.max(min, DEFAULT_CONTRAST.text);
  const stands = (pair: { ink: string; fills: string[] }): boolean =>
    pair.fills.every((held) => holdsAt(held, pair.ink, min) && worstRatio(held, grounds, min) >= DEFAULT_CONTRAST.nonText);
  if (typed.every((fill) => holdsAt(fill, own, wide))) {
    const sinks = min > DEFAULT_CONTRAST.text && own === inks.light && !stands(under(own));
    return (sinks ? [under(inks.dark), under(absolutes.black)].find(stands) : undefined) ?? under(own);
  }
  const pairs = [own, ...otherInks(own, inks, absolutes)].flatMap((ink) => [under(ink), under(ink, wide)]);
  const solid = (fill: string): string => `rgb(${rgbaValues(fill).slice(0, 3).join(', ')})`;
  const atAA = under(own, DEFAULT_CONTRAST.text).fills;
  const first = (owed: (i: number, held: string) => string[]) =>
    pairs.find((pair) => pair.fills.every((held, i) => holdsAt(held, pair.ink, min) && owed(i, held).every((shade) => readsOnGrounds(held, shade, grounds))));
  const asTyped = (i: number, held: string): string => (isTranslucent(typed[i] ?? held) ? solid(typed[i] ?? held) : (fills[i] ?? held));
  const owed = [(i: number, held: string) => [asTyped(i, held), atAA[i] ?? held], (i: number, held: string) => [asTyped(i, held)], (i: number, held: string) => [fills[i] ?? held]];
  for (const shades of owed) {
    const pair = first(shades);
    if (pair) return pair;
  }
  return under(own);
}

/** The ink over a see-through fill as `painted`: the incumbent, else the other where it reads better, in full black where the softer dark one misses `min`. */
function seeThroughInk(painted: readonly string[], [incumbent, other]: readonly [string, string], absolutes: Absolutes, min: number): string {
  const worst = (ink: string): number => worstRatio(ink, painted, min);
  const ink = worst(incumbent) >= Math.min(min, worst(other)) ? incumbent : other;
  return ink === DARK_TEXT_PRIMARY && worst(ink) < min ? absolutes.black : ink;
}

/**
 * THE REST PAIR OF A PALETTE ROLE, WHOSE FILL IS ALSO INK ON THE PAGE (FUT-8028).
 *
 * A solid button's fill is only ever under a label, so {@link solidAtRest} may
 * take it either way. A role's `main` is a tab's label and a chip's outline too,
 * so a step that saves the label must not sink the colour into the page. The
 * order, for a pair that misses `min`:
 *
 * 1. the incumbent ink, on the first step of the fill that holds `min` and that
 *    the page still reads ({@link readsOnGrounds});
 * 2. the other ink, on the same terms;
 * 3. neither (a mid-grey page): {@link solidAtRest}, the better ink and the best step.
 *
 * On a light page white stays and the fill darkens a little. On a dark one a
 * fill that carries white at 4.5:1 no longer reads on the page, so the ink turns
 * dark and the fill stays. `page` is the theme's own ground; on one this cannot
 * parse, every step reads.
 *
 * A TRANSLUCENT fill never moves, so only its ink is chosen: the one that reads better where the
 * fill is painted over the page and the `paper`, in full black where the softer dark ink misses
 * `min`. A painter that makes the fill opaque takes `opaqueRole`'s own pair.
 */
export function roleAtRest(
  fill: string,
  incumbent: string,
  absolutes: Absolutes,
  min: number,
  { page, paper }: { page: string; paper: string },
): { ink: string; fill: string } {
  const other = incumbent === LIGHT_TEXT_PRIMARY ? DARK_TEXT_PRIMARY : LIGHT_TEXT_PRIMARY;
  if (isTranslucent(fill)) return { ink: seeThroughInk(paintedOver([fill], [page, paper]), [incumbent, other], absolutes, min), fill };
  // Above AA, on a page the fill does not stand on, the 87% ink leaves a hover no room to step away from the page; full black does.
  const sinks = worstRatio(fill, [page, paper], DEFAULT_CONTRAST.nonText) < DEFAULT_CONTRAST.nonText;
  if (min > DEFAULT_CONTRAST.text && incumbent === DARK_TEXT_PRIMARY && sinks) return roleAtRest(fill, absolutes.black, absolutes, min, { page, paper });
  if (holdsAt(fill, incumbent, min)) return { ink: incumbent, fill };
  for (const ink of [incumbent, other]) {
    const held = fillUnderInk(fill, ink, absolutes, min);
    if (holdsAt(held, ink, min) && readsOnGrounds(held, fill, [page], min)) return { ink, fill: held };
  }
  return solidAtRest(fill, incumbent, absolutes, undefined, min, [page, paper]);
}

/** Whether `held` reads on each ground at `min` (a fill's edge, 3:1) or, where `typed` never did, no lower than `typed`. */
export const readsOnGrounds = (held: string, typed: string, grounds: readonly string[], min: number = DEFAULT_CONTRAST.nonText): boolean =>
  grounds.every((ground) => holdsAt(ground, held, Math.min(min, worstRatio(typed, [ground], min))));

/** Each gradient stop stepped until `ink` reads on it at AA; a stop that already holds is kept (FUT-4894). */
export const stopsUnderInk = (
  stops: readonly string[],
  ink: string,
  absolutes: Absolutes,
  min = DEFAULT_CONTRAST.text,
): string[] => stops.map((stop) => fillUnderInk(stop, ink, absolutes, min));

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
  min = DEFAULT_CONTRAST.text,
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

/** The border of a control, held at 3:1 from the surface and from the fill it encloses. */
export const edgeOnSurfaces = (
  edge: string,
  surfaces: readonly string[],
  absolutes: Absolutes,
  min = DEFAULT_CONTRAST.nonText,
): string => holdContrast(edge, surfaces, min, absolutes);
