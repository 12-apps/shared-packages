import { blend, hslToRgb, recomposeColor } from '../../../tokens/color';

/**
 * Turning ONE brand colour into the mark's fill.
 *
 * The alternative — a second "highlight" prop — reads reasonable and is a trap:
 * it asks every caller to pick a colour that pairs with a colour they already
 * picked, and a multi-tenant app asks that of people who will never see this
 * component. Most would leave it unset, some would set it to the same value
 * (a gradient that is a flat fill), and the rest would get a pairing nobody
 * checked. So the highlight is DERIVED, and a store configures one hex.
 *
 * The derivation moves the seed's HUE rather than only its lightness. A
 * lighten-only gradient reads as a lit sphere — the same effect at every seed,
 * and a weak one at the light end where there is little room left to lighten.
 * Rotating toward the warm side gives the mark a direction the eye follows, and
 * because the rotation is fixed the two stops stay recognisably one colour.
 */

/** Degrees the highlight is rotated from the seed. Warm, and short of a clash. */
const HIGHLIGHT_HUE_SHIFT = 42;

/** The highlight sits this much lighter than the seed. */
const HIGHLIGHT_LIGHTEN = 0.12;

/**
 * A near-grey seed has no hue to rotate, so rotating it produces the same grey
 * twice. Below this saturation the mark falls back to a lightness-only ramp,
 * which is the honest rendering of "this brand has no colour".
 */
const HUELESS = 0.08;

/** The angle light appears to come from — matches the house elevation. */
const GRADIENT_ANGLE = '135deg';

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function rgbToHsl([r255, g255, b255]: [number, number, number]): Hsl {
  const [r, g, b] = [r255 / 255, g255 / 255, b255 / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { h: 0, s: 0, l };
  const s = delta / (1 - Math.abs(2 * l - 1));
  return { h: hueOf(r, g, b, max, delta), s, l };
}

/** Split out so {@link rgbToHsl} stays inside the complexity bar. */
function hueOf(r: number, g: number, b: number, max: number, delta: number): number {
  let h: number;
  if (max === r) h = 60 * (((g - b) / delta) % 6);
  else if (max === g) h = 60 * ((b - r) / delta + 2);
  else h = 60 * ((r - g) / delta + 4);
  return (h + 360) % 360;
}

function hslToHex({ h, s, l }: Hsl): string {
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number): string => {
    const k = (n + h / 30) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** `hsl(H S L)`, with its `/ A`. A sign on any of the three, a unit or none on the hue. */
const SPACED_HSL =
  /^hsla?\(\s*([-+]?\d*\.?\d+)(deg|grad|rad|turn)?\s+([-+]?\d*\.?\d+)%?\s+([-+]?\d*\.?\d+)%?\s*(?:\/\s*(\d*\.?\d+)(%?)\s*)?\)$/iu;

/** `hsl(H, S, L)`, with its `, A`. */
const COMMA_HSL =
  /^hsla?\(\s*([-+]?\d*\.?\d+)(deg|grad|rad|turn)?\s*,\s*(\d*\.?\d+)%\s*,\s*(\d*\.?\d+)%\s*(?:,\s*(\d*\.?\d+)(%?)\s*)?\)$/iu;

const DEGREES_IN: Record<string, number> = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };

/** Rounded far below what a channel shows, so that no exponent is written: a device reads none. */
const plainNumber = (value: number): number => Number(value.toFixed(6));

/** A hue in degrees from 0 to 360. */
function plainHue(hue: string, unit = 'deg'): number {
  const degrees = Number(hue) * (DEGREES_IN[unit.toLowerCase()] ?? 1);
  return plainNumber(((degrees % 360) + 360) % 360);
}

/** A saturation or a lightness, kept from 0 to 100: past that a channel is no two hex digits, and a browser and a device paint two colours. */
const plainPercent = (value: string): number => Math.min(100, Math.max(0, Number(value)));

/** Whether a colour with commas is already in the one spelling: no unit, no alpha in percent, no hue below 0, nothing over 100%. */
const isPlain = ([, hue = '', unit, s, l, , percent]: RegExpExecArray): boolean =>
  !unit && !percent && !hue.startsWith('-') && Number(s) <= 100 && Number(l) <= 100;

/**
 * An `hsl()` colour in the one spelling every parser here reads: commas, and a
 * hue in degrees from 0 to 360. MUI's parser and the tokens' split on commas
 * and take the hue as it is, and a device's knows no unit and no alpha in percent. A colour already
 * spelled so, and any other, comes back untouched.
 */
export function commaHsl(color: string): string {
  const comma = COMMA_HSL.exec(color);
  const match = comma ?? SPACED_HSL.exec(color);
  if (!match) return color;
  const [, hue = '', unit, s = '', l = '', a, percent] = match;
  if (comma && isPlain(comma)) return color;
  const channels = [plainHue(hue, unit), plainPercent(s), plainPercent(l)];
  if (a === undefined) return recomposeColor({ type: 'hsl', values: channels });
  return recomposeColor({ type: 'hsla', values: [...channels, plainNumber(Number(a) / (percent ? 100 : 1))] });
}

/** A renderer's own colour parser: MUI's on the web, the tokens' on a device. It throws on what it cannot read. */
export type Decompose = (color: string) => { type: string; values: readonly (number | undefined)[] };

/** `[r, g, b]` in 0–255 from any CSS colour `decompose` can parse, and any spelling of `hsl()`, or `null`. */
export function toRgb(spelled: string, decompose: Decompose): [number, number, number] | null {
  const color = commaHsl(spelled);
  try {
    const { type, values } = decompose(color);
    const [r, g, b] = values;
    if (r === undefined || g === undefined || b === undefined) return null;
    // An `hsl()` seed's channels are hue, saturation and lightness, not red, green and blue.
    return type.startsWith('hsl') ? toRgb(hslToRgb(color), decompose) : [r, g, b];
  } catch {
    // A CSS variable, a colour name the parser does not know, a typo in a
    // tenant's config. The caller falls back rather than painting nothing.
    return null;
  }
}

/**
 * The colour the eye sees where `spelled` is painted on `ground`: laid over it
 * when it has an alpha, and as it is, in the one spelling, when it is opaque or
 * cannot be read.
 */
export function seenOver(ground: string, spelled: string, decompose: Decompose): string {
  const color = commaHsl(spelled);
  try {
    const written = decompose(color).values[3];
    if (written === undefined) return color;
    const alpha = color.endsWith('%)') ? written / 100 : written;
    return alpha < 1 ? blend(ground, color, alpha) : color;
  } catch {
    return color;
  }
}

/**
 * The seed's companion stop: rotated toward the warm side and lightened, or —
 * for a seed with no hue worth rotating — lightened alone.
 */
export function highlightWith(seed: string, decompose: Decompose): string {
  const rgb = toRgb(seed, decompose);
  if (!rgb) return seed;
  const { h, s, l } = rgbToHsl(rgb);
  const lightened = clamp01(l + HIGHLIGHT_LIGHTEN);
  if (s < HUELESS) return hslToHex({ h, s, l: lightened });
  return hslToHex({ h: (h + HIGHLIGHT_HUE_SHIFT) % 360, s, l: lightened });
}

/** The mark's fill as CSS: the seed, running into its derived highlight. */
export function gradientWith(seed: string, decompose: Decompose): string {
  return `linear-gradient(${GRADIENT_ANGLE}, ${commaHsl(seed)} 0%, ${highlightWith(seed, decompose)} 100%)`;
}

/**
 * Up to two initials for `name`, or `·` when there is nothing to take.
 *
 * First + last rather than first two: "Future Drink" is FD, and a one-word name
 * still yields its single letter instead of a pair that reads as two words.
 */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/u).filter(Boolean);
  if (parts.length === 0) return '·';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}
