import { decomposeColor, recomposeColor } from './color';
import { remember } from './remember';

/**
 * THE ONE LIGHTNESS WALK: a colour made lighter or darker, its hue, its saturation and its alpha
 * kept, until something holds. Mixing with white or black greys it instead. It knows no ratio and
 * no theme: the caller says what holds.
 */
export type Toward = 'lighter' | 'darker';

/** The scale from black to white, in steps of about one channel. */
const SCALE = 510;

/** Hue (degrees), saturation and lightness (0 to 1) of r, g, b (0-255). */
const hslOf = ([r = 0, g = 0, b = 0]: readonly number[]): [number, number, number] => {
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [spread, sum] = [most - least, most + least];
  if (spread === 0) return [0, 0, sum / SCALE];
  const sector = [[r, (g - b) / spread], [g, (b - r) / spread + 2], [b, (r - g) / spread + 4]].find(([channel]) => channel === most)?.[1] ?? 0;
  return [(sector * 60 + 360) % 360, spread / Math.min(sum, SCALE - sum), sum / SCALE];
};

/** `color` at another lightness, in the form it was typed: `hsl()` stays `hsl()`, anything else is `rgb()`. */
const scaleOf = (color: string): { from: number; at: (lightness: number) => string } => {
  const { type, values } = decomposeColor(color);
  const alpha = values.slice(3);
  if (type.startsWith('hsl')) {
    const [h = 0, s = 0, l = 0] = values;
    return { from: l / 100, at: (lightness) => recomposeColor({ type, values: [h, s, Number((lightness * 100).toFixed(2)), ...alpha] }) };
  }
  const [h, s, from] = hslOf(values);
  const at = (lightness: number): string => {
    const reach = s * Math.min(lightness, 1 - lightness);
    const channel = (n: number, k = (n + h / 30) % 12): number => Math.round(255 * (lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    return recomposeColor({ type, values: [channel(0), channel(8), channel(4), ...alpha] });
  };
  return { from, at };
};

/** The steps of `color` to one end of the scale, the first one nearest; the last is white or black. */
export const stepsOf = (color: string, toward: Toward): string[] => {
  const { from, at } = scaleOf(color);
  const [way, room] = toward === 'lighter' ? [1, 1 - from] : [-1, from];
  return Array.from({ length: Math.ceil(room * SCALE) }, (_, i) => at(Math.min(1, Math.max(0, from + (way * (i + 1)) / SCALE))));
};

const ladders = remember<readonly string[]>(200);

/**
 * Every shade of `color` in the order of its distance from it: itself, then one step to each side, `first` before the
 * other, then two, to white and to black. The first of them that holds is the nearest there is.
 */
export const allShades = (color: string, first: Toward = 'darker'): readonly string[] =>
  ladders(`${first} ${color}`, () => {
    const [near, far] = [stepsOf(color, first), stepsOf(color, first === 'darker' ? 'lighter' : 'darker')];
    const [short, long] = near.length < far.length ? [near, far] : [far, near];
    return [color, ...short.flatMap((_, i) => [near[i] as string, far[i] as string]), ...long.slice(short.length)];
  });

/** The first of `each` that `ask` has an answer for, and that answer. */
export const firstAnswer = <T, A>(each: readonly T[], ask: (one: T) => A | undefined): A | undefined => {
  for (const one of each) {
    const answer = ask(one);
    if (answer !== undefined) return answer;
  }
  return undefined;
};
