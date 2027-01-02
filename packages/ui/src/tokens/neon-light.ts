import { decomposeColor, isReadable, recomposeColor } from './color';
import { statedMark } from './words-on-fill';

/** A `brightness()` and a `contrast()`, in the order they are laid. */
export type Light = readonly [brightness: number, contrast: number];

const byte = (value: number): number => Math.min(255, Math.max(0, Math.round(value)));

/** `color` as the browser paints it under `brightness() contrast()`. */
export const underLight = (color: string, [brightness, contrast]: Light): string =>
  recomposeColor({ type: 'rgb', values: decomposeColor(color).values.slice(0, 3).map((value) => byte((byte(value * brightness) - 127.5) * contrast + 127.5)) });

/** Shares of a light's look, the whole first. */
const SHARES = [1, 0.75, 0.5, 0.25];
const at = (share: number, factor: number): number => Number((1 + (factor - 1) * share).toFixed(3));

/** The filter that lights a mark up as `look` does, as far as it still reads where it stands; a colour that cannot be read keeps the look. */
export const neonLight = (theme: Parameters<typeof statedMark>[0], ink: string, look: Light): string => {
  const lights = SHARES.map((share): Light => [at(share, look[0]), at(share, look[1])]);
  const light = isReadable(ink) ? lights.find((each) => statedMark(theme, underLight(ink, each)) === underLight(ink, each)) : look;
  return light ? `brightness(${light[0]}) contrast(${light[1]})` : 'none';
};
