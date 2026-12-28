import { decomposeColor, hslToRgb } from '../color';
import type { UiPaletteColor } from '../theme';

/** A role without the `hover` this package adds: the four shades MUI derives. */
export const shades = ({ main, light, dark, contrastText }: UiPaletteColor) => ({ main, light, dark, contrastText });

const channels = (color: string): number[] => {
  const { values } = decomposeColor(color.startsWith('hsl') ? hslToRgb(color) : color);
  return [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0, values[3] ?? 1];
};

const luminance = (rgb: number[]): number => {
  const [r = 0, g = 0, b = 0] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * The WCAG ratio of `ink` laid over an opaque `fill`, nothing rounded. Written
 * out here and not imported from `../color`, so a test measures what
 * the package computes with something else.
 */
export const exactSeen = (ink: string, fill: string): number => {
  const [top, under] = [channels(ink), channels(fill)];
  const alpha = top[3] ?? 1;
  const laid = luminance([0, 1, 2].map((i) => (top[i] ?? 0) * alpha + (under[i] ?? 0) * (1 - alpha)));
  const ground = luminance(under.slice(0, 3));
  return (Math.max(laid, ground) + 0.05) / (Math.min(laid, ground) + 0.05);
};

/** The largest difference between two colours in any one channel, 0-255. */
export const channelShift = (a: string, b: string): number => {
  const [from, to] = [channels(a), channels(b)];
  return Math.max(...[0, 1, 2].map((i) => Math.abs((from[i] ?? 0) - (to[i] ?? 0))));
};

/**
 * `color` made lighter and darker by 1/510 at a time, its hue and saturation kept, each way to its end: what a
 * calculation that promises the smallest step is held to. Written out here for the reason {@link exactSeen} is.
 */
export const lightnessSteps = (color: string): { lighter: string[]; darker: string[] } => {
  const [r = 0, g = 0, b = 0] = channels(color).map((value) => value / 255);
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [from, spread] = [(most + least) / 2, most - least];
  const saturation = spread === 0 ? 0 : spread / (1 - Math.abs(2 * from - 1));
  const turn = [((g - b) / spread + 6) % 6, (b - r) / spread + 2, (r - g) / spread + 4][[r, g, b].indexOf(most)] ?? 0;
  const at = (lightness: number): string => hslToRgb(`hsl(${spread === 0 ? 0 : turn * 60}, ${saturation * 100}%, ${lightness * 100}%)`);
  const walk = (way: 1 | -1): string[] =>
    Array.from({ length: 510 }, (_, i) => from + (way * (i + 1)) / 510).filter((lightness) => lightness > -1 / 510 && lightness < 1 + 1 / 510).map((lightness) => at(Math.min(1, Math.max(0, lightness))));
  return { lighter: walk(1), darker: walk(-1) };
};
