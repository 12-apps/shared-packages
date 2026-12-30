import { CAP, LIGHTNESS_STEP, TINT_GROW, TINT_MOST } from './brand-palette.constants';
import type { TintedSurface } from './brand-palette.types';
import { exactLuminance, linearRgb, ratioOf } from './color';
import { worstRatio } from './hold-contrast';

/**
 * THE COLOUR ARITHMETIC BEHIND `./brand-palette`: sRGB and OKLCH, and the walks that take a tone to a contrast.
 *
 * The order of operations is part of the result: a walk in floating point written another way is another walk,
 * and ends on another hex. Pure, and every colour is opaque hex: a colour of any other form is read by `./color`.
 */

type Rgb = readonly [number, number, number];

/** A colour in OKLCH: lightness 0 to 1, chroma, hue in degrees. */
export interface Oklch {
  L: number;
  C: number;
  H: number;
}

/** `#RGB` or `#RRGGBB` as channels, 0 to 255. */
const channelsOf = (hex: string): Rgb => {
  const typed = hex.replace('#', '');
  const digits = typed.length === 3 ? [...typed].map((digit) => digit + digit).join('') : typed;
  const at = (index: number): number => Number.parseInt(digits.slice(index, index + 2), 16);
  return [at(0), at(2), at(4)];
};

/** The same, 0 to 1. */
const unitsOf = (hex: string): Rgb => channelsOf(hex).map((channel) => channel / 255) as unknown as Rgb;

/** Channels in 0 to 1, cut to it, as `#RRGGBB` in upper case. */
const hexOf = (units: readonly number[]): string =>
  `#${units.map((unit) => Math.round(Math.min(1, Math.max(0, unit)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** The two ends of the scale. */
export const BLACK = /* @__PURE__ */ hexOf([0, 0, 0]);
export const WHITE = /* @__PURE__ */ hexOf([1, 1, 1]);

const fromLinear = (light: number): number => (light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055);
const luminanceOf = (units: readonly number[]): number => exactLuminance(units.map((unit) => unit * 255));

/** The WCAG ratio of two hex colours, 1 to 21, unrounded. */
export const contrast = (a: string, b: string): number => ratioOf(exactLuminance(channelsOf(a)), exactLuminance(channelsOf(b)));

/** The least `ink` reads on any of `grounds`. */
export const minContrast = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => contrast(ink, ground)));

/** A hex colour in OKLCH. */
export function rgbToOklch(hex: string): Oklch {
  const [r, g, b] = linearRgb(channelsOf(hex));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const angle = (Math.atan2(B, A) * 180) / Math.PI;
  return { L, C: Math.sqrt(A * A + B * B), H: angle < 0 ? angle + 360 : angle };
}

function oklchToLinear(L: number, C: number, H: number): Rgb {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb: Rgb): boolean => rgb.every((value) => value >= -0.0005 && value <= 1.0005);

/** How finely a chroma is cut to what sRGB can show, and a strength is matched. */
const CHROMA_HALVINGS = 24;
const MATCH_HALVINGS = 30;

/** An OKLCH colour as hex, its chroma cut until sRGB can show it: hue and lightness are kept. */
export function lch(lightness: number, C: number, H: number): string {
  const L = Math.min(1, Math.max(0, lightness));
  const wanted = oklchToLinear(L, C, H);
  if (inGamut(wanted)) return hexOf(wanted.map(fromLinear));
  let [low, high] = [0, C];
  for (let i = 0; i < CHROMA_HALVINGS; i++) {
    const middle = (low + high) / 2;
    if (inGamut(oklchToLinear(L, middle, H))) low = middle;
    else high = middle;
  }
  return hexOf(oklchToLinear(L, low, H).map(fromLinear));
}

const blend = (top: Rgb, ground: readonly number[], alpha: number): number[] => ground.map((value, i) => value + ((top[i] ?? 0) - value) * alpha);

/** `top` at `alpha` over the opaque `ground`, as a browser blends it. */
export const over = (top: string, ground: string, alpha: number): string => hexOf(blend(unitsOf(top), unitsOf(ground), alpha));

/** `hex` at `alpha`, as CSS writes it. */
export const rgba = (hex: string, alpha: number): string => `rgba(${channelsOf(hex).join(', ')}, ${alpha})`;

/** `chroma`, cut to half of what `source` has, so a grey brand's neutrals stay grey. */
export const cap = (chroma: number, source: Oklch): number => Math.min(chroma, Math.max(CAP.least, source.C * CAP.share));

/** The luminance under see-through `layers` (the first laid first) over the opaque `ground`, unrounded: the darkest point of a shadow of several layers. */
export const stackLuminance = (layers: readonly { hex: string; alpha: number }[], ground: string): number =>
  luminanceOf(layers.reduce<readonly number[]>((under, { hex, alpha }) => blend(unitsOf(hex), under, alpha), unitsOf(ground)));

/**
 * The strength at which `tint` darkens `ground` as much as `reference` (black unless named) at `strength` does, so a
 * shadow drawn in a brand's near black weighs what the black one did. Rounded DOWN to three decimals: never darker than
 * the reference. `1` where even the opaque tint is lighter.
 */
export function matchDarkening(tint: string, ground: string, strength: number, reference: string = BLACK): number {
  const [top, under] = [unitsOf(tint), unitsOf(ground)];
  const at = (alpha: number): number => luminanceOf(blend(top, under, alpha));
  const target = luminanceOf(blend(unitsOf(reference), under, strength));
  if (at(1) > target) return 1;
  let [low, high] = [0, 1];
  for (let i = 0; i < MATCH_HALVINGS; i++) {
    const middle = (low + high) / 2;
    if (at(middle) > target) low = middle;
    else high = middle;
  }
  // Without the epsilon a black tint, whose halving ends on `strength` itself, would step down from it.
  return Math.min(1, Math.floor(high * 1000 + 1e-6) / 1000);
}

/** The way a walk goes: -1 darker, 1 lighter. */
export type Direction = -1 | 1;

/** A contrast a tone has to make on every one of its grounds. */
export interface Constraint {
  min: number;
  grounds: readonly string[];
  /**
   * Whether the tone is drawn as a word, through `inkFor`: it is then accepted by that function's own rule, the lower of
   * the unrounded ratio and MUI's, so the word solved is the word drawn. By the unrounded one alone it could be walked again.
   */
  word?: boolean;
}

const makes = (hex: string, { min, grounds, word }: Constraint): boolean => (word ? worstRatio(hex, grounds, min) : minContrast(hex, grounds)) >= min;

/** The first tone from lightness `from` on that makes every one of `constraints`, or `null` where no tone of the hue does. */
export function solveAll(from: number, C: number, H: number, direction: Direction, constraints: readonly Constraint[]): string | null {
  for (let L = Math.min(1, Math.max(0, from)); L >= 0 && L <= 1; L += direction * LIGHTNESS_STEP) {
    const hex = lch(L, C, H);
    if (constraints.every((constraint) => makes(hex, constraint))) return hex;
  }
  return null;
}

/** Where a walk in `direction` ends: what is taken where no tone of a hue makes its number. */
export const endOf = (direction: Direction): string => (direction < 0 ? BLACK : WHITE);

/** The first tone from lightness `from` on that reads `min` on every one of `grounds`; black or white, by `direction`, where none does. */
export const solve = (from: number, C: number, H: number, direction: Direction, min: number, grounds: readonly string[]): string =>
  solveAll(from, C, H, direction, [{ min, grounds }]) ?? endOf(direction);

/** `hex` itself where it reads `min` on every one of `grounds`, else the nearest tone of its own hue in `direction` that does. */
export function tone(hex: string, direction: Direction, min: number, grounds: readonly string[]): string {
  if (minContrast(hex, grounds) >= min) return hex;
  const { L, C, H } = rgbToOklch(hex);
  return solve(L, C, H, direction, min, grounds);
}

/** {@link tone} for a word ({@link Constraint.word}). */
export function wordTone(hex: string, direction: Direction, min: number, grounds: readonly string[]): string {
  const asked = { min, grounds, word: true };
  if (makes(hex, asked)) return hex;
  const { L, C, H } = rgbToOklch(hex);
  return solveAll(L, C, H, direction, [asked]) ?? endOf(direction);
}

/** The angle between two hues, 0 to 180. */
export function hueGap(a: number, b: number): number {
  const gap = Math.abs(a - b) % 360;
  return gap > 180 ? 360 - gap : gap;
}

/**
 * `hue` turned inside `band` (which may pass 360) until it stands `gap` degrees from every one of `brands`: the nearest
 * such hue. `short` where the band has none; the hue is then the band's farthest from them.
 */
export function turnAway(hue: number, band: readonly [number, number], brands: readonly number[], gap: number): { hue: number; short: boolean } {
  const near = (at: number): number => Math.min(...brands.map((brand) => hueGap(at, brand)), 360);
  if (near(hue) >= gap) return { hue, short: false };
  const [from, end] = band;
  const to = end < from ? end + 360 : end;
  const hues = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const clear = hues.filter((at) => near(at % 360) >= gap);
  if (clear.length > 0) return { hue: clear.reduce((best, at) => (Math.abs(at - hue) < Math.abs(best - hue) ? at : best)) % 360, short: false };
  return { hue: hues.reduce((best, at) => (near(at % 360) > near(best) ? at % 360 : best), hue), short: true };
}

/**
 * A surface tinted with `primary` over `base`, and the inks that read on it: the inks move, never the surface.
 *
 * The tint starts at `strength` and grows until it shows against `base` at `shows`; a primary too near the base to show
 * even then has its tint walked away from the base in lightness. Each ink is then walked in `direction`: the words to
 * `min.text`, the mark to `min.nonText`.
 */
export function tintSurface(
  primary: string,
  base: string,
  { strength, shows }: { strength: number; shows: number },
  inks: Omit<TintedSurface, 'ground'>,
  direction: Direction,
  min: { text: number; nonText: number },
): TintedSurface {
  let share = strength;
  let ground = over(primary, base, share);
  while (contrast(ground, base) < shows && share < TINT_MOST) {
    share = Math.min(TINT_MOST, share + TINT_GROW);
    ground = over(primary, base, share);
  }
  if (contrast(ground, base) < shows) ground = tone(ground, direction, shows, [base]);
  return {
    ground,
    text: tone(inks.text, direction, min.text, [ground]),
    muted: tone(inks.muted, direction, min.text, [ground]),
    mark: tone(inks.mark, direction, min.nonText, [ground]),
  };
}
