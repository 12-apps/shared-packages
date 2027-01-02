/**
 * COLOUR ARITHMETIC WITH NO RENDERER BEHIND IT.
 *
 * Every shade the web components paint comes out of MUI's colour manipulator:
 * `lighten(main, 0.2)` is a palette's `light`, `darken(main, 0.3)` its `dark`,
 * `alpha(main, 0.1)` the hover wash on an outline button. A native component
 * that wants the SAME pixel has to run the SAME arithmetic, and it cannot
 * import it — `@mui/material/styles` drags emotion and the DOM in behind it.
 *
 * So the arithmetic lives here, once, with nothing behind it. It is a faithful
 * port of `@mui/system/colorManipulator` (MIT), down to the truncation:
 * `lighten('#6366F1', 0.2)` is `rgb(130, 132, 243)` on both sides because both
 * TRUNCATE 132.6 rather than round it. A port that rounded would be one pixel
 * of tint away from the web on every button, forever, and nothing would flag it.
 *
 * `color()` space strings are deliberately unsupported: nothing in this package
 * emits one, and a smaller surface is a smaller thing to keep identical.
 */

export type ColorFormat = 'rgb' | 'rgba' | 'hsl' | 'hsla';

export interface DecomposedColor {
  type: ColorFormat;
  values: number[];
}

const FORMATS: readonly ColorFormat[] = ['rgb', 'rgba', 'hsl', 'hsla'];

const clamp = (value: number, min = 0, max = 1): number => Math.min(Math.max(min, value), max);

/** `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa` to its `rgb()` / `rgba()` string. */
export function hexToRgb(color: string): string {
  const hex = color.slice(1);
  const pair = new RegExp(`.{1,${hex.length >= 6 ? 2 : 1}}`, 'g');
  let channels: string[] | null = hex.match(pair);
  if (channels && channels[0]?.length === 1) {
    channels = channels.map((channel) => channel + channel);
  }
  if (!channels) return '';

  const parts = channels.map((channel, index) =>
    index < 3 ? parseInt(channel, 16) : Math.round((parseInt(channel, 16) / 255) * 1000) / 1000,
  );
  return `rgb${channels.length === 4 ? 'a' : ''}(${parts.join(', ')})`;
}

/**
 * `shade`, calculated from `typed`, written the way `typed` is: an opaque `rgb()` out of a hex colour is `#rrggbb`
 * again. What a theme publishes goes through here, for its readers parse the form the host typed.
 */
export function inFormOf(typed: string, shade: string): string {
  if (!typed.startsWith('#') || !shade.startsWith('rgb(') || !isReadable(shade)) return shade;
  const pairs = decomposeColor(shade).values.map((value) => Math.round(value).toString(16).padStart(2, '0'));
  return `#${pairs.join('')}`;
}

const NUMBER = String.raw`\s*([-+]?\d*\.?\d+)\s*`;
const HEX = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const RGB = new RegExp(`^rgba?\\(${NUMBER},${NUMBER},${NUMBER}(?:,${NUMBER})?\\)$`);
const HSL = new RegExp(`^hsla?\\(${NUMBER},${NUMBER}%?\\s*,${NUMBER}%?\\s*(?:,${NUMBER})?\\)$`);

/**
 * Whether {@link decomposeColor} reads `color` for what it is: `#` and 3, 4, 6 or 8 digits, or three channels in their
 * range with commas between, and an alpha from 0 to 1. It misreads the rest without a word: `rgb(255 255 255)` is one
 * channel to it, `rgb(100%, 0%, 0%)` a dark red.
 */
export function isReadable(color: string): boolean {
  if (HEX.test(color)) return true;
  const [rgb, hsl] = [RGB.exec(color), HSL.exec(color)];
  const [first, ...rest] = (rgb ?? hsl ?? []).slice(1).map((value) => (value === undefined ? 1 : Number(value)));
  if (first === undefined) return false;
  const opacity = rest.pop() ?? 1;
  const [channels, most] = rgb ? [[first, ...rest], 255] : [rest, 100];
  return opacity >= 0 && opacity <= 1 && channels.every((value) => value >= 0 && value <= most);
}

/** Any supported colour string to its type and numeric channels. */
export function decomposeColor(color: string): DecomposedColor {
  if (color.charAt(0) === '#') {
    return decomposeColor(hexToRgb(color));
  }

  const marker = color.indexOf('(');
  const type = color.substring(0, marker) as ColorFormat;
  if (!FORMATS.includes(type)) {
    throw new Error(
      `@12-apps/ui: unsupported colour "${color}". Use #nnn, #nnnnnn, rgb(), rgba(), hsl() or hsla().`,
    );
  }

  const values = color
    .substring(marker + 1, color.length - 1)
    .split(',')
    .map((value) => parseFloat(value));

  return { type, values };
}

/** The inverse of {@link decomposeColor}, with MUI's channel truncation. */
export function recomposeColor({ type, values }: DecomposedColor): string {
  const parts: Array<number | string> = type.startsWith('rgb')
    ? values.map((value, index) => (index < 3 ? Math.trunc(value) : value))
    : [values[0] ?? 0, `${values[1] ?? 0}%`, `${values[2] ?? 0}%`, ...values.slice(3)];

  return `${type}(${parts.join(', ')})`;
}

/** An `hsl()` / `hsla()` string to its `rgb()` / `rgba()` equivalent. */
export function hslToRgb(color: string): string {
  const { type, values } = decomposeColor(color);
  const h = values[0] ?? 0;
  const s = (values[1] ?? 0) / 100;
  const l = (values[2] ?? 0) / 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number, k = (n + h / 30) % 12): number =>
    l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);

  const rgb = [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
  if (type === 'hsla') {
    return recomposeColor({ type: 'rgba', values: [...rgb, values[3] ?? 1] });
  }
  return recomposeColor({ type: 'rgb', values: rgb });
}

/** A colour's red, green, blue and (when given) alpha; an `hsl()` is converted first. */
export const rgbValues = (color: string): number[] =>
  decomposeColor(color.startsWith('hsl') ? hslToRgb(color) : color).values;

/** One sRGB channel (0-255) as linear light, 0 to 1. */
const linearLight = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** r, g, b (0-255) as linear light. */
export const linearRgb = ([r = 0, g = 0, b = 0]: readonly number[]): [number, number, number] => [linearLight(r), linearLight(g), linearLight(b)];

/** WCAG 2.1 relative luminance of r, g, b (0-255), unrounded: {@link getLuminance} rounds to 3 decimals. */
export function exactLuminance(rgb: readonly number[]): number {
  const [r, g, b] = linearRgb(rgb);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relative luminance (WCAG 2.0), to three decimals like MUI. */
export function getLuminance(color: string): number {
  return Number(exactLuminance(rgbValues(color)).toFixed(3));
}

/** The WCAG ratio of two luminances. */
export const ratioOf = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** WCAG contrast ratio between two colours, 1 to 21. */
export function getContrastRatio(foreground: string, background: string): number {
  return ratioOf(getLuminance(foreground), getLuminance(background));
}

/** The colour with its alpha channel set to `value` (0 to 1). */
export function alpha(color: string, value: number): string {
  const decomposed = decomposeColor(color);
  const type: ColorFormat = decomposed.type.endsWith('a')
    ? decomposed.type
    : (`${decomposed.type}a` as ColorFormat);
  const values = decomposed.values.slice(0, 3);
  values[3] = clamp(value);
  return recomposeColor({ type, values });
}

/**
 * `share` of a colour: {@link alpha}, or the same share taken by the browser where this file cannot read the colour (a
 * variable, a name, a `color()`): it is painted as the host wrote it, and nothing throws.
 */
export const shareOf = (color: string, share: number): string =>
  isReadable(color) ? alpha(color, share) : `color-mix(in srgb, ${color} ${share * 100}%, transparent)`;

/** The colour moved `coefficient` (0 to 1) of the way towards black. */
export function darken(color: string, coefficient: number): string {
  const decomposed = decomposeColor(color);
  const amount = clamp(coefficient);
  const values = [...decomposed.values];

  if (decomposed.type.startsWith('hsl')) {
    values[2] = (values[2] ?? 0) * (1 - amount);
  } else {
    for (let index = 0; index < 3; index += 1) {
      values[index] = (values[index] ?? 0) * (1 - amount);
    }
  }
  return recomposeColor({ type: decomposed.type, values });
}

/** The colour moved `coefficient` (0 to 1) of the way towards white. */
export function lighten(color: string, coefficient: number): string {
  const decomposed = decomposeColor(color);
  const amount = clamp(coefficient);
  const values = [...decomposed.values];

  if (decomposed.type.startsWith('hsl')) {
    values[2] = (values[2] ?? 0) + (100 - (values[2] ?? 0)) * amount;
  } else {
    for (let index = 0; index < 3; index += 1) {
      values[index] = (values[index] ?? 0) + (255 - (values[index] ?? 0)) * amount;
    }
  }
  return recomposeColor({ type: decomposed.type, values });
}

/**
 * `overlay` laid over `background` at `opacity` (0 to 1), flattened to one
 * OPAQUE `rgb()` — the colour a translucent wash actually shows, as a colour
 * that stays that colour whatever it is later painted on.
 *
 * MUI's `blend` at its default gamma, rounding each channel as it does. One
 * deliberate difference: an `hsl()` input is converted to rgb first, where
 * MUI's reads hue, saturation and lightness as if they were red, green and
 * blue. Any alpha on either input is ignored, as in MUI.
 */
export function blend(background: string, overlay: string, opacity: number): string {
  const base = rgbValues(background);
  const top = rgbValues(overlay);
  const amount = clamp(opacity);
  const channel = (index: number): number =>
    Math.round((base[index] ?? 0) * (1 - amount) + (top[index] ?? 0) * amount);
  return recomposeColor({ type: 'rgb', values: [channel(0), channel(1), channel(2)] });
}

/**
 * `a` moved `t` (0 to 1) of the way to `b`, ALPHA INCLUDED: CSS's
 * `color-mix(in srgb, a, b t)`, which interpolates the premultiplied channels
 * and the alpha. {@link blend} reads neither input's alpha, so two translucent
 * inks (MUI's `text.secondary` `rgba(0,0,0,0.6)` and `text.primary`
 * `rgba(0,0,0,0.87)`) blended to solid black (FUT-6981). Two opaque inputs
 * give an opaque `rgb()`, rounded per channel; otherwise an `rgba()` whose alpha
 * keeps two decimals, as react-native-web's colour parser does, so both
 * renderers paint the same string.
 */
export function mix(a: string, b: string, t: number): string {
  const rgbaOf = (color: string): number[] => {
    const [red = 0, green = 0, blue = 0, opacity = 1] = rgbValues(color);
    return [red, green, blue, opacity];
  };
  const from = rgbaOf(a);
  const to = rgbaOf(b);
  const amount = clamp(t);
  const lerp = (x: number, y: number): number => x + (y - x) * amount;
  const alphaOut = lerp(from[3]!, to[3]!);
  const channel = (index: number): number =>
    alphaOut === 0 ? 0 : Math.round(lerp(from[index]! * from[3]!, to[index]! * to[3]!) / alphaOut);
  const rgb = [channel(0), channel(1), channel(2)];
  if (alphaOut >= 1) return recomposeColor({ type: 'rgb', values: rgb });
  return recomposeColor({ type: 'rgba', values: [...rgb, Math.round(alphaOut * 100) / 100] });
}

/** Darken a light colour or lighten a dark one, by `coefficient`. */
export function emphasize(color: string, coefficient = 0.15): string {
  return getLuminance(color) > 0.5 ? darken(color, coefficient) : lighten(color, coefficient);
}
