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
 * out here and not imported from `../exact-luminance`, so a test measures what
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
