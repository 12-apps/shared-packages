import { darken, lighten } from './color';
import { DEFAULT_CONTRAST } from './contrast.core';
import { linearRgb } from './exact-luminance';
import { fillUnderInk, holdsAt, isTranslucent, paintedOver, rgbaValues, solidAtRest, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { DARK_TEXT_PRIMARY } from './ink-over';

/**
 * THE FILL A HOVERED OR PRESSED SOLID PAINTS UNDER ITS INK (FUT-8028).
 *
 * MUI fills a hovered solid with `dark`, which this package also reads as TEXT
 * and as a border on the page. One value cannot do both jobs: text on white at
 * 4.5:1 has to be darker than a relative luminance of 0.183, and a fill under
 * the dark ink (`rgba(0, 0, 0, 0.87)`) has to be lighter than that. So `dark`
 * stays the text and border shade, and the fill has its own: `hover`.
 */

const STEP = 0.04;
const MAX_STEPS = 25;

/**
 * The smallest shift read as a change of state, as a distance in OKLab. MUI's
 * own quietest hover, its light `error` (`#d32f2f` to `#c62828`), is 0.030.
 */
const VISIBLE_SHIFT = 0.03;

/** The shades {@link hoverFill} reads; a MUI `PaletteColor` and a `UiPaletteColor` both are one. */
export interface HoverRole {
  main: string;
  dark: string;
  contrastText: string;
  hover?: string;
}

const oklab = (color: string): [number, number, number] => {
  const [r, g, b] = linearRgb(rgbaValues(color));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

/** Whether `fill` reads as another state than `rest`; a colour it cannot read (`var(--x)`) counts as another. */
const isVisibleShift = (rest: string, fill: string): boolean => {
  try {
    const from = oklab(rest);
    return Math.hypot(...oklab(fill).map((value, i) => value - (from[i] ?? 0))) >= VISIBLE_SHIFT;
  } catch {
    return true;
  }
};

/**
 * `dark` stepped until `ink` reads on it at `min`; a `dark` that already holds
 * is kept. Where the held shade lands on `rest` (a strict ratio leaves little
 * room beside it) the shift is taken from `rest` itself, the first step, lighter
 * and then darker, that shows and still holds, so a hover never disappears. A translucent `dark` is kept as typed.
 */
export function hoverUnderInk(rest: string, dark: string, ink: string, min: number = DEFAULT_CONTRAST.text): string {
  const held = fillUnderInk(dark, ink, ABSOLUTE_INK, min);
  if (isTranslucent(dark) || isVisibleShift(rest, held)) return held;
  for (const shift of [lighten, darken]) {
    for (let step = 1; step <= MAX_STEPS; step += 1) {
      const candidate = shift(rest, step * STEP);
      if (isVisibleShift(rest, candidate) && holdsAt(candidate, ink, min)) return candidate;
    }
  }
  return held;
}

/**
 * The hover fill of a palette role: the `hover` it carries, else computed. A
 * role read off a bare MUI theme carries none, and one whose `dark` already
 * holds keeps that `dark`, the shade MUI paints.
 */
export const hoverFill = (role: HoverRole, min: number = DEFAULT_CONTRAST.text): string => {
  if (role.hover) return role.hover;
  if (holdsAt(role.dark, role.contrastText, min)) return role.dark;
  return hoverUnderInk(role.main, role.dark, role.contrastText, min);
};

interface Pair {
  main: string;
  contrastText: string;
}

/** The pair a role was declared with, before its contrast was held; the role itself where nothing moved. */
export const declaredPair = (role: Pair & { declared?: Pair }): Pair => role.declared ?? role;

/**
 * The hover of a translucent role: its `dark`, or its `light` where the ink
 * would read lower on `dark` than at rest, both as painted over `grounds`, even
 * where `dark` still holds `min` there: on a gradient Card it no longer did (3.53).
 */
export function translucentHover(
  { main, light, dark, contrastText }: HoverRole & { light: string },
  grounds: readonly (string | undefined)[],
  min: number,
): string {
  const under = grounds.filter((ground) => ground !== undefined);
  const reads = (fill: string): number => worstRatio(contrastText, paintedOver([fill], under), min);
  return reads(dark) >= reads(main) ? dark : light;
}

/**
 * The hover of a solid that resolved its own rest pair ({@link solidAtRest}):
 * the role's `hover` wherever that still reads and shows, so a button and a
 * selected page hover on one colour; else the same walk from its own pair.
 */
export function solidHover(role: HoverRole, rest: { ink: string; fill: string }, min: number = DEFAULT_CONTRAST.text): string {
  const own = hoverFill(role, min);
  if (rest.ink === role.contrastText && rest.fill === role.main) return own;
  const serves = holdsAt(own, rest.ink, min) && isVisibleShift(rest.fill, own);
  return serves ? own : hoverUnderInk(rest.fill, role.dark, rest.ink, min);
}

/**
 * A filled chip's or badge's one ink and its hovered fill (FUT-8028). The fill stays
 * the role's `main`; the ink is chosen on it, because a stock semantic keeps MUI's white
 * where that reads 3.11 (light warning). A pair that holds `min` is the role's own; where
 * the softer dark ink misses it (a declared 7), full black, as in `roleAtRest`.
 */
export const filledPair = (role: HoverRole, min: number): { ink: string; hover: string } => {
  const rest = solidAtRest(role.main, role.contrastText, ABSOLUTE_INK, undefined, min);
  const falls = rest.ink === DARK_TEXT_PRIMARY && !isTranslucent(role.main) && !holdsAt(role.main, rest.ink, min);
  const ink = falls ? ABSOLUTE_INK.black : rest.ink;
  return { ink, hover: solidHover(role, { ink, fill: role.main }, min) };
};
