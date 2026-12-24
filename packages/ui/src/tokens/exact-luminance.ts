/**
 * WCAG ARITHMETIC WITHOUT MUI'S ROUNDING (FUT-7096, FUT-8028). `./color` ports
 * MUI's `getLuminance`, which rounds to 3 decimals: near a dark ink that is
 * enough to read a pair at 6.97 as 7. Every ratio this package PROMISES is
 * measured here instead.
 */

/** r, g and b, 0-255. */
export type Rgb = readonly number[];

/** The channels as linear light, 0-1. */
export const linearRgb = ([r = 0, g = 0, b = 0]: Rgb): [number, number, number] => {
  const linear = (channel: number): number => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [linear(r), linear(g), linear(b)];
};

/** WCAG 2.1 relative luminance, unrounded. */
export const exactLuminance = (rgb: Rgb): number => {
  const [r, g, b] = linearRgb(rgb);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The WCAG ratio of two painted colours, unrounded, so a pair at 4.49 is not read as 4.5. */
export const exactRatio = (a: Rgb, b: Rgb): number => {
  const [light, dark] = [exactLuminance(a), exactLuminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
};
